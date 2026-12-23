// Lays the first job's set (src/story/published/fantasy/nekromanta-1-1-temeto.twee) over the crypt's first level: the
// holed wall at the end of its south passage, the low moon shining in through it, the wind whistling there. On the first
// two levels small spiders stand in for the enemies whose types have been deleted, and a giant one waits on the third.
// Like dress-opening.ts it runs on the maps' latest files:
//   npm run pull:shared && npx tsx scripts/dress-crypt.ts
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const CRYPT = "src/maps/fantasy/copy-33133162-7b23-4509-b7dc-781fa1be6042.json";
export const CRYPT_2 = "src/maps/fantasy/copy-b8bfcc85-b318-49bb-ba31-99a879c2c5fd.json";
export const CRYPT_3 = "src/maps/fantasy/kripta-ingame-kripta-level-3.json";
/** the passage's last cell; the hole is in its south wall, as the moon stands in the south over the cemetery */
export const HOLE = { x: 10, y: 6, face: "S" };
const HOLED_WALL = "fantasy_shared_a45f10e1-49c1-4209-b493-10946dc0e287";
const SPIDER = "fantasy_actor_3a1eff2e-47ab-4c34-a1e8-56a51de5c7b2";
const GIANT_SPIDER = "fantasy_actor_15e79d19-b533-4a65-9fa6-586af9340769";
const DELETED = ["fantasy_actor_998992a4-dbff-49e3-9f7f-e27f7ed8f5b0", "fantasy_actor_b9404f23-bc52-4af8-b224-cd0ee3eae4c6"];

interface MapJson {
  actors: { x: number; y: number; actor: string }[];
  faceTextures: { x: number; y: number; face: string; texture: string }[];
  sounds: { x: number; y: number; sample?: string }[];
  textures: Record<string, unknown>;
  render: Record<string, unknown>;
}

type Actors = Pick<MapJson, "actors">;
const swapActors = <T extends Actors>(map: T, from: readonly string[], to: string): T =>
  ({ ...map, actors: map.actors.map(actor => from.includes(actor.actor) ? { ...actor, actor: to } : actor) });
export const smallSpiders = <T extends Actors>(map: T) => swapActors(map, DELETED, SPIDER);
export const giantSpider = <T extends Actors>(map: T) => swapActors(map, [...DELETED, SPIDER], GIANT_SPIDER);

export function dressCrypt(map: MapJson): MapJson {
  const { x, y, face } = HOLE;
  const at = map.faceTextures.find(entry => entry.x === x && entry.y === y && entry.face === face);
  // (a wall already changed by hand to another holed picture stays)
  const own = at && at.texture !== "fantasy_shared_fdc643d1-9a76-4d7f-b2b5-5fa96f6b192a";
  return {
    ...smallSpiders(map),
    faceTextures: own ? map.faceTextures : [...map.faceTextures.filter(entry => entry !== at), { x, y, face, texture: HOLED_WALL }],
    sounds: [...map.sounds.filter(sound => sound.sample !== "wind-whistle"),
      { x, y, pos: [0, 0.55, 0.42], kind: "sample", range: 9, sample: "wind-whistle", volume: 0.9 } as MapJson["sounds"][number]],
    textures: { ...map.textures, sky: "ejszaka" },
    render: {
      ...map.render, skyLightAzimuth: 180, skyLightElevation: 5, skyLightColor: "#b9cbff", skyLightIntensity: 1.6,
      skyDomeIntensity: 0.6, godRays: 1, sunBeams: true, sunBeamStrength: 1.6,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const levels = [[CRYPT, dressCrypt], [CRYPT_2, smallSpiders], [CRYPT_3, giantSpider]] as const;
  for (const [file, dress] of levels) {
    writeFileSync(file, JSON.stringify(dress(JSON.parse(readFileSync(file, "utf8")) as MapJson), null, 2) + "\n");
    console.log(`dressed ${file}`);
  }
}
