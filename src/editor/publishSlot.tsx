import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

// The Publish buttons' fixed place: a header that never scrolls provides its node, and a panel wraps its own button in
// <PublishSlot> (the handlers stay with the panel). Without such a header the button stays where it is written.
// (a portalled button leaves the panel's <fieldset>, so it has to carry its own `disabled`)
export const PublishSlotContext = createContext<HTMLElement | null>(null);

export function PublishSlot({ children }: { children: ReactNode }) {
  const node = useContext(PublishSlotContext);
  return node ? createPortal(children, node) : <>{children}</>;
}
