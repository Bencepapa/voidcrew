let destination: CanvasRenderingContext2D | undefined;

export function attachScenePreviewCanvas(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) return;
  destination = context;
  return () => { if (destination === context) destination = undefined; };
}

export function copyScenePreviewFrame(source: HTMLCanvasElement) {
  if (!destination || !source.width || !source.height) return;
  const canvas = destination.canvas;
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, Math.round(width * source.height / source.width));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  destination.drawImage(source, 0, 0, width, height);
}
