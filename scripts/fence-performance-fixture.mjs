export function fencePerformanceFixture() {
  const props = [];
  for (let y = 2; y < 62; y++) {
    for (let x = 3; x < 62; x += 3) {
      if (x === 33) continue; // Keep the player's route open.
      const piece = { x, y };
      switch ((x / 3) % 5) {
        case 0:
          props.push({ ...piece, prop: "fence_block", texture: "fantasywall1" });
          break;
        case 1:
          props.push({ ...piece, prop: "fence_edge", at: "E", texture: "fantasywall1", fence: { height: 0.6, deco: { post: true, every: 4 } } });
          break;
        case 2:
          props.push({ ...piece, prop: "fence_mid", texture: "fantasywall1", fence: { height: 0.65, thickness: 0.16 } });
          break;
        case 3:
          props.push({ ...piece, prop: "fence_edge", at: "W", texture: "fantasygrass_tall", fence: { layers: 5, solid: false } });
          break;
        case 4:
          props.push({ ...piece, prop: "fence_mid", texture: "fantasygrass_mid", fence: { cross: "diagonal", layers: 3, solid: false } });
          break;
      }
    }
  }
  return {
    name: "Mixed fence benchmark", start: { x: 33, y: 40, facing: "N" }, showTitle: false,
    layout: ["W".repeat(64), ...Array(62).fill("W" + ".".repeat(62) + "W"), "W".repeat(64)],
    textures: { wall: "fantasywall1", floor: "fantasyfloor1", ceiling: "sky" },
    render: { ambientIntensity: 1.3, bobEnabled: false, reliefMode: "smooth" },
    props,
  };
}
