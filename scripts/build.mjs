import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { cp, link, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const rootDir = fileURLToPath(new URL("../", import.meta.url));
const distDir = join(rootDir, "dist");
const publicDir = join(rootDir, "public");
const landingDir = join(rootDir, "landing");
const blindChessDir = join(rootDir, "apps", "blind-chess");
const blindChessDistDir = join(blindChessDir, "dist");
const suiteBlindChessDistDir = join(distDir, "blind-chess");
const pgnReaderDir = join(rootDir, "apps", "pgn-reader");
const pgnReaderMobileDir = join(pgnReaderDir, "mobile");
const pgnReaderOutDir = join(distDir, "pgn-reader");
const woodpeckerDir = join(rootDir, "apps", "woodpecker");
const generatorDistDir = join(woodpeckerDir, "apps", "generator", "dist");
const trainerDistDir = join(woodpeckerDir, "apps", "trainer", "dist");
const suiteGeneratorDistDir = join(distDir, "woodpecker-generator");
const suiteTrainerDistDir = join(distDir, "woodpecker-trainer");

await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });

await cp(publicDir, distDir, { recursive: true });
await cp(landingDir, distDir, { recursive: true });

if (!existsSync(join(blindChessDir, "node_modules"))) {
  execFileSync("npm", ["--prefix", blindChessDir, "ci", "--prefer-offline"], {
    cwd: rootDir,
    stdio: "inherit",
  });
}

execFileSync("npm", ["--prefix", blindChessDir, "run", "build"], {
  cwd: rootDir,
  stdio: "inherit",
});

await mkdir(suiteBlindChessDistDir, { recursive: true });
await cp(blindChessDistDir, suiteBlindChessDistDir, { recursive: true });

if (!existsSync(join(pgnReaderDir, "node_modules"))) {
  execFileSync("npm", ["--prefix", pgnReaderDir, "ci", "--prefer-offline", "--ignore-scripts"], {
    cwd: rootDir,
    stdio: "inherit",
  });
}

execFileSync("npm", ["--prefix", pgnReaderDir, "run", "build:mobile"], {
  cwd: rootDir,
  stdio: "inherit",
});

await mkdir(pgnReaderOutDir, { recursive: true });
for (const entry of ["index.html", "mobile.css", "icons", "pieces", "dist"]) {
  await cp(join(pgnReaderMobileDir, entry), join(pgnReaderOutDir, entry), {
    recursive: true,
  });
}

if (!existsSync(join(woodpeckerDir, "node_modules"))) {
  execFileSync("npm", ["--prefix", woodpeckerDir, "ci", "--prefer-offline"], {
    cwd: rootDir,
    stdio: "inherit",
  });
}

execFileSync("npm", ["--prefix", woodpeckerDir, "run", "build"], {
  cwd: rootDir,
  stdio: "inherit",
});

await mkdir(suiteGeneratorDistDir, { recursive: true });
await cp(generatorDistDir, suiteGeneratorDistDir, { recursive: true });
if (process.env.OFFLINE_CHESS_TEST_FIXTURES === "1") {
  // A test server must never expose the checkout's production collection, even
  // to tests which deliberately disable service workers.
  await writeFile(join(suiteGeneratorDistDir, "puzzle-index.generated.jsonl.gz"),
    gzipSync(await readFile(join(suiteGeneratorDistDir, "puzzle-index.jsonl"))));
  await cp(join(suiteGeneratorDistDir, "puzzle-index-manifest.json"),
    join(suiteGeneratorDistDir, "puzzle-index.generated-manifest.json"));
}
await mkdir(suiteTrainerDistDir, { recursive: true });
await cp(trainerDistDir, suiteTrainerDistDir, { recursive: true });

const { build: bundle } = await import("../apps/woodpecker/node_modules/esbuild/lib/main.js");
await bundle({
  entryPoints: [join(rootDir, "scripts/personal-validation.ts")],
  outfile: join(distDir, "suite-validation.js"), bundle: true, format: "esm",
  platform: "browser", target: "es2022",
  alias: { "@offline-woodpecker/domain": join(woodpeckerDir, "packages/domain/src/index.ts") },
});

// Gate each application entry before its first read or edit. This changes only
// the assembled Suite, not the independent Source App builds.
for (const surface of [distDir, suiteBlindChessDistDir, pgnReaderOutDir, suiteGeneratorDistDir, suiteTrainerDistDir]) {
  const htmlPath = join(surface, "index.html");
  const html = await readFile(htmlPath, "utf8");
  await writeFile(htmlPath, html.replace(/<script([^>]*type="module"[^>]*)src="([^"]+)"([^>]*)><\/script>/g,
    (_, before, src, after) => {
      const entry = new URL(src, `https://suite.invalid/${relative(distDir, surface).replace(/\\/g, "/")}/`).pathname.replace(/^\/\//, "/");
      return `<script>window.__suitePendingFiles=[];document.addEventListener("change",function(event){if(!window.__suiteReady&&event.target instanceof HTMLInputElement&&event.target.type==="file"){event.stopImmediatePropagation();window.__suitePendingFiles.push(event.target);}},true);</script><script${before}src="/suite-start.js" data-suite-entry="${entry}"${after}></script>`;
    }));
}

for (const toolOutDir of [suiteGeneratorDistDir, suiteTrainerDistDir]) {
  await rm(join(toolOutDir, "manifest.webmanifest"), { force: true });
  await rm(join(toolOutDir, "sw.js"), { force: true });
}

// Shared status is assembled, not maintained in five independent Tool layouts.
for (const surface of [distDir, suiteBlindChessDistDir, pgnReaderOutDir, suiteGeneratorDistDir, suiteTrainerDistDir]) {
  const htmlPath = join(surface, "index.html");
  const html = await readFile(htmlPath, "utf8");
  await writeFile(htmlPath, html.replace("</head>", '<link rel="stylesheet" href="/offline-status.css"><script type="module" src="/offline-status.js"></script></head>'));
}

// Navigation is Suite-only: Source App previews and the Landing Page stay independent.
for (const surface of [suiteBlindChessDistDir, pgnReaderOutDir, suiteGeneratorDistDir, suiteTrainerDistDir]) {
  const htmlPath = join(surface, "index.html");
  const html = await readFile(htmlPath, "utf8");
  await writeFile(htmlPath, html.replace("</head>", '<link rel="stylesheet" href="/tool-switcher.css"><script type="module" src="/tool-switcher.js"></script></head>'));
}

const EXCLUDED_PRECACHE_PATHS = new Set([
  "/sw.js",
  "/collection-release.json",
  "/woodpecker-generator/puzzle-index.generated.jsonl.gz",
  "/woodpecker-generator/puzzle-index.generated-manifest.json",
]);

async function collectDistFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectDistFiles(fullPath)));
    } else if (entry.isFile()) {
      const urlPath = "/" + relative(distDir, fullPath).replace(/\\/g, "/");
      if (!EXCLUDED_PRECACHE_PATHS.has(urlPath) && !urlPath.startsWith("/collection-payloads/")) {
        files.push(urlPath);
      }
    }
  }
  return files.sort();
}

const distFiles = await collectDistFiles(distDir);
const hash = createHash("sha256");
// Collection identity is independent of Suite identity and never precached.
const fullIndexPath = join(suiteGeneratorDistDir, "puzzle-index.generated.jsonl.gz");
const fullManifestPath = join(suiteGeneratorDistDir, "puzzle-index.generated-manifest.json");
let fullIndex = null;
if (existsSync(fullIndexPath) && existsSync(fullManifestPath)) {
  const manifest = JSON.parse(await readFile(fullManifestPath, "utf8"));
  const digest = createHash("sha256");
  const chunks = [];
  for await (const chunk of createReadStream(fullIndexPath, { highWaterMark: 1024 * 1024 })) {
    digest.update(chunk);
    chunks.push({ bytes: chunk.length, digest: createHash("sha256").update(chunk).digest("hex") });
  }
  fullIndex = { manifest, bytes: (await stat(fullIndexPath)).size, digest: digest.digest("hex"), chunks };
}
const resources = {};
for (const urlPath of distFiles) {
  const bytes = await readFile(join(distDir, urlPath.slice(1)));
  hash.update(urlPath);
  hash.update(bytes);
  resources[urlPath] = { bytes: bytes.length, digest: createHash("sha256").update(bytes).digest("hex") };
}
hash.update(await readFile(join(rootDir, "scripts/suite-worker.js")));
hash.update(await readFile(join(rootDir, "scripts/collection-worker.js")));
const buildHash = hash.digest("hex").slice(0, 12);

const directoryRoutes = [
  "/",
  "/blind-chess/",
  "/pgn-reader/",
  "/woodpecker-generator/",
  "/woodpecker-trainer/",
];
const precacheUrls = [...new Set([...directoryRoutes, ...distFiles])];
for (const path of directoryRoutes) resources[path] = resources[`${path}index.html`];

const release = fullIndex ? {
  kind: "suite-collection-release", schemaVersion: 1, collectionId: "lichess",
  release: fullIndex.digest, format: 1, bytes: fullIndex.bytes, digest: fullIndex.digest,
  chunks: fullIndex.chunks,
  url: `/collection-payloads/${fullIndex.digest}.jsonl.gz`,
  manifest: fullIndex.manifest,
} : null;
if (release) {
  await mkdir(join(distDir, "collection-payloads"), { recursive: true });
  // The deployment publishes an immutable content-addressed payload. A local
  // hard link avoids a second large build-time copy; it is an ordinary static
  // file when uploaded. Neither alias participates in required precaching.
  await link(fullIndexPath, join(distDir, release.url.slice(1)));
}
await writeFile(join(distDir, "collection-release.json"), JSON.stringify(release));
const swSource = `const CACHE = "offline-chess-suite-v1-${buildHash}";
const RESOURCES = ${JSON.stringify(resources)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};
const BUILT_COLLECTION = ${JSON.stringify(release)};
` + await readFile(join(rootDir, "scripts/suite-worker.js"), "utf8")
  + await readFile(join(rootDir, "scripts/collection-worker.js"), "utf8");
await writeFile(join(distDir, "sw.js"), swSource, "utf8");
