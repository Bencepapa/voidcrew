import { createPortal } from "react-dom";
import { t } from "../i18n";
import { useMaintenance } from "./maintenance";
import { sharedConfigured } from "./sharedAuth";

/** The editor's yellow warning while the store takes no writes; above the full-screen panels too. */
export function MaintenanceNotice({ editor }: { editor: boolean }) {
  if (!useMaintenance(editor && sharedConfigured)) return null;
  return createPortal(
    <div role="status" className="pointer-events-none fixed left-1/2 top-14 z-[200] w-max max-w-[94vw] -translate-x-1/2 rounded border border-amber-400 bg-neutral-950 px-3 py-2 text-xs text-amber-200 shadow-xl">
      {t("editorShell.maintenance.notice")}
    </div>,
    document.body,
  );
}
