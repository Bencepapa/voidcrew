// Light from behind a figure, along its outline. A figure is a flat picture that faces the viewer, so a lamp behind
// it leaves it dark: nothing of it is turned to that lamp. Real things still catch it at their edges. Here the edge is
// looked up in the picture itself (where a step towards the light is empty already), and takes the light's colour.
// Used by useLightGrid for materials with userData.rimLight that have a normal map (its axes tell where the
// picture's own right and up are).

/** How strong it is, for all figures: 0 is none (and costs nothing but the question). */
export const RIM_LIGHT = { value: 0 };

export const RIM_LIGHT_GLSL = `
uniform float uRimLight;
#ifdef USE_NORMALMAP_TANGENTSPACE
#define RIM_LIGHT
// how near the outline is to the right, left, above and below
vec4 rimEdge = vec4(0.0);
vec3 rimSum = vec3(0.0), rimRight, rimUp, rimFront;
float rimEmpty(vec2 d) { return 1.0 - 0.5 * (step(0.5, texture2D(map, vMapUv + d).a) + step(0.5, texture2D(map, vMapUv + d * 0.5).a)); }
void rimBegin(mat3 axes, vec3 front) {
  rimRight = normalize(axes[0]); rimUp = normalize(axes[1]); rimFront = front;
  // (some texels of the picture, but far off no less than two pixels of the screen)
  vec2 size = max(4.0 / vec2(textureSize(map, 0)), 2.0 * fwidth(vMapUv));
  rimEdge = vec4(rimEmpty(vec2(size.x, 0.0)), rimEmpty(vec2(-size.x, 0.0)), rimEmpty(vec2(0.0, size.y)), rimEmpty(vec2(0.0, -size.y)));
}
// a light from direction d (view space)
void rimBy(vec3 d, vec3 color) {
  float behind = -dot(d, rimFront);
  vec2 side = vec2(dot(d, rimRight), dot(d, rimUp));
  float edge = dot(rimEdge, max(vec4(side.x, -side.x, side.y, -side.y), 0.0));
  // (right behind it: all round)
  float round1 = max(max(rimEdge.x, rimEdge.y), max(rimEdge.z, rimEdge.w)) * 0.55 * pow(max(behind, 0.0), 3.0);
  rimSum += color * max(1.4 * edge, round1) * smoothstep(-0.35, 0.45, behind);
}
#endif`;

/** The ambient cube has no one direction: what comes from behind and beside, as far as it is more than what comes from the front. */
export const RIM_LIGHT_CUBE_GLSL = `
#ifdef RIM_LIGHT
if (uRimLight > 0.0 && max(max(rimEdge.x, rimEdge.y), max(rimEdge.z, rimEdge.w)) > 0.0) {
  vec3 rimBack = -0.6 * rimFront, rimAhead = lgCube(inverseTransformDirection(rimFront, viewMatrix), lgUvw) * 0.7;
  vec3 rimBaked = rimEdge.x * max(vec3(0.0), lgCube(inverseTransformDirection(rimBack + 0.8 * rimRight, viewMatrix), lgUvw) - rimAhead)
    + rimEdge.y * max(vec3(0.0), lgCube(inverseTransformDirection(rimBack - 0.8 * rimRight, viewMatrix), lgUvw) - rimAhead)
    + rimEdge.z * max(vec3(0.0), lgCube(inverseTransformDirection(rimBack + 0.8 * rimUp, viewMatrix), lgUvw) - rimAhead)
    + rimEdge.w * max(vec3(0.0), lgCube(inverseTransformDirection(rimBack - 0.8 * rimUp, viewMatrix), lgUvw) - rimAhead);
  rimSum += rimBaked * uLgScale;
}
#endif`;
