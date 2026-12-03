import inventory from "../game/builtinImages.json";
import { builtinMediaBaseline } from "../game/builtinMediaState";
import type { BuiltinImage, BuiltinImageFields, ImageFile } from "../game/builtinMediaIndex";
import type { SharedImage } from "./sharedImages";

type RepoImage = BuiltinImageFields & { files: BuiltinImage["files"] };
const repoImages = inventory as Record<string, RepoImage>;
export const isBuiltinImage = (id: string) => Object.hasOwn(repoImages, id);

function imageOf(id: string, { files, pickup, ...fields }: RepoImage, url: (role: ImageFile, file: string) => string): SharedImage {
  const optional = (role: ImageFile) => files[role] && url(role, files[role]!);
  const normalUrl = optional("normal"), depthUrl = optional("depth");
  return {
    ...fields, id, url: url("diffuse", files.diffuse), normalUrl, depthUrl,
    surfaceUrl: optional("surface"), emissiveUrl: optional("emissive"),
    pickup: pickup && { ...pickup, depthUrl: depthUrl ?? "", normalUrl: normalUrl ?? "" },
  };
}

export function builtinImage(id: string, restore = false) {
  if (!isBuiltinImage(id)) return;
  const base = import.meta.env.BASE_URL;
  const { entry, url } = builtinMediaBaseline("images", id, base);
  const repo = repoImages[id];
  if (!restore && entry) {
    const image = entry as BuiltinImage;
    if (image.type === repo.type) return imageOf(id, { ...image, world: repo.world }, url);
  }
  return imageOf(id, repo, (_role, file) => base + file);
}

export const builtinImages = () => Object.keys(repoImages).map(id => builtinImage(id)!);
