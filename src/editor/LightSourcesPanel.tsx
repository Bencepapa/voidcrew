import { PublishSlot } from "./publishSlot";
import { ColorField } from "./ColorField";
import { NumberField } from "./NumberField";
import { SignInPopover, errorText } from "./TexturePanel";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import { useState } from "react";
import { t, type Key } from "../i18n";
import type { LightKind } from "../game/lightSource";
import {
  DEFAULT_LIGHT_SETTINGS, LIGHT_KINDS, LIGHT_LIMITS, isLightSourceDefault, type LightSourceSettings,
} from "../game/lightSourceConfig";
import {
  discardLightSourceSettingsDraft, publishLightSourceSettingsDraft, resetLightSourceSetting, updateLightSource,
  useLightSourceSettingsState,
} from "./lightSourceSettings";

const button = "rounded-sm border border-neutral-700 bg-neutral-800 px-2 py-1 text-left text-neutral-200 hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40";
const sourceLabel = (kind: LightKind) => t(`assetManager.lights.source.${kind}` as Key);
const isKind = (value: string): value is LightKind => (LIGHT_KINDS as readonly string[]).includes(value);

export function LightSourcesPanel({ initialId = "", onError, onNotice }: {
  initialId?: string; onError: (message: string) => void; onNotice: (message: string) => void;
}) {
  const state = useLightSourceSettingsState();
  const [selected, setSelected] = useState<LightKind>(isKind(initialId) ? initialId : "torch");
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState(false);
  const settings = state.effective[selected];
  const fallback = DEFAULT_LIGHT_SETTINGS[selected];
  const patch = (change: Partial<LightSourceSettings>) => {
    updateLightSource(selected, change);
    onError("");
  };
  const publish = async () => {
    setBusy(true);
    onError("");
    try {
      const rev = await publishLightSourceSettingsDraft();
      onNotice(t("assetManager.lights.published", { rev }));
    } catch (error) {
      onError(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  const startPublish = () => {
    if (!sharedConfigured) { onError(t("assetManager.sharedNotConfigured")); return; }
    if (!sharedToken()) { setLogin(true); return; }
    void publish();
  };
  const status = state.draft ? t("assetManager.lights.statusDraft")
    : state.shared ? t("assetManager.lights.statusShared", { rev: state.sharedRev ?? 1 })
    : t("assetManager.lights.statusDefault");

  return <div className="flex min-h-0 flex-1 gap-3 overflow-hidden text-xs">
    <aside className="flex w-56 shrink-0 flex-col gap-1 overflow-hidden border-r border-neutral-800 pr-2">
      <strong className="text-sm">{t("assetManager.lights.title")}</strong>
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-auto">
        {LIGHT_KINDS.map(kind => (
          <button key={kind} type="button" aria-pressed={selected === kind} onClick={() => { setSelected(kind); onError(""); }}
            className={"flex w-full items-center gap-2 rounded-sm border px-2 py-2 text-left " + (selected === kind ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-transparent text-neutral-200 hover:bg-neutral-900")}>
            <span className="min-w-0 flex-1 truncate">{sourceLabel(kind)}</span>
            {!isLightSourceDefault(state.effective, kind) && <span title={t("assetManager.lights.changed")} aria-label={t("assetManager.lights.changed")} className="h-2 w-2 shrink-0 rounded-full bg-amber-400"/>}
          </button>
        ))}
      </div>
    </aside>

    <section className="flex min-w-0 max-w-2xl flex-1 flex-col gap-3 overflow-auto pr-2">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{sourceLabel(selected)}</h2>
        {state.draft && <span role="img" aria-label={t("assetManager.draftTitle")} title={t("assetManager.draftTitle")} className="h-2 w-2 rounded-full bg-yellow-400"/>}
      </div>
      <p className={state.draft ? "text-yellow-200" : "text-neutral-400"}>{status}</p>
      <p className="text-neutral-500">{t("assetManager.lights.hint")}</p>

      <div className="flex flex-wrap gap-2">
        {state.draft && <PublishSlot><button type="button" className={button} disabled={busy || login} onClick={startPublish}>{t("assetManager.publish")}</button></PublishSlot>}
        {state.draft && <button type="button" className={button} disabled={busy || login}
          onClick={() => { discardLightSourceSettingsDraft(); onError(""); }}>{t("assetManager.discard")}</button>}
        <button type="button" className={button} disabled={busy || login || isLightSourceDefault(state.effective, selected)}
          onClick={() => { resetLightSourceSetting(selected); onError(""); }}>{t("assetManager.lights.reset")}</button>
      </div>

      <fieldset disabled={busy || login} className="grid grid-cols-[minmax(8rem,1fr)_minmax(10rem,1.4fr)] items-center gap-x-3 gap-y-2">
        <span className="text-neutral-300">{t("assetManager.lights.brightness")}</span>
        <NumberField label="" title={t("assetManager.lights.brightness")} value={Math.round(settings.brightness * 100)}
          min={LIGHT_LIMITS.brightness.min * 100} max={LIGHT_LIMITS.brightness.max * 100} step={5} digits={0}
          defaultValue={Math.round(fallback.brightness * 100)} unit="%" slider
          onChange={value => patch({ brightness: value / 100 })} />

        <span className="text-neutral-300">{t("assetManager.lights.range")}</span>
        <NumberField label="" title={t("assetManager.lights.range")} value={settings.range} min={LIGHT_LIMITS.range.min} max={LIGHT_LIMITS.range.max} step={1} digits={0}
          defaultValue={fallback.range} unit={t("assetManager.lights.rangeUnit")} slider
          onChange={value => patch({ range: value })} />

        <span className="text-neutral-300">{t("assetManager.lights.burnTime")}</span>
        <NumberField label="" title={t("assetManager.lights.burnTime")} value={settings.burnMinutes} min={LIGHT_LIMITS.burnMinutes.min} max={LIGHT_LIMITS.burnMinutes.max}
          step={0.5} digits={1} defaultValue={fallback.burnMinutes} unit={t("assetManager.attachments.minutes")} slider
          onChange={value => patch({ burnMinutes: value })} />

        <span className="text-neutral-300">{t("assetManager.lights.color")}</span>
        <div className="flex items-center gap-2">
          <ColorField value={settings.color} onChange={color => patch({ color })}/>
          <code className="text-[11px] text-neutral-400">{settings.color}</code>
        </div>

        <span className="text-neutral-300">{t("assetManager.lights.flicker")}</span>
        <NumberField label="" title={t("assetManager.lights.flicker")} value={Math.round(settings.flicker * 100)}
          min={LIGHT_LIMITS.flicker.min * 100} max={LIGHT_LIMITS.flicker.max * 100} step={5} digits={0}
          defaultValue={Math.round(fallback.flicker * 100)} unit="%" slider
          onChange={value => patch({ flicker: value / 100 })} />
      </fieldset>

      {login && <SignInPopover className="fixed left-1/2 top-24 -translate-x-1/2" onDone={() => { setLogin(false); void publish(); }}
        onCancel={() => setLogin(false)} onError={onError}/>}
    </section>
  </div>;
}
