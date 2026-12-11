import * as THREE from "three";

type Rect = readonly [left: number, bottom: number, right: number, top: number];
export type FloorOpening = readonly [width: number, depth: number, shape?: "round"];
export type FloorOpeningSource = { opening: FloorOpening; isVisible: () => boolean };
type Point = readonly [x: number, y: number];

export function operableTileOpening([width, depth, shape]: FloorOpening, gapCm: number): FloorOpening {
  const gap = Math.min(gapCm / 100, Math.min(width, depth) * 0.45);
  return [width - 2 * gap, depth - 2 * gap, shape];
}

export function cutOperableTile(source: THREE.BufferGeometry, opening: FloorOpening, gapCm: number) {
  return cutFloorGeometry(source, operableTileOpening(opening, gapCm), true);
}

export function openingOutline([width, depth, shape]: FloorOpening): Point[] {
  const x = width / 2, y = depth / 2;
  if (shape !== "round") return [[-x, -y], [x, -y], [x, y], [-x, y]];
  return Array.from({ length: 32 }, (_, i) => {
    const angle = i * Math.PI / 16;
    return [x * Math.cos(angle), y * Math.sin(angle)];
  });
}

// Floor geometry is built in the XY plane. Keep its relief, texture UVs and
// baked AO UVs on both sides of the cut.
export function cutFloorGeometry(source: THREE.BufferGeometry, opening: FloorOpening, inside: boolean) {
  const [width, depth, shape] = opening;
  const x = width / 2, y = depth / 2;
  const outline = shape === "round" ? openingOutline(opening) : undefined;
  const rects: Rect[] = inside ? [[-x, -y, x, y]] : [
    [-Infinity, -Infinity, -x, Infinity], [x, -Infinity, Infinity, Infinity],
    [-x, -Infinity, x, -y], [-x, y, x, Infinity],
  ];
  const attributes = Object.entries(source.attributes);
  const position = source.getAttribute("position");
  const output = attributes.map(() => [] as number[]);
  const geometry = new THREE.BufferGeometry();
  const groups = source.groups.length ? source.groups : [{
    start: 0, count: source.index?.count ?? position.count, materialIndex: 0,
  }];
  const indexAt = (i: number) => source.index?.getX(i) ?? i;
  const vertexAt = (i: number) => attributes.flatMap(([, attribute]) =>
    Array.from({ length: attribute.itemSize }, (_, c) => attribute.getComponent(i, c)));
  const emit = (vertex: number[]) => {
    let offset = 0;
    attributes.forEach(([, attribute], i) => {
      for (let c = 0; c < attribute.itemSize; c++) output[i].push(vertex[offset++]);
    });
  };
  const positionOffset = attributes.slice(0, attributes.findIndex(([name]) => name === "position"))
    .reduce((offset, [, attribute]) => offset + attribute.itemSize, 0);
  const triangulate = (polygon: number[][]) => {
    for (let j = 1; j + 1 < polygon.length; j++) {
      emit(polygon[0]);
      emit(polygon[j]);
      emit(polygon[j + 1]);
    }
  };

  for (const { start, count, materialIndex } of groups) {
    const first = output[0].length / attributes[0][1].itemSize;
    for (let i = start; i < start + count; i += 3) {
      const a = indexAt(i), b = indexAt(i + 1), c = indexAt(i + 2);
      const xs = [position.getX(a), position.getX(b), position.getX(c)];
      const ys = [position.getY(a), position.getY(b), position.getY(c)];
      const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
      if (outline) {
        let polygon = [vertexAt(a), vertexAt(b), vertexAt(c)];
        if (right < -x || left > x || top < -y || bottom > y) {
          if (!inside) triangulate(polygon);
          continue;
        }
        for (let j = 0; j < outline.length && polygon.length >= 3; j++) {
          const [px, py] = outline[j];
          const [qx, qy] = outline[(j + 1) % outline.length];
          const distance = (v: number[]) =>
            (qx - px) * (v[positionOffset + 1] - py) - (qy - py) * (v[positionOffset] - px);
          if (!inside) triangulate(clipPolygon(polygon, v => -distance(v)));
          polygon = clipPolygon(polygon, distance);
        }
        if (inside) triangulate(polygon);
        continue;
      }
      for (const [x0, y0, x1, y1] of rects) {
        if (right < x0 || left > x1 || top < y0 || bottom > y1) continue;
        let polygon = [vertexAt(a), vertexAt(b), vertexAt(c)];
        if (left < x0) polygon = clip(polygon, positionOffset, x0, 1);
        if (right > x1) polygon = clip(polygon, positionOffset, x1, -1);
        if (bottom < y0) polygon = clip(polygon, positionOffset + 1, y0, 1);
        if (top > y1) polygon = clip(polygon, positionOffset + 1, y1, -1);
        triangulate(polygon);
      }
    }
    if (source.groups.length) geometry.addGroup(first, output[0].length / attributes[0][1].itemSize - first, materialIndex);
  }
  attributes.forEach(([name, attribute], i) => {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(output[i], attribute.itemSize));
  });
  return geometry;
}

function clip(polygon: number[][], axis: number, edge: number, direction: number): number[][] {
  return clipPolygon(polygon, vertex => (vertex[axis] - edge) * direction);
}

function clipPolygon(polygon: number[][], distance: (vertex: number[]) => number): number[][] {
  const result: number[][] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const from = distance(a), to = distance(b);
    if (from >= 0) result.push(a);
    if (from * to < 0) {
      const t = from / (from - to);
      result.push(a.map((value, j) => value + (b[j] - value) * t));
    }
  }
  return result;
}

export function createFloorOpenings(geometries: THREE.BufferGeometry[]) {
  const floors = new Map<string, Map<THREE.Mesh, THREE.BufferGeometry>>();
  const openings = new Map<string, FloorOpening>();
  let sources = new Map<string, FloorOpeningSource>();
  const cuts = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();
  function apply(mesh: THREE.Mesh, original: THREE.BufferGeometry, opening?: FloorOpening) {
    if (!opening) {
      mesh.geometry = original;
      return;
    }
    let cached = cuts.get(original);
    if (!cached) cuts.set(original, cached = new Map());
    const key = opening.join(",");
    let cut = cached.get(key);
    if (!cut) {
      cut = cutFloorGeometry(original, opening, false);
      cached.set(key, cut);
      geometries.push(cut);
    }
    mesh.geometry = cut;
  }
  function register(x: number, z: number, floor: THREE.Object3D) {
    const key = `${x},${z}`;
    let entries = floors.get(key);
    if (!entries) floors.set(key, entries = new Map());
    const meshes: THREE.Mesh[] = [];
    floor.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      meshes.push(object);
      const geometry = object.geometry;
      entries.set(object, geometry);
      apply(object, geometry, openings.get(key));
    });
    return () => {
      for (const mesh of meshes) entries.delete(mesh);
      if (!entries.size) floors.delete(key);
    };
  }
  function setOpening(key: string, opening?: FloorOpening) {
    const previous = openings.get(key);
    if (previous === opening || (previous && opening && previous.join(",") === opening.join(","))) return;
    for (const [mesh, original] of floors.get(key) ?? []) apply(mesh, original, opening);
    if (opening) openings.set(key, opening);
    else openings.delete(key);
  }
  function refreshVisibility() {
    for (const [key, { opening, isVisible }] of sources) {
      setOpening(key, isVisible() ? opening : undefined);
    }
  }
  function sync(next: Map<string, FloorOpeningSource>) {
    for (const key of openings.keys()) if (!next.has(key)) setOpening(key);
    sources = next;
    refreshVisibility();
  }
  return { register, sync, refreshVisibility };
}
