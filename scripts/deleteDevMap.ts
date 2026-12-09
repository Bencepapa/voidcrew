import { unlinkSync } from "node:fs";
import { join } from "node:path";

export function deleteDevMap(dir: string, id: string, world: string | null, beforeDelete: (file: string) => void): number {
  if (!/^[\w-]+$/.test(id) || world !== null && world !== "scifi" && world !== "fantasy") return 400;
  for (const folder of world ? [world] : ["scifi", "fantasy"]) {
    const file = join(dir, folder, `${id}.json`);
    beforeDelete(file);
    try {
      unlinkSync(file);
      return 204;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") return 500;
    }
  }
  return 404;
}
