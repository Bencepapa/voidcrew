import { t, useLang } from "../i18n";
import type { SelectionMode } from "./useMultiSelection";

export function SelectionModeBar({ mode, count, onMode }: {
  mode: SelectionMode;
  count: number;
  onMode: (mode: SelectionMode) => void;
}) {
  useLang();
  return (
    <div role="group" aria-label={t("area.selectionMode")} className="flex flex-wrap items-center gap-1">
      {(["entities", "area"] as const).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => { if (mode !== value) onMode(value); }}
          className={`border rounded-sm px-2 py-0.5 ${mode === value ? "border-cyan-400 bg-cyan-400/20 text-cyan-200" : "border-neutral-600 text-neutral-300 hover:bg-neutral-800"}`}
        >
          {t(`area.mode.${value}`)}
        </button>
      ))}
      {mode === "entities" && <span className="text-cyan-200" aria-live="polite">{t("area.entityCount", { count })}</span>}
    </div>
  );
}
