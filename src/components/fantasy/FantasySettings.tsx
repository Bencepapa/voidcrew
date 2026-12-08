// The fantasy Settings window: a dark panel over the game (the world stands still while it is open, see
// App.tsx), tabs Graphics / Audio / Gameplay, Esc or Done closes it. The footer opens the Debug panel.
import { useEffect, useState, type ReactNode } from "react";
import { t } from "../../i18n";
import { setFantasyUiPrefs, useFantasyUiPrefs, FANTASY_UI_DEFAULTS, type MobileGui, type PanelMode } from "../../game/fantasyUiPrefs";
import { setFantasyUiState } from "./fantasyUiState";

const TABS = ["graphics", "audio", "gameplay"] as const;
type Tab = (typeof TABS)[number];

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return <label className="fui-row"><span>{label}</span>{children}</label>;
}

function Gameplay() {
  const prefs = useFantasyUiPrefs();
  return (
    <>
      <Row label={t("fantasyUi.arrows")}>
        <input type="checkbox" checked={prefs.arrows} onChange={(e) => setFantasyUiPrefs({ arrows: e.target.checked })} />
      </Row>
      <Row label={t("fantasyUi.panels")}>
        <select value={prefs.panels} onChange={(e) => setFantasyUiPrefs({ panels: e.target.value as PanelMode })}>
          <option value="full">{t("fantasyUi.panels.full")}</option>
          <option value="dock">{t("fantasyUi.panels.dock")}</option>
          <option value="compact">{t("fantasyUi.panels.compact")}</option>
        </select>
      </Row>
      <Row label={t("fantasyUi.mobileGui")}>
        <select value={prefs.mobileGui} onChange={(e) => setFantasyUiPrefs({ mobileGui: e.target.value as MobileGui })}>
          <option value="auto">{t("fantasyUi.mobileGui.auto")}</option>
          <option value="on">{t("fantasyUi.on")}</option>
          <option value="off">{t("fantasyUi.off")}</option>
        </select>
      </Row>
    </>
  );
}

export function FantasySettings({ stageW }: { stageW: number }) {
  const [tab, setTab] = useState<Tab>("graphics");
  const close = () => setFantasyUiState({ settingsOpen: false });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  const x = (stageW - 1100) / 2;
  return (
    <>
      <div className="fui-shade" onClick={close} />
      <div className="fui-panel fui-window" role="dialog" aria-label={t("fantasyUi.settings")} style={{ left: x, top: 70, width: 1100, height: 940 }}>
        <div className="fui-title">{t("fantasyUi.settings")}</div>
        <button type="button" className="fui-btn fui-close" onClick={close} aria-label={t("dialog.close")}>✕</button>
        <div className="fui-tabs">
          {TABS.map((name) => (
            <button key={name} type="button" className={`fui-btn${tab === name ? " on" : ""}`} onClick={() => setTab(name)}>
              {t(`fantasyUi.tab.${name}`)}
            </button>
          ))}
        </div>
        <div className="fui-form">
          {tab === "gameplay" ? <Gameplay /> : <div className="fui-note">{t("fantasyUi.comingSoon")}</div>}
        </div>
        <div className="fui-footer">
          <button type="button" className="fui-btn" onClick={() => setFantasyUiPrefs(FANTASY_UI_DEFAULTS)}>{t("fantasyUi.defaults")}</button>
          <button type="button" className="fui-btn" onClick={() => setFantasyUiState({ settingsOpen: false, debugOpen: true })}>{t("fantasyUi.debug")}</button>
          <button type="button" className="fui-btn on" onClick={close}>{t("fantasyUi.done")}</button>
        </div>
      </div>
    </>
  );
}
