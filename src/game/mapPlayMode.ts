export function readMapPlayMode(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

export function resolveMapPlayMode<Mode>(modes: ReadonlyMap<string, Mode>, configured?: string, override?: string): Mode | undefined {
  return (override ? modes.get(override) : undefined) ?? (configured ? modes.get(configured) : undefined);
}
