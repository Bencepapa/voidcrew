import type { LightSpec } from "../../game/lights";
import type { PropType } from "../../game/props";
import type { GameMap } from "../../game/types";
import { bakeCacheKey } from "../lightBakeCache";
import { lightningAngles } from "../lightningDirections";
import type { SkyHoles } from "../skyHoles";
import type { ViewportSettings } from "./settings";
import { skyLightOf, skyOpenings, skySurfaceMask, type SkyBakeMap, type SkyBakeSettings, type SkyWall } from "./skyBakeInputs";

// 2: the sky-visibility mask (zenith and lightning bits, see skyBake.ts)
const LIGHT_BAKE_VERSION = 2;

type BakeSettings = SkyBakeSettings & Pick<ViewportSettings, "lightGridDensity" | "lightGridQuickDensity" | "lightGridMode" | "lightBounce" | "bakedLights" | "probeReflections" | "probeReflectionDensity" | "reflectionMode">;
type BakeMap = SkyBakeMap & Pick<GameMap, "floorHeights" | "ceilingHeights" | "props" | "bridges" | "lightGridDensity" | "lightGridAmbient">
  & Partial<Pick<GameMap, "id" | "lightning">>;

const finalDensity = (m: Pick<BakeMap, "lightGridDensity">, settings: Pick<BakeSettings, "lightGridDensity">) =>
  m.lightGridDensity ?? settings.lightGridDensity;

export function shouldBakeQuickFirst(quickDensity: number, m: Pick<BakeMap, "lightGridDensity">, settings: Pick<BakeSettings, "lightGridDensity">) {
  return quickDensity >= 1 && quickDensity < finalDensity(m, settings);
}

export function bakeInputs(
  m: BakeMap,
  quick: boolean,
  preview: boolean,
  settings: BakeSettings,
  lights: LightSpec[],
  wallHeight: number,
  propTypes: Readonly<Record<string, PropType>>,
  isSharedPropId: (id: string) => boolean,
  isSkyWall: SkyWall,
  holes?: SkyHoles,
) {
  const baseSky = skyLightOf(settings, quick || preview);
  // (the lightning directions are baked into the sky mask: the map's own, or seeded from its id)
  const sky = baseSky && { ...baseSky, lightning: lightningAngles(m.id ?? "", m.lightning?.directions) };
  const skyHoles = sky ? holes : undefined;
  // (holes alone are a way in for the sky too)
  const skySurfaces = sky && (skySurfaceMask(m, isSkyWall) ?? (skyHoles && new Uint8Array(m.width * m.height)));
  const openings = skySurfaces ? skyOpenings(m, isSkyWall) : undefined;
  const options = {
    // (a rough bake while the quick preview of an edit shows - see applyStructure - or the first, quick one after an
    // edit, see bakeLatest)
    perCell: preview ? 1 : quick ? Math.max(1, settings.lightGridQuickDensity) : finalDensity(m, settings),
    mode: settings.lightGridMode,
    bounce: settings.lightBounce,
    ...(skySurfaces && { sky }),
  };
  const ambientDensity =
    !quick && options.mode === "directional" && !preview && m.lightGridAmbient && m.lightGridAmbient !== options.perCell
      ? m.lightGridAmbient
      : undefined;
  const reflectionDensity = settings.reflectionMode !== "off" && !quick && !preview && options.mode === "directional" && settings.bakedLights && settings.probeReflections
    ? settings.probeReflectionDensity : undefined;
  const sharedPropTypes = Object.fromEntries((m.props ?? [])
    .filter(({ prop }) => isSharedPropId(prop) && propTypes[prop])
    .map(({ prop }) => [prop, propTypes[prop]]));
  const cacheKey = bakeCacheKey({
    width: m.width, height: m.height, cells: m.cells, floorHeights: m.floorHeights, ceilingHeights: m.ceilingHeights, skySurfaces, skyOpenings: openings, skyHoles,
    props: m.props, bridges: m.bridges, sharedPropTypes, lights, wallHeight, options, ambientDensity, reflectionDensity,
  });
  return {
      options,
      ambientDensity,
      reflectionDensity,
      lights,
      sharedPropTypes,
      skySurfaces,
      skyOpenings: openings,
      skyHoles,
      cacheKey: `${LIGHT_BAKE_VERSION}:${cacheKey}`
  };
}
