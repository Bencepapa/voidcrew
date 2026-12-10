import { KindChoice } from "./inspector/parts";
import { NumberField } from "./NumberField";
import { t } from "../i18n";
import type { LightningSpec, Weather } from "../game/types";
import { lightningAngles } from "../render/lightningDirections";
import { requestLightningStrike } from "../render/lightning";
import { searchAnchor } from "../search/searchAnchor";
export function WeatherFields({value,onChange,onCommit}:{value?:Weather;onChange:(value:Weather|undefined)=>void;onCommit?:()=>void}) {
  return <>
    <div {...searchAnchor("setting.map.weather")} tabIndex={-1}>
      <KindChoice label={t("effects.weather")} value={value?.type ?? "none"} options={(["none","rain","snow"] as const).map(value => ({value,label:t(`effects.${value}`)}))} onChange={type => onChange(type === "none" ? undefined : {...value,type:type as Weather["type"]})}/>
    </div>
    {value&&<><NumberField label={t("effects.intensity")} value={value.intensity??1} min={0} max={2} step={.1} defaultValue={1} slider onChange={intensity=>onChange({...value,intensity})} onCommit={onCommit}/><NumberField label={t("effects.wetness")} value={value.wetness??(value.type==="rain"?.6:0)} min={0} max={1} step={.05} defaultValue={.6} slider onChange={wetness=>onChange({...value,wetness})} onCommit={onCommit}/>{value.type==="snow"&&<NumberField label={t("effects.snowCover")} value={value.snowCover??.6} min={0} max={1} step={.05} defaultValue={.6} slider onChange={snowCover=>onChange({...value,snowCover})} onCommit={onCommit}/>}<label><input type="checkbox" checked={!!value.indoors} onChange={e=>onChange({...value,indoors:e.target.checked||undefined})}/>{t("effects.indoors")}</label></>}
  </>;
}

// The map's lightning (see render/lightning.ts): how often it strikes on its own, independent of the rain, and the
// four directions its flashes come from - seeded from the map id unless set here (a change bakes the light again).
export function LightningFields({mapId,value,onChange}:{mapId:string;value?:LightningSpec;onChange:(value:LightningSpec|undefined)=>void}) {
  const set = (next: LightningSpec) => onChange(next.frequency || next.directions || (next.brightness && next.brightness !== 1) ? next : undefined);
  const directions = value?.directions;
  const shown = directions ?? lightningAngles(mapId);
  return <div {...searchAnchor("setting.map.lightning")} tabIndex={-1}>
    <KindChoice label={t("effects.lightning")} value={value?.frequency ?? "off"} options={(["off","rare","frequent"] as const).map(f => ({value:f,label:t(f === "off" ? "effects.lightningOff" : f === "rare" ? "effects.lightningRare" : "effects.lightningFrequent")}))} onChange={f => set({...value, frequency: f === "off" ? undefined : f as LightningSpec["frequency"]})}/>
    <NumberField label={t("effects.lightningBrightness")} value={value?.brightness ?? 1} min={0.25} max={4} step={0.05} defaultValue={1} slider onChange={b => set({...value, brightness: b})}/>
    <label><input type="checkbox" checked={!!directions} onChange={e => set({...value, directions: e.target.checked ? lightningAngles(mapId) : undefined})}/>{t("effects.lightningOwnDirections")}</label>
    {directions && shown.map(([azimuth, elevation], i) => <div key={i}>
      <div className="text-[11px]">{t("effects.lightningDirection", { n: i + 1 })}</div>
      <NumberField label="°" value={azimuth} min={0} max={359} step={1} defaultValue={azimuth} slider onChange={a => set({...value, directions: shown.map((d, j) => j === i ? [a, d[1]] : [d[0], d[1]])})}/>
      <NumberField label="↑" value={elevation} min={5} max={90} step={1} defaultValue={elevation} slider onChange={e => set({...value, directions: shown.map((d, j) => j === i ? [d[0], e] : [d[0], d[1]])})}/>
    </div>)}
    <button type="button" {...searchAnchor("setting.map.strike")} className="rounded border border-neutral-600 px-2 py-0.5 text-[11px]" onClick={() => requestLightningStrike()}>{t("effects.lightningStrike")}</button>
  </div>;
}
