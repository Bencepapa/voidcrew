/** A request that changes something in the store: not a read, not signing in, not listing a folder. */
export function isStoreWrite(path: string, method = "GET"): boolean {
  const verb = method.toUpperCase();
  if (verb === "GET" || verb === "HEAD") return false;
  return !path.startsWith("/auth/") && !path.startsWith("/storage/v1/object/list/");
}

/** The switch in maintenance.json; anything that is not plainly on is off. */
export function readMaintenance(text: string): boolean {
  try {
    return (JSON.parse(text.replace(/^\uFEFF/, "")) as { on?: unknown } | null)?.on === true;
  } catch {
    return false;
  }
}
