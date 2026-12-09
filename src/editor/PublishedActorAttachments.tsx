import { useEffect, useState } from "react";
import { actorHeight, type ActorType } from "../game/actors";
import { actorSize } from "../game/actorSize";
import type { WorldId } from "../game/worlds";
import { actorTypeOffsets } from "../render/actorOffsets";
import { actorSheetFiles } from "../render/actorSheetFiles";
import { ActorAttachmentFields } from "./ActorAttachmentFields";

export function PublishedActorAttachments({ id, type, world }: { id: string; type: ActorType; world: WorldId }) {
  const url = actorSheetFiles(type).diffuse;
  const [loaded, setLoaded] = useState<{ url: string; image: HTMLImageElement }>();
  useEffect(() => {
    const image = new Image();
    image.onload = () => setLoaded({ url, image });
    image.src = url;
    return () => { image.onload = null; };
  }, [url]);
  return <ActorAttachmentFields image={loaded?.url === url ? loaded?.image ?? null : null} layout={type}
    offsets={actorTypeOffsets(type)?.offsets ?? []} worldHeight={actorHeight(id)} actorScale={actorSize(id)}
    world={world} value={type}/>;
}
