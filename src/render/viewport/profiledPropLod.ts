import { LOD, type Camera } from "three";
import { profBegin, profEnabled, profEnd } from "./frameProfiler";

class ProfiledPropLod extends LOD {
  override update(camera: Camera) {
    profBegin("propLodSwap");
    try {
      super.update(camera);
    } finally {
      profEnd("propLodSwap");
    }
  }
}

export const PropLod = profEnabled ? ProfiledPropLod : LOD;
