export const sceneSyntax: Readonly<Record<string, string>> = {
  "@scene": "@scene",
  "@black": "@black on|off [seconds]",
  "@image": "@image id|off [seconds]",
  "@clear": "@clear",
  "@sfx": "@sfx sound-id",
  "@camera": "@camera pose|game [seconds]",
  "@glow": "@glow off [seconds] | @glow strength=… source=… time=…",
  "@blur": "@blur amount [seconds]",
  "@sun": "@sun amount [seconds]",
  "@object": "@object prop-id move forward=… side=… h=… tilt=… turn=… time=…",
  "@hide": "@hide prop-id",
  "@show": "@show prop-id",
  "@move": "@move [cells]",
  "@place": "@place x y N|E|S|W",
  "@wait": "@wait seconds",
  "@as": "@as [character]",
  "@party": "@party join|leave character [quiet]",
  "@glass": "@glass break|crack|seal x y N|E|S|W",
  "@lightning": "@lightning",
  "@map": "@map map-id",
  "@goto": "@goto passage",
  "after": "(after: 1.5s)[…]",
  "$sfx": '($sfx: "sound-id")',
  "$ambient": '($ambient: "sound-id")',
};

export function tweeCompletion(before: string) {
  const link = /\[\[(?:[^\]]*?(?:->|\|))?([^\[\]]*)$/.exec(before);
  if (link) return { kind: "passage", length: link[1].length } as const;
  const command = /(?:^|\[)\s*(@[\w-]+)\s+([\w-]*)$/.exec(before);
  if (command) {
    const kinds: Record<string, "image" | "sound" | "character" | "pose" | "prop" | "passage"> = {
      "@image": "image", "@sfx": "sound", "@as": "character", "@camera": "pose",
      "@hide": "prop", "@show": "prop", "@object": "prop", "@goto": "passage",
    };
    const kind = kinds[command[1].toLowerCase()];
    if (kind) return { kind, length: command[2].length };
  }
  const macro = /\(\s*\$(?:sfx|ambient)\s*:\s*["']([\w-]*)$/i.exec(before);
  if (macro) return { kind: "sound", length: macro[1].length } as const;
  const prefix = /(?:^|\[)\s*(@[\w-]*)$/.exec(before);
  if (prefix) return { kind: "command", length: prefix[1].length } as const;
}

/** External timeline edits replace only the changed span so the code editor keeps its selection and undo history. */
export function tweeChange(before: string, after: string) {
  let from = 0;
  let to = before.length;
  let end = after.length;
  while (from < to && from < end && before[from] === after[from]) from++;
  while (to > from && end > from && before[to - 1] === after[end - 1]) { to--; end--; }
  return { from, to, insert: after.slice(from, end) };
}
