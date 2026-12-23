// The first job's set (src/story/published/fantasy/nekromanta-1-1-temeto.twee) laid over the crypt's first level: the
// holed wall at the end of its south passage, the low moon shining in through it, the wind whistling there. On the first
// two levels small spiders stand in for the enemies whose types have been deleted, and a giant one waits on the third.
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

export const isDeletedType = (spec: { actor: string }) => DELETED.includes(spec.actor);

type Actors = Pick<MapJson, "actors">;
const swapActors = <T extends Actors>(map: T, from: readonly string[], to: string): T =>
  ({ ...map, actors: map.actors.map(actor => from.includes(actor.actor) ? { ...actor, actor: to } : actor) });
export const smallSpiders = <T extends Actors>(map: T) => swapActors(map, DELETED, SPIDER);
export const giantSpider = <T extends Actors>(map: T) => swapActors(map, [...DELETED, SPIDER], GIANT_SPIDER);

const NICHES = "fantasy_shared_fdc643d1-9a76-4d7f-b2b5-5fa96f6b192a";
type Faces = Pick<MapJson, "faceTextures">;
const holeWall = (map: Faces) => map.faceTextures.find(entry => entry.x === HOLE.x && entry.y === HOLE.y && entry.face === HOLE.face);
const withWall = (map: Faces, texture: string) => [...map.faceTextures.filter(entry => entry !== holeWall(map)), { ...HOLE, texture }];
const isWind = (sound: { sample?: string }) => sound.sample === "wind-whistle";
/** Whether a wall texture has an opening the sky shows through (its tuning says so). */
export type Opens = (texture: string) => boolean;
const onlyOurs: Opens = texture => texture === HOLED_WALL;

/** The wind is there, and at the end of the passage a wall it can come in through. */
export const cryptDressed = (map: { sounds?: { sample?: string }[]; faceTextures?: MapJson["faceTextures"] }, opens = onlyOurs): boolean =>
  !!map.sounds?.some(isWind) && opens(holeWall({ faceTextures: map.faceTextures ?? [] })?.texture ?? "");

/** The gravedigger has been: the wall is whole, and the wind silent. */
export const mendCrypt = (map: MapJson): MapJson =>
  ({ ...map, faceTextures: withWall(map, NICHES), sounds: map.sounds.filter(sound => !isWind(sound)) });

export function dressCrypt(map: MapJson, opens = onlyOurs): MapJson {
  const { x, y } = HOLE;
  return {
    ...smallSpiders(map),
    // (another opening put there by hand stays: a crack in place of the window)
    faceTextures: opens(holeWall(map)?.texture ?? "") ? map.faceTextures : withWall(map, HOLED_WALL),
    sounds: [...map.sounds.filter(sound => !isWind(sound)),
      { x, y, pos: [0, 0.55, 0.42], kind: "sample", range: 9, sample: "wind-whistle", volume: 0.9 } as MapJson["sounds"][number],
      // (and what of it comes along the passage to the skull door: the straight way there is solid rock)
      { x: 7, y: 3, pos: [0, 0.6, 0], kind: "sample", range: 7, sample: "wind-whistle", volume: 0.4 } as MapJson["sounds"][number]],
    textures: { ...map.textures, sky: "ejszaka" },
    render: {
      ...map.render, skyLightAzimuth: 180, skyLightElevation: 5, skyLightColor: "#b9cbff", skyLightIntensity: 1.6,
      skyDomeIntensity: 0.6, godRays: 1, sunBeams: true, sunBeamStrength: 1.6,
    },
  };
}
