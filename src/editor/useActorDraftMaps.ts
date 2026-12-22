// An NPC draft's own sheet and normal map as the Asset Manager's preview shows them, laid over the published files.
import { useEffect, useMemo, useState } from "react";
import type { ActorType } from "../game/actors";
import { useBlobUrl } from "./ChannelControls";
import type { MaterialMaps } from "./materialMaps";
import { actorDiffuse, type ActorDraft } from "./sharedActors";

/** Undefined: no draft, or one cut into another grid than the published type the preview animates. */
export function useActorDraftMaps(draft: ActorDraft | undefined, type: Pick<ActorType, "cols" | "rows"> | undefined): MaterialMaps | undefined {
  const { diffuse, transparency, normal } = draft ?? {};
  const [cut, setCut] = useState<Blob | null>(null);
  useEffect(() => {
    let active = true;
    setCut(null);
    if (diffuse && transparency) {
      void actorDiffuse({ diffuse, transparency }).then(blob => { if (active) setCut(blob); }, () => { if (active) setCut(diffuse); });
    }
    return () => { active = false; };
  }, [diffuse, transparency]);
  const diffuseUrl = useBlobUrl(cut);
  const normalUrl = useBlobUrl(normal);
  const sameGrid = !!draft && !!type && draft.cols === type.cols && draft.roles.length === type.rows;
  return useMemo(() => sameGrid && diffuseUrl ? { diffuse: diffuseUrl, normal: normalUrl || undefined } : undefined, [sameGrid, diffuseUrl, normalUrl]);
}
