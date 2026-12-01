export function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s*\+\s*/g, "+").replace(/\s+/g, " ");
}
