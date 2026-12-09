import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { renormal } from "./scripts/normalMap";
import { deleteDevMap } from "./scripts/deleteDevMap";

// Files in public/ aren't part of Vite's module graph, so saving a texture
// normally does nothing until a manual reload. This notifies the running game
// instead (see TEXTURE_CHANGED_EVENT in GameViewport.tsx), which rebuilds the
// walls in place without losing the player's position. A depth.png or
// diffuse.png painted over by hand (its normal.png left older) gets its
// normal map made anew first, and the diffuse's holes copied into the depth
// (see scripts/normalMap.ts renormal).
function textureHotReload(): Plugin {
  return {
    name: "voidcrew-texture-hot-reload",
    apply: "serve",
    configureServer(server) {
      const texturesDir = path.resolve(server.config.publicDir, "textures");
      const timers = new Map<string, ReturnType<typeof setTimeout>>();

      const onFile = (file: string) => {
        const resolved = path.resolve(file);
        if (!resolved.startsWith(texturesDir + path.sep)) return;
        // image editors often write a file in several steps (truncate, write,
        // rename) - coalesce those into one reload
        clearTimeout(timers.get(resolved));
        timers.set(
          resolved,
          setTimeout(async () => {
            timers.delete(resolved);
            const rel = path.relative(server.config.publicDir, resolved).split(path.sep).join("/");
            const base = path.basename(resolved);
            const normal = path.join(path.dirname(resolved), "normal.png");
            // (a script writing the whole set writes the normal map right
            // after: only a normal map well older than the change is stale)
            if ((base === "depth.png" || base === "diffuse.png") && fs.existsSync(normal)) {
              try {
                if (fs.statSync(normal).mtimeMs < fs.statSync(resolved).mtimeMs - 1000) {
                  const wrote = await renormal(path.dirname(resolved));
                  server.config.logger.info(`${path.dirname(rel)}: ${wrote.join(", ")} made anew`);
                  // (the new normal map's own change reloads it)
                  return;
                }
              } catch (err) {
                server.config.logger.warn(`renormal ${rel}: ${err instanceof Error ? err.message : String(err)}`);
              }
            }
            server.ws.send({ type: "custom", event: "voidcrew:texture-changed", data: { file: rel } });
          }, 300),
        );
      };

      server.watcher.on("add", onFile);
      server.watcher.on("change", onFile);

      // On Windows, watching a file that another program still has locked
      // (a browser download in progress, an image editor mid-save) fails
      // with EBUSY. Unhandled, that watcher error kills the whole dev server.
      server.watcher.on("error", (err) => {
        server.config.logger.warn(`File watcher: ${err instanceof Error ? err.message : String(err)}`);
      });
    },
  };
}

// Dev-only endpoint that saves a view capture (a JPEG/PNG data URL POSTed by
// the `voidcrew.capture(name)` console helper) to concept/gen/captures/, for
// comparing rendering settings side by side.
function viewCaptures(): Plugin {
  return {
    name: "voidcrew-view-captures",
    apply: "serve",
    configureServer(server) {
      const outDir = path.resolve(server.config.root, "concept/gen/captures");
      server.middlewares.use(`${server.config.base}__voidcrew/capture`, (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        const name = new URL(req.url ?? "", "http://x").searchParams.get("name") ?? "capture";
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          const match = /^data:image\/(png|jpeg);base64,(.+)$/.exec(Buffer.concat(chunks).toString());
          if (!match) {
            res.statusCode = 400;
            res.end("expected an image data URL");
            return;
          }
          const file = path.join(outDir, `${name.replace(/[^\w.-]/g, "_")}.${match[1] === "png" ? "png" : "jpg"}`);
          fs.mkdirSync(outDir, { recursive: true });
          fs.writeFileSync(file, Buffer.from(match[2], "base64"));
          res.end(path.relative(server.config.root, file));
        });
      });
    },
  };
}

// Dev-only endpoint for the actor sprite editor (?editor=actors): saves an
// actor sheet's per-frame placement fixes to src/actors/<name>.json, which
// the game imports (and hot-reloads).
function actorOffsets(): Plugin {
  return {
    name: "voidcrew-actor-offsets",
    apply: "serve",
    configureServer(server) {
      const outDir = path.resolve(server.config.root, "src/actors");
      server.middlewares.use(`${server.config.base}__voidcrew/actor-offsets`, (req, res) => {
        const name = new URL(req.url ?? "", "http://x").searchParams.get("name") ?? "";
        if (req.method !== "POST" || !/^\w+$/.test(name)) {
          res.statusCode = 400;
          res.end("POST with ?name=<actor sheet>");
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          try {
            const json = JSON.parse(Buffer.concat(chunks).toString());
            fs.mkdirSync(outDir, { recursive: true });
            const file = path.join(outDir, `${name}.json`);
            fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
            res.end(path.relative(server.config.root, file));
          } catch {
            res.statusCode = 400;
            res.end("expected JSON");
          }
        });
      });
    },
  };
}

// The map editor's save (see src/editor/mapStore.ts): POST
// __voidcrew/map?id=<map id> with the file's text writes src/maps/<id>.json.
// The game already shows what it saved, so that write doesn't hot-reload it
// (a reload would drop the party back at the deck's start); editing a map
// file by hand still does.
function mapFiles(): Plugin {
  const justSaved = new Map<string, number>();
  const justDeleted = new Map<string, number>();
  return {
    name: "voidcrew-map-files",
    apply: "serve",
    configureServer(server) {
      const dir = path.resolve(server.config.root, "src/maps");
      // the file of a map: wherever it already is under src/maps/<world>/, else
      // in the world's folder (a new map)
      const fileOf = (id: string, world: string) => {
        if (fs.existsSync(dir)) {
          for (const sub of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!sub.isDirectory()) continue;
            const found = path.join(dir, sub.name, `${id}.json`);
            if (fs.existsSync(found)) return found;
          }
        }
        const folder = /^\w+$/.test(world) ? world : "scifi";
        fs.mkdirSync(path.join(dir, folder), { recursive: true });
        return path.join(dir, folder, `${id}.json`);
      };
      server.middlewares.use(`${server.config.base}__voidcrew/map`, (req, res) => {
        const query = new URL(req.url ?? "", "http://x").searchParams;
        const id = query.get("id") ?? "";
        if (req.method === "DELETE") {
          res.statusCode = deleteDevMap(dir, id, query.get("world"), file => {
            const key = path.normalize(file);
            justDeleted.set(key, Date.now());
            setTimeout(() => justDeleted.delete(key), 2000).unref();
          });
          res.end();
          return;
        }
        if (req.method !== "POST" || !/^[\w-]+$/.test(id)) {
          res.statusCode = 400;
          res.end("POST with ?id=<map id>");
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          const text = Buffer.concat(chunks).toString();
          try {
            JSON.parse(text);
          } catch {
            res.statusCode = 400;
            res.end("expected JSON");
            return;
          }
          const file = fileOf(id, query.get("world") ?? "scifi");
          justSaved.set(path.normalize(file), Date.now());
          fs.writeFileSync(file, text);
          res.end(path.relative(server.config.root, file));
        });
      });
    },
    handleHotUpdate(ctx) {
      const at = justSaved.get(path.normalize(ctx.file));
      if (at !== undefined && Date.now() - at < 2000) {
        justSaved.delete(path.normalize(ctx.file));
        return [];
      }
    },
    // Refresh the glob for new page loads while keeping the open editor and its drafts alive.
    hotUpdate: {
      order: "post",
      handler({ type, file, modules, timestamp }) {
        if (type !== "delete" || !justDeleted.has(path.normalize(file))) return;
        for (const module of modules) this.environment.moduleGraph.invalidateModule(module, undefined, timestamp);
        return [];
      },
    },
  };
}

// The prop editor's save (see src/editor/PropEditor.tsx): POST
// __voidcrew/prop?name=<prop type> with JSON writes src/props/<name>.json
// (its size, view sizes and boxes, over PROP_TYPES' own). The editor
// already shows it: that write doesn't hot-reload the game.
function propFiles(): Plugin {
  const justSaved = new Map<string, number>();
  return {
    name: "voidcrew-prop-files",
    apply: "serve",
    configureServer(server) {
      const dir = path.resolve(server.config.root, "src/props");
      server.middlewares.use(`${server.config.base}__voidcrew/prop`, (req, res) => {
        const name = new URL(req.url ?? "", "http://x").searchParams.get("name") ?? "";
        if (req.method !== "POST" || !/^\w+$/.test(name)) {
          res.statusCode = 400;
          res.end("POST with ?name=<prop type>");
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          const text = Buffer.concat(chunks).toString();
          try {
            JSON.parse(text);
          } catch {
            res.statusCode = 400;
            res.end("expected JSON");
            return;
          }
          fs.mkdirSync(dir, { recursive: true });
          const file = path.join(dir, `${name}.json`);
          justSaved.set(path.normalize(file), Date.now());
          fs.writeFileSync(file, text);
          res.end(path.relative(server.config.root, file));
        });
      });
    },
    handleHotUpdate(ctx) {
      const at = justSaved.get(path.normalize(ctx.file));
      if (at !== undefined && Date.now() - at < 2000) {
        justSaved.delete(path.normalize(ctx.file));
        return [];
      }
    },
  };
}

// The Asset Manager's per-texture tuning save (see src/render/textureTuning.ts):
// POST __voidcrew/texture-tuning with the whole table writes
// src/render/textureTuning.json. The game already shows it: that write
// doesn't hot-reload it.
function textureTuningFile(): Plugin {
  return jsonTableFile("voidcrew-texture-tuning", "texture-tuning", "src/render/textureTuning.json", "the tuning JSON");
}

// The Asset Manager's per-NPC-type size factors (see src/game/actorSize.ts):
// POST __voidcrew/actor-sizes with the whole table writes
// src/game/actorSizes.json. Like the tuning, the game already shows it.
function actorSizesFile(): Plugin {
  return jsonTableFile("voidcrew-actor-sizes", "actor-sizes", "src/game/actorSizes.json", "the actor sizes JSON");
}

// a dev endpoint that saves one whole JSON file the Asset Manager edits live
// (the page already shows what it saved, so that write doesn't hot-reload it)
function jsonTableFile(pluginName: string, endpoint: string, relFile: string, what: string): Plugin {
  const justSaved = new Map<string, number>();
  return {
    name: pluginName,
    apply: "serve",
    configureServer(server) {
      const file = path.resolve(server.config.root, relFile);
      server.middlewares.use(`${server.config.base}__voidcrew/${endpoint}`, (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 400;
          res.end(`POST with ${what}`);
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          const text = Buffer.concat(chunks).toString();
          try {
            JSON.parse(text);
          } catch {
            res.statusCode = 400;
            res.end("expected JSON");
            return;
          }
          justSaved.set(path.normalize(file), Date.now());
          fs.writeFileSync(file, text);
          res.end(path.relative(server.config.root, file));
        });
      });
    },
    handleHotUpdate(ctx) {
      const at = justSaved.get(path.normalize(ctx.file));
      if (at !== undefined && Date.now() - at < 2000) {
        justSaved.delete(path.normalize(ctx.file));
        return [];
      }
    },
  };
}

export default defineConfig({
  // (a packaged world is served from the root of its own server)
  base: process.env.VOID_BASE ?? "/voidcrew/",
  plugins: [react(), tailwindcss(), textureHotReload(), viewCaptures(), actorOffsets(), mapFiles(), propFiles(), textureTuningFile(), actorSizesFile()],
  // Each checkout's own dep cache, outside node_modules: git worktrees here link node_modules to the main
  // checkout's, so the default node_modules/.vite is shared, and one dev server re-optimizing rewrites the chunks
  // under another that is running. That one then serves them without their ?v= query and the page gets a second
  // copy of three (meshes without computeBoundsTree, see render/bvh.ts).
  cacheDir: ".cache/vite",
  // ES workers: the AI depth worker imports Transformers.js dynamically (a separate chunk), which IIFE workers can't do
  worker: { format: "es" },
  // pre-bundled at startup: otherwise the first AI depth click finds a "new dependency" and the dev server reloads the page
  optimizeDeps: { include: ["@huggingface/transformers"] },
  server: {
    port: 3000,
    watch: {
      // source images and offline scripts aren't part of the app; watching
      // them only triggers pointless page reloads
      ignored: ["**/concept/**", "**/scripts/**"],
    },
  },
});
