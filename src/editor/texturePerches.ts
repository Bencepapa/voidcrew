// The perches of a texture set (see concept/billboard-attachments-plan.md section 8): a built-in texture's from the
// built-in index (or the bundled copy), an uploaded one's from its shared meta. Unknown: none.
import type { PerchSpec } from "../game/perches";
import { builtinBaseline, isCodeTexture } from "./builtinTextureState";
import { editableSharedInfo } from "./textureLibrary";

export const texturePerchesOf = (id: string): readonly PerchSpec[] | undefined =>
  isCodeTexture(id) ? builtinBaseline(id).entry?.perches : editableSharedInfo(id)?.meta?.perches;
