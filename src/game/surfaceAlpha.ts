import type { PropType } from "./props";

export interface SurfaceAlpha {
  alphaBlend?: boolean;
  opacity?: number;
}

export function readSurfaceAlpha(value: SurfaceAlpha): SurfaceAlpha {
  const opacity = value.opacity;
  return {
    ...(value.alphaBlend === true && { alphaBlend: true }),
    ...(typeof opacity === "number" && Number.isFinite(opacity) && opacity < 1 && { opacity: Math.max(0, opacity) }),
  };
}

export function supportsPropAlpha(kind: PropType["kind"] | undefined) {
  return kind === "billboard" || kind === "panel" || kind === "cross";
}

export function propBlendsAlpha(alpha: SurfaceAlpha, kind: PropType["kind"] | undefined) {
  return alpha.alphaBlend === true && supportsPropAlpha(kind);
}

export function surfaceAlphaMaterial(alpha: SurfaceAlpha) {
  return alpha.alphaBlend === true
    ? { transparent: true, opacity: readSurfaceAlpha(alpha).opacity ?? 1, alphaTest: 0, depthWrite: false }
    : { transparent: false, opacity: 1, alphaTest: 0.5, depthWrite: true };
}
