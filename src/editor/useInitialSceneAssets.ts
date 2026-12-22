import { useEffect, useRef, useState } from "react";
import { waitForInitialScene, watchDownloads } from "./initialSceneWait";
import { sharedProject } from "./sharedAuth";

type Load = () => Promise<void>;

export function useInitialSceneAssets(key: string | null, load: Load) {
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const request = useRef<{ key: string; work: Promise<void>; latest: Load } | null>(null);

  useEffect(() => {
    if (key === null) return;
    const previous = request.current;
    if (!previous || previous.key !== key) {
      request.current = { key, work: load().catch(console.warn), latest: load };
    } else if (previous.latest !== load) {
      previous.latest = load;
      previous.work = load().catch(console.warn);
    }
  }, [key, load]);

  useEffect(() => {
    const current = request.current;
    if (key === null || current?.key !== key) return;
    const stopWatching = watchDownloads(sharedProject ?? "");
    const cancel = waitForInitialScene(() => current.work, () => { stopWatching(); setReadyKey(key); });
    return () => { stopWatching(); cancel(); };
  }, [key]);

  return key !== null && readyKey !== key;
}
