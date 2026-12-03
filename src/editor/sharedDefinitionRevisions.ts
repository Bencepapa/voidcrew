export const definitionRevisionOf = (base: string) => Number(/\/r([1-9]\d*)\/$/.exec(base)?.[1]) || 0;

export interface DefinitionHead<T> { definition: T; rev: number }

export function withDefinitionHead<T>(read: (raw: unknown) => T | undefined) {
  return (raw: unknown, base: string): DefinitionHead<T> | undefined => {
    const definition = read(raw);
    if (definition !== undefined) return { rev: definitionRevisionOf(base), definition };
  };
}

// A read that finishes late can never replace an installed head or reorder the catalog.
export function mergeDefinitionHeads<T>(installed: ReadonlyMap<string, DefinitionHead<T>> | undefined, incoming: ReadonlyMap<string, DefinitionHead<T>>) {
  const next = new Map(installed);
  for (const [id, entry] of incoming) if (entry.rev > (next.get(id)?.rev ?? 0)) next.set(id, entry);
  return next;
}
