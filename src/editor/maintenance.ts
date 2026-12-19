// Maintenance mode: while public/maintenance.json says so, nothing is written to the shared store (reading goes on).
// The file is served with the site, so it is switched by a commit and a deploy and costs the store nothing.
// (Pages opened before this existed don't ask it: supabase/maintenance-on.sql locks the store itself against those.)
import { useEffect, useSyncExternalStore } from "react";
import { isStoreWrite, readMaintenance } from "./maintenanceRules";

const CHECK_MS = 60_000;
let active = false;
const listeners = new Set<() => void>();

async function check(): Promise<boolean> {
  try {
    const res = await fetch(import.meta.env.BASE_URL + "maintenance.json", { cache: "no-store" });
    // (no file is no maintenance; a failed request keeps the last answer)
    const next = res.ok ? readMaintenance(await res.text()) : res.status === 404 ? false : active;
    if (next !== active) {
      active = next;
      listeners.forEach((listener) => listener());
    }
  } catch {
    /* offline: the last answer stands */
  }
  return active;
}

/** Whether this store request has to be refused. Asks the file again before every write. */
export async function blockedByMaintenance(path: string, method?: string): Promise<boolean> {
  return isStoreWrite(path, method) && await check();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useMaintenance(watch: boolean): boolean {
  useEffect(() => {
    if (!watch) return;
    void check();
    const timer = window.setInterval(() => void check(), CHECK_MS);
    return () => window.clearInterval(timer);
  }, [watch]);
  return useSyncExternalStore(subscribe, () => active) && watch;
}
