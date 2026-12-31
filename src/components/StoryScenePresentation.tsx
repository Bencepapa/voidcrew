import { useEffect, useState, type ReactNode } from "react";
import type { SceneBackdropFrame } from "../game/story/sceneBackdrop";
import { resolveSceneImage, type SceneBeat, type SceneCursor } from "../game/story/storyScene";
import { sharedImage, useSharedImages } from "../render/sharedImages";
import type { WorldId } from "../game/worlds";
import { loadPortrait, portraitNow } from "./portraitCache";

const sceneImageUrl = (id: string) => resolveSceneImage(id, sharedImage, import.meta.env.BASE_URL);

// speakers who are only heard: no picture is looked for
const FACELESS = new Set(["hang"]);

const portraitUrls = (images: readonly { id: string; type: string; url: string }[], id: string, mood?: string) => {
  const urlOf = (name: string) => images.find((image) => image.id === name && image.type === "portrait")?.url
    ?? `${import.meta.env.BASE_URL}portraits/${name}.webp`;
  const plain = urlOf(id);
  return { plain, wanted: mood ? urlOf(`${id}-${mood}`) : plain };
};

/** Fetches the portraits of these speakers ahead of their lines. */
export function usePortraitsAhead(speakers: readonly { speaker: string; mood?: string }[]) {
  const images = useSharedImages();
  useEffect(() => {
    for (const { speaker, mood } of speakers) {
      if (FACELESS.has(speaker)) continue;
      const { wanted, plain } = portraitUrls(images, speaker, mood);
      void loadPortrait(wanted, plain);
    }
  }, [images, speakers]);
}

// A mood is a picture of its own, `<who>-<mood>`, else the plain one. While it is still coming its place is kept, so the
// line does not jump; a speaker without a picture has no frame at all.
function Portrait({ id, mood }: { id: string; mood?: string }) {
  const { wanted, plain } = portraitUrls(useSharedImages(), id, mood);
  const [, setArrived] = useState("");
  const url = portraitNow(wanted);
  useEffect(() => {
    if (url !== undefined) return;
    let live = true;
    void loadPortrait(wanted, plain).then(() => { if (live) setArrived(wanted); });
    return () => { live = false; };
  }, [wanted, plain, url]);
  if (url === null) return null;
  const box = "h-24 w-24 shrink-0 rounded border border-neutral-700 sm:h-32 sm:w-32 short:h-16 short:w-16";
  // (decoded in the same frame as the text)
  return url ? <img key={url} src={url} alt="" decoding="sync" className={`${box} object-cover`}/> : <div className={`${box} bg-neutral-900`}/>;
}

export function StorySceneBackdrop({ beats, cursor, started = true, frame }: {
  beats: readonly SceneBeat[];
  cursor: Pick<SceneCursor, "image" | "imageMs" | "black" | "fadeMs">;
  started?: boolean;
  frame?: SceneBackdropFrame;
}) {
  // still pictures: the one that should show, with the one it replaces kept under it while it fades in (or out)
  const sharedImages = useSharedImages();
  const imageUrl = cursor.image && sceneImageUrl(cursor.image);
  const [images, setImages] = useState<{ now?: string; under?: string }>({});
  if (!frame && images.now !== imageUrl) setImages({ now: imageUrl, under: images.now });
  useEffect(() => {
    // (every picture of the passage is fetched before its turn comes)
    const urls = new Set(beats.flatMap(b => b.k === "image" && b.src ? [sceneImageUrl(b.src)] : []));
    for (const url of urls) new Image().src = url;
  }, [beats, sharedImages]);
  // a picture fades in once it is there; until then what was under it stays, or black: never the world behind
  const [arrived, setArrived] = useState<ReadonlySet<string>>(new Set());
  const arrive = (url: string) => setArrived((all) => all.has(url) ? all : new Set(all).add(url));
  const picture = "pointer-events-none absolute inset-0 h-full w-full object-cover";
  const now = frame ? imageUrl : images.now;
  const under = frame ? frame.under && sceneImageUrl(frame.under) : images.under;
  return <>
    {!frame && now && !arrived.has(now) && !(under && arrived.has(under)) && <div className="pointer-events-none absolute inset-0 bg-[#000]"/>}
    {under && <img src={under} alt="" className={picture}
      style={frame ? { opacity: frame.underOpacity } : now ? undefined : { animation: `scene-image-out ${cursor.imageMs}ms linear forwards` }}/>}
    {now && <img key={now} src={now} alt="" className={picture} onLoad={() => arrive(now)}
      style={frame ? { opacity: frame.imageOpacity } : arrived.has(now) ? { animation: `scene-image-in ${cursor.imageMs}ms linear` } : { opacity: 0 }}/>}
    <div className="pointer-events-none absolute inset-0 bg-[#000]" style={frame ? { opacity: frame.blackOpacity }
      : { opacity: cursor.black || !started ? 1 : 0, transition: `opacity ${cursor.fadeMs}ms linear` }}/>
  </>;
}

/** Who answers in a story of this world: the choices are the hero's words, whoever spoke last. */
export const answererOf = (world: WorldId): string | undefined => world === "fantasy" ? "balzaali" : undefined;

export function StorySceneLine({ shown, name, answerer, children }: {
  shown?: Extract<SceneBeat, { k: "line" }>;
  name: (id: string) => string;
  /** the children are this one's answers, under a portrait of their own when somebody else has just spoken */
  answerer?: string;
  children?: ReactNode;
}) {
  const other = !!answerer && !!shown?.speaker && shown.speaker !== answerer;
  return <section className="relative mx-auto max-h-full w-full max-w-3xl overflow-auto rounded border border-neutral-700 bg-neutral-950/90 p-4 short:max-w-2xl short:p-2 short:text-sm"><div className="flex gap-4 short:gap-2">
    {shown?.speaker && !FACELESS.has(shown.speaker) && <Portrait id={shown.speaker} mood={shown.mood}/>}
    <div className="min-w-0 flex-1">
      {shown?.speaker && <p className="mb-1 text-xs uppercase tracking-wide text-amber-300">{name(shown.speaker)}</p>}
      {shown && <p className={`whitespace-pre-wrap break-words text-lg text-neutral-100 short:text-sm ${shown.speaker ? "" : "italic"}`}>{shown.text}</p>}
      {!other && children}
    </div>
  </div>
  {other && <div className="mt-3 flex gap-4 border-t border-neutral-700 pt-3 short:mt-1.5 short:gap-2 short:pt-1.5">
    <Portrait id={answerer}/>
    <div className="min-w-0 flex-1">
      <p className="text-xs uppercase tracking-wide text-amber-300">{name(answerer)}</p>
      {children}
    </div>
  </div>}
  </section>;
}
