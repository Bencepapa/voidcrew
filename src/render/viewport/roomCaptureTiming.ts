const enabled = import.meta.env.DEV && typeof location !== "undefined" &&
  new URLSearchParams(location.search).get("roomCapturePerf") === "1";

export function timeRoomCapture(phase: "faces" | "face" | "filter" | "total" | "present" | "precompile-submit" | "precompile-wait" | "presentation-compile" | "filter-compile", faceSize: number) {
  if (!enabled) return;
  const start = performance.now();
  return (detail?: { face?: number; programsAdded: number }) => performance.measure(`voidcrew:room-capture:${phase}`, {
    start, end: performance.now(), detail: { faceSize, ...detail },
  });
}

let publishedSize: number | undefined;

export function noteRoomCapturePublished(faceSize: number) {
  if (enabled) publishedSize = faceSize;
}

export function timeRoomCapturePresentation() {
  if (publishedSize === undefined) return;
  const timer = timeRoomCapture("present", publishedSize);
  publishedSize = undefined;
  return timer;
}
