import { cpus, release } from "node:os";
import { createServer } from "vite";
import { editorPerformanceFixture } from "./editor-performance-fixture.mjs";

const sizes = [24, 48, 96];
const warmup = 12;
const samples = 60;
const round = value => Math.round(value * 100) / 100;

function measure(operation, prepare = () => undefined) {
  const times = [];
  for (let i = 0; i < warmup + samples; i++) {
    const input = prepare();
    const before = performance.now();
    operation(i, input);
    if (i >= warmup) times.push(performance.now() - before);
  }
  times.sort((a, b) => a - b);
  return [0.5, 0.95, 0.99].map(p => round(times[Math.ceil(p * times.length) - 1]));
}

const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});

try {
  const { applyEdit, createMap } = await server.ssrLoadModule("/src/editor/mapStore.ts");
  const { parseMap } = await server.ssrLoadModule("/src/game/mapFormat.ts");
  const { validateMap } = await server.ssrLoadModule("/src/editor/validate.ts");
  const { reevaluateFences } = await server.ssrLoadModule("/src/editor/fenceEdits.ts");
  const { reevaluateRoofs } = await server.ssrLoadModule("/src/editor/roofEdits.ts");
  console.log(JSON.stringify({ type: "environment", node: process.version, os: release(), cpu: cpus()[0]?.model, warmup, samples, quantiles: ["p50", "p95", "p99"] }));

  for (const size of sizes) {
    const id = `editor-benchmark-${size}`;
    const source = editorPerformanceFixture(size);
    const created = createMap(id, source, undefined, "scifi");
    if ("error" in created) throw new Error(created.error);

    function transaction(name, mutate) {
      return measure(i => {
        const result = applyEdit(id, file => { mutate(file, i); return file; }, name);
        if ("error" in result) throw new Error(result.error);
      });
    }

    // The diagnostic phases are timed separately from the full transaction.
    const stable = reevaluateFences(reevaluateRoofs(structuredClone(source)));
    console.log(JSON.stringify({
      type: "editor-transactions", size, lights: source.lights.length, props: source.props.length,
      lightColorMs: transaction("light color", (file, i) => { file.lights[0].color = i % 2 ? "#ffc27a" : "#ed7740"; }),
      propOffsetMs: transaction("prop offset", (file, i) => { file.props[0].offset = [i % 2 ? 0.1 : 0.2, 0]; }),
      cloneMs: measure(() => structuredClone(stable)),
      parseMs: measure(() => parseMap(id, stable)),
      validationMs: measure((_sample, map) => validateMap(map), () => parseMap(id, stable)),
    }));
  }
} finally {
  await server.close();
}
