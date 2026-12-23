// Lays the opening scene's set (src/story/published/fantasy/nekromanta-1-1-temeto.twee) over the cemetery map: night, the moon in the south,
// the lantern on the gravestone, the digger, the heaps beside the pit, and the party's start in the pit.
// The map is edited in the shared store, so this runs on whatever its latest file is, and may run again on its own output:
//   npm run pull:shared && npx tsx scripts/dress-opening.ts            (the bundled map)
//   npx tsx scripts/dress-opening.ts in.json out.json                  (a map exported from the editor)
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const round = (value: number) => Math.round(value * 100) / 100;

export const CEMETERY = "src/maps/fantasy/copy-9c2fb7ce-9855-41ca-9b2d-bedd9cc5b437.json";
const STONE = "fantasy_prop_d950f716-afba-4b87-994d-b274aaa95ad0";
const SET = ["opening-lantern", "opening-digger", "opening-heap-e", "opening-heap-w"];
// where the grave is looked for: the south-east corner
const CORNER = { x0: 27, x1: 31, y0: 26, y1: 31 };

interface Prop { id?: string; x: number; y: number; prop: string; at?: string; scale?: number; elevation?: number; offset?: [number, number]; rotation?: number }
interface MapJson {
  start: { x: number; y: number; facing: string };
  timeOfDay?: string;
  props: Prop[];
  textures: Record<string, unknown>;
  render: Record<string, unknown>;
  layers: { floor: { rows: string[]; legend: Record<string, number> } };
}

/** The pit's cells, north to south: sunk cells of one column in the corner. */
export function gravePit(map: MapJson): { x: number; y: number; floor: number }[] {
  const { rows, legend } = map.layers.floor;
  const sunk: { x: number; y: number; floor: number }[] = [];
  for (let x = CORNER.x0; x <= CORNER.x1; x++) for (let y = CORNER.y0; y <= CORNER.y1; y++) {
    const floor = legend[rows[y]?.[x]];
    if (floor < 0) sunk.push({ x, y, floor });
  }
  return sunk.filter(cell => cell.x === sunk[0].x);
}

export function dressOpening(map: MapJson): MapJson {
  const pit = gravePit(map);
  if (!pit.length) throw new Error("no sunk cells (the grave) in the map's south-east corner");
  const [{ x, y }] = pit;
  const end = pit[pit.length - 1];
  const props = map.props.filter(prop => !SET.includes(prop.id ?? ""));
  const stone = props.filter(prop => prop.prop === STONE && prop.x === x && prop.y >= end.y).sort((a, b) => a.y - b.y)[0];
  if (!stone) throw new Error("no gravestone south of the pit");
  const head = { x: stone.x, y: stone.y };
  const top = (stone.elevation ?? 0) + 0.6 * (stone.scale ?? 1);
  const [side, depth] = stone.offset ?? [0, 0];
  const heap = (id: string, way: number): Prop =>
    ({ id, x: x + way, y: end.y, at: "center", prop: "fantasy_grave_heap", offset: [-way * 0.28, -0.3], rotation: 90 });
  props.push(
    { id: SET[0], ...head, at: stone.at ?? "center", prop: "fantasy_grave_lantern", elevation: round(top - 0.03), offset: [side, round(depth - 0.02)] },
    { id: SET[1], ...head, at: "center", prop: "fantasy_grave_digger", offset: [round(side - 0.26), round(depth - 0.08)] },
    heap(SET[2], 1), heap(SET[3], -1),
  );
  return {
    ...map, props,
    start: { x, y, facing: "S" },
    timeOfDay: "night",
    textures: { ...map.textures, sky: "hegyek-ejjel" },
    render: {
      ...map.render, fogColor: "#16233f", ambientIntensity: 0.42, skyDomeIntensity: 0.7,
      skyLightColor: "#b9cbff", skyLightIntensity: 0.6, skyLightAzimuth: 170.5, skyLightElevation: 27, godRays: 0.35,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source = CEMETERY, target = source] = process.argv.slice(2);
  writeFileSync(target, JSON.stringify(dressOpening(JSON.parse(readFileSync(source, "utf8"))), null, 2) + (source === CEMETERY ? "\n" : ""));
  console.log(`dressed ${target}`);
}
