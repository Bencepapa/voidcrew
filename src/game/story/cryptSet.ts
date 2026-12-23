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

type Actors = Pick<MapJson, "actors">;
const swapActors = <T extends Actors>(map: T, from: readonly string[], to: string): T =>
  ({ ...map, actors: map.actors.map(actor => from.includes(actor.actor) ? { ...actor, actor: to } : actor) });
export const smallSpiders = <T extends Actors>(map: T) => swapActors(map, DELETED, SPIDER);
export const giantSpider = <T extends Actors>(map: T) => swapActors(map, [...DELETED, SPIDER], GIANT_SPIDER);

const NICHES = "fantasy_shared_fdc643d1-9a76-4d7f-b2b5-5fa96f6b192a";
const holeWall = (map: Pick<MapJson, "faceTextures">) => map.faceTextures.find(entry => entry.x === HOLE.x && entry.y === HOLE.y && entry.face === HOLE.face);
/** The wind is there, and at the end of the passage a wall that was put there for it. */
export const cryptDressed = (map: { sounds?: { sample?: string }[]; faceTextures?: MapJson["faceTextures"] }): boolean => {
  const wall = holeWall({ faceTextures: map.faceTextures ?? [] })?.texture;
  return !!map.sounds?.some(sound => sound.sample === "wind-whistle") && !!wall && wall !== NICHES;
};

export function dressCrypt(map: MapJson): MapJson {
  const { x, y, face } = HOLE;
  const at = holeWall(map);
  // (on a dressed map a wall changed by hand to another holed picture stays; on a bare one it is only another wall)
  const own = cryptDressed(map);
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
