import { bundledAssetRetirements } from "../game/sharedBuiltins";
import { rememberAssetRetirements } from "./assetRetirements";
import { applyCachedAssetRetirements, refreshAssetRetirements } from "./sharedAssetDeletion";
// Registers the definitions and sound samples bundled by `npm run pull:shared`,
// so a build with no shared store (or a guest who is offline) still has them. Called once at startup.
import { installBuiltinDefinitions } from "./builtinDefinitionState";
import { installBundledActors } from "./sharedActors";
import { installBundledDoors } from "./sharedDoorTypes";
import { installBundledProps } from "./sharedProps";
import { installBundledSounds } from "./sharedSounds";

export function installBundledDefinitions() {
  installBuiltinDefinitions();
  installBundledProps();
  installBundledDoors();
  installBundledActors();
  installBundledSounds();
  rememberAssetRetirements(bundledAssetRetirements);
  applyCachedAssetRetirements();
  void refreshAssetRetirements().catch(error => console.warn("[shared] Could not load asset deletions", error));
}
