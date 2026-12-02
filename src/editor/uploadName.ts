export function nameFromUpload(current: string, fileName: string, limit: number, defaults: readonly string[] = []) {
  if (current.trim() && !defaults.includes(current)) return current;
  const stem = fileName.replace(/\.[^.]+$/, "").trim().slice(0, limit);
  return stem || current;
}
