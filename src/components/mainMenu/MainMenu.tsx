// The main menu: the first thing on a page, and over the paused game (Escape, or the settings window's button).
import { useEffect, useRef, useState, type CSSProperties, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { CREDITS } from "../../credits";
import { useMeta } from "../../game/meta";
import { useEditorAvailable, usePlayActive } from "../../game/playMode";
import { hasProgress, loadSave, startNewGame, useSaveList } from "../../game/save/saveGame";
import type { GameMap } from "../../game/types";
import { WORLDS } from "../../game/worlds";
import { t, useLang } from "../../i18n";
import { SettingsSaves } from "../settings/SettingsSaves";
import { closeMainMenu } from "./mainMenuState";
import { MenuMaps } from "./MenuMaps";
import { exitTo, useMenuExit } from "./menuMotion";
import { MenuSettings, type MenuSettingsProps } from "./MenuSettings";
import "./mainMenu.css";

type Page = "save" | "load" | "settings" | "credits" | "maps";

interface Props extends MenuSettingsProps {
  // a game is on, under the menu
  begun: boolean;
  // into the game as this browser last had it, when there is no save to go on from
  onEnter: () => void;
  // a new game without starting the page anew (unset: the page starts anew)
  onNew?: () => void;
  // editors only: into the map editor, or straight onto a map
  onEdit: () => void;
  onOpenMap: (map: GameMap) => void;
}

const stop = (event: SyntheticEvent) => event.stopPropagation();

export function MainMenu({ world, begun, onEnter, onNew, onEdit, onOpenMap, settings, onSettings }: Props) {
  useLang();
  useMeta();
  const playing = usePlayActive();
  const editor = useEditorAvailable();
  // the title picture waits for a tap before the menu comes over it (only as a page opens, and only where there is a picture)
  const [tapped, setTapped] = useState(false);
  const art = !begun && world === "fantasy" ? `url(${import.meta.env.BASE_URL}title/fantasy.webp)` : undefined;
  const waiting = !!art && !tapped;
  const [page, setPage] = useState<Page | null>(null);
  const [asked, setAsked] = useState(false);
  const { exit, move, stay } = useMenuExit();
  const leaving = exit !== null;
  const turnTo = (next: Page | null) => move(exitTo(page, next), () => setPage(next));
  const close = (then: () => void) => move("all", then);
  const saves = useSaveList().filter(save => save.world === world);
  const { loop, name } = WORLDS[world];
  // (a ship crew goes back to its base, unless a run was cut short)
  const last = loop === "ship" ? saves.find(save => save.kind === "auto") : saves[0];
  const canContinue = begun || !!last || hasProgress(world);

  const box = useRef<HTMLDivElement>(null);
  // (again once the saves are read, and Continue comes to the top)
  useEffect(() => { box.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true }); }, [page, canContinue, waiting]);
  // (the keys are the menu's: none of them reaches the game)
  const onKey = useRef<(event: KeyboardEvent) => void>(() => {});
  onKey.current = event => {
    event.stopImmediatePropagation();
    if (event.key === "Escape" && !event.repeat) {
      if (page) turnTo(null);
      else if (begun) close(closeMainMenu);
    }
    if (event.key === "Tab" && editor && !event.repeat && !(event.target instanceof HTMLElement && event.target.matches("input, select, summary"))) {
      event.preventDefault();
      close(onEdit);
      return;
    }
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step || (event.target instanceof HTMLElement && event.target.matches("input, select, textarea"))) return;
    event.preventDefault();
    const buttons = [...box.current!.querySelectorAll<HTMLElement>("button:not(:disabled)")];
    buttons[(buttons.indexOf(document.activeElement as HTMLElement) + step + buttons.length) % buttons.length]?.focus();
  };
  useEffect(() => {
    const down = (event: KeyboardEvent) => onKey.current(event);
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, []);

  const leave = (work: () => Promise<unknown>) => close(() => {
    work().catch(error => { console.warn("[menu]", error); stay(); });
  });
  const goOn = () => {
    if (begun) close(closeMainMenu);
    else if (last) leave(() => loadSave(last, null));
    else close(onEnter);
  };
  const newGame = () => {
    if (!asked && canContinue) setAsked(true);
    else if (onNew) close(onNew);
    else leave(() => startNewGame(world, begun && playing));
  };
  const item = (label: string, onClick: () => void, disabled = false) =>
    <button type="button" className="main-menu-item" disabled={disabled || leaving} onClick={onClick}>{label}</button>;

  return createPortal(
    <div className={`main-menu ${world}`} role="dialog" aria-modal="true" aria-label={t("menu.title")} data-begun={begun || undefined} data-art={art ? true : undefined} data-waiting={waiting || undefined}
      data-page={page ?? undefined} data-exit={exit ?? undefined}
      style={art ? { "--menu-art": art } as CSSProperties : undefined}
      onPointerDown={stop} onPointerUp={stop} onPointerMove={stop} onClick={stop} onWheel={stop}>
      {art && <div className="main-menu-art"/>}
      {!waiting && <div className="main-menu-shade"/>}
      <div ref={box} className="main-menu-box">
        {waiting ? <button type="button" className="main-menu-tap" onClick={() => move("left", () => setTapped(true))}><h1>{name}</h1><span>{t("menu.tap")}</span></button> : <>
        <h1>{name}</h1>
        {!page && (
          <nav>
            {canContinue && item(t("menu.continue"), goOn)}
            {item(t(asked ? "menu.newSure" : "menu.new"), newGame)}
            {asked && <p>{t("menu.newNote")}</p>}
            {begun && item(t("menu.save"), () => turnTo("save"))}
            {item(t("menu.load"), () => turnTo("load"), !saves.length)}
            {item(t("fantasyUi.settings"), () => turnTo("settings"))}
            {item(t("menu.credits"), () => turnTo("credits"))}
            {editor && <div className="main-menu-tools">
              {item(t("menu.editor"), () => close(onEdit))}
              {item(t("menu.maps"), () => turnTo("maps"))}
            </div>}
          </nav>
        )}
        {page && (
          <section>
            <h2>{t(page === "settings" ? "fantasyUi.settings" : `menu.${page}`)}</h2>
            {page === "maps" ? <MenuMaps world={world} onOpen={map => close(() => onOpenMap(map))} />
              : page === "settings" ? <MenuSettings world={world} settings={settings} onSettings={onSettings} /> : <div className="main-menu-page">
              {page === "credits"
                ? CREDITS.map(({ heading, names }) => <div key={heading}><h3>{t(heading)}</h3>{names.map(who => <p key={who}>{who}</p>)}</div>)
                : <SettingsSaves world={world} only={page} begun={begun} />}
            </div>}
            {item(t("menu.back"), () => turnTo(null))}
          </section>
        )}
        </>}
      </div>
    </div>,
    document.body,
  );
}
