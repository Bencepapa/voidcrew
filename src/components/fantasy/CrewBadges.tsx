// A crewmate's class icon and status-effect icons (the concept's round class pictures, s7-*; the effects as glyphs).
import { useEffect, useState } from "react";
import { t, type Key } from "../../i18n";
import { gameClock } from "../../game/clock";
import { EFFECT_INFO, effectsOf, useEffects } from "../../game/statusEffects";
import type { Crewmate } from "../../game/types";
import { fantasyArt } from "./fantasyArt";

const BY_ID: Record<string, string> = { balzaali: "s7-02", bolondos: "s7-00", simon: "s7-01", elara: "s7-03", ilona: "s7-03" };
const BY_ROLE: [RegExp, string][] = [
  [/necro|mage|wizard|sorc|varázs|mágus/i, "s7-02"], [/archer|ranger|íjász/i, "s7-03"], [/alchem|herb/i, "s7-05"],
  [/rogue|thief|tolvaj|assassin/i, "s7-07"], [/knight|paladin|lovag|guard|őr/i, "s7-06"], [/barbar|axe|bárd/i, "s7-01"], [/warrior|fighter|harcos|skelet/i, "s7-00"],
];
export const classIcon = (c: Crewmate): string => BY_ID[c.id] ?? BY_ROLE.find(([re]) => re.test(c.role))?.[1] ?? "s7-06";

export function ClassIcon({ c, x, y, size = 38 }: { c: Crewmate; x: number; y: number; size?: number }) {
  return <img className="fui-classicon" src={fantasyArt(classIcon(c))} alt="" style={{ left: x, top: y, width: size, height: size }} />;
}

// the effects now on a crewmate, in a row of icons from (x, y)
export function StatusIcons({ id, x, y }: { id: string; x: number; y: number }) {
  useEffects();
  const now = gameClock.now();
  const list = effectsOf(id).filter((e) => e.until > now);
  if (!list.length) return null;
  return (
    <>
      {list.map((e, k) => (
        <span key={e.kind} className="fui-status" role="img" aria-label={t(`fantasyUi.effect.${e.kind}` as Key)} style={{ left: x + k * 34, top: y }}>{EFFECT_INFO[e.kind].glyph}</span>
      ))}
    </>
  );
}

// the sheet's lines: what each effect is and how long it lasts
export function StatusLines({ id }: { id: string }) {
  useEffects();
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(timer); }, []);
  const now = gameClock.now();
  const list = effectsOf(id).filter((e) => e.until > now);
  if (!list.length) return <>{t("fantasyUi.noEffects")}</>;
  return (
    <>
      {list.map((e) => {
        const effect = t(`fantasyUi.effect.${e.kind}` as Key), s = Math.ceil((e.until - now) / 1000);
        return <div key={e.kind}>{EFFECT_INFO[e.kind].glyph} {EFFECT_INFO[e.kind].hurts ? t("fantasyUi.effect.lineHurt", { effect, n: e.power, s }) : t("fantasyUi.effect.line", { effect, s })}</div>;
      })}
    </>
  );
}