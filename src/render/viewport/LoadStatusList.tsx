import { useEffect, useState, useSyncExternalStore } from "react";
import { formatNumber, t } from "../../i18n";
import { loadTasks, subscribeLoadTasks } from "../../loadStatus";

// What is loading, with how long each step has taken - for editors and dev
// builds only (a player sees the bare loading screen). `floating`: shown over
// the running game, only while something is still going on.
export function LoadStatusList({ floating = false }: { floating?: boolean }) {
  const tasks = useSyncExternalStore(subscribeLoadTasks, loadTasks);
  const [now, setNow] = useState(() => performance.now());
  const active = tasks.filter(task => task.endedAt === undefined);
  const busy = active.length > 0;
  useEffect(() => {
    setNow(performance.now());
    if (!busy) return;
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, [busy]);
  if (floating && !busy) return null;
  const done = tasks.filter(task => task.endedAt !== undefined);
  const seconds = (ms: number) => t("load.seconds", { s: formatNumber(Math.max(0, ms) / 1000, 1) });
  const shown = floating ? active : [...done.slice(-4), ...active];
  return (
    <div className={floating
      ? "pointer-events-none absolute left-1/2 top-12 z-20 -translate-x-1/2 rounded bg-black/70 px-3 py-1.5 font-mono text-[11px] text-green-300"
      : "pointer-events-none flex flex-col items-center font-mono text-[11px] text-green-600"}>
      {shown.map(task => (
        <div key={task.id} className={task.endedAt === undefined ? "text-green-300" : "opacity-60"}>
          {t(task.key, task.values)} · {seconds((task.endedAt ?? now) - task.startedAt)}
        </div>
      ))}
    </div>
  );
}
