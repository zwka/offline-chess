import { useEffect, useRef, useState } from "react";
import { Chessboard, type ChessboardOptions } from "react-chessboard";
import type { PieceSymbol } from "chess.js";
import {
  Archive,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  CircleHelp,
  DatabaseBackup,
  Download,
  Eye,
  ExternalLink,
  FileUp,
  History,
  Library,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import {
  completePuzzle,
  continuePuzzle,
  DARK_THEME_COLOR,
  LIGHT_THEME_COLOR,
  markPuzzleError,
  nextAfterPuzzle,
  normalizePuzzleSet,
  parsePuzzleSet,
  persistSuiteTheme,
  readSuiteTheme,
  revealPuzzleSolution,
  retryPuzzle,
  scoreRun,
  type ActiveRun,
  type PuzzleResult,
  type PuzzleSet,
  type Run,
  type ThemeChoice,
} from "@offline-woodpecker/domain";
import {
  consumePendingPuzzleSetHandoff,
  exportTrainerBackup,
  importPuzzleSet,
  loadTrainerData,
  mergeTrainerBackup,
  saveRun,
  saveActiveRunTime,
  savePuzzleSet,
  setArchived,
  deleteSetAndRuns,
  startRunAtomically,
  type StoredPuzzleSet,
  type TrainerData,
} from "./storage";
import { attemptMove, gameAtMoveIndex, isSquare, promotionForDrop, puzzlePosition, solutionLine } from "./puzzle-session";
import { formatActiveTime } from "./run-format";
import { useActiveRunTimer } from "./use-active-run-timer";
import { solutionStudyPgn } from "./solution-study";
import { SOLUTION_STUDY_KEY, canStudySolution as canStudy, createSolutionStudy, encodeSolutionStudy, solutionLineIdentity } from "../../../../../shared/solution-study.js";

type View = "library" | "archive" | "solve" | "summary" | "history";
type PromotionChoice = Extract<PieceSymbol, "q" | "r" | "b" | "n">;
const GENERATOR_URL = import.meta.env.VITE_GENERATOR_URL ?? "/woodpecker-generator/";
const MOVE_ANIMATION_DURATION_MS = 250;

type BoardPlayback = {
  run: ActiveRun;
  positions: string[];
  frameIndex: number;
  completesRun: boolean;
};

const PROMOTION_CHOICES: Array<{ value: PromotionChoice; label: string }> = [
  { value: "q", label: "Queen" },
  { value: "r", label: "Rook" },
  { value: "b", label: "Bishop" },
  { value: "n", label: "Knight" },
];

function useTheme() {
  const [theme, setTheme] = useState<ThemeChoice>(readSuiteTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute("content", theme === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
    }
  }, [theme]);

  useEffect(() => {
    const sync = () => setTheme(readSuiteTheme());
    window.addEventListener("pageshow", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function toggleTheme() {
    const next: ThemeChoice = theme === "dark" ? "light" : "dark";
    setTheme(next);
    persistSuiteTheme(next);
  }

  return { theme, toggleTheme };
}

function formatTheme(theme: string): string {
  return theme
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/^./, (character) => character.toUpperCase());
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The demo marker is optional metadata, never a prerequisite for opening IndexedDB content.
function demoWasSeeded(): boolean {
  try { return window.localStorage.getItem("woodpecker-demo-seeded") === "true"; } catch { return false; }
}

function markDemoSeeded() {
  try { window.localStorage.setItem("woodpecker-demo-seeded", "true"); } catch { /* IndexedDB remains authoritative. */ }
}

function ThemeControl({ theme, onToggle }: { theme: ThemeChoice; onToggle: () => void }) {
  const nextLabel = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={onToggle}
      title={nextLabel}
      aria-label={nextLabel}
      aria-pressed={theme === "dark"}
    >
      {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}

function SetCard({
  record,
  activeRun,
  latestRun,
  onStart,
  onResume,
  onArchive,
  onRestore,
  isUpdating,
  onDelete,
}: {
  record: StoredPuzzleSet;
  activeRun: ActiveRun | undefined;
  latestRun: Run | undefined;
  onStart: () => void;
  onResume: () => void;
  onArchive: () => void;
  onRestore: () => void;
  isUpdating: boolean;
  onDelete: () => void;
}) {
  const score = latestRun ? scoreRun(latestRun) : null;
  const activeScore = activeRun ? scoreRun(activeRun) : null;
  return (
    <article className="set-card">
      <div className="set-card-topline">
        <span className="set-kicker">{record.set.selection.ratingMin}-{record.set.selection.ratingMax} rating</span>
        {!record.archived && <button className="icon-button" type="button" onClick={onArchive} disabled={isUpdating} title="Archive set" aria-label={`Archive ${record.set.name}`}><Archive size={16} /></button>}
      </div>
      <h3>{record.set.name}</h3>
      <p className="set-description">{record.set.puzzles.length} puzzles / {record.set.selection.themes.length ? record.set.selection.themes.map(formatTheme).join(", ") : "mixed themes"}</p>
      <div className="set-stats">
        <div><span>Source</span><strong>{record.set.source.snapshot}</strong></div>
        <div><span>Runs</span><strong>{latestRun ? "History" : record.archived ? "Never played" : "New"}</strong></div>
        <div><span>Score</span><strong>{score ? `${score.firstTrySolved}/${score.total}` : "-"}</strong></div>
      </div>
      {activeRun && activeScore && (
        <div className="saved-run-info">
          <p className="active-run-line">Active / {activeRun.currentPuzzleIndex + 1} of {activeRun.results.length} / {activeScore.firstTrySolved} scored</p>
          <p>Puzzle {activeRun.currentPuzzleIndex + 1} of {activeRun.results.length} · {activeRun.currentPuzzle.kind === "solution-revealed" ? "Solution revealed" : activeRun.currentPuzzle.kind === "error" ? "First try missed" : activeRun.currentPuzzle.kind === "completed-after-error" ? "Completed after error" : "In progress"}</p>
          <p>{activeScore.firstTrySolved} scored · {activeRun.currentPuzzle.retryCount} retries · Active solving time: {formatActiveTime(activeRun.activeTimeMs)}</p>
          <p>Timing stays paused until you choose Resume. Your current move and Puzzle Result are retained.</p>
        </div>
      )}
      <div className="set-card-actions">
        {record.archived ? (
          <button className="primary-button compact" type="button" onClick={onRestore} disabled={isUpdating} aria-label={`Restore ${record.set.name}`}><RotateCcw size={15} /> Restore</button>
        ) : activeRun ? (
          <button className="primary-button compact" type="button" onClick={onResume} disabled={isUpdating}><Play size={15} /> Resume</button>
        ) : (
          <button className="primary-button compact" type="button" onClick={onStart} disabled={isUpdating}><Play size={15} /> Start new Run</button>
        )}
        {latestRun && <span className="last-run">Last run {formatDate(latestRun.startedAt)}</span>}
      </div>
      {!record.archived && activeRun && <button className="secondary-button fresh-button" type="button" onClick={onStart} disabled={isUpdating}>Start fresh</button>}
      <button className="danger-link" type="button" onClick={onDelete} disabled={isUpdating}><Trash2 size={13} /> Delete set and history</button>
    </article>
  );
}

function resultLabel(result: PuzzleResult): { label: string; tone: string } {
  if (result.status === "first-try-solved") return { label: "First-try solve", tone: "good" };
  if (result.status === "pending") return { label: "Not reached", tone: "muted" };
  if (result.completion === "completed") return { label: "Completed after error", tone: "warm" };
  if (result.completion === "skipped") return { label: "Skipped", tone: "bad" };
  return { label: "Failure", tone: "bad" };
}

function App() {
  const theme = useTheme();
  const [data, setData] = useState<TrainerData | null>(null);
  const [view, setView] = useState<View>("library");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [historyRunId, setHistoryRunId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [isPersisting, setIsPersisting] = useState(false);
  const [startingSetId, setStartingSetId] = useState<string | null>(null);
  const [updatingSetId, setUpdatingSetId] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; piece: string } | null>(null);
  const [boardPlayback, setBoardPlayback] = useState<BoardPlayback | null>(null);
  const [boardResetVersion, setBoardResetVersion] = useState(0);
  const [reviewPaused, setReviewPaused] = useState(false);
  const solutionLineRef = useRef<HTMLParagraphElement>(null);
  const setInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const runSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const navigatingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        let next = await loadTrainerData();
        const demoSeeded = demoWasSeeded();
        if (next.sets.length === 0 && !demoSeeded) {
          const response = await fetch(`${import.meta.env.BASE_URL}demo-set.json`);
          if (!response.ok) throw new Error("Demo set unavailable");
          const demo = await normalizePuzzleSet(parsePuzzleSet(await response.json()));
          await savePuzzleSet(demo);
          next = { sets: [{ set: demo, archived: false }], runs: [] };
          markDemoSeeded();
        } else if (next.sets.length > 0) {
          markDemoSeeded();
        }
        try {
          // Explicit recovery/review must not consume an unrelated pending Handoff.
          const entryParams = new URLSearchParams(location.search);
          const handoff = entryParams.has("solutionRun") || entryParams.get("recovered") === "1" ? null : await consumePendingPuzzleSetHandoff(next);
          if (handoff) {
            next = handoff.data;
            markDemoSeeded();
            if (!cancelled) {
              setData(next);
              setSelectedRunId(handoff.run.id);
              setView("solve");
            }
            return;
          }
        } catch {
          if (!cancelled) setNotice("The handed-off Puzzle Set could not be loaded.");
        }
        if (!cancelled) {
          setData(next);
          const params = new URLSearchParams(location.search);
          const returnId = params.get("solutionRun");
          if (returnId) {
            const run = next.runs.find((candidate) => candidate.id === returnId);
            const puzzleId = params.get("puzzle");
            const set = run && next.sets.find((record) => record.set.id === run.setId)?.set;
            if (run && set?.puzzles.some((puzzle) => puzzle.id === puzzleId)) {
              setSelectedRunId(run.id);
              setHistoryRunId(run.id);
              if (run.status === "active" && set.puzzles[run.currentPuzzleIndex]?.id === puzzleId) {
                setReviewPaused(true);
                setView("solve");
              } else setView("history");
              setNotice("Review paused. Your Run and Puzzle Results are unchanged. Resume solving explicitly to restart timing.");
            } else setNotice("The originating Run or Puzzle is missing or deleted. Your Trainer Library is still available; no Run was created.");
          }
        }
      } catch {
        if (!cancelled) setStorageWarning("Local storage could not be opened. Reload to try again. The Trainer needs browser storage to keep Run history.");
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeRun = data?.runs.find((run): run is ActiveRun => run.id === selectedRunId && run.status === "active");
  const displayedRun = boardPlayback?.run.id === selectedRunId ? boardPlayback.run : activeRun;
  const selectedSet = displayedRun ? data?.sets.find((record) => record.set.id === displayedRun.setId)?.set : undefined;
  const historyRun = data?.runs.find((run) => run.id === historyRunId);
  const historySet = historyRun ? data?.sets.find((record) => record.set.id === historyRun.setId)?.set : undefined;
  const visibleSets = data?.sets.filter((record) => !record.archived) ?? [];

  function queueRunOperation<T>(operation: () => Promise<T>): Promise<T> {
    const pending = runSaveQueueRef.current.catch(() => undefined).then(operation);
    runSaveQueueRef.current = pending.then(() => undefined, () => undefined);
    return pending;
  }

  function queueRunSave(run: Run): Promise<void> {
    return queueRunOperation(() => saveRun(run));
  }

  function persistActiveTime(run: ActiveRun, updateView: boolean) {
    void queueRunOperation(() => saveActiveRunTime(run.id, run.activeTimeMs ?? 0)).then((persisted) => {
      if (!persisted || !updateView) return;
      setData((current) => current ? {
        ...current,
        runs: current.runs.map((candidate) =>
          candidate.id === persisted.id && candidate.status === "active"
            ? { ...candidate, activeTimeMs: persisted.activeTimeMs }
            : candidate,
        ),
      } : current);
    }).catch(() => {
      setStorageWarning((current) => current ?? "The active solving time could not be saved locally. Time since the last successful checkpoint may be lost if you leave. Export a backup of saved history from the Library.");
    });
  }

  const withActiveTime = useActiveRunTimer(activeRun, view === "solve" && !reviewPaused, persistActiveTime);

  // Same-origin Suite links (including a switcher mounted outside React) checkpoint
  // before leaving. Pagehide is a fallback, not the primary persistence mechanism.
  async function prepareToNavigate(): Promise<boolean> {
    if (isPersisting || startingSetId || navigatingRef.current) {
      setNotice("Please wait for the current action to finish saving before leaving.");
      return false;
    }
    if (!activeRun) return true;
    navigatingRef.current = true;
    const snapshot = withActiveTime(activeRun, true);
    setView("library");
    setBoardPlayback(null);
    setPendingPromotion(null);
    try {
      await queueRunSave(snapshot);
      await runSaveQueueRef.current;
      return true;
    } catch {
      setStorageWarning("Navigation paused: the current Run time could not be saved locally. Your previous saved Puzzle state is intact. Resume and retry when browser storage is available, or export saved history from the Library.");
      return false;
    } finally {
      navigatingRef.current = false;
    }
  }

  useEffect(() => {
    const checkpoint = (event: Event) => {
      (event as CustomEvent<{ waitUntil: (promise: Promise<boolean>) => void }>).detail.waitUntil(prepareToNavigate());
    };
    const onLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
      const url = new URL(anchor.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      event.preventDefault();
      void prepareToNavigate().then((saved) => { if (saved) location.assign(url.href); });
    };
    const onPageShow = (event: PageTransitionEvent) => {
      // A back/forward-cache return is ordinary entry, not an explicit Resume.
      if (event.persisted) { setView("library"); setBoardPlayback(null); }
    };
    document.addEventListener("click", onLink);
    window.addEventListener("offline-chess:checkpoint", checkpoint);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("click", onLink);
      window.removeEventListener("offline-chess:checkpoint", checkpoint);
      window.removeEventListener("pageshow", onPageShow);
    };
  });

  useEffect(() => {
    if (activeRun?.currentPuzzle.kind === "solution-revealed") solutionLineRef.current?.focus();
  }, [activeRun?.currentPuzzle, selectedRunId, view]);

  useEffect(() => {
    setSelectedSquare(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [view, selectedRunId]);

  useEffect(() => {
    if (!boardPlayback) return;
    const timer = window.setTimeout(() => {
      if (boardPlayback.frameIndex + 1 < boardPlayback.positions.length) {
        setBoardPlayback((current) => current === boardPlayback
          ? { ...current, frameIndex: current.frameIndex + 1 }
          : current);
        return;
      }
      setBoardPlayback((current) => current === boardPlayback ? null : current);
      if (boardPlayback.completesRun) setView("summary");
    }, MOVE_ANIMATION_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [boardPlayback]);

  async function updateRun(
    nextRun: Run,
    options: { playback?: { run: ActiveRun; positions: string[] }; resetBoard?: boolean } = {},
  ) {
    const timedRun = withActiveTime(nextRun);
    setIsPersisting(true);
    try {
      await queueRunSave(timedRun);
      setStorageWarning(null);
      if (options.playback) {
        setBoardPlayback({
          ...options.playback,
          frameIndex: 0,
          completesRun: timedRun.status === "completed",
        });
      }
      if (options.resetBoard) setBoardResetVersion((current) => current + 1);
      setData((current) => current ? {
        ...current,
        runs: current.runs.some((run) => run.id === timedRun.id)
          ? current.runs.map((run) => run.id === timedRun.id ? timedRun : run)
          : [...current.runs, timedRun],
      } : current);
      if (timedRun.status === "completed" && !options.playback) setView("summary");
    } catch {
      setStorageWarning("The latest action could not be saved locally and was not applied. Your previous Puzzle state is still intact. Try again before leaving.");
    } finally {
      setIsPersisting(false);
    }
  }

  async function startRun(set: PuzzleSet) {
    if (!data || startingSetId) return;
    if (data.runs.some((run) => run.setId === set.id && run.status === "active") &&
      !window.confirm(`Start fresh with ${set.name}? The unfinished Run will become an Abandoned Run and cannot be resumed. Its results stay in history. Your Puzzle Sets and completed history are retained.`)) return;
    setStartingSetId(set.id);
    try {
      const started = await queueRunOperation(() => startRunAtomically(set));
      setData((current) => current ? { ...current, runs: started.runs } : current);
      setSelectedRunId(started.run.id);
      setReviewPaused(false);
      setView("solve");
      setNotice(null);
      setStorageWarning(null);
    } catch {
      setStorageWarning("The new Run could not be saved locally. Your existing Run and history are unchanged.");
    } finally {
      setStartingSetId(null);
    }
  }

  function resumeRun(run: Run) {
    if (run.status !== "active") return;
    setSelectedRunId(run.id);
    setReviewPaused(false);
    setView("solve");
    setNotice(null);
  }

  async function archiveSet(setId: string) {
    if (data?.runs.some((run) => run.setId === setId && run.status === "active")) {
      setNotice("Finish or replace the active Run before archiving this set.");
      return;
    }
    await updateArchive(setId, true);
  }

  async function updateArchive(setId: string, archived: boolean) {
    if (updatingSetId) return;
    setUpdatingSetId(setId);
    setNotice(null);
    try {
      await setArchived(setId, archived);
      setData((current) => current ? { ...current, sets: current.sets.map((record) => record.set.id === setId ? { ...record, archived } : record) } : current);
      setNotice(archived
        ? "Puzzle Set archived. Restore it from Archived Puzzle Sets; its Run history is still available in History."
        : "Puzzle Set restored to the Library. Its Runs and scores are unchanged.");
    } catch {
      setNotice(archived
        ? "The Puzzle Set could not be archived locally. Please try again."
        : "The Puzzle Set could not be restored locally. It remains archived. Please try again.");
    } finally {
      setUpdatingSetId(null);
    }
  }

  async function removeSet(setId: string) {
    if (!window.confirm("Delete this Puzzle Set and every Run attached to it? This cannot be undone.")) return;
    await deleteSetAndRuns(setId);
    setData((current) => current ? { sets: current.sets.filter((record) => record.set.id !== setId), runs: current.runs.filter((run) => run.setId !== setId) } : current);
    setNotice("Puzzle Set and its history were deleted.");
  }

  async function handleSetImport(file: File) {
    try {
      const input = JSON.parse(await file.text());
      if (!data) return;
      const result = await importPuzzleSet(input, data);
      if (result.duplicate) {
        setNotice("That Puzzle Set is already in this Trainer.");
        return;
      }
      setData(result.data);
      setNotice("Puzzle Set imported and ready to run.");
    } catch {
      setNotice("This file is not a valid Puzzle Set export.");
    }
  }

  async function handleBackupImport(file: File) {
    try {
      const input = JSON.parse(await file.text());
      if (!data) return;
      const next = await mergeTrainerBackup(input, data);
      setData(next);
      setNotice("Backup merged with local sets and Run history.");
    } catch {
      setNotice("This file is not a valid Trainer backup.");
    }
  }

  async function exportBackup() {
    if (!data) return;
    downloadJson(`woodpecker-backup-${new Date().toISOString().slice(0, 10)}.json`, await exportTrainerBackup(data));
    setNotice("Trainer backup exported.");
  }

  function handleMoveAttempt(from: string, to: string, piece: string, promotion?: PromotionChoice) {
    if (reviewPaused || isPersisting || boardPlayback || !activeRun || !selectedSet || activeRun.status !== "active" || activeRun.currentPuzzle.kind !== "playing") return false;
    const isPawnPromotion = piece.slice(1, 2).toUpperCase() === "P" && ["1", "8"].includes(to.slice(1, 2));
    if (isPawnPromotion && !promotion) {
      setPendingPromotion({ from, to, piece });
      return false;
    }
    const puzzle = selectedSet.puzzles[activeRun.currentPuzzleIndex];
    if (!puzzle) return false;
    const outcome = attemptMove(puzzle, activeRun, from, to, promotion ?? promotionForDrop(piece, to));
    if (outcome.kind === "illegal" || outcome.kind === "incorrect") {
      void updateRun(markPuzzleError(activeRun, outcome.kind));
      setSelectedSquare(null);
      setPendingPromotion(null);
      return false;
    }
    const nextRun = outcome.kind === "continue"
      ? continuePuzzle(activeRun, outcome.moveIndex)
      : completePuzzle(activeRun);
    void updateRun(nextRun, { playback: { run: activeRun, positions: outcome.positions } });
    setSelectedSquare(null);
    setPendingPromotion(null);
    return true;
  }

  function handleSquareClick(square: string, piece?: string) {
    if (isPersisting || boardPlayback || !activeRun || activeRun.currentPuzzle.kind !== "playing" || pendingPromotion) return;
    if (!selectedSquare) {
      if (piece) setSelectedSquare(square);
      return;
    }
    if (square === selectedSquare) {
      setSelectedSquare(null);
      return;
    }
    const puzzle = selectedSet?.puzzles[activeRun.currentPuzzleIndex];
    if (!puzzle) return;
    const game = gameAtMoveIndex(puzzle, activeRun.currentPuzzle.moveIndex);
    if (!isSquare(selectedSquare)) return;
    const selectedPiece = game.get(selectedSquare);
    const selectedPieceCode = selectedPiece ? `${selectedPiece.color}${selectedPiece.type}` : "";
    if (piece && selectedPiece && piece.slice(0, 1).toLowerCase() === selectedPiece.color) {
      setSelectedSquare(square);
      return;
    }
    handleMoveAttempt(selectedSquare, square, selectedPieceCode);
  }

  function handleNextAfterError() {
    if (reviewPaused) return;
    if (isPersisting || boardPlayback || !activeRun || activeRun.currentPuzzle.kind === "playing") return;
    void updateRun(nextAfterPuzzle(activeRun));
  }

  function handleRetry() {
    if (reviewPaused) return;
    if (isPersisting || boardPlayback || !activeRun || (activeRun.currentPuzzle.kind !== "error" && activeRun.currentPuzzle.kind !== "solution-revealed")) return;
    void updateRun(retryPuzzle(activeRun), { resetBoard: true });
  }

  function handleShowSolution() {
    if (isPersisting || boardPlayback || !activeRun || (activeRun.currentPuzzle.kind !== "playing" && activeRun.currentPuzzle.kind !== "error")) return;
    void updateRun(revealPuzzleSolution(activeRun), { resetBoard: true });
    setSelectedSquare(null);
    setPendingPromotion(null);
  }

  function choosePromotion(choice: PromotionChoice) {
    if (!pendingPromotion) return;
    const pending = pendingPromotion;
    setPendingPromotion(null);
    handleMoveAttempt(pending.from, pending.to, pending.piece, choice);
  }

  async function studySolution(run: Run, set: PuzzleSet, index: number) {
    if (!canStudy(run, index) || isPersisting || boardPlayback) return;
    try {
      const puzzle = set.puzzles[index];
      const pgn = solutionStudyPgn(puzzle);
      if (!await prepareToNavigate()) return;
      localStorage.setItem(SOLUTION_STUDY_KEY, encodeSolutionStudy(createSolutionStudy({ runId: run.id, setId: set.id, puzzleId: puzzle.id, index, pgn, line: solutionLineIdentity(puzzle) })));
      location.assign("/pgn-reader/?solution=1");
    } catch {
      setStorageWarning("Puzzle Solution Study could not be saved or its supplied line is invalid. Your Run is unchanged; Resume from the Library to continue.");
    }
  }

  const latestRunForSet = (setId: string): Run | undefined => data?.runs
    .filter((run) => run.setId === setId)
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt))[0];

  const activeRunForSet = (setId: string): ActiveRun | undefined => data?.runs.find((run): run is ActiveRun => run.setId === setId && run.status === "active");

  function renderLibrary() {
    const archived = view === "archive";
    const sets = archived ? data?.sets.filter((record) => record.archived) ?? [] : visibleSets;
    return (
      <main className="trainer-main">
        <section className="trainer-intro">
          <div>
            <p className="eyebrow">Training library</p>
            <h1>{archived ? "Archived Puzzle Sets" : "Keep the first move honest."}</h1>
            <p className="intro-copy">{archived ? "Restore a Puzzle Set to the Library with all its Runs and scores intact. Archiving is not deletion." : "Choose a Puzzle Set, solve each position without a safety net, and let the history show what held up under pressure."}</p>
          </div>
          <div className="intro-stat"><span className="stat-number">{sets.length}</span><span className="stat-label">{archived ? "archived sets" : "active sets"}</span></div>
        </section>

        <section className="library-toolbar">
          <div><h2>{archived ? "Restore to your Library" : "Your Puzzle Sets"}</h2><span className="toolbar-note">Stored on this device</span></div>
          <div className="toolbar-actions">
            <button className="secondary-button" type="button" onClick={() => setView(archived ? "library" : "archive")}><Archive size={16} />{archived ? "Back to Library" : "Archived Puzzle Sets"}</button>
            <button className="secondary-button" type="button" onClick={() => backupInputRef.current?.click()}><DatabaseBackup size={16} /> Restore backup</button>
            <button className="secondary-button" type="button" onClick={() => void exportBackup()}><Download size={16} /> Export backup</button>
            <button className="primary-button compact" type="button" onClick={() => setInputRef.current?.click()}><Upload size={16} /> Import set</button>
            <input ref={setInputRef} type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleSetImport(file); event.target.value = ""; }} />
            <input ref={backupInputRef} type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleBackupImport(file); event.target.value = ""; }} />
          </div>
        </section>

        {sets.length === 0 ? (
          <div className="empty-library"><FileUp size={23} /><h3>{archived ? "No Archived Puzzle Sets" : "Import your first Puzzle Set"}</h3><p>{archived ? "Archived sets will appear here, even if you have never played them. Their Runs and scores stay saved until you explicitly delete the set and history." : "Use the Generator export or restore a Trainer backup to begin."}</p></div>
        ) : (
          <div className="set-grid">
            {sets.map((record) => (
              <SetCard
                key={record.set.id}
                record={record}
                activeRun={activeRunForSet(record.set.id)}
                latestRun={latestRunForSet(record.set.id)}
                onStart={() => void startRun(record.set)}
                onResume={() => { const run = activeRunForSet(record.set.id); if (run) resumeRun(run); }}
                onArchive={() => void archiveSet(record.set.id)}
                onRestore={() => void updateArchive(record.set.id, false)}
                isUpdating={updatingSetId !== null || startingSetId !== null || isPersisting}
                onDelete={() => void removeSet(record.set.id)}
              />
            ))}
          </div>
        )}

        <section className="library-footer-band">
          <div className="footer-band-icon"><ShieldCheck size={20} /></div>
          <div><strong>Local by design</strong><p>Sets, scores, and Run history never leave this browser. Export a backup when you want to move to another device.</p></div>
          <a href="https://database.lichess.org/" target="_blank" rel="noreferrer">Source details <ExternalLink size={14} /></a>
        </section>
      </main>
    );
  }

  function renderSolve() {
    const run = displayedRun;
    if (!run || !selectedSet) return null;
    const puzzle = selectedSet.puzzles[run.currentPuzzleIndex];
    if (!puzzle) return null;
    const state = run.currentPuzzle;
    const position = puzzlePosition(puzzle, state);
    const playback = boardPlayback?.run.id === run.id ? boardPlayback : null;
    const boardPosition = playback?.positions[playback.frameIndex] ?? position.fen;
    const score = scoreRun(run);
    const isError = state.kind === "error";
    const isSolutionRevealed = state.kind === "solution-revealed";
    const isCompletedAfterError = state.kind === "completed-after-error";
    const interactionLocked = reviewPaused || isError || isSolutionRevealed || isCompletedAfterError;

    const boardOptions: ChessboardOptions = {
      position: boardPosition,
      boardOrientation: position.orientation,
      allowDragging: !interactionLocked && !pendingPromotion && !isPersisting && !playback,
      animationDurationInMs: MOVE_ANIMATION_DURATION_MS,
      showAnimations: true,
      showNotation: true,
      lightSquareStyle: { backgroundColor: "var(--board-light)" },
      darkSquareStyle: { backgroundColor: "var(--board-dark)" },
      boardStyle: { borderRadius: "5px", overflow: "hidden", boxShadow: "0 14px 36px rgba(20, 31, 29, 0.16)" },
      squareStyles: selectedSquare ? { [selectedSquare]: { boxShadow: "inset 0 0 0 4px var(--board-select)" } } : undefined,
      // The held piece already travelled to the target; playback animates the automatic reply.
      onPieceDrop: ({ sourceSquare, targetSquare, piece }) => targetSquare
        ? handleMoveAttempt(sourceSquare, targetSquare, piece.pieceType)
        : false,
      onSquareClick: ({ square, piece }) => handleSquareClick(square, piece?.pieceType),
    };

    return (
      <main className="solve-main">
        <div className="solve-topline">
          <button className="back-button" type="button" onClick={() => setView("library")} disabled={isPersisting || Boolean(playback)}><ArrowLeft size={17} /> Library</button>
          <div className="solve-set-name"><span>{selectedSet.name}</span><span className="separator">/</span><span>{selectedSet.selection.ratingMin}-{selectedSet.selection.ratingMax}</span></div>
          <div className="solve-actions"><span className="solve-score">{score.firstTrySolved} scored</span><span className="solve-counter">{run.currentPuzzleIndex + 1} / {run.results.length}</span></div>
        </div>
        <div className="progress-track"><span style={{ width: `${(run.currentPuzzleIndex / run.results.length) * 100}%` }} /></div>
        <div className="solve-grid">
          <section className="board-column">
            <div className="board-frame"><Chessboard key={`${run.id}:${run.currentPuzzleIndex}:${boardResetVersion}`} options={boardOptions} />{pendingPromotion && <div className="promotion-picker"><span>Choose promotion</span><div>{PROMOTION_CHOICES.map((choice) => <button type="button" key={choice.value} onClick={() => choosePromotion(choice.value)}>{choice.label}</button>)}</div></div>}</div>
            <div className="board-caption"><span><span className="turn-dot" /> {position.orientation === "white" ? "White" : "Black"} to solve</span><span>{puzzle.id}</span></div>
          </section>
          <aside className={`solve-panel ${isError || isSolutionRevealed ? "error-state" : isCompletedAfterError ? "recovered-state" : ""}`}>
            {reviewPaused && <button className="primary-button" type="button" onClick={() => { setReviewPaused(false); setNotice(null); }}>Resume solving</button>}
            <fieldset disabled={reviewPaused} aria-label="Puzzle status" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            {isError ? (
              <>
                <div className="state-icon error-icon"><RefreshCw size={22} /></div>
                <p className="eyebrow">First try missed</p>
                <h2>Reset and look again.</h2>
                <p className="solve-copy">The score is recorded as a failure. You can retry this position as many times as needed.</p>
                <div className="solve-panel-actions"><button className="secondary-button" type="button" onClick={handleShowSolution} disabled={isPersisting || Boolean(playback)}><Eye size={17} /> Show solution</button><button className="primary-button" type="button" onClick={handleRetry} disabled={isPersisting || Boolean(playback)}><RotateCcw size={17} /> Retry puzzle</button><button className="secondary-button" type="button" onClick={handleNextAfterError} disabled={isPersisting || Boolean(playback)}><SkipForward size={17} /> Next puzzle</button></div>
              </>
            ) : isSolutionRevealed ? (
              <>
                <div className="state-icon solution-icon"><Eye size={22} /></div>
                <p className="eyebrow">Solution revealed</p>
                <h2>{puzzle.themes.includes("mateIn1") ? "One solution" : "Solution"}</h2>
                <p className="solve-copy">This Puzzle Result is recorded as a failure.</p>
                <p ref={solutionLineRef} className="solution-line" tabIndex={-1} aria-live="polite" aria-atomic="true">{solutionLine(puzzle, state.moveIndex)}</p>
                <div className="solve-panel-actions"><button className="primary-button" type="button" onClick={handleRetry} disabled={isPersisting || Boolean(playback)}><RotateCcw size={17} /> Retry puzzle</button><button className="secondary-button" type="button" onClick={handleNextAfterError} disabled={isPersisting || Boolean(playback)}><SkipForward size={17} /> Next puzzle</button></div>
              </>
            ) : isCompletedAfterError ? (
              <>
                <div className="state-icon recovered-icon"><CheckCircle2 size={23} /></div>
                <p className="eyebrow">Completed after error</p>
                <h2>Good recovery.</h2>
                <p className="solve-copy">The position is complete, but this Puzzle Result remains a failure for the Run score.</p>
                <button className="primary-button" type="button" onClick={handleNextAfterError}><SkipForward size={17} /> Next puzzle</button>
              </>
            ) : (
              <>
                <div className="state-icon playing-icon"><BarChart3 size={22} /></div>
                <p className="eyebrow">Puzzle {String(run.currentPuzzleIndex + 1).padStart(2, "0")}</p>
                <h2>Find the best move.</h2>
                <p className="solve-copy">Play the tactical idea. The opponent will answer automatically when your move is correct.</p>
                <div className="solve-meta"><span>First-try score</span><strong>{score.firstTrySolved} / {score.total}</strong></div>
                <div className="solve-tip"><CircleHelp size={16} /><span>Rating and themes stay hidden until this Puzzle is complete.</span></div>
                <div className="solve-panel-actions"><button className="secondary-button" type="button" onClick={handleShowSolution} disabled={isPersisting || Boolean(playback)}><Eye size={17} /> Show solution</button></div>
              </>
            )}
            </fieldset>
            {canStudy(run, run.currentPuzzleIndex) && <button className="secondary-button" type="button" disabled={isPersisting || Boolean(playback)} onClick={() => void studySolution(run, selectedSet, run.currentPuzzleIndex)}>Study solution</button>}
            <div className="puzzle-source-link"><span>Source puzzle</span><a href={puzzle.gameUrl} target="_blank" rel="noreferrer">View record <ExternalLink size={13} /></a></div>
          </aside>
        </div>
      </main>
    );
  }

  function renderStudyChoices(run: Run, set: PuzzleSet) {
    return <div className="solve-panel-actions">{set.puzzles.map((puzzle, index) => canStudy(run, index) &&
      <button className="secondary-button" type="button" key={puzzle.id} onClick={() => void studySolution(run, set, index)} disabled={isPersisting || Boolean(boardPlayback)}>Study solution · Puzzle {index + 1}</button>)}</div>;
  }

  function renderSummary() {
    const run = data?.runs.find((candidate) => candidate.id === selectedRunId);
    const set = run ? data?.sets.find((record) => record.set.id === run.setId)?.set : undefined;
    if (!run || !set || run.status !== "completed") return null;
    const score = scoreRun(run);
    return (
      <main className="summary-main">
        <div className="summary-header"><button className="back-button" type="button" onClick={() => setView("library")}><ArrowLeft size={17} /> Library</button><span className="summary-date"><span>Started {formatDate(run.startedAt)}</span><span>Completed {formatDate(run.endedAt)}</span></span></div>
        <section className="summary-hero">
          <div className="score-ring" style={{ background: `conic-gradient(var(--accent) ${score.percentage * 3.6}deg, var(--line) 0)` }}><div><strong>{score.percentage}%</strong><span>first-try score</span></div></div>
          <div className="summary-copy"><p className="eyebrow">Run complete</p><h1>{set.name}</h1><p>You finished all {score.total} puzzles. The score counts only solutions found before a wrong move or solution reveal.</p><div className="summary-actions"><button className="primary-button" type="button" onClick={() => void startRun(set)}><Play size={17} /> Start another Run</button><button className="secondary-button" type="button" onClick={() => { setHistoryRunId(run.id); setView("history"); }}><History size={16} /> Inspect results</button></div></div>
        </section>
        <div className="summary-metrics"><div><span>First-try solves</span><strong>{score.firstTrySolved}</strong></div><div><span>Completed after error</span><strong>{score.eventuallyCompleted}</strong></div><div><span>Skipped</span><strong>{score.notCompleted}</strong></div><div><span>Active solving time</span><strong>{formatActiveTime(run.activeTimeMs)}</strong></div></div>
        {renderStudyChoices(run, set)}
      </main>
    );
  }

  function renderHistory() {
    if (!data) return null;
    const selectedHistory = historyRunId ? data.runs.find((run) => run.id === historyRunId) : undefined;
    const selectedHistorySet = selectedHistory ? data.sets.find((record) => record.set.id === selectedHistory.setId)?.set : undefined;
    return (
      <main className="history-main">
        <div className="history-heading"><div><p className="eyebrow">Performance archive</p><h1>Run history</h1><p className="intro-copy">Every Run keeps its own score, including attempts that ended before completion.</p></div><button className="back-button" type="button" onClick={() => setView("library")}><ArrowLeft size={17} /> Library</button></div>
        <div className="history-grid">
          <section className="history-list">
            {data.runs.length === 0 ? <div className="empty-library"><History size={22} /><h3>No Runs yet</h3><p>Start a Puzzle Set to begin building history.</p></div> : data.runs.slice().sort((left, right) => right.startedAt.localeCompare(left.startedAt)).map((run) => {
              const set = data.sets.find((record) => record.set.id === run.setId)?.set;
              const score = scoreRun(run);
              return <button className={historyRunId === run.id ? "history-row selected" : "history-row"} type="button" key={run.id} onClick={() => setHistoryRunId(run.id)}><span className={`history-status ${run.status}`} /> <span className="history-row-copy"><strong>{set?.name ?? "Archived Puzzle Set"}</strong><small>{formatDate(run.startedAt)} / {run.status}</small></span><span className="history-row-score">{score.firstTrySolved}/{score.total}<small>{score.percentage}%</small></span></button>;
            })}
          </section>
          <section className="history-detail">
            {selectedHistory && selectedHistorySet ? (
              <>
                <div className="history-detail-heading"><div><p className="eyebrow">Run detail</p><h2>{selectedHistorySet.name}</h2></div><span className={`run-badge ${selectedHistory.status}`}>{selectedHistory.status}</span></div>
                <div className="detail-score"><strong>{scoreRun(selectedHistory).firstTrySolved}/{scoreRun(selectedHistory).total}</strong><span>first-try score / {scoreRun(selectedHistory).percentage}%</span></div>
                {renderStudyChoices(selectedHistory, selectedHistorySet)}
                <div className="history-run-meta"><div><span>Started</span><strong>{formatDate(selectedHistory.startedAt)}</strong></div><div><span>{selectedHistory.status === "active" ? "Status" : "Ended"}</span><strong>{selectedHistory.status === "active" ? "In progress" : formatDate(selectedHistory.endedAt)}</strong></div>{selectedHistory.status === "completed" && <div><span>Active solving time</span><strong>{formatActiveTime(selectedHistory.activeTimeMs)}</strong></div>}</div>
                <div className="result-list">{selectedHistory.results.map((result, index) => { const label = resultLabel(result); const puzzle = selectedHistorySet.puzzles[index]; return <div className="result-row" key={`${selectedHistory.id}-${result.puzzleId}`}><span className="result-index">{String(index + 1).padStart(2, "0")}</span><span className="result-puzzle"><strong>{puzzle?.id ?? result.puzzleId}</strong><small>{puzzle?.themes.slice(0, 2).map(formatTheme).join(" / ")}</small></span><span className={`result-label ${label.tone}`}>{label.tone === "good" ? <Check size={13} /> : label.tone === "warm" ? <CheckCircle2 size={13} /> : null}{label.label}</span><span className="result-retries">{result.retryCount} retries</span></div>; })}</div>
              </>
            ) : <div className="history-placeholder"><History size={26} /><h3>Select a Run</h3><p>Choose a record to inspect its Puzzle Results.</p></div>}
          </section>
        </div>
      </main>
    );
  }

  return (
    <div className="app-shell trainer-shell">
      <header className="topbar">
        <a className="brand-lockup" href="/" aria-label="Offline Chess"><svg viewBox="0 0 64 64" width="40" height="40" aria-hidden="true"><use href="/identity/symbols.svg#open-board" /></svg><span><span className="brand-name">Offline Chess</span><span className="brand-section">Woodpecker Trainer</span></span></a>
        <nav className="app-nav" aria-label="Primary navigation">
          <button className={view === "library" ? "nav-button active" : "nav-button"} type="button" onClick={() => setView("library")} disabled={isPersisting || Boolean(boardPlayback)}><Library size={15} /> Library</button>
          <button className={view === "history" ? "nav-button active" : "nav-button"} type="button" onClick={() => setView("history")} disabled={isPersisting || Boolean(boardPlayback)}><History size={15} /> History</button>
        </nav>
        <div className="topbar-actions"><a className="quiet-link" href={GENERATOR_URL}>Generator →</a><ThemeControl theme={theme.theme} onToggle={theme.toggleTheme} /></div>
      </header>
      {notice && <button className="global-notice" type="button" onClick={() => setNotice(null)}>{notice}<span aria-hidden="true">x</span></button>}
      {storageWarning && <div className="storage-warning" role="alert">{storageWarning}</div>}
      {!data ? <main className="loading-screen">{storageWarning ? <span>Saved activity is unavailable. No Run has been started.</span> : <><RefreshCw className="spin" size={22} /><span>Opening local Trainer storage...</span></>}</main> : view === "library" || view === "archive" ? renderLibrary() : view === "solve" ? renderSolve() : view === "summary" ? renderSummary() : renderHistory()}
      <footer className="app-footer"><span>Woodpecker / local-first chess practice</span><span>Pieces: Cburnett, CC BY-SA 3.0 / <a href="https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard_transparent" target="_blank" rel="noreferrer">source notice</a></span></footer>
    </div>
  );
}

export default App;
