import { MeshPhysicalMaterial, ShaderChunk, Vector3, type Texture } from "three";
import { BOX_PROJECT_REFLECTION, type ReflectionRoom } from "./reflectionRooms";
import { PUDDLE_SSR, type createPuddleSsr } from "./puddleSsr";
import { PUDDLE_RIPPLES } from "./puddleRipples";

const BOX_REFLECTION = `
varying vec3 vPuddleWorld;
uniform float uPuddleTime;
uniform vec3 uPuddleRipple;
uniform vec3 uRoomMin;
uniform vec3 uRoomMax;
uniform vec3 uRoomCaptureOrigin;
uniform bool uProjectReflection;

${BOX_PROJECT_REFLECTION}`;

const WATER_REFLECTION = `
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  // Give the small water patch a readable reflection at normal play angles.
  // A grazing view still reflects more than a view from directly overhead.
  float rippleFacing = clamp(dot(normal, geometryViewDir), 0.0, 1.0);
  float roomReflection = mix(0.30, 0.95, pow(1.0 - rippleFacing, 2.0));
  outgoingLight = mix(outgoingLight, radiance, roomReflection);
#endif
#include <opaque_fragment>`;

const HYBRID_WATER_REFLECTION = `
  vec4 ssrHit = puddleScreenReflection(-vViewPosition + normal * 0.018, reflect(-geometryViewDir, normal));
  vec3 fallback = outgoingLight;
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    if (!uPuddleSsrOnly) fallback = radiance;
  #endif
  float rippleFacing = clamp(dot(normal, geometryViewDir), 0.0, 1.0);
  float roomReflection = mix(0.30, 0.95, pow(1.0 - rippleFacing, 2.0));
  outgoingLight = mix(outgoingLight, mix(fallback, ssrHit.rgb, ssrHit.a), roomReflection);
#include <opaque_fragment>`;

export function createPuddleMaterial(mask: Texture, time: { value: number }, room?: ReflectionRoom, ripple = new Vector3(1, 1, 1), ssr?: ReturnType<typeof createPuddleSsr>["uniforms"]) {
  const material = new MeshPhysicalMaterial({
    color: 0x27343c, map: mask, roughness: 0.055, ior: 1.33,
    transparent: true, opacity: 0.84, alphaTest: 0.1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  if (ssr) material.customProgramCacheKey = () => "puddle-ssr";
  material.onBeforeCompile = shader => {
    if (ssr) Object.assign(shader.uniforms, ssr);
    shader.uniforms.uPuddleTime = time;
    shader.uniforms.uPuddleRipple = { value: ripple };
    shader.uniforms.uRoomMin = { value: new Vector3(...(room?.bounds?.min ?? [0, 0, 0])) };
    shader.uniforms.uRoomMax = { value: new Vector3(...(room?.bounds?.max ?? [0, 0, 0])) };
    shader.uniforms.uRoomCaptureOrigin = { value: new Vector3(...(room?.origin ?? [0, 0, 0])) };
    shader.uniforms.uProjectReflection = { value: !!room?.bounds };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPuddleWorld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvPuddleWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${BOX_REFLECTION}${PUDDLE_RIPPLES}${ssr ? PUDDLE_SSR : ""}`)
      .replace("#include <map_fragment>", "diffuseColor.a *= texture2D(map, vMapUv).a;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 ripple = puddleRippleSlope(vPuddleWorld.xz, uPuddleTime, uPuddleRipple);
        normal = normalize(normal + mat3(viewMatrix) * ripple);`)
      .replace("#include <envmap_physical_pars_fragment>", ShaderChunk.envmap_physical_pars_fragment.replace(
        "envMapRotation * reflectVec", "envMapRotation * roomReflectionDirection(vPuddleWorld, reflectVec)"))
      .replace("#include <opaque_fragment>", ssr ? HYBRID_WATER_REFLECTION : WATER_REFLECTION);
  };
  return material;
}
