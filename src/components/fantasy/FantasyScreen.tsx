// The fantasy world's game screen (concept/fantasy-ui-implementation-plan.md): left column (title, map,
// book, mode buttons), the 3D view, the crew cards on the right, the log and the context buttons or the
// movement arrows. The panels are drawn in the mockup's logical pixels and scaled as one (CSS zoom); the
// view is a real-pixel box with `contain`, so the popups' fixed boxes stay inside it and the canvas is
// never CSS-scaled.
import { useEffect, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { t } from "../../i18n";
import { fantasyLayout, toPx, type Rect } from "./fantasyLayout";
import { resolveMobileGui, useFantasyUiPrefs } from "../../game/fantasyUiPrefs";
import { setWorldDragHook } from "../slotDrag";
import { closePanels, openBagForDrag, restoreAfterDrag, panelsIn, fantasyUiState, pickMode, setFantasyUiState, setShopHost, showCrew, useFantasyUiState, type BookMode } from "./fantasyUiState";
import { setViewShift } from "../../render/viewport/viewShift";
import { fantasyArt } from "./fantasyArt";
import { FantasySettings } from "./FantasySettings";
import { useFullscreen } from "../settings/settingControls";
import { FantasyBook } from "./FantasyBook";
import { FantasyWorkshop } from "./FantasyWorkshop";
import { FantasyItemSheet } from "./FantasyItemSheet";
import { CharacterSheet, CrewCards, MiniCrew, type CrewProps } from "./FantasyCrew";
import type { ViewportSettings } from "../GameViewport";
import { OrderHint } from "./OrderHint";
import { useWindowSize } from "./useWindowSize";
import "./fantasy.css";

const at = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });

export interface FantasyScreenProps {
  title: string;
  viewport: ReactNode; // the GameViewport
  // the story hides the interface: during a scene, or for a walk between two (then the arrows stay)
  storyHides?: "scene" | "walk";
  viewLayer: ReactNode; // joysticks, overlays, fps: drawn inside the view's box
  viewInput: HTMLAttributes<HTMLDivElement>;
  minimap: ReactNode;
  // the whole map (M, or a click on the minimap): drawn over the 3D view
  bigMinimap: ReactNode;
  // when the party was last hurt (performance.now(); 0: never): the crew cards fade for a few seconds after
  hurtAt?: number;
  crew: CrewProps;
  // the hint on rearranging the party is up; it calls this when it has done its work
  onOrderHintDone?: () => void;
  log: ReactNode;
  debugPanel: ReactNode;
  settings: ViewportSettings;
  onSettings: (next: ViewportSettings) => void;
  viewBase: ViewportSettings;
  useLabel: string;
  onUse: () => void;
  // a spell cast from the spell book (false: not now)
  onCast: (spell: string) => boolean;
  // the Rest button: the mana comes back (false: not now)
  onRest: () => boolean;
  onJumpDown?: () => void;
  onTurnLeft: () => void;
  onForward: () => void;
  onTurnRight: () => void;
  onStrafeLeft: () => void;
  onBack: () => void;
  onStrafeRight: () => void;
}

const MODES: [BookMode, string][] = [["spells", "s3-06"], ["journal", "s3-07"], ["bag", "s3-08"], ["workshop", "s3-09"]];

export function FantasyScreen(p: FantasyScreenProps) {
  const win = useWindowSize();
  const prefs = useFantasyUiPrefs();
  const ui = useFantasyUiState();
  const [sheet, setSheet] = useState<number | null>(null);
  const [logBig, setLogBig] = useState(false);
  const [bigMap, setBigMap] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "m" || e.key === "M") setBigMap((v) => !v);
      else if (e.key === "h" || e.key === "H") setFantasyUiState({ uiHidden: !fantasyUiState().uiHidden });
      else if (e.key === "Escape") setBigMap(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const open = panelsIn(prefs.panels);
  const hidden = ui.uiHidden || !!p.storyHides;
  // (hidden: the compact layout with every panel shut, the 3D view fills the screen)
  const l = fantasyLayout({ winW: win.w, winH: win.h, arrows: prefs.arrows, panels: hidden ? "compact" : prefs.panels, open: hidden ? { left: false, right: false, side: "right" } : open, floatArrows: prefs.floatArrows, uiScale: prefs.uiScale, hideUi: hidden });
  // the crew cards fade while fighting (in the layouts where they lie over the view)
  const [, tick] = useState(0);
  const fightNow = (p.hurtAt ?? 0) > 0 && performance.now() - (p.hurtAt ?? 0) < 5000;
  useEffect(() => {
    if (!fightNow) return;
    const timer = window.setTimeout(() => tick((n) => n + 1), 5100 - (performance.now() - (p.hurtAt ?? 0)));
    return () => window.clearTimeout(timer);
  }, [p.hurtAt, fightNow]);
  const fade = prefs.panels !== "full" && (fightNow || p.crew.aiming !== null);
  const [fullscreen, setFullscreen] = useFullscreen();
  const native = typeof window !== "undefined" && !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
  const view = toPx(l.view, l.scale);
  const mobile = resolveMobileGui(prefs.mobileGui, { coarse: typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, width: win.w, height: win.h });
  // a press on the view closes the sliding panels: a DOM listener, as the 3D view is a portal (see ViewportSlot)
  // whose React events never pass through this box
  const [viewBox, setViewBox] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!viewBox || !l.sliding) return;
    const close = () => closePanels();
    viewBox.addEventListener("pointerdown", close, true);
    return () => viewBox.removeEventListener("pointerdown", close, true);
  }, [viewBox, l.sliding]);
  useEffect(() => setViewShift(l.shift * l.scale), [l.shift, l.scale]);
  useEffect(() => () => setViewShift(0), []);
  // (a world item grabbed in the 3D view opens the backpack until it is let go)
  useEffect(() => {
    setWorldDragHook({ start: openBagForDrag, end: restoreAfterDrag });
    return () => setWorldDragHook(null);
  }, []);
  const arrows: [string, () => void, string][] = [
    ["s3-00", p.onTurnLeft, t("fantasyUi.turnLeft")],
    ["s3-01", p.onForward, t("fantasyUi.forward")],
    ["s3-02", p.onTurnRight, t("fantasyUi.turnRight")],
    ["s3-03", p.onStrafeLeft, t("fantasyUi.strafeLeft")],
    ["s3-04", p.onBack, t("fantasyUi.back")],
    ["s3-05", p.onStrafeRight, t("fantasyUi.strafeRight")],
  ];
  const gear = (x: number, y: number, s: number) => (
    <button type="button" className="fui-btn fui-gear" style={{ left: x, top: y, width: s, height: s }}
      title={t("fantasyUi.settings")} aria-label={t("fantasyUi.settings")} onClick={() => setFantasyUiState({ settingsOpen: true })}>
      <img src={fantasyArt("s3-10")} alt="" />
    </button>
  );
  const modeButton = ([mode, icon]: [BookMode, string], style: CSSProperties) => (
    <button key={mode} type="button" className={`fui-btn${ui.mode === mode && l.leftOpen ? " on" : ""}`} style={style}
      title={t(`fantasyUi.mode.${mode}`)} aria-label={t(`fantasyUi.mode.${mode}`)}
      aria-pressed={ui.mode === mode && l.leftOpen} onClick={() => pickMode(mode)}>
      <img src={fantasyArt(icon)} alt="" />
    </button>
  );
  // (the sliding layouts: the sheet only with the crew panel)
  const sheetShown = sheet !== null && l.rightOpen;
  return (
    <div className="fui-root fixed inset-0 overflow-hidden" style={{ backgroundSize: `${420 * l.scale}px` }}>
      <div ref={setViewBox} className="fui-view" style={{ left: view.x, top: view.y, width: view.w, height: view.h }} {...p.viewInput}>
        {p.viewport}
        {p.viewLayer}
      </div>
      <div data-hud className={`fui${mobile ? " mobile" : ""}${hidden ? " uihide" : ""}${p.storyHides === "walk" && !ui.uiHidden ? " uiwalk" : ""}${fade ? " cardfade" : ""}`} style={{ zoom: l.scale, width: l.stageW, height: l.stageH }}>
        <div className="fui-viewframe" style={at(l.view)} />
        <div className="fui-logbox" style={at(logBig ? { x: l.view.x, y: l.view.y + l.view.h * 0.35, w: l.view.w, h: l.view.h * 0.65 } : l.log)}>
          {p.log}
          <button type="button" className="fui-logsize" title={t(logBig ? "fantasyUi.logSmall" : "fantasyUi.logBig")} aria-label={t(logBig ? "fantasyUi.logSmall" : "fantasyUi.logBig")}
            onClick={() => setLogBig(!logBig)}>{logBig ? "▾" : "▴"}</button>
        </div>
        {l.leftOpen ? (
          <>
            {l.sliding && <div className="fui-drawer" style={at(l.left)} />}
            {gear(4, 4, 56)}
            <div className="fui-plaque" style={{ left: 64, top: 6, width: 330, height: 54 }}>{p.title}</div>
            {ui.mode === "workshop" ? (
              <div className="fui-bookbox" style={at({ x: 0, y: l.map.y, w: l.book.w, h: l.book.y + l.book.h - l.map.y })}>
                <FantasyWorkshop height={l.book.y + l.book.h - l.map.y} />
              </div>
            ) : (
              <>
                <div className="fui-map" style={at({ ...l.map, x: 6, w: 388 })} onClick={() => setBigMap(true)}>{p.minimap}</div>
                <div className="fui-bookbox" style={at(l.book)}>
                  <FantasyBook mode={ui.mode} height={l.book.h} mobile={mobile} crew={p.crew.crew} onCast={p.onCast} />
                </div>
              </>
            )}
            {MODES.map((m, i) => modeButton(m, { left: 4 + i * 99, top: l.modeButtons.y + 4, width: 96, height: 132 }))}
          </>
        ) : (
          <>
            <div className="fui-map" style={{ left: 10, top: 10, width: 300, height: 224 }} onClick={() => setBigMap(true)}>{p.minimap}</div>
            {gear(320, 14, 70)}
            {MODES.map((m, i) => modeButton(m, { left: 10, top: 250 + i * 126, width: 112, height: 122 }))}
          </>
        )}
        {l.rightOpen ? (
          <>
            {l.sliding && <div className="fui-drawer" style={at({ x: l.cards.x, y: 0, w: l.cards.w, h: l.stageH })} />}
            <div className={`fui-cards${fade ? " faded" : ""}`} style={at(l.cards)}><CrewCards {...p.crew} mobile={mobile} onSheet={setSheet} /></div>
          </>
        ) : (
          l.miniCrew && <MiniCrew {...p.crew} places={l.miniCrew} onOpen={showCrew} />
        )}
        {sheetShown && (
          <div className="fui-sheetbox" style={at({ x: l.cards.x, y: 0, w: l.cards.w, h: l.stageH })}>
            <CharacterSheet {...p.crew} index={sheet} height={l.stageH} onSheet={setSheet} />
          </div>
        )}
        {p.onOrderHintDone && !hidden && <OrderHint crew={p.crew.crew} cards={l.rightOpen ? l.cards : null} covered={sheetShown} onDone={p.onOrderHintDone} />}
        {bigMap && (
          <div className="fui-bigmap" style={at(l.view)} onClick={() => setBigMap(false)} role="dialog" aria-label={t("fantasyUi.bigMap")}>
            <div className="fui-bigmap-chart" style={{ width: Math.min(l.view.w, l.view.h) - 70, height: Math.min(l.view.w, l.view.h) - 70 }}>{p.bigMinimap}</div>
            <div className="fui-bigmap-hint">{p.title} · {t("fantasyUi.bigMapHint")}</div>
          </div>
        )}
        {!logBig && <FantasyItemSheet layout={l} />}
        <div className="fui-shophost" ref={setShopHost} style={{ left: 408, top: 8, width: 470, height: Math.min(l.view.h - 16, 780) }} />
        {l.floating && <div className="fui-backdrop" style={at(l.floating)} />}
        {l.context && (
          <div className="fui-context" style={at(l.context)}>
            <button type="button" className="fui-btn context" onClick={p.onUse}>{p.useLabel}</button>
            {p.onJumpDown && <button type="button" className="fui-btn context" onClick={p.onJumpDown}>{t("fantasyUi.jumpDown")}</button>}
            <button type="button" className="fui-btn context" title={t("fantasyUi.restTip")} onClick={p.onRest}>{t("fantasyUi.rest")}</button>
          </div>
        )}
        {l.arrowPad && (
          <div className="fui-arrows" style={at(l.arrowPad)}>
            {arrows.map(([icon, act, label], i) => (
              <button key={icon} type="button" className={`fui-btn arrow${l.floating ? " float" : ""}`} title={label} aria-label={label} onClick={act}
                style={{ left: (l.arrowPad!.w - 483) / 2 + (i % 3) * 161, top: (l.arrowPad!.h - 314) / 2 + Math.floor(i / 3) * 160, width: 158, height: 154 }}>
                <img src={fantasyArt(icon)} alt="" />
              </button>
            ))}
          </div>
        )}
        {!p.storyHides && <button type="button" className="fui-hidebtn" style={{ left: l.view.x + l.view.w - 66, top: l.view.y + 10 }} aria-label={t(hidden ? "fantasyUi.showUi" : "fantasyUi.hideUi")}
          onClick={() => setFantasyUiState({ uiHidden: !hidden })}>{hidden ? "◧" : "◱"}</button>}
        {mobile && !native && document.fullscreenEnabled && (
          <button type="button" className="fui-fsbtn" style={{ left: l.stageW - 72, top: l.stageH - 72 }} aria-label={t("fantasyUi.fullscreen")} onClick={() => setFullscreen(!fullscreen)}>{fullscreen ? "⤡" : "⤢"}</button>
        )}
        {ui.settingsOpen && <FantasySettings stageW={l.stageW} settings={p.settings} onSettings={p.onSettings} viewBase={p.viewBase} />}
      </div>
      {mobile && win.h > win.w && <div className="fui-rotate" role="alert">{t("fantasyUi.rotate")}</div>}
      {ui.debugOpen && (
        <div className="absolute right-2 top-2 bottom-2 z-50 w-[min(26rem,96vw)] overflow-auto border border-neutral-500 bg-neutral-950 p-2 font-sans shadow-xl">
          <button type="button" className="mb-2 w-full rounded border border-neutral-600 px-2 py-1 text-neutral-200" onClick={() => setFantasyUiState({ debugOpen: false })}>
            {t("editorShell.closeDebug")} ×
          </button>
          {p.debugPanel}
        </div>
      )}
    </div>
  );
}
