import { puzzleIndexManifestSchema } from "@offline-woodpecker/domain";
import type { PuzzleIndexManifest } from "@offline-woodpecker/domain";

const BASE_URL = (import.meta.env?.BASE_URL ?? "/woodpecker-generator/").replace(/\/?$/, "/");

export async function loadPuzzleIndex(
  fetcher: typeof fetch = fetch,
  baseUrl: string = BASE_URL,
): Promise<{ manifest: PuzzleIndexManifest; index: string }> {
  return discoverPuzzleIndex(fetcher, baseUrl, true);
}

/** Entry/discovery reads small local metadata only. HEAD never warms a body. */
export async function discoverPuzzleIndex(
  fetcher: typeof fetch = fetch,
  baseUrl: string = BASE_URL,
  probeIndex = false,
): Promise<{ manifest: PuzzleIndexManifest; index: string }> {
  const prefix = baseUrl.replace(/\/?$/, "/");
  const candidates = [
    { manifest: `${prefix}puzzle-index.generated-manifest.json`, index: `${prefix}puzzle-index.generated.jsonl.gz` },
    { manifest: `${prefix}puzzle-index-manifest.json`, index: `${prefix}puzzle-index.jsonl` },
  ];
  // The assembled Suite never uses an uncoordinated network fallback to bypass
  // collection consent (including first entry or disabled service workers).
  const suite = typeof document !== "undefined" && Boolean(document.querySelector("script[data-suite-entry]"));
  if (suite && !navigator.serviceWorker?.controller) candidates.shift();
  for (const candidate of candidates) {
    const response = await fetcher(candidate.manifest);
    if (!response.ok) continue;
    const release = response.headers.get("X-Suite-Collection-Release");
    const index = release ? `${candidate.index}?release=${encodeURIComponent(release)}` : candidate.index;
    if (!probeIndex) return { manifest: puzzleIndexManifestSchema.parse(await response.json()), index };
    const indexResponse = await fetcher(index, { method: "HEAD" });
    if (indexResponse.ok) return { manifest: puzzleIndexManifestSchema.parse(await response.json()), index };
    if (candidate.manifest.includes("generated")) throw new Error("The full collection is unavailable. Open Offline readiness to explicitly download or repair it. Sample generation remains available.");
  }
  throw new Error("Puzzle index manifest could not be loaded");
}
