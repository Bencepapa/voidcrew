const roomSize = 8;

export function editorPerformanceFixture(size) {
  const border = n => n === 0 || n === size - 1;
  const layout = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => {
    if (border(x) || border(y)) return "W";
    if (x % roomSize === 0 && y % roomSize !== 4) return "W";
    if (y % roomSize === 0 && x % roomSize !== 4) return "W";
    return ".";
  }).join(""));
  const lights = [];
  const props = [];
  for (let y = 2; y < size - 3; y += roomSize) {
    for (let x = 2; x < size - 3; x += roomSize) {
      lights.push({ x, y, color: "#ffc27a" }, { x: x + 3, y: y + 3, color: "#8db6ff" });
      for (const [dx, dy] of [[0, 0], [1, 0], [2, 1], [3, 2]]) {
        props.push({ x: x + dx, y: y + dy, prop: "crate1", at: "center" });
      }
      props.push({ x: x + 2, y: y + 2, prop: "fence_edge", at: "N" });
    }
  }
  return { name: "Editor performance fixture", deck: 0, start: { x: 1, y: 1, facing: "E" }, layout, lights, props };
}
