// Lays the first job's set (src/game/story/cryptSet.ts) over the crypt's levels. Like dress-opening.ts it runs on the
// maps' latest files:
//   npm run pull:shared && npx tsx scripts/dress-crypt.ts
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dressCrypt, giantSpider, smallSpiders } from "../src/game/story/cryptSet";

export const CRYPT = "src/maps/fantasy/copy-33133162-7b23-4509-b7dc-781fa1be6042.json";
export const CRYPT_2 = "src/maps/fantasy/copy-b8bfcc85-b318-49bb-ba31-99a879c2c5fd.json";
export const CRYPT_3 = "src/maps/fantasy/kripta-ingame-kripta-level-3.json";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const levels = [[CRYPT, dressCrypt], [CRYPT_2, smallSpiders], [CRYPT_3, giantSpider]] as const;
  for (const [file, dress] of levels) {
    writeFileSync(file, JSON.stringify(dress(JSON.parse(readFileSync(file, "utf8"))), null, 2) + "\n");
    console.log(`dressed ${file}`);
  }
}
