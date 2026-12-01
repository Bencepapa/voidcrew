import { PUDDLE_SSR, type createPuddleSsr } from "./puddleSsr";

export type SurfaceSsr = {
  uniforms?: ReturnType<typeof createPuddleSsr>["uniforms"];
  polish: boolean;
};

export function surfaceSsrKind(normalY: number) {
  return normalY > 0.5 ? "floor" : normalY < -0.5 ? "ceiling" : "wall";
}

export function mixSurfaceSsr(shader: { uniforms: object; fragmentShader: string }, uniforms: NonNullable<SurfaceSsr["uniforms"]>) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${PUDDLE_SSR}`);
}

const SURFACE_SSR_TRACE = `
  float ssrGloss = 1.0 - smoothstep(0.18, 0.48, material.roughness);
  if (ssrGloss > 0.0 && uPuddleSsrReady) {
    vec3 reflectedRay = reflect(-geometryViewDir, geometryNormal);
    vec4 ssrHit = screenReflection(-vViewPosition + nonPerturbedNormal * 0.035, reflectedRay, 0.09);
`;

export const SURFACE_SSR_RADIANCE = `${SURFACE_SSR_TRACE}
    iblRadiance = mix(iblRadiance, ssrHit.rgb * envMapIntensity, ssrHit.a * ssrGloss);
  }
`;

export const SURFACE_SSR_WITHOUT_CUBEMAP = `
#if defined( RE_IndirectSpecular )
${SURFACE_SSR_TRACE}
    radiance += ssrHit.rgb * ssrHit.a * ssrGloss;
  }
#endif
`;
