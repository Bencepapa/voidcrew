import { t } from "../../i18n";
import { readRoomCaptureHeight, ROOM_CAPTURE_HEIGHTS } from "../../game/roomCaptureHeight";
import { searchAnchor } from "../../search/searchAnchor";
import type { EditorBarProps } from "../EditorBar";
import { GraphicsOff } from "../GraphicsOff";

export function MapReflectionFields({
  mapLook, defaultRoomReflections, onMapLook, settings, captureHeight,
}: Pick<EditorBarProps, "mapLook" | "defaultRoomReflections" | "onMapLook"> & {
  settings: EditorBarProps["renderSettings"];
  captureHeight: EditorBarProps["roomCaptureHeight"];
}) {
  const off = settings.reflectionMode === "off";
  return <>
    <label className="flex items-center gap-1">
      <input type="checkbox" {...searchAnchor("setting.reflections.room")} checked={mapLook.roomReflections ?? defaultRoomReflections}
        onChange={event => onMapLook({ roomReflections: event.target.checked })} />
      {t("editorBar.roomReflections")}
    </label>
    <label className="flex items-center gap-1">
      {t("editorBar.roomCaptureHeight")}
      <select {...searchAnchor("setting.reflections.captureHeight")}
        className="min-w-0 bg-neutral-800 border border-neutral-700 px-1"
        value={captureHeight.value}
        onChange={event => captureHeight.onChange(readRoomCaptureHeight(event.target.value) ?? "middle")}>
        {ROOM_CAPTURE_HEIGHTS.map(mode => <option key={mode} value={mode}>{t(`editorBar.roomCaptureHeight.${mode}`)}</option>)}
      </select>
    </label>
    {off && <GraphicsOff />}
    <label className="flex items-center gap-1">
      <input type="checkbox" {...searchAnchor("setting.reflections.ssr")} checked={mapLook.surfaceSsr ?? false}
        onChange={event => onMapLook({ surfaceSsr: event.target.checked })} />
      {t("editorBar.surfaceSsr")}
    </label>
    {(off || !settings.surfaceSsr) && <GraphicsOff />}
  </>;
}
