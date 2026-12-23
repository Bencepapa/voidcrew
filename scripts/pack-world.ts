import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { stageRelease } from "./stageRelease";
import { isWorldId } from "../src/game/worlds";

// Packs one world of the game into a folder (and a zip) someone else can play:
//
//   npm run pack -- --world fantasy
//   npm run pack -- --world fantasy --offline --keep-all
//   npm run pack -- --world fantasy --offline --web-only --out dist-android
//
// It builds the game for that world (only its maps are in the build, the world
// picker is left out, the game is served from the root), puts the build in
// <out>/game/ and next to it the launchers: Start-Game.bat (Windows - a tiny
// PowerShell web server, nothing to install), start.sh (macOS / Linux, needs
// python3) and a README. Writes dist-<world>/<Title>/ and dist-<world>/<Title>.zip.
// With --web-only it writes only the build, into <out>/game/ (replacing it): the Android app's content.

const { values: args } = parseArgs({
  options: {
    world: { type: "string", default: "fantasy" },
    out: { type: "string" },
    title: { type: "string" },
    zip: { type: "boolean", default: true },
    offline: { type: "boolean", default: false },
    "keep-all": { type: "boolean", default: false },
    "web-only": { type: "boolean", default: false },
  },
});

const WORLD_TITLES: Record<string, string> = { fantasy: "VoidFantasy", scifi: "VoidCrew" };
const world = args.world!;
if (!isWorldId(world)) {
  console.error(`Unknown world "${world}" (fantasy or scifi)`);
  process.exit(1);
}
const title = args.title ?? WORLD_TITLES[world];
if (!title.trim() || /[\\/:*?"<>|]/.test(title) || /[. ]$/.test(title)) throw new Error("Invalid package title.");
const root = path.resolve(import.meta.dirname, "..");
const outRoot = path.resolve(root, args.out ?? `dist-${world}`);
const webOnly = args["web-only"]!;
const pkgDir = webOnly ? outRoot : path.join(outRoot, title);
const gameDir = path.join(pkgDir, "game");
const zip = path.join(outRoot, `${title}.zip`);
if (!webOnly && (fs.existsSync(pkgDir) || fs.existsSync(zip))) {
  throw new Error("Package already exists. Choose a fresh --out directory.");
}

const stageRoot = path.join(root, "dist-release-staging");
fs.mkdirSync(stageRoot, { recursive: true });
const stage = fs.mkdtempSync(path.join(stageRoot, ".release-stage-"));
const run = (entry: string, argv: string[], env = process.env) =>
  execFileSync(process.execPath, [path.join(root, entry), ...argv], { cwd: root, stdio: "inherit", env });
let release: Awaited<ReturnType<typeof stageRelease>>;
try {
  for (const folder of ["src", "public"]) fs.cpSync(path.join(root, folder), path.join(stage, folder), { recursive: true });
  const htmlFile = path.join(stage, "index.html");
  let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  if (world === "fantasy") {
    html = html.replace('<html lang="en">', '<html lang="en" class="theme-fantasy">')
      .replaceAll("Void Crew", "Void Fantasy")
      .replaceAll("A first-person, grid-based crew dungeon crawler set aboard a derelict spaceship.",
        "A first-person, grid-based fantasy dungeon crawler.");
  }
  fs.writeFileSync(htmlFile, html);
  if (!args.offline) {
    console.log(`Refreshing published ${world} content from Supabase...`);
    run("node_modules/tsx/dist/cli.mjs", ["scripts/pull-shared.ts", stage, "--release", `--world=${world}`]);
  }
  release = await stageRelease(stage, world, args["keep-all"] ?? false);
  console.log(`Building ${world}...`);
  if (webOnly) fs.rmSync(gameDir, { recursive: true, force: true });
  fs.mkdirSync(gameDir, { recursive: true });
  run("node_modules/vite/bin/vite.js", ["build", stage, "--config", path.join(root, "vite.config.ts"), "--configLoader", "runner", "--outDir", gameDir], {
    ...process.env, NODE_ENV: "production", VITE_WORLD: world, VITE_ADDONS: "",
    VOID_BASE: "/", VITE_SUPABASE_URL: "", VITE_SUPABASE_PUBLISHABLE_KEY: "",
  });
  fs.writeFileSync(path.join(pkgDir, "release-content.json"), JSON.stringify({
    ...release, sharedRefreshed: !args.offline,
  }, null, 2) + "\n");
} finally {
  if (path.dirname(stage) === stageRoot && path.basename(stage).startsWith(".release-stage-")) {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

// A packaged world has no shared store and no service worker: public/sw.js (the shared-file cache, see
// src/editor/swPolicy.ts) is copied from public/ into every build, so take it out and check it is gone.
// (Its registration is a no-op without a configured store anyway.)
fs.rmSync(path.join(gameDir, "sw.js"), { force: true });
if (fs.existsSync(path.join(gameDir, "sw.js"))) {
  console.error("The packaged game must not contain sw.js");
  process.exit(1);
}

if (webOnly) {
  console.log(`Web build: ${path.relative(root, gameDir)}`);
  process.exit(0);
}

// Separate browser origins keep each world's saves and local settings together.
const port = world === "fantasy" ? 8766 : 8765;
for (const file of ["server.ps1", "Start-Game.bat", "start.sh"]) {
  const from = path.join(root, "packaging", file);
  const to = path.join(pkgDir, file);
  const launcher = fs.readFileSync(from, "utf8").replaceAll("8765", String(port))
    .replace("Void Fantasy is running", world === "fantasy" ? "Void Fantasy is running" : "Void Crew is running");
  fs.writeFileSync(to, launcher, { mode: fs.statSync(from).mode });
}
const readme = `${title}
${"=".repeat(title.length)}

Windows:      double-click Start-Game.bat (it starts a small local server and opens the
              browser; keep its window open while you play).
macOS/Linux:  run ./start.sh (needs python3), then open http://localhost:${port}/

The game runs in your browser (WebGL) from this folder. The release uses its
bundled copy of the shared content. See release-content.json for map revisions and the asset inventory.
Controls: W/S move, A/D strafe, Q/E turn, mouse to look and aim.
Tab opens the map editor, which can export maps with the Download button.

Needs a recent Chrome, Edge or Firefox with WebGL.
`;
fs.writeFileSync(path.join(pkgDir, "README.txt"), readme);

if (args.zip) {
  if (process.platform === "win32") {
    execFileSync("powershell.exe", ["-NoProfile", "-Command", "Compress-Archive -LiteralPath $env:VOID_PACKAGE_DIR -DestinationPath $env:VOID_PACKAGE_ZIP -ErrorAction Stop"], {
      env: { ...process.env, VOID_PACKAGE_DIR: pkgDir, VOID_PACKAGE_ZIP: zip }, stdio: "inherit",
    });
  } else {
    execFileSync("zip", ["-qr", zip, title], { cwd: outRoot, stdio: "inherit" });
  }
  console.log(`Zip: ${path.relative(root, zip)} (${(fs.statSync(zip).size / 1048576).toFixed(1)} MiB)`);
}
console.log(`Package: ${path.relative(root, pkgDir)}`);
const totals = Object.entries(release.assets).filter(([kind]) => kind !== "map").reduce((sum, [, row]) => ({
  kept: sum.kept + row.included.count,
  dropped: sum.dropped + row.dropped.count,
  saved: sum.saved + row.dropped.bytes,
}), { kept: 0, dropped: 0, saved: 0 });
console.log(`Content: ${release.includedMaps.length} maps, ${totals.kept} asset entries kept, ${totals.dropped} dropped (${(totals.saved / 1048576).toFixed(1)} MiB before compression).`);
