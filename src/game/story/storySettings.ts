// Stored story preferences. The roll line is short by default; the Debug panel can make it success/fail only.
import { useSyncExternalStore } from "react";

const KEY = "voidcrew-story-verbose-rolls";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

let verbose = read();

export const getStoryRollVerbose = (): boolean => verbose;

export function setStoryRollVerbose(next: boolean) {
  if (next === verbose) return;
  verbose = next;
  try {
    localStorage.setItem(KEY, next ? "1" : "0");
  } catch {
    // (not kept)
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useStoryRollVerbose = (): boolean => useSyncExternalStore(subscribe, getStoryRollVerbose, getStoryRollVerbose);
