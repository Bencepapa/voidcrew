import { useLayoutEffect, useRef, useState } from "react";

// The 3D view is drawn once, into a host element of its own (see App: a portal at a fixed place in its tree), and
// that element is moved into whichever layout is up - the editor's, the fantasy screen, the compact one. Rendered in
// each layout's own place instead, switching layouts (Tab into the editor and out) would unmount the view and build
// its whole scene again: every texture, relief wall and shader, seconds of loading for a change of panels.
//
// (React events from inside the view bubble along React's tree, to the portal's place, not to the layout around the
// slot: App wraps the view in its own input handlers for that.)
export function useViewportHost(): HTMLDivElement {
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.style.position = "absolute";
    el.style.inset = "0";
    return el;
  });
  return host;
}

// Where a layout shows the view: the host moves in while the slot is up.
export function ViewportSlot({ host }: { host: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const slot = ref.current;
    if (!slot) return;
    slot.appendChild(host);
    return () => {
      if (host.parentNode === slot) slot.removeChild(host);
    };
  }, [host]);
  return <div ref={ref} className="contents" />;
}
