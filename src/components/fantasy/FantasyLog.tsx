// The fantasy screen's message log: the whole history, scrolled to the newest line.
import { useEffect, useRef } from "react";
import type { LogEntry } from "../../game/useGameState";

export function FantasyLog({ log }: { log: LogEntry[] }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [log]);
  return (
    <div ref={box} className="fui-log" role="log">
      {log.map((entry) => (
        <div key={entry.id} className={entry.kind ?? "info"}>&gt; {entry.text}</div>
      ))}
    </div>
  );
}
