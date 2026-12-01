import { useEffect } from "react";
import { t } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";
import { AREA, GENERAL, SELECTION, TOOLS, VIEW, shortcutRowId, type Group } from "./shortcutRows";
import { neutralStyle } from "./inspector/parts";

function GroupBlock({ group }: { group: Group }) {
  return (
    <section>
      <h3 className="mb-1 border-b border-neutral-800 pb-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-200">{t(group.title)}</h3>
      <dl className="grid gap-y-0.5 text-xs [grid-template-columns:minmax(5.5rem,auto)_1fr]">
        {group.rows.map(([keys, text]) => (
          <div key={text} {...searchAnchor(shortcutRowId(text))} tabIndex={-1} className="col-span-2 grid grid-cols-subgrid gap-x-3 rounded-sm">
            <dt>
              <kbd className="rounded-sm border border-neutral-700 bg-neutral-900 px-1 py-0.5 font-mono text-[10px] text-neutral-200">{keys}</kbd>
            </dt>
            <dd className="text-neutral-300">{t(text)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// A modal panel over the editor: Escape or a click outside closes it (the ? key
// and the top bar's button open it - see App).
export function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("editorShell.shortcutsTitle")}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-2"
      style={neutralStyle}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <section className="max-h-[85vh] w-[min(42rem,94vw)] overflow-auto rounded-lg border-2 border-neutral-500 bg-neutral-950 p-5 text-left text-sm text-white shadow-2xl">
        <header className="mb-4 flex items-center justify-between border-b border-neutral-700 pb-3">
          <strong>{t("editorShell.shortcutsTitle")}</strong>
          <button
            type="button"
            className="rounded border border-neutral-500 bg-neutral-800 px-3 py-1 text-xs hover:border-amber-400 hover:bg-neutral-700"
            onClick={onClose}
            aria-label={t("editorShell.shortcutsClose")}
          >
            ×
          </button>
        </header>
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <GroupBlock group={GENERAL} />
            <GroupBlock group={VIEW} />
          </div>
          <GroupBlock group={SELECTION} />
          <GroupBlock group={AREA} />
          <h4 className="text-[11px] font-semibold uppercase tracking-widest text-neutral-500">{t("editorShell.shortcutsTools")}</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            {TOOLS.map((group) => (
              <GroupBlock key={group.title} group={group} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
