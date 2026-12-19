// Full-screen panels hide the 3D view completely: while one holds this, the game's frame loop draws nothing.
let holds = 0;

export const renderingHeld = () => holds > 0;

/** Stops the game's drawing until the returned release is called. */
export function holdRendering(): () => void {
  holds++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds--;
  };
}
