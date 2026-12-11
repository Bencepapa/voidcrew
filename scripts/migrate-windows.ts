import { readFileSync, writeFileSync } from "node:fs";
import { formatMapJson, scanLayout } from "../src/editor/mapJson";
import { migrateLegacyWindows } from "../src/game/legacyWindows";
import type { MapFile } from "../src/game/mapFormat";

const paths = process.argv.slice(2);
if (!paths.length) throw new Error("Usage: npx tsx scripts/migrate-windows.ts <map.json> [map.json ...]");
for (const path of paths) {
  const source = readFileSync(path, "utf8");
  const file = JSON.parse(source) as MapFile;
  const migrated = migrateLegacyWindows(file);
  if (migrated === file) continue;
  const json = formatMapJson(migrated, scanLayout(source));
  writeFileSync(path, source.includes("\r\n") ? json.replaceAll("\n", "\r\n") : json);
  console.log(path);
}
