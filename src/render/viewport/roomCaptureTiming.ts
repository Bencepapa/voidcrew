const enabled = import.meta.env.DEV && typeof location !== "undefined" &&
  new URLSearchParams(location.search).get("roomCapturePerf") === "1";

export function timeRoomCapture(phase: "faces" | "filter" | "total", faceSize: number) {
  if (!enabled) return;
  const start = performance.now();
  return () => performance.measure(`voidcrew:room-capture:${phase}`, {
    start, end: performance.now(), detail: { faceSize },
  });
}
