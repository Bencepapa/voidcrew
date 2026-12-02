import {
  BrickWall, Columns2, Compass, Frame, Globe, Grid2x2, House, Image, Layers, Link2, Moon, Package,
  Palette, PanelBottom, PanelTop, ScanLine, Sparkles, Square, Sun,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { t, type Key } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";
import { display } from "./assetDisplay";
import type { Sample } from "./AssetManager";

const ICON_BUTTON = "grid h-7 w-7 shrink-0 place-items-center rounded-sm border border-neutral-700 bg-neutral-800 text-neutral-300 transition-colors hover:bg-neutral-700 hover:text-neutral-100 aria-pressed:border-amber-400 aria-pressed:bg-amber-400/15 aria-pressed:text-amber-100 disabled:cursor-not-allowed disabled:opacity-40";
const FIELD = "min-w-0 rounded-sm border border-neutral-700 bg-neutral-900 px-1 py-0.5 text-xs text-neutral-200";
const GROUP = "flex flex-wrap items-center gap-1 rounded-sm bg-neutral-900/40 p-0.5";
const POPOVER = "absolute left-0 top-full z-30 mt-1 flex w-64 flex-col gap-2 rounded-md border border-neutral-600 bg-neutral-950 p-2 text-xs text-neutral-200 shadow-xl";

const SURFACES: { value: string; icon: LucideIcon }[] = [
  { value: "Wall", icon: BrickWall },
  { value: "Floor", icon: PanelBottom },
  { value: "Ceiling", icon: PanelTop },
];
const LAYOUTS: { value: string; icon: LucideIcon }[] = [
  { value: "Single", icon: Square },
  { value: "Pair", icon: Columns2 },
  { value: "Block", icon: Grid2x2 },
];
const VIEWS: { value: string; icon: LucideIcon; label: Key }[] = [
  { value: "textured", icon: Image, label: "assetManager.textured" },
  { value: "faces", icon: Layers, label: "assetManager.faces" },
  { value: "wireframe", icon: Frame, label: "assetManager.wireframe" },
  { value: "normals", icon: Compass, label: "assetManager.normals" },
  { value: "depth", icon: ScanLine, label: "assetManager.depth" },
];

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className={GROUP}>{children}</div>;
}

function IconButton({ icon: Icon, label, title, pressed, disabled, anchor, onClick }: {
  icon: LucideIcon;
  label: string;
  title?: string;
  pressed?: boolean;
  disabled?: boolean;
  anchor?: ReturnType<typeof searchAnchor>;
  onClick?: () => void;
}) {
  return <button type="button" className={ICON_BUTTON} title={title ?? label} aria-label={label}
    aria-pressed={pressed} disabled={disabled} {...anchor} onClick={onClick}>
    <Icon size={15} aria-hidden="true"/>
  </button>;
}

export interface AssetToolbarProps {
  sample: Sample;
  orientation: string;
  onOrientation: (value: string) => void;
  layout: string;
  onLayout: (value: string) => void;
  view: string;
  onView: (value: string) => void;
  showView: boolean;
  partner: string;
  showLayout: boolean;
  showJoinEdges: boolean;
  joinEdges: boolean;
  onJoinEdges: (value: boolean) => void;
  inventoryPreview: boolean;
  onInventoryPreview: (value: boolean) => void;
  showPreviewRoom: boolean;
  background: string;
  onBackground: (value: string) => void;
  ceiling: string;
  onCeiling: (value: string) => void;
  showPartnerPicker: boolean;
  partnerOptions: { value: string; label: string }[];
  onPartner: (value: string) => void;
  previewRoomReflection: boolean;
  onPreviewRoomReflection: (value: boolean) => void;
  furnishedRoom: boolean;
  rgb: boolean;
  onRgb: (value: boolean) => void;
  keyLight: boolean;
  onKeyLight: (value: boolean) => void;
  rimLight: boolean;
  onRimLight: (value: boolean) => void;
  turn: number;
  onTurn: (value: number) => void;
}

export function AssetToolbar(props: AssetToolbarProps) {
  const {
    sample, orientation, onOrientation, layout, onLayout, view, onView, showView, partner, showLayout,
    showJoinEdges, joinEdges, onJoinEdges, inventoryPreview, onInventoryPreview, showPreviewRoom,
    background, onBackground, ceiling, onCeiling, showPartnerPicker, partnerOptions, onPartner,
    previewRoomReflection, onPreviewRoomReflection, furnishedRoom, rgb, onRgb, keyLight, onKeyLight,
    rimLight, onRimLight, turn, onTurn,
  } = props;
  const layouts = LAYOUTS.filter(item => orientation === "Wall" || item.value !== "Block");
  const reflectionHint = `${t("assetManager.roomReflectionPreview")} · ${t("assetManager.roomReflectionPreviewHint")}`;
  return <div className="flex flex-wrap items-center gap-1">
    {sample === "material" && <Group label={t("assetManager.surface")}>
      {SURFACES.map(({ value, icon }) => <IconButton key={value} icon={icon} label={display(value)}
        pressed={orientation === value} anchor={searchAnchor(`asset.preview.surface.${value.toLowerCase()}`)}
        onClick={() => onOrientation(value)}/>)}
    </Group>}
    {sample === "material" && (showLayout || showJoinEdges) && <Group label={t("assetManager.layout")}>
      {showLayout && layouts.map(({ value, icon }) => <IconButton key={value} icon={icon} label={display(value)}
        pressed={layout === value} anchor={searchAnchor(`asset.preview.layout.${value.toLowerCase()}`)}
        onClick={() => onLayout(value)}/>)}
      {showJoinEdges && <IconButton icon={Link2} label={t("assetManager.joinEdges")} title={t("assetManager.joinEdges")}
        pressed={joinEdges} anchor={searchAnchor("asset.preview.joinEdges")} onClick={() => onJoinEdges(!joinEdges)}/>}
    </Group>}
    {showView && <Group label={t("assetManager.previewView")}>
      {VIEWS.map(({ value, icon, label }) => <IconButton key={value} icon={icon} label={t(label)}
        pressed={view === value} anchor={searchAnchor(`asset.preview.view.${value}`)} onClick={() => onView(value)}/>)}
    </Group>}
    {sample === "item" && <Group label={t("assetManager.pickup.preview")}>
      <IconButton icon={Package} label={t("assetManager.pickup.icon")} pressed={inventoryPreview}
        anchor={searchAnchor("asset.preview.item.icon")} onClick={() => onInventoryPreview(true)}/>
      <IconButton icon={Globe} label={t("assetManager.pickup.world")} pressed={!inventoryPreview}
        anchor={searchAnchor("asset.preview.item.world")} onClick={() => onInventoryPreview(false)}/>
    </Group>}
    {showPreviewRoom && <Group label={t("assetManager.roomLights")}>
      <details className="relative">
        <summary className={ICON_BUTTON + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}
          title={t("assetManager.previewSettings")} aria-label={t("assetManager.previewSettings")}>
          <House size={15} aria-hidden="true"/>
        </summary>
        <div className={POPOVER}>
          <label className="flex flex-col gap-0.5">{t("assetManager.room")}
            <select className={FIELD} {...searchAnchor("asset.preview.room")} value={background}
              onChange={event => onBackground(event.target.value)}>
              {["Empty", "Gray", "3×3", "5×5", ...(sample === "material" ? ["Selected texture"] : [])]
                .map(value => <option key={value} value={value}>{display(value)}</option>)}
            </select>
          </label>
          {showPartnerPicker && <label className="flex flex-col gap-0.5">{t("assetManager.partnerTexture")}
            <select className={FIELD} {...searchAnchor("asset.preview.partner")} value={partner}
              onChange={event => onPartner(event.target.value)}>
              <option value="">{t("assetManager.mode.none")}</option>
              {partnerOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>}
          <label className="flex flex-col gap-0.5">{t("assetManager.roomCeiling")}
            <select className={FIELD} {...searchAnchor("asset.preview.ceiling")} value={ceiling}
              onChange={event => onCeiling(event.target.value)}>
              {["Auto", "On", "Off"].map(value => <option key={value} value={value}>{display(value)}</option>)}
            </select>
          </label>
          {!partner && <label className="flex flex-col gap-0.5" title={t("assetManager.rotation")}>
            {t("assetManager.rotation")}: <strong>{turn}°</strong>
            <input type="range" min="-180" max="180" value={turn} {...searchAnchor("asset.preview.rotation")}
              onChange={event => onTurn(Number(event.target.value))}/>
          </label>}
          <p className="text-[11px] text-neutral-400">{t("assetManager.walkHint")}</p>
        </div>
      </details>
      <IconButton icon={Sparkles} label={t("assetManager.roomReflectionPreview")} title={reflectionHint}
        pressed={previewRoomReflection} disabled={!furnishedRoom || view !== "textured"}
        anchor={searchAnchor("asset.preview.reflection")} onClick={() => onPreviewRoomReflection(!previewRoomReflection)}/>
      <IconButton icon={Sun} label={t("assetManager.keyLight")} pressed={keyLight}
        anchor={searchAnchor("asset.preview.keyLight")} onClick={() => onKeyLight(!keyLight)}/>
      <IconButton icon={Moon} label={t("assetManager.sideLight")} pressed={rimLight}
        anchor={searchAnchor("asset.preview.sideLight")} onClick={() => onRimLight(!rimLight)}/>
      <IconButton icon={Palette} label={t("assetManager.rgb")} pressed={rgb}
        anchor={searchAnchor("asset.preview.rgb")} onClick={() => onRgb(!rgb)}/>
    </Group>}
  </div>;
}
