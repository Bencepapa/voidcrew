import { t } from "../i18n";

// under a map's switch that the Graphics settings hold back (the switch still saves the map's wish)
export function GraphicsOff() {
  return <div className="text-[10px] text-neutral-500">{t("inspector.offByGraphics")}</div>;
}
