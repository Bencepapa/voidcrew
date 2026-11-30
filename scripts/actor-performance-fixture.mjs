import assert from "node:assert/strict";

export function actorPerformanceFixture(count, active) {
  const actors = [];
  for (let row = 0; row < 10; row++) {
    for (let column = 0; column < 8; column++) {
      if (count === 8 && row !== 4) continue;
      const x = 2 + 4 * (column % 4) + (column >= 4 ? 17 : 0);
      const y = 2 + row * 2;
      actors.push({
        actor: "goblin1", x, y, facing: "E",
        patrol: [[x, y], [x + 2, y]],
        ...(!active && { wake: { mode: "dormant", level: 3 } }),
      });
    }
  }
  return {
    name: "NPC performance benchmark",
    start: { x: 16, y: 20, facing: "N" },
    showTitle: false,
    layout: ["W".repeat(36), ...Array(22).fill("W" + ".".repeat(34) + "W"), "W".repeat(36)],
    textures: { wall: "fantasywall1", floor: "fantasyfloor1", ceiling: "sky" },
    render: { ambientIntensity: 1.3, bobEnabled: false },
    actors,
  };
}

// Insert probes in the benchmark server only. Assert every hook still matches.
export function actorPerformanceOverlay(source, id, timeline = false) {
  function replace(needle, replacement) {
    assert.equal(source.split(needle).length, 2, `Expected one benchmark hook in ${id}: ${needle}`);
    source = source.replace(needle, replacement);
  }
  if (timeline && id.endsWith("/src/main.tsx")) {
    replace('{editorPerformanceEnabled ? <Profiler id="Editor" onRender={recordEditorReactRender}>{app}</Profiler> : app}',
      '<Profiler id="NPC" onRender={(_, phase, duration, _base, start, commit) => window.__actorPerf?.commits.push({ phase, duration, start, commit })}>{app}</Profiler>');
  } else if (id.endsWith("/src/App.tsx")) {
    replace("setImmortalCrew(settings.immortalCrew)", "setImmortalCrew(true)");
    replace("setNoclip(viewSettings.noclip)", "setNoclip(true)");
  } else if (id.endsWith("/src/game/useGameState.ts")) {
    replace("variationRef.current === null, stanceRef.current ?? variationRef.current?.mood.robots).map", 'variationRef.current === null, "hostile").map');
    replace("const stepResult = stepActors(", "const actorTickStart = performance.now();\n      const stepResult = stepActors(");
    replace("// testing: \"Enemies inactive\"", "window.__actorPerf?.tick.push(performance.now() - actorTickStart);\n      // testing: \"Enemies inactive\"");
    if (timeline) {
      replace("      setActors(next);", "      window.__actorPerf?.publications.push(performance.now());\n      setActors(next);");
      replace("window.__actorPerf?.tick.push(performance.now() - actorTickStart);", `if (window.__actorPerf) {
        const end = performance.now();
        window.__actorPerf.tick.push(end - actorTickStart);
        window.__actorPerf.ticks.push({ start: actorTickStart, end });
      }`);
    }
  } else if (id.endsWith("/src/game/actors.ts")) {
    replace("const stepY = (to: Vec2, dir: Direction): number | null => {", "const stepYImpl = (to: Vec2, dir: Direction): number | null => {");
    replace("const canStep = (to: Vec2, dir: Direction)", `const stepY = (to: Vec2, dir: Direction) => {
      const perf = window.__actorPerf;
      if (!perf) return stepYImpl(to, dir);
      const start = performance.now();
      const height = stepYImpl(to, dir);
      perf.navigationMs += performance.now() - start;
      perf.navigationChecks++;
      return height;
    };
    const canStep = (to: Vec2, dir: Direction)`);
  } else if (id.endsWith("/src/render/viewport/frameLoop.ts")) {
    replace("updateActors(camX, camZ);", `const actorVisualStart = performance.now();
    updateActors(camX, camZ);
    window.__actorPerf?.visual.push(performance.now() - actorVisualStart);`);
  } else {
    return;
  }
  return { code: source, map: null };
}
