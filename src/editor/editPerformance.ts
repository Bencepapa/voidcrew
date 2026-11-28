const enabled = import.meta.env.DEV && typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("editorPerf") === "1";

export const editorPerformanceEnabled = enabled;
let measuring = false;
let awaitingFrame = false;
let generation = 0;

export function startEditorPerformance() {
  measuring = enabled;
  awaitingFrame = false;
  generation++;
  markEditorPerformance("input");
}

export function stopEditorPerformance() {
  measuring = false;
  awaitingFrame = false;
}

export function markEditorPerformance(phase: string) {
  if (measuring) performance.mark(`voidcrew:edit:${phase}`);
}

export function timeEditorBake(phase: string, samplesPerCell: number) {
  if (!measuring) return;
  const startedFor = generation;
  markEditorPerformance(`${phase}-start`);
  performance.mark(`voidcrew:edit:${phase}-density`, { detail: samplesPerCell });
  return () => {
    if (startedFor === generation) markEditorPerformance(`${phase}-end`);
  };
}

export function editorViewportUpdated() {
  if (!measuring) return;
  markEditorPerformance("viewport-end");
  awaitingFrame = true;
}

export function editorFrameStarted() {
  if (awaitingFrame) markEditorPerformance("frame-start");
}

export function isMeasuringEditorFrame() {
  return awaitingFrame;
}

export function recordEditorReactRender(_id: string, _phase: string, actualDuration: number) {
  if (measuring) performance.mark("voidcrew:edit:react-render", { detail: actualDuration });
}

export function timeEditorDraw(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const startedFor = generation;
  markEditorPerformance("draw-start");
  if (!("createQuery" in gl)) return () => markEditorPerformance("draw-end");
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as {
    TIME_ELAPSED_EXT: number;
    GPU_DISJOINT_EXT: number;
  } | null;
  const query = timer && !gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) ? gl.createQuery() : null;
  if (timer && query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
  return () => {
    if (timer && query) gl.endQuery(timer.TIME_ELAPSED_EXT);
    markEditorPerformance("draw-end");
    if (!timer || !query) return;
    const poll = () => {
      if (!measuring || startedFor !== generation || gl.isContextLost() || gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        gl.deleteQuery(query);
        return;
      }
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        requestAnimationFrame(poll);
        return;
      }
      const ns = gl.getQueryParameter(query, gl.QUERY_RESULT) as number;
      performance.mark("voidcrew:edit:gpu-draw", { detail: ns / 1_000_000 });
      gl.deleteQuery(query);
    };
    requestAnimationFrame(poll);
  };
}

export function editorFrameRendered() {
  if (!awaitingFrame) return;
  awaitingFrame = false;
  markEditorPerformance("frame");
}
