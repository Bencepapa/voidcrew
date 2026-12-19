// npm run prune:shared [-- --keep=N] [--backup=<dir>] [--delete]
//   Frees store space by removing superseded asset revisions. Without options it only LISTS what would go and
//   writes nothing. Maps (database rows), built-in assets and the newest N (default 1) revisions always stay.
//   --backup=<dir>  downloads the files that would go into <dir> (this counts as egress)
//   --delete        needs --backup: deletes only what is in the backup with the right size. Needs
//                   SUPABASE_SERVICE_ROLE_KEY in the environment (Dashboard > Project Settings > API); never commit it.
//   --export=<dir>  the other way round: a safety copy of everything that STAYS (store/) and the current maps
//                   (maps/). Can be run again: files already there with the right size are not downloaded twice.
import { existsSync } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { loadEnvFile } from "node:process";
import { planPrune, type StoreFile } from "./pruneSharedPlan";

const BUCKET = "void-textures";
const args = process.argv.slice(2);
const value = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
for (const arg of args) if (arg !== "--delete" && !/^--(keep|backup|export)=.+/.test(arg)) throw new Error(`Unknown option ${arg}.`);
const keep = Number(value("keep") ?? 1);
const backup = value("backup") && resolve(value("backup")!);
const remove = args.includes("--delete");
const copy = value("export") && resolve(value("export")!);
if (copy && (backup || remove)) throw new Error("--export runs on its own.");
if (remove && !backup) throw new Error("--delete needs --backup=<dir>.");

for (const path of [".env.local", ".env"]) if (existsSync(path)) loadEnvFile(path);
const project = process.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!project || !key) throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.");
if (remove && !serviceKey) throw new Error("--delete needs SUPABASE_SERVICE_ROLE_KEY.");

async function request(path: string, init: RequestInit = {}, auth = key!) {
  const res = await fetch(project + path, { ...init, headers: {
    apikey: auth, Authorization: "Bearer " + auth, "Content-Type": "application/json",
  } });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  return res;
}
const publicUrl = (path: string) => `${project}/storage/v1/object/public/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
async function download(path: string) {
  const res = await fetch(publicUrl(path));
  if (!res.ok) throw new Error(`Could not download ${path}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
/** `work` over `items`, a few at a time. */
async function each<T>(items: readonly T[], work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < items.length) await work(items[next++]); }));
}

async function listAll(): Promise<StoreFile[]> {
  const files: StoreFile[] = [];
  const folders = [""];
  while (folders.length) {
    await each(folders.splice(0), async (prefix) => {
      for (let offset = 0; ; offset += 1000) {
        const res = await request(`/storage/v1/object/list/${BUCKET}`, { method: "POST", body: JSON.stringify({ prefix, limit: 1000, offset }) });
        const rows = await res.json() as { name: string; id: string | null; metadata?: { size?: number } }[];
        for (const row of rows) {
          const path = prefix ? `${prefix}/${row.name}` : row.name;
          if (row.id === null) folders.push(path);
          else files.push({ path, size: row.metadata?.size ?? 0 });
        }
        if (rows.length < 1000) break;
      }
    });
  }
  return files;
}

async function currentMaps() {
  const rows: { world: string; id: string; revision: number; title: string; body: unknown }[] = [];
  for (let offset = 0; ; offset += 100) {
    const heads = await (await request(`/rest/v1/void_map_heads?select=world,id,revision,title&order=world,id&limit=100&offset=${offset}`)).json() as
      { world: string; id: string; revision: number; title: string }[];
    await each(heads, async (head) => {
      const found = await (await request(`/rest/v1/void_maps?select=body&world=eq.${head.world}&id=eq.${encodeURIComponent(head.id)}&revision=eq.${head.revision}`)).json() as { body: unknown }[];
      if (!found.length) throw new Error(`Map ${head.world}/${head.id} r${head.revision} has no body.`);
      rows.push({ ...head, body: found[0].body });
    });
    if (heads.length < 100) return rows;
  }
}

/** Everything that could name a revision folder: the newest metas, the newest built-in index and the current maps. */
async function references(files: StoreFile[]): Promise<string[]> {
  const going = new Set(planPrune(files, keep).remove.map((file) => file.path));
  const texts: string[] = [];
  const metas = files.filter((file) => file.path.endsWith("/meta.json") && !going.has(file.path));
  const indexRev = (path: string) => Number(/^builtin\/index\/r(\d+)\.json$/.exec(path)?.[1] ?? 0);
  const index = files.reduce((best, file) => indexRev(file.path) > indexRev(best) ? file.path : best, "");
  await each([...metas.map((file) => file.path), ...index ? [index] : []], async (path) => { texts.push((await download(path)).toString("utf8")); });
  for (const map of await currentMaps()) texts.push(JSON.stringify(map.body));
  return texts;
}

const mb = (files: readonly StoreFile[]) => (files.reduce((sum, file) => sum + file.size, 0) / 1048576).toFixed(1) + " MB";

const files = await listAll();
const plan = planPrune(files, keep, await references(files));
console.log(`Store: ${files.length} files, ${mb(files)}.`);
console.log(`Superseded (keeping ${keep}): ${plan.remove.length} files, ${mb(plan.remove)}, of ${plan.assets} assets.`);
for (const folder of plan.referenced) console.log(`Kept, still named somewhere: ${folder}`);
if (copy) {
  const going = new Set(plan.remove.map((file) => file.path));
  const stays = files.filter((file) => !going.has(file.path) && !file.path.endsWith(".emptyFolderPlaceholder"));
  const failed: string[] = [];
  await each(stays, async (file) => {
    const full = resolve(copy, "store", file.path);
    if (!full.startsWith(copy + sep)) throw new Error(`Refusing the file name ${file.path}.`);
    if ((await stat(full).catch(() => undefined))?.size === file.size) return;
    try {
      const bytes = await download(file.path);
      if (bytes.length !== file.size) throw new Error(`size ${bytes.length}, expected ${file.size}`);
      await mkdir(dirname(full), { recursive: true });
      await writeFile(full, bytes);
    } catch (error) { failed.push(`${file.path}: ${error instanceof Error ? error.message : error}`); }
  });
  const maps = await currentMaps();
  for (const map of maps) {
    const full = resolve(copy, "maps", map.world, `${map.id}.json`);
    if (!full.startsWith(copy + sep)) throw new Error(`Refusing the map id ${map.id}.`);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, JSON.stringify(map, null, 2) + "\n");
  }
  await writeFile(join(copy, "files.json"), JSON.stringify(stays, null, 2) + "\n");
  console.log(`Copied to ${copy}: ${stays.length - failed.length}/${stays.length} files (${mb(stays)}), ${maps.length} maps.`);
  for (const line of failed) console.log(`FAILED ${line}`);
  if (failed.length) process.exitCode = 1;
} else if (!backup) {
  for (const file of plan.remove) console.log(`  ${file.path}  ${(file.size / 1024).toFixed(0)} kB`);
  console.log("Nothing was changed.");
} else {
  const target = (path: string) => {
    const full = resolve(backup, path);
    if (!full.startsWith(backup + sep)) throw new Error(`Refusing the file name ${path}.`);
    return full;
  };
  const saved = async (file: StoreFile) => (await stat(target(file.path)).catch(() => undefined))?.size === file.size;
  await mkdir(backup, { recursive: true });
  await each(plan.remove, async (file) => {
    if (await saved(file)) return;
    await mkdir(dirname(target(file.path)), { recursive: true });
    await writeFile(target(file.path), await download(file.path));
  });
  for (const file of plan.remove) if (!await saved(file)) throw new Error(`The backup of ${file.path} is not complete.`);
  await writeFile(join(backup, "removed.json"), JSON.stringify(plan.remove, null, 2) + "\n");
  console.log(`Backed up to ${backup}.`);
  if (remove) {
    for (let at = 0; at < plan.remove.length; at += 100) {
      await request(`/storage/v1/object/${BUCKET}`, { method: "DELETE", body: JSON.stringify({ prefixes: plan.remove.slice(at, at + 100).map((file) => file.path) }) }, serviceKey);
      console.log(`Deleted ${Math.min(at + 100, plan.remove.length)}/${plan.remove.length}`);
    }
  } else console.log("Nothing was deleted (add --delete).");
}
