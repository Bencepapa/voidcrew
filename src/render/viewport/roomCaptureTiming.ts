const enabled = import.meta.env.DEV && typeof location !== "undefined" &&
  new URLSearchParams(location.search).get("roomCapturePerf") === "1";

export function timeRoomCapture(phase: "faces" | "face" | "filter" | "total", faceSize: number) {
  if (!enabled) return;
  const start = performance.now();
  return (detail?: { face: number; programsAdded: number }) => performance.measure(`voidcrew:room-capture:${phase}`, {
    start, end: performance.now(), detail: { faceSize, ...detail },
  });
}
