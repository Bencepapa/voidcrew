// Lays the opening scene's set (src/game/story/openingSet.ts) over the cemetery map. The map is edited in the shared
// store, so this runs on whatever its latest file is, and may run again on its own output:
//   npm run pull:shared && npx tsx scripts/dress-opening.ts            (the bundled map)
//   npx tsx scripts/dress-opening.ts in.json out.json                  (a map exported from the editor)
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dressOpening } from "../src/game/story/openingSet";

export const CEMETERY = "src/maps/fantasy/copy-9c2fb7ce-9855-41ca-9b2d-bedd9cc5b437.json";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source = CEMETERY, target = source] = process.argv.slice(2);
  writeFileSync(target, JSON.stringify(dressOpening(JSON.parse(readFileSync(source, "utf8"))), null, 2) + (source === CEMETERY ? "\n" : ""));
  console.log(`dressed ${target}`);
}
