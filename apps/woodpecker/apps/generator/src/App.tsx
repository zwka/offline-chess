import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  CircleHelp,
  Download,
  Filter,
  Moon,
  Play,
  RefreshCw,
  Sparkles,
  Sun,
  Target,
} from "lucide-react";
import {
  createPuzzleSet,
  DARK_THEME_COLOR,
  enqueuePuzzleSetHandoff,
  LIGHT_THEME_COLOR,
  parsePuzzleJsonl,
  persistSuiteTheme,
  readSuiteTheme,
  selectPuzzlesFromStream,
  type PuzzleIndexManifest,
  type PuzzleSet,
  type PuzzleSetSelection,
  type ThemeChoice,
} from "@offline-woodpecker/domain";
import { discoverPuzzleIndex, loadPuzzleIndex } from "./load-puzzle-index";
import { useSavedGeneratorActivity } from "./saved-activity";

const FALLBACK_THEMES = ["advantage", "crushing", "endgame", "fork", "mate", "middlegame", "short"];
const TRAINER_URL = import.meta.env.VITE_TRAINER_URL ?? "/woodpecker-trainer/";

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

function downloadPuzzleSet(set: PuzzleSet) {
  const body = JSON.stringify(set, null, 2);
  const blob = new Blob([body], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${set.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "puzzle-set"}.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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

function App() {
  const theme = useTheme();
  const [manifest, setManifest] = useState<PuzzleIndexManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const savedActivity = useSavedGeneratorActivity();
  const { activity, setActivity } = savedActivity;
  const { setName, ratingMin, ratingMax, count, themeMatch, selectedThemes, seed, generatedSet } = activity;
  const setSetName = (setName: string) => setActivity(a => ({ ...a, setName }));
  const setRatingMin = (ratingMin: number) => setActivity(a => ({ ...a, ratingMin }));
  const setRatingMax = (ratingMax: number) => setActivity(a => ({ ...a, ratingMax }));
  const setCount = (count: number) => setActivity(a => ({ ...a, count }));
  const setThemeMatch = (themeMatch: "all" | "any") => setActivity(a => ({ ...a, themeMatch }));
  const setSeed = (seed: string) => setActivity(a => ({ ...a, seed }));
  const setGeneratedSet = (generatedSet: PuzzleSet | null) => setActivity(a => ({ ...a, generatedSet }));
  const [isGenerating, setIsGenerating] = useState(false);
  useEffect(() => {
    const checkpoint = (event: Event) => {
      (event as CustomEvent<{ waitUntil: (promise: Promise<boolean>) => void }>).detail.waitUntil(Promise.resolve(!isGenerating));
    };
    window.addEventListener("offline-chess:checkpoint", checkpoint);
    return () => window.removeEventListener("offline-chess:checkpoint", checkpoint);
  }, [isGenerating]);
  const outputHeading = useRef<HTMLHeadingElement>(null);
  const noticeElement = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState({ scanned: 0, matches: 0 });
  const [notice, setNotice] = useState<{ kind: "info" | "error" | "success"; text: string }>({
    kind: "info",
    text: "The sample index is ready. A release build can replace it with the full local index.",
  });

  useEffect(() => {
    if (generatedSet || isGenerating) {
      outputHeading.current?.focus({ preventScroll: true });
      outputHeading.current?.closest("section")?.scrollIntoView({ block: "start" });
    }
  }, [generatedSet, isGenerating]);

  useEffect(() => {
    if (notice.kind === "error") {
      noticeElement.current?.focus({ preventScroll: true });
      noticeElement.current?.scrollIntoView({ block: "center" });
    }
  }, [notice]);

  useEffect(() => {
    let cancelled = false;
    discoverPuzzleIndex()
      .then(({ manifest: nextManifest }) => {
        if (cancelled) return;
        setManifest(nextManifest);
        setManifestError(null);
      })
      .catch((error: unknown) => {
        if (!cancelled) setManifestError(error instanceof Error ? error.message : "The local puzzle index is unavailable.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableThemes = useMemo(() => manifest?.themes ?? FALLBACK_THEMES, [manifest]);
  const ratingLabel = `${ratingMin.toLocaleString()} - ${ratingMax.toLocaleString()}`;
  const scanPercent = manifest
    ? Math.min(100, Math.floor((progress.scanned / Math.max(1, manifest.recordCount)) * 100))
    : 0;

  function toggleTheme(themeName: string) {
    setActivity(a => ({ ...a, selectedThemes: a.selectedThemes.includes(themeName)
      ? a.selectedThemes.filter((theme) => theme !== themeName)
      : [...a.selectedThemes, themeName] }));
  }

  function randomizeSeed() {
    setSeed(globalThis.crypto.randomUUID().slice(0, 12));
  }

  function resolveNamedGeneratedSet(): PuzzleSet | null {
    if (!generatedSet) return null;
    const trimmedName = setName.trim();
    if (trimmedName.length === 0) {
      setNotice({ kind: "error", text: "Give the Puzzle Set a name before solving or exporting." });
      return null;
    }
    if (trimmedName === generatedSet.name) {
      return generatedSet;
    }
    const updatedSet = { ...generatedSet, name: trimmedName };
    setGeneratedSet(updatedSet);
    return updatedSet;
  }

  function handleExportJson() {
    const namedSet = resolveNamedGeneratedSet();
    if (!namedSet) return;
    downloadPuzzleSet(namedSet);
  }

  async function handleDoPuzzles() {
    const namedSet = resolveNamedGeneratedSet();
    if (!namedSet) return;
    if (!savedActivity.persist({ ...activity, generatedSet: namedSet }, true) &&
      !window.confirm("Generator activity could not be saved. Continue to Trainer anyway? You can export the Puzzle Set before leaving instead.")) return;
    try {
      await enqueuePuzzleSetHandoff(namedSet);
      window.location.assign(TRAINER_URL);
    } catch {
      setNotice({ kind: "error", text: "Could not hand off the Puzzle Set to Trainer." });
    }
  }

  async function generate() {
    if (!manifest) {
      setNotice({ kind: "error", text: "The local puzzle index has not loaded yet." });
      return;
    }
    if (![ratingMin, ratingMax].every(n => Number.isSafeInteger(n) && n >= 0)) {
      setNotice({ kind: "error", text: "Choose a non-negative whole number for each rating." });
      return;
    }
    if (ratingMin > ratingMax) {
      setNotice({ kind: "error", text: "The minimum rating must be at or below the maximum rating." });
      return;
    }
    if (count < 1) {
      setNotice({ kind: "error", text: "Choose at least one puzzle." });
      return;
    }
    if (!Number.isSafeInteger(count) || count > 1000) {
      setNotice({ kind: "error", text: "Choose a whole number of puzzles from 1 to 1000." });
      return;
    }
    if (setName.trim().length === 0) {
      setNotice({ kind: "error", text: "Give the Puzzle Set a name before generating." });
      return;
    }

    const selection: PuzzleSetSelection = {
      ratingMin,
      ratingMax,
      themes: selectedThemes,
      themeMatch,
      count,
      seed: seed.trim() || "woodpecker",
    };

    setIsGenerating(true);
    setGeneratedSet(null);
    setProgress({ scanned: 0, matches: 0 });
    setNotice({ kind: "info", text: "Scanning the local puzzle index..." });

    try {
      // Only this deliberate generation action may probe/warm the optional full index.
      const { manifest: selectedManifest, index: indexPath } = await loadPuzzleIndex();
      const response = await fetch(indexPath);
      if (!response.ok) throw new Error("The local puzzle index could not be opened");
      const result = await selectPuzzlesFromStream(parsePuzzleJsonl(response, new URL(indexPath, location.href).pathname.endsWith(".gz")), selection, setProgress);
      if (result.kind === "insufficient") {
        setNotice({
          kind: "error",
          text: `Only ${result.matches} puzzles match these filters; ${result.requested} are required.`,
        });
        return;
      }

      const nextSet = await createPuzzleSet({
        name: setName,
        source: selectedManifest.source,
        selection,
        puzzles: result.puzzles,
      });
      setActivity(a => ({ ...a, generatedSet: nextSet, matches: result.matches }));
      setNotice({ kind: "success", text: `${nextSet.puzzles.length} puzzles selected from ${result.matches} matches.` });
    } catch {
      setNotice({ kind: "error", text: "The local index contains an invalid record or could not be read." });
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="app-shell generator-shell">
      <header className="topbar" onClick={(event) => {
        if (event.defaultPrevented || (event.target as Element).closest("[data-suite-navigation]")) return;
        if (!(event.target as Element).closest("a")) return;
        if (!savedActivity.persist(activity, true) && !window.confirm("Generator activity could not be saved. Leave anyway and lose unsaved changes?")) event.preventDefault();
      }}>
        <a className="brand-lockup" href="/" aria-label="Offline Chess">
          <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><use href="/identity/symbols.svg#open-board" /></svg>
          <span className="brand-name">Offline Chess</span>
        </a>
        <div className="topbar-actions">
          <a className="quiet-link" href={TRAINER_URL}>Trainer →</a>
          <ThemeControl theme={theme.theme} onToggle={theme.toggleTheme} />
        </div>
      </header>

      <main className="generator-main">
        <section className="page-intro">
          <div>
            <p className="eyebrow tool-title"><svg viewBox="0 0 48 48" width="28" height="28" aria-hidden="true"><use href="/identity/symbols.svg#woodpecker-generator" /></svg> Woodpecker Generator</p>
            <h1>Shape the work before you sit down to solve.</h1>
            <p className="intro-copy">Select a narrow training slice from the local Lichess index, keep its order reproducible, and carry the finished set into Trainer.</p>
          </div>
          <div className="source-badge">
            <span className="status-dot" />
            <span>{manifest ? `${manifest.recordCount.toLocaleString()} local records` : "Loading local index"}</span>
          </div>
        </section>

        {savedActivity.message && <div className={`notice ${savedActivity.failed ? "error" : "info"}`} aria-live="polite">
          <span>{savedActivity.message}</span>
          {savedActivity.failed && savedActivity.entry === "active" && <button className="secondary-button compact" type="button" onClick={() => savedActivity.persist(activity, true)}>Retry save</button>}
        </div>}
        {savedActivity.entry === "checking" ? <p>Checking saved Generator activity…</p> : savedActivity.entry === "choice" ? (
          <section className="panel" aria-labelledby="resume-generator">
            <h2 id="resume-generator">Resume Generator activity?</h2>
            <p>{savedActivity.savedSummary}</p>
            <p>Your saved filters and any completed generated output are ready to Resume. Start fresh replaces only this Generator activity, not imported Trainer content or completed history.</p>
            <div className="workspace-actions">
              <button className="primary-button" type="button" onClick={savedActivity.resume}>Resume</button>
              <button className="secondary-button" type="button" onClick={savedActivity.startFresh}>Start fresh</button>
            </div>
          </section>
        ) : <div className="generator-grid">
          <section className="panel filter-panel" id="filters">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">01 / Selection</p>
                <h2>Build your set</h2>
              </div>
              <Filter size={20} className="heading-icon" />
            </div>

            <label className="field-label" htmlFor="set-name">Set name</label>
            <input id="set-name" className="text-input" value={setName} onChange={(event) => setSetName(event.target.value)} />

            <div className="field-group">
              <div className="field-label-row">
                <span className="field-label">Puzzle rating</span>
                <span className="field-value">{ratingLabel}</span>
              </div>
              <div className="range-grid">
                <label>
                  <span className="mini-label">Minimum</span>
                  <input className="number-input" type="number" min={manifest?.ratingMin ?? 0} max={manifest?.ratingMax ?? 4000} value={ratingMin} onChange={(event) => setRatingMin(Number(event.target.value))} />
                </label>
                <label>
                  <span className="mini-label">Maximum</span>
                  <input className="number-input" type="number" min={manifest?.ratingMin ?? 0} max={manifest?.ratingMax ?? 4000} value={ratingMax} onChange={(event) => setRatingMax(Number(event.target.value))} />
                </label>
              </div>
            </div>

            <div className="form-row">
              <label className="field-grow" htmlFor="puzzle-count">
                <span className="field-label">Puzzles</span>
                <input id="puzzle-count" className="number-input wide" type="number" min="1" max="1000" value={count} onChange={(event) => setCount(Number(event.target.value))} />
              </label>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span className="field-label">Tactic themes</span>
                <span className="field-value">{selectedThemes.length === 0 ? "Any" : `${selectedThemes.length} selected`}</span>
              </div>
              <div className="theme-grid">
                {availableThemes.map((themeName) => (
                  <label className={selectedThemes.includes(themeName) ? "theme-chip selected" : "theme-chip"} key={themeName}>
                    <input type="checkbox" checked={selectedThemes.includes(themeName)} onChange={() => toggleTheme(themeName)} />
                    <span>{formatTheme(themeName)}</span>
                    {selectedThemes.includes(themeName) && <Check size={13} />}
                  </label>
                ))}
              </div>
            </div>

            <details className="advanced-options">
              <summary>Advanced options</summary>
              <p className="advanced-help">Keep the same seed and filters to reproduce the puzzle order.</p>
              <div className="segmented-control" role="group" aria-label="Theme matching">
                <button className={themeMatch === "all" ? "segment active" : "segment"} aria-pressed={themeMatch === "all"} type="button" onClick={() => setThemeMatch("all")}>All selected</button>
                <button className={themeMatch === "any" ? "segment active" : "segment"} aria-pressed={themeMatch === "any"} type="button" onClick={() => setThemeMatch("any")}>Any selected</button>
              </div>
              <label className="field-grow" htmlFor="random-seed">
                <span className="field-label">Random seed</span>
                <div className="input-with-action">
                  <input id="random-seed" className="text-input" value={seed} onChange={(event) => setSeed(event.target.value)} />
                  <button className="icon-button input-action" type="button" onClick={randomizeSeed} title="Create a new seed" aria-label="Create a new seed"><RefreshCw size={16} /></button>
                </div>
              </label>
            </details>

            <button className="primary-button generate-button" type="button" onClick={generate} disabled={isGenerating || !manifest}>
              {isGenerating ? <RefreshCw size={18} className="spin" /> : <Sparkles size={18} />}
              {isGenerating ? "Generating..." : "Generate puzzle set"}
              {!isGenerating && <ChevronRight size={17} />}
            </button>

            {manifestError && <p className="inline-error">{manifestError}</p>}
            <div className={`notice ${notice.kind}`} role="status" tabIndex={-1} ref={noticeElement}>
              <span className="notice-mark">{notice.kind === "success" ? <Check size={15} /> : notice.kind === "error" ? "!" : <CircleHelp size={15} />}</span>
              <span>{notice.text}</span>
            </div>
          </section>

          <section className="workspace-panel" aria-label="Generated output" aria-busy={isGenerating}>
            <div className="workspace-heading">
              <div>
                <p className="eyebrow">{generatedSet ? "Puzzle Set ready" : "02 / Output"}</p>
                <h2 ref={outputHeading} tabIndex={-1}>{generatedSet ? (setName.trim() || generatedSet.name) : isGenerating ? "Selecting your puzzles" : "Your set will appear here"}</h2>
              </div>
              {generatedSet && (
                <div className="workspace-actions">
                  <button className="primary-button compact" type="button" onClick={() => void handleDoPuzzles()}>
                    <Play size={16} /> Do Puzzles
                  </button>
                  <button className="secondary-button compact" type="button" onClick={handleExportJson}>
                    <Download size={16} /> Export JSON
                  </button>
                </div>
              )}
            </div>

            <a className="back-to-filters" href="#filters">Back to filters</a>

            {!generatedSet ? (
              <div className="empty-workspace">
                <div className="empty-orbit"><Target size={26} /></div>
                <h3>Make the first selection</h3>
                <p>Generate a Puzzle Set, then choose Do Puzzles or export JSON. Filters and completed output are saved on this device when storage is available. Export JSON to keep a separate copy.</p>
                {isGenerating && (
                  <div className="scan-progress-status">
                    <div className="scan-progress-label" aria-live="polite">
                      <span>Scanning local puzzle records</span>
                      <strong>{scanPercent}%</strong>
                    </div>
                    <div
                      className="scan-progress"
                      role="progressbar"
                      aria-label="Scanning local puzzle records"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={scanPercent}
                    >
                      <span style={{ width: `${scanPercent}%` }} />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="set-preview">
                <div className="metric-strip">
                  <div><span className="metric-label">Puzzles</span><strong>{generatedSet.puzzles.length}</strong></div>
                  <div><span className="metric-label">Matches</span><strong>{activity.matches.toLocaleString()}</strong></div>
                  <div><span className="metric-label">Rating</span><strong>{generatedSet.selection.ratingMin}-{generatedSet.selection.ratingMax}</strong></div>
                  <div><span className="metric-label">Order seed</span><strong className="seed-value">{generatedSet.selection.seed}</strong></div>
                </div>
                <div className="preview-heading"><span>Puzzle order</span><span>{generatedSet.source.name} / {generatedSet.source.snapshot}</span></div>
                <div className="puzzle-list">
                  {generatedSet.puzzles.slice(0, 8).map((puzzle, index) => (
                    <div className="puzzle-row" key={puzzle.id}>
                      <span className="puzzle-number">{String(index + 1).padStart(2, "0")}</span>
                      <span className="puzzle-id">{puzzle.id}</span>
                      <span className="puzzle-themes">{puzzle.themes.slice(0, 3).map(formatTheme).join(" / ")}</span>
                      <span className="puzzle-rating">{puzzle.rating}</span>
                    </div>
                  ))}
                </div>
                {generatedSet.puzzles.length > 8 && <p className="list-footer">+ {generatedSet.puzzles.length - 8} more puzzles in the exported set</p>}
                <div className="source-note"><span className="status-dot" /> Self-contained export. No network is needed by Trainer.</div>
              </div>
            )}
          </section>
        </div>}
      </main>

      <footer className="app-footer"><span>Woodpecker / local-first chess practice</span><span>Source data: <a href="https://database.lichess.org/" target="_blank" rel="noreferrer">Lichess open database</a></span></footer>
    </div>
  );
}

export default App;
