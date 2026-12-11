import { CalendarClock, Cog, Grid2x2, Lightbulb, Music, Package, Shapes, Skull, Sparkles, Star, Sticker, type LucideIcon, X } from "lucide-react";
import { toned, toneStyle, TREE_TONES } from "./groupTones";
import { createImageDraft } from "./sharedImages";
import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { AlignJustify, ArrowUpFromLine, AudioWaveform, Ban, BrickWall, Cone, Dices, Fence, Eye, EyeOff, Flag, Footprints, House, Image, Layers, Library, Lock, LockOpen, LogOut, MessageSquare, Minus, Pyramid, Sprout, Store, Tent, Triangle, Volume2, Warehouse } from "lucide-react";
import { SAMPLES, SAMPLE_IDS, isSampleId, samplePatch } from "../audio/samples";
import { useSharedSounds } from "./sharedSounds";
import { ROOF_FORMS, type RoofForm } from "../game/roofAutotile";
import { hasKey, t, useLang, type Key } from "../i18n";
import { assetInWorld, worldOfMap, type WorldId } from "../game/worlds";
import { PROP_TYPES } from "../game/props";
import { PUDDLE_MASK_PATH } from "../game/puddle";
import { ITEM_TYPES } from "../game/items";
import { ACTOR_TYPES, type ActorType } from "../game/actors";
import { ActorThumb, Thumb } from "./Thumb";
import { useSharedActorVersion } from "./sharedActors";
import { TEXTURE_SETS, textureFolder, textureSetsOfKind } from "../render/textureSets";
import { pickupTexture, useSharedImages } from "../render/sharedImages";
import { useSharedPropVersion } from "./sharedProps";
import { useDoorCatalog } from "./sharedDoorTypes";
import { neutralStyle } from "./inspector/parts";
import { openAssetManager, type Sample } from "./AssetManager";
import { operableEntries } from "./operableEntries";
import { useTextureVersion } from "./textureLibrary";
import type { EditorBarProps } from "./EditorBar";
import type { EditSurface, EditTool } from "./mapEdits";
import { searchAnchor } from "../search/searchAnchor";
import { assetToolGroup } from "../search/assetToolGroups";
import type { AssetSearchRequest } from "../search/useEditorSearch";
import { markEditorPerformance } from "./editPerformance";

// stable search anchors for the fixed tools, keyed by "<group>|<entry>"
const TOOL_ANCHOR: Record<string, ReturnType<typeof searchAnchor>> = {
  "traverse|ladder": searchAnchor("tool.ladder"),
  "traverse|bridge": searchAnchor("tool.bridge"),
  "traverse|door": searchAnchor("tool.door"),
  "traverse|stairs": searchAnchor("tool.stairs"),
  "traverse|exit": searchAnchor("tool.exit"),
  "roof|roof:slope": searchAnchor("tool.roof.slope"),
  "roof|roof:flat": searchAnchor("tool.roof.flat"),
  "roof|roof:bent": searchAnchor("tool.roof.bent"),
  "roof|roof:pyramid": searchAnchor("tool.roof.pyramid"),
  "roof|roof:pyramidcell": searchAnchor("tool.roof.pyramidcell"),
  "roof|roof:gable": searchAnchor("tool.roof.gable"),
  "fence|fence:block": searchAnchor("tool.fence.block"),
  "fence|fence:edge": searchAnchor("tool.fence.edge"),
  "fence|fence:mid": searchAnchor("tool.fence.mid"),
  "fence|fence:layered": searchAnchor("tool.fence.layered"),
  "fence|fence:cross": searchAnchor("tool.fence.cross"),
  "events|start": searchAnchor("tool.start"),
  "events|restricted": searchAnchor("tool.restricted"),
  "events|wall": searchAnchor("tool.chanceWall"),
  "events|message": searchAnchor("tool.message"),
  "events|image": searchAnchor("tool.image"),
  "events|shop": searchAnchor("tool.shop"),
  "light|ceiling:": searchAnchor("tool.light.ceiling"),
  "light|ceiling:flicker": searchAnchor("tool.light.ceiling.flicker"),
  "light|ceiling:spark": searchAnchor("tool.light.ceiling.spark"),
  "light|ceiling:pulse": searchAnchor("tool.light.ceiling.pulse"),
  "light|point:": searchAnchor("tool.light.point"),
  "light|point:flicker": searchAnchor("tool.light.point.flicker"),
  "light|point:spark": searchAnchor("tool.light.point.spark"),
  "light|point:pulse": searchAnchor("tool.light.point.pulse"),
  "smoke|smoke": searchAnchor("tool.smoke.smoke"),
  "smoke|fire": searchAnchor("tool.smoke.fire"),
  "smoke|mist": searchAnchor("tool.smoke.mist"),
  "smoke|groundfog": searchAnchor("tool.smoke.groundfog"),
  "smoke|haze": searchAnchor("tool.smoke.haze"),
  "smoke|force": searchAnchor("tool.smoke.force"),
  "smoke|beam": searchAnchor("tool.smoke.beam"),
  "smoke|motes": searchAnchor("tool.smoke.motes"),
  "smoke|petals": searchAnchor("tool.smoke.petals"),
  "smoke|fireflies": searchAnchor("tool.smoke.fireflies"),
};

// (a shared texture has no translated name: its own name shows)
const assetName = (name: string) => t(("assetTree.name."+name) as Key) ?? name;
// a prop's translated name, when it has one (else its id)
const propName = (id: string) => hasKey("assetTree.name."+id) ? assetName(id) : id;

type Entry = {search?: string; id: string; label: string; kind: string; image?: string; icon?: ReactNode; tool?: EditTool; style?: CSSProperties; actor?: ActorType; active?: boolean; pick: (button: HTMLButtonElement) => void; manager?: Sample; managerId?: string};
type AssetTreeProps = EditorBarProps & { searchRequest?: AssetSearchRequest | null };
type AssetTreeViewProps = Pick<AssetTreeProps,
  "tool" | "paint" | "doorWorld" | "doorTypeChoice" | "propChoice" | "decalChoice" | "itemChoice" | "robotChoice" |
  "roofForm" | "lightPlace" | "eventKind" | "hiddenLayers" | "lockedLayers" | "searchRequest"
> & {
  source: RefObject<AssetTreeProps>;
  world: WorldId;
  wallTexture?: string;
  floorTexture?: string;
  ceilingTexture?: string;
  doorTexture?: string;
  lightEffect?: NonNullable<AssetTreeProps["light"]>["effect"];
  smokeEffect?: NonNullable<AssetTreeProps["smoke"]>["effect"];
  soundSample?: string;
};

const GROUP_ICONS: Record<string, LucideIcon> = {
  traverse: Footprints, texture: Grid2x2, prop: Package, roof: House, fence: Fence, operable: Cog,
  decal: Sticker, item: Star, robot: Skull, light: Lightbulb, smoke: Sparkles, sound: Music, events: CalendarClock,
};

export function AssetTree(p: AssetTreeProps) {
  const source = useRef(p);
  // Event handlers use the latest editor state even when the catalog can keep its previous render.
  useLayoutEffect(() => { source.current = p; }, [p]);
  return <AssetTreeView
    source={source} world={worldOfMap(p.mapId)} tool={p.tool} paint={p.paint}
    wallTexture={p.mapLook.textures?.wall} floorTexture={p.mapLook.textures?.floor}
    ceilingTexture={p.mapLook.textures?.ceiling} doorTexture={p.mapLook.textures?.door}
    doorWorld={p.doorWorld} doorTypeChoice={p.doorTypeChoice}
    propChoice={p.propChoice} decalChoice={p.decalChoice} itemChoice={p.itemChoice} robotChoice={p.robotChoice}
    roofForm={p.roofForm} lightPlace={p.lightPlace} lightEffect={p.light?.effect} smokeEffect={p.smoke?.effect}
    soundSample={p.sound?.kind === "sample" ? p.sound.sample : undefined} eventKind={p.eventKind}
    hiddenLayers={p.hiddenLayers} lockedLayers={p.lockedLayers} searchRequest={p.searchRequest}
  />;
}

const AssetTreeView = memo(function AssetTreeView(p: AssetTreeViewProps) {
  markEditorPerformance("asset-tree-render");
  useLang();
  useTextureVersion();
  useSharedActorVersion();
  const [query, search] = useState("");
  const [surface, setSurface] = useState<EditSurface>("wall");
  const [propTab, setPropTab] = useState("3D");
  const [panelOpen, setPanelOpen] = useState(true);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const decalFileInput = useRef<HTMLInputElement>(null);
  const [decalUploadError, setDecalUploadError] = useState("");
  useLayoutEffect(() => {
    const id = p.searchRequest?.id;
    if (!id) return;
    search("");
    const tree = p.searchRequest?.tree;
    const group = tree?.group ?? assetToolGroup(id);
    if (tree?.group === "texture" && (tree.tab === "wall" || tree.tab === "floor" || tree.tab === "ceiling")) setSurface(tree.tab);
    if (tree?.group === "prop" && tree.tab) setPropTab(tree.tab);
    setPanelOpen(true);
    if (group) setOpenGroup(group);
  }, [p.searchRequest]);
  const sharedImages = useSharedImages();
  const sounds = useSharedSounds();
  const sharedSounds = sounds.filter(sound => !isSampleId(sound.id) && sound.world === p.world);
  useSharedPropVersion();
  const doorTypes = useDoorCatalog().filter(type => type.world === p.doorWorld);
  const choose = (tool: EditTool, callback: () => void) => { p.source.current.onTool(tool); callback(); };
  const toolEntry = (tool: EditTool, label: string, icon: ReactNode, image?: string): Entry => ({id:tool,tool,label,kind:"",icon,image,active:true,pick:()=>p.source.current.onTool(tool),manager:image?"material":undefined});
  const mapTextures = { wall: p.wallTexture, floor: p.floorTexture, ceiling: p.ceilingTexture };
  const textures: Entry[] = (query ? ["wall", "floor", "ceiling"] as const : [surface]).flatMap(s => [
    {id:`${s}:default`,label:t("editorBar.default"),kind:t(`editorBar.${s}`),active:p.paint[s]===null,pick:()=>choose("texture",()=>p.source.current.onPaint(s,null)),manager:mapTextures[s] ? "material" as const : undefined,managerId:mapTextures[s]},
    ...(s === "wall" ? [...textureSetsOfKind(s), ...textureSetsOfKind("window")] : textureSetsOfKind(s)).map(id => ({id:`${s}:${id}`,label:assetName(TEXTURE_SETS[id].label),search:TEXTURE_SETS[id].label,kind:t(`editorBar.${s}`),image:TEXTURE_SETS[id].diffuse,active:p.paint[s]===id,pick:()=>choose("texture",()=>p.source.current.onPaint(s,id)),manager:"material" as const,managerId:id}))
  ]);
  const props: Entry[] = Object.entries(PROP_TYPES).filter(([id,v])=>assetInWorld(id,p.world) && v.kind!=="fence" && v.kind!=="operable").flatMap(([id,v])=>{
    const kind = ["pillar","chamfer"].includes(v.kind) ? "pillar" : ["billboard","cross"].includes(v.kind) ? "billboard" : "3D";
    if (!query && kind!==propTab) return [];
    const tex = v.kind==="views" ? v.views+"_front" : v.kind==="box" ? v.side : v.kind==="cabin" ? v.door : "texture" in v && v.texture || p.wallTexture || "wall4";
    const image = v.kind === "puddle" ? (sharedImages.find(image => image.id === "puddle_large")?.url ?? `${import.meta.env.BASE_URL}${PUDDLE_MASK_PATH}`) : (TEXTURE_SETS[tex as keyof typeof TEXTURE_SETS] ?? textureFolder(tex)).diffuse;
    // (the invisible wall has no look: its icon is the red X its marker shows, and it is found by both names)
    const blocker = v.kind==="blocker";
    return [{id,label:blocker ? propName(id) : v.name ?? propName(id),search:blocker ? `${v.name} Láthatatlan fal` : undefined,kind:kind==="pillar"?t("assetTree.pillar"):kind,image:blocker ? undefined : image,icon:blocker ? <X size={40} strokeWidth={3} color="#ef4444"/> : undefined,active:p.propChoice===id,pick:()=>choose("prop",()=>p.source.current.onPropChoice(id)),manager:"prop" as const}];
  });
  // (the invisible wall leads the list)
  props.sort((a,b) => Number(PROP_TYPES[b.id]?.kind==="blocker") - Number(PROP_TYPES[a.id]?.kind==="blocker"));
  // the door entry shows the map's own door (a fantasy map's gate, a ship's sliding door), else the default one
  const doorSet = (TEXTURE_SETS as Record<string,{diffuse:string}>)[p.doorTexture ?? ""] ? p.doorTexture! : "door1";
  const traverse: Entry[] = [toolEntry("ladder",t("editorBar.ladder"),<ArrowUpFromLine size={28}/>), toolEntry("bridge",t("editorBar.bridge"),<AlignJustify size={28}/>), {...toolEntry("door",t("editorBar.door"),null,(TEXTURE_SETS as Record<string,{diffuse:string}>)[doorSet].diffuse),managerId:doorSet}];
  // stairs to other maps: the fantasy world's way between levels
  if (p.world === "fantasy") traverse.push(toolEntry("stairs", t("link.stairsTool"), <Footprints size={28}/>));
  // (the way off the map belongs here too: a gate or - on a ship - the airlock)
  traverse.push(toolEntry("exit", t("editorBar.exit"), <LogOut size={28}/>));
  const defaultDoor = traverse[2];
  defaultDoor.active = !p.doorTypeChoice;
  defaultDoor.pick = () => choose("door", () => p.source.current.onDoorTypeChoice());
  for (const { id, definition } of doorTypes) {
    traverse.push({
      id, label: definition.name, kind: t("assetManager.doorType.title"),
      image: (TEXTURE_SETS as Record<string, { diffuse: string }>)[definition.leaf]?.diffuse,
      tool: "door", active: p.doorTypeChoice === id, manager: "door",
      pick: () => choose("door", () => p.source.current.onDoorTypeChoice(id)),
    });
  }
  const events: Entry[] = [toolEntry("start",t("editorBar.start"),<Flag size={28}/>), toolEntry("restricted",t("editorBar.restricted"),<Ban size={28}/>), ...(p.world === "scifi" ? [toolEntry("vacuum", t("air.paint"), <Ban size={28}/>)] : []), toolEntry("wall",t("editorBar.chanceWall"),<Dices size={28}/>)];
  for (const kind of ["message", "image", "shop"] as const) {
    events.push({
      ...toolEntry("event", t(`events.${kind}`), kind === "message" ? <MessageSquare size={28}/> : kind === "shop" ? <Store size={28}/> : <Image size={28}/>),
      id: kind,
      active: p.eventKind === kind,
      pick: () => choose("event", () => p.source.current.onEventKind(kind)),
    });
  }
  // the Roof tool: one entry per form (the tool paints roofs in the form picked)
  const roofIcons: Record<RoofForm, ReactNode> = {slope: <Triangle size={28}/>, flat: <House size={28}/>, bent: <Tent size={28}/>, pyramid: <Pyramid size={28}/>, pyramidcell: <Cone size={28}/>, gable: <Warehouse size={28}/>};
  const roofs: Entry[] = ROOF_FORMS.map(form => ({
    ...toolEntry("roofauto", t(`roofauto.${form}`), roofIcons[form]),
    id: `roof:${form}`, search: t("roofauto.formHint"), active: p.roofForm === form, pick: () => choose("roofauto", () => p.source.current.onRoofForm(form)),
  }));
  // the fence and block tools, beside the roof's: a block, a fence on a cell's edge, a fence through its middle
  // then the foliage presets: layered planes (an edge or middle fence), and the X of two crossing planes
  const fenceTools: [EditTool, "block" | "edge" | "mid" | "layered" | "cross", ReactNode][] = [["fenceblock", "block", <BrickWall size={28}/>], ["fenceedge", "edge", <Fence size={28}/>], ["fencemid", "mid", <Minus size={28}/>], ["fencelayer", "layered", <Layers size={28}/>], ["fencecross", "cross", <Sprout size={28}/>]];
  const fences: Entry[] = fenceTools.map(([tool, form, icon]) => ({
    ...toolEntry(tool, PROP_TYPES[`fence_${form}`]?.name ?? t(`fence.${form === "cross" ? "crossTool" : form}`), icon),
    ...(PROP_TYPES[`fence_${form}`] ? { manager: "prop" as const, managerId: `fence_${form}` } : {}),
    id: `fence:${form}`, search: t(`fence.hint.${form}`),
  }));
  const groups: {id:string; label:string; entries:Entry[]; bare?:boolean}[] = [
    {id:"traverse",label:t("traverse.group"),entries:traverse,bare:true},
    {id:"texture",label:t("assetTree.group.texture"),entries:textures},
    {id:"prop",label:t("assetTree.group.prop"),entries:props},
    {id:"roof",label:t("roofauto.group"),entries:roofs,bare:true},
    {id:"fence",label:t("assetTree.group.fence"),entries:fences,bare:true},
    {id:"operable",label:t("operable.group"),entries:operableEntries(p.propChoice,id=>choose("prop",()=>p.source.current.onPropChoice(id))).map(e=>({...e,tool:"prop" as const,manager:"prop" as const})),bare:true},
    {id:"decal",label:t("assetTree.decals"),entries:[
      ...sharedImages.filter(image=>image.type==="decal" && assetInWorld(image.id,p.world)).map(image=>({
        id:image.id,label:image.name,kind:t("assetManager.decal"),image:image.url,active:p.decalChoice===image.id,
        pick:()=>choose("decal",()=>p.source.current.onDecalChoice({name:image.id,width:image.width,height:image.height})),
        manager:"prop" as const,managerId:`decal:${image.id}`,
      })),
    ]},
    {id:"item",label:t("assetTree.group.item"),entries:Object.entries(ITEM_TYPES).filter(([id])=>assetInWorld(id,p.world)).map(([id,v])=>({id,label:hasKey("assetTree.name."+v.name)?assetName(v.name):v.name,search:v.name,kind:v.category,image:pickupTexture(id).diffuse,active:p.itemChoice===id,pick:()=>choose("item",()=>p.source.current.onItemChoice(id)),manager:"item"}))},
    {id:"robot",label:t("assetTree.group.npc"),entries:Object.entries(ACTOR_TYPES).filter(([id])=>assetInWorld(id,p.world)).map(([id,v])=>({id,label:assetName(v.name),search:v.name,kind:id,actor:v,active:p.robotChoice===id,pick:()=>choose("robot",()=>p.source.current.onRobotChoice(id)),manager:"actor"}))},
    {id:"light",label:t("assetTree.lights"),entries:(["ceiling","point"] as const).flatMap(place=>[undefined,"flicker","spark","pulse"].map(effect=>({id:`${place}:${effect??""}`,label:`${t(place==="ceiling"?"editorBar.ceilingLamp":"editorBar.pointLight")}${effect?` · ${t(`editorBar.${effect}` as "editorBar.flicker")}`:""}`,kind:t("assetTree.lights"),active:p.lightPlace===place && p.lightEffect===effect,pick:()=>choose("light",()=>{p.source.current.onLightPlace(place);p.source.current.onAssetEffect("light",effect);})})))},
    {id:"smoke",label:t("assetTree.group.particle"),entries:(["smoke","fire","mist","groundfog","motes","petals","fireflies","beam","force","haze"] as const).map(effect=>({id:effect,label:t(`effects.${effect}`),kind:t("editorBar.particles"),active:(p.smokeEffect??"smoke")===effect,pick:()=>choose("smoke",()=>p.source.current.onAssetEffect("smoke",effect))}))},
    // the sound emitters: one entry for each built-in sample (what the next one placed is made as). The generated beeps and
    // noises of older maps are still edited in the Inspector, but are no longer put down from here.
    {id:"sound",label:t("assetTree.group.sound"),entries:[
      ...SAMPLE_IDS.map(id=>({id:`sample:${id}`,label:sounds.find(sound => sound.id === id)?.name ?? t(`sound.sample.${id}`),search:SAMPLES[id].name,kind:t(`sound.cat.${SAMPLES[id].category}`),icon:SAMPLES[id].loop?<Volume2 size={28}/>:<AudioWaveform size={28}/>,manager:"sound" as const,managerId:id,active:p.soundSample===id,pick:()=>choose("sound",()=>p.source.current.onAssetSound(samplePatch(id,p.source.current.sound?.interval)))})),
      ...sharedSounds.map(({ id, name, category }) => ({
        id, label: name, kind: t(`sound.assets.category.${category}`), icon: <AudioWaveform size={28}/>,
        active: p.soundSample===id, manager: "sound" as const,
        pick: () => choose("sound", () => p.source.current.onAssetSound(samplePatch(id, p.source.current.sound?.interval))),
      })),
    ]},
    {id:"events",label:t("assetTree.group.event"),entries:events,bare:true}
  ];
  const term=query.trim().toLocaleLowerCase();
  function entryAnchor(group: string, entry: string) {
    const request = p.searchRequest;
    if (request?.tree?.group === group && request.tree.entry === entry) {
      return { ...searchAnchor(request.id), "data-search-pick": true };
    }
    return TOOL_ANCHOR[`${group}|${entry}`] ?? {};
  }
  return <aside data-tone="green" style={{...neutralStyle, ...toneStyle("green")}} className="voidcrew-editor-controls flex h-full min-h-0 flex-col overflow-hidden bg-neutral-900 text-[11px] text-neutral-200" aria-label={t("assetTree.title")} onPointerDown={e=>e.stopPropagation()} onWheel={e=>e.stopPropagation()} onClick={e=>(e.target as HTMLElement).closest<HTMLElement>("button, summary")?.blur()}>
    <button type="button" className="tone-head flex shrink-0 items-center gap-2 p-2 text-left" aria-expanded={panelOpen} onClick={() => setPanelOpen(open => !open)}><Shapes size={14} aria-hidden="true"/>{t("assetTree.title")}</button>
    {panelOpen&&
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-1 pr-1">
        <input type="search" value={query} onChange={e=>{search(e.target.value);if(e.target.value)p.source.current.onAssetSearchTyped?.();}} placeholder={t("assetTree.search")} aria-label={t("assetTree.search")} className="m-1 min-w-0 flex-1 border border-neutral-600 bg-neutral-950 p-1" onKeyDown={e=>{e.stopPropagation();if(e.key==="Escape"||e.key==="Enter")e.currentTarget.blur();}}/>
        <button type="button" className="shrink-0 rounded border border-neutral-600 p-1 text-neutral-300 hover:border-amber-400 hover:text-amber-300" title={t("assetManager.open")} aria-label={t("assetManager.open")} onClick={()=>openAssetManager("material","")}><Library size={16} aria-hidden="true"/></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
      {groups.map(group=>{const entries=group.entries.filter(e=>!term||`${e.label} ${e.search??""} ${e.id} ${e.kind} ${group.label}`.toLocaleLowerCase().includes(term));const expanded = term ? entries.length > 0 : openGroup === group.id;const GroupIcon = GROUP_ICONS[group.id] ?? Shapes;return <section key={group.id} {...toned(TREE_TONES[group.id] ?? "gold")} className="mx-1 mb-1 overflow-hidden">
        <div className="tone-head flex items-center">
          <button type="button" {...(group.id === "roof" ? searchAnchor("tool.roofAuto") : {})} className="flex min-w-0 flex-1 items-center gap-1 px-1 py-1.5 text-left" aria-expanded={expanded} onClick={() => setOpenGroup(expanded ? null : group.id)}>{expanded?"▾":"▸"}<GroupIcon size={14} aria-hidden="true" className="shrink-0"/><span className="min-w-0 break-words">{group.label}</span></button>
          {!group.bare&&<button type="button" className="p-1" aria-label={`${t(p.hiddenLayers.has(group.id)?"editorBar.show":"editorBar.hide")} ${group.label}`} aria-pressed={p.hiddenLayers.has(group.id)} onClick={()=>p.source.current.onToggleLayer(group.id)}>{p.hiddenLayers.has(group.id)?<EyeOff size={14}/>:<Eye size={14}/>}</button>}
          {!group.bare&&<button type="button" className={`p-1 rounded ${p.lockedLayers.has(group.id)?"bg-amber-500/25 text-amber-300":"opacity-60 hover:opacity-100"}`} title={`${t(p.lockedLayers.has(group.id)?"assetTree.unlock":"assetTree.lock")} ${group.label}`} aria-label={`${t(p.lockedLayers.has(group.id)?"assetTree.unlock":"assetTree.lock")} ${group.label}`} aria-pressed={p.lockedLayers.has(group.id)} onClick={()=>p.source.current.onToggleLayerLock(group.id)}>{p.lockedLayers.has(group.id)?<Lock size={14}/>:<LockOpen size={14}/>}</button>}
        </div>
        {expanded&&<>
          {group.id==="texture"&&<div className="flex flex-wrap gap-1 p-1">{(["wall","floor","ceiling"] as const).map(s=><button type="button" key={s} aria-pressed={surface===s} className="border border-neutral-600 px-1 aria-pressed:bg-neutral-700" onClick={()=>setSurface(s)}>{t(`editorBar.${s}`)}</button>)}</div>}
          {group.id==="prop"&&<div className="flex flex-wrap gap-1 p-1">{["3D","billboard","pillar"].map(k=><button type="button" key={k} aria-pressed={propTab===k} className="border border-neutral-600 px-1 aria-pressed:bg-neutral-700" onClick={()=>setPropTab(k)}>{t(k==="3D"?"assetManager.threeD":k==="billboard"?"assetManager.billboard":"assetTree.pillar")}</button>)}</div>}
          {group.id === "decal" && <div className="p-1">
            <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-amber-300 hover:border-amber-400"
              onClick={() => decalFileInput.current?.click()}>{t("assetManager.image.newDecalFile")}</button>
            <input ref={decalFileInput} type="file" accept="image/png,.png" hidden aria-label={t("assetManager.image.newDecalFile")} onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              setDecalUploadError("");
              void createImageDraft(p.world, "decal", undefined, file).then(draft => openAssetManager("prop", draft.id))
                .catch(reason => setDecalUploadError(reason instanceof Error ? reason.message : String(reason)));
            }}/>
          </div>}
          {group.id === "decal" && decalUploadError && <p role="alert" className="p-1 text-red-300">{decalUploadError}</p>}
          {entries.map(e=><button key={e.id} type="button" {...entryAnchor(group.id, e.id)} title={e.id.includes("_shared_") ? e.label : `${e.label} (${e.id})`} aria-pressed={p.tool===(e.tool??group.id)&&!!e.active} className="flex w-full items-center gap-1 border border-transparent p-1 text-left hover:bg-neutral-800 aria-pressed:border-amber-400" onClick={event=>{setOpenGroup(group.id);e.pick(event.currentTarget);}} onDoubleClick={()=>{if(e.manager)openAssetManager(e.manager,e.managerId??e.id);}}>
            {e.actor?<ActorThumb type={e.actor} className="block h-12 w-12 shrink-0"/>:(e.image||e.style||e.icon)&&<span className="flex h-12 w-12 shrink-0 items-center justify-center bg-contain bg-center bg-no-repeat" style={{...e.style,imageRendering:"auto"}}>{e.icon}{e.image&&<Thumb src={e.image} className="h-full w-full object-contain"/>}</span>}<span className="min-w-0 break-words">{e.label}</span>
          </button>)}
          {!entries.length&&<p className="p-1 text-neutral-500">{t("assetTree.empty")}</p>}
        </>}
      </section>;})}
      </div>
    </div>}
  </aside>;
});
