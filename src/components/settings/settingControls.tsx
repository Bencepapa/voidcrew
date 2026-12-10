import { useEffect, useState, type ReactNode } from "react";
import { t } from "../../i18n";
import type { searchAnchor } from "../../search/searchAnchor";

type FieldProps = { label: string; title?: string; anchor?: ReturnType<typeof searchAnchor> };

function Row({ label, title, children }: FieldProps & { children: ReactNode }) {
  return <label className="player-settings-row" title={title}><span>{label}</span>{children}</label>;
}

export function Check({ label, value, onChange, title, anchor }: FieldProps & { value: boolean; onChange: (v: boolean) => void }) {
  return <Row label={label} title={title}><input type="checkbox" {...anchor} checked={value} onChange={(e) => onChange(e.target.checked)} /></Row>;
}

export function Slider({ label, value, min, max, step, show, onChange, title, anchor }: FieldProps & {
  value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <Row label={label} title={title}>
      <input type="range" {...anchor} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{show(value)}</output>
    </Row>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange, title, anchor }: FieldProps & {
  value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <Row label={label} title={title}>
      <select {...anchor} value={String(value)} onChange={(e) => {
        const picked = options.find(([v]) => String(v) === e.target.value);
        if (picked) onChange(picked[0]);
      }}>
        {options.map(([v, text]) => <option key={String(v)} value={String(v)}>{text}</option>)}
      </select>
    </Row>
  );
}

export function Advanced({ children, anchor }: { children: ReactNode; anchor: ReturnType<typeof searchAnchor> }) {
  return (
    <details className="player-settings-advanced">
      <summary {...anchor}>{t("fantasyUi.advanced")}</summary>
      <div className="player-settings-advanced-body">{children}</div>
    </details>
  );
}

export function useFullscreen() {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const update = () => setOn(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  const set = (want: boolean) => {
    const done = want ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.();
    done?.catch(() => setOn(!!document.fullscreenElement));
  };
  return [on, set] as const;
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;
