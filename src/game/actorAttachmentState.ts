import type { ActorAttachment, ActorEffect } from "./actorAttachments";
import type { ItemStack } from "./items";
import type { AttachmentContext } from "./mapEnvironment";
import { attachmentChance } from "./propAttachments";
import { roll } from "./roll";

// What an NPC carries (see actorAttachments.ts) is rolled once per actor and attachment: the key is the actor's own
// (its level scope first, so a level restart clears it - see clearLevelKeys), the roll deterministic per seed.
export const actorAttachmentKey = (actorKey: string, attId: string): string => `${actorKey}|att ${attId}`;

const NONE: ReadonlySet<string> = new Set();

// An effect (see ActorEffect) is rolled with the attachments, in the same presence set, under an id of its own.
export const actorEffectPresenceId = (effectId: string): string => `fx:${effectId}`;

// The rows rolled for an NPC type: its attachments, then its effects (by their presence ids).
export function actorPresenceRows(
  atts: readonly ActorAttachment[] | undefined, effects: readonly ActorEffect[] | undefined,
): readonly Pick<ActorAttachment, "id" | "chance">[] {
  if (!effects?.length) return atts ?? [];
  return [...(atts ?? []), ...effects.map(e => ({ id: actorEffectPresenceId(e.id), chance: e.chance }))];
}

// The attachments present on one actor. `rolled`: the presence already rolled (by attachment key), kept so a
// level's flags or weather changing later does not change what an NPC holds; new rolls are written into it.
// `off`: attachments the map switched off on this NPC (ActorSpec.attachOff).
export function rollActorAttachments(
  atts: readonly Pick<ActorAttachment, "id" | "chance">[] | undefined, actorKey: string, ctx: AttachmentContext,
  rolled: Map<string, boolean>, off?: readonly string[],
): ReadonlySet<string> {
  if (!atts?.length) return NONE;
  const present = new Set<string>();
  for (const att of atts) {
    if (off?.includes(att.id)) continue;
    const key = actorAttachmentKey(actorKey, att.id);
    let here = rolled.get(key);
    if (here === undefined) {
      here = roll(`${key}#0`) < attachmentChance(att, ctx);
      rolled.set(key, here);
    }
    if (here) present.add(att.id);
  }
  return present.size ? present : NONE;
}

// The item an attachment leaves on the ground when its NPC dies: its pickup (null: an ornament, nothing), or the
// item it is drawn from; none for "vanish" or an item the game does not know.
export function deathDrop(att: ActorAttachment, known: (item: string) => boolean): ItemStack | null {
  if ((att.onDeath ?? "drop") !== "drop" || att.pickup === null) return null;
  const item = att.pickup ?? att.item;
  if (!item || !known(item)) return null;
  return { item, count: att.count ?? 1 };
}

// What falls to the ground from a dying NPC: its present attachments that drop, in the type's order.
export function deathDrops(
  atts: readonly ActorAttachment[] | undefined, present: ReadonlySet<string>, known: (item: string) => boolean,
): ItemStack[] {
  return (atts ?? []).flatMap(att => {
    const drop = present.has(att.id) ? deathDrop(att, known) : null;
    return drop ? [drop] : [];
  });
}
