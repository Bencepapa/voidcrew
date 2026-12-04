import assert from "node:assert/strict";
import { cleanRenderLook, pickRender } from "../../game/renderLook";
import { createSkyRayTest, SKY_CEILING, SKY_FACE, type SkyOpening } from "../bakeOcclusion";
import { skyLightOf, skyOpenings, skySurfaceMask, type SkyBakeMap } from "./skyBakeInputs";

const map: SkyBakeMap = {
  width: 3, height: 1, cells: [["floor", "floor", "wall"]],
  textures: { ceiling: "sky" },
  ceilingTextureAt: (x) => x === 1 ? "stone" : undefined,
};
assert.deepEqual(
  skySurfaceMask(map, (x, _z, side) => x === 1 && side === "E"),
  Uint8Array.of(SKY_CEILING, SKY_FACE.E, 0),
);
assert.equal(skySurfaceMask({ ...map, textures: undefined }, () => true), undefined);

const settings = { skyLightIntensity: 0, skyDomeIntensity: 0.45, skyLightAzimuth: 42, skyLightElevation: 35, skyLightColor: "#123456" };
assert.deepEqual(skyLightOf(settings, true), {
  intensity: 0, domeIntensity: 0.45, azimuth: 42, elevation: 35, color: 0x123456, quick: true,
});
assert.equal(skyLightOf({ ...settings, skyDomeIntensity: 0 }, false), undefined);
assert.equal(skyLightOf({ ...settings, skyLightIntensity: 1, skyDomeIntensity: 0 }, false)?.intensity, 3);
assert.deepEqual(cleanRenderLook(pickRender({ ...settings, skyDomeIntensity: 0 }, settings)), { skyDomeIntensity: 0 });

// one storey of a two-storey face painted: only that part opens (or, on a sky side, closes)
{
  const tall: SkyBakeMap = {
    width: 1, height: 1, cells: [["floor"]], floorHeights: [[0]], ceilingHeights: [[2]],
    faceLevels: [{ x: 0, y: 0, face: "N", level: 1, texture: "sky" }],
    faceLevelTextureAt: (_x, _y, side, level) => side === "N" && level === 1 ? "sky" : undefined,
  };
  assert.deepEqual(skyOpenings(tall, () => false), [[3, 1, 2]]);
  assert.deepEqual(skySurfaceMask(tall, () => false), Uint8Array.of(0));
  const shut = { ...tall, faceLevelTextureAt: (_x: number, _y: number, side: string, level: number) => side === "N" && level === 1 ? "stone" : undefined };
  assert.deepEqual(skyOpenings(shut, () => true), [[3, 0, 1]]);
  const trace = (openings: SkyOpening[]) => createSkyRayTest(
    { ...tall, floorHeights: [[0]], ceilingHeights: [[2]], skySurfaces: Uint8Array.of(0), skyOpenings: openings } as never, { width: 1, cells: [] });
  assert.equal(trace(skyOpenings(tall, () => false))(0, 1.2, 0, [0, 0.5, -1]), true);
  assert.equal(trace([])(0, 1.2, 0, [0, 0.5, -1]), false);
}
