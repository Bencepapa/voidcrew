// Lights of a game's own that come, go and change while it runs (a warning lamp, a door that lets daylight in): they share
// the fixed pool with the map's lights and rank with them, so a new one makes no shader anew. Filled by an outside view.
export interface ExtraLight { key: string; x: number; y: number; z: number; color: number; intensity: number; range: number }
export const EXTRA_LIGHTS: { list: ExtraLight[] } = { list: [] };
