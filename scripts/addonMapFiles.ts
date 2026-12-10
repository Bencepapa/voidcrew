import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Add-on maps live in src/modes/<addon>/maps/<world>/, outside the core map globs.
export function addonMapFiles(root: string) {
  const modes = join(root, "src/modes");
  const dirs = (folder: string) => existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true }).filter(entry => entry.isDirectory())
    : [];
  return dirs(modes).flatMap(mode => {
    const maps = join(modes, mode.name, "maps");
    return dirs(maps).flatMap(({ name: world }) => {
      const folder = join(maps, world);
      return readdirSync(folder, { withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith(".json"))
        .map(({ name }) => ({ id: name.slice(0, -5), world, path: join(folder, name) }));
    });
  });
}
