import { t } from "../../i18n";
import { searchAnchor } from "../../search/searchAnchor";
import type { EditorBarProps } from "../EditorBar";

export function MapReflectionFields({
  mapLook, defaultRoomReflections, onMapLook,
}: Pick<EditorBarProps, "mapLook" | "defaultRoomReflections" | "onMapLook">) {
  return <>
    <label className="flex items-center gap-1">
      <input type="checkbox" {...searchAnchor("setting.reflections.room")} checked={mapLook.roomReflections ?? defaultRoomReflections}
        onChange={event => onMapLook({ roomReflections: event.target.checked })} />
      {t("editorBar.roomReflections")}
    </label>
    <label className="flex items-center gap-1">
      <input type="checkbox" {...searchAnchor("setting.reflections.ssr")} checked={mapLook.surfaceSsr ?? false}
        onChange={event => onMapLook({ surfaceSsr: event.target.checked })} />
      {t("editorBar.surfaceSsr")}
    </label>
  </>;
}
