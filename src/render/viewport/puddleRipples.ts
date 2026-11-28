export const PUDDLE_RIPPLES = `
vec3 puddleRippleSlope(vec2 worldXZ, float time, vec3 settings) {
  vec2 p = worldXZ * (25.0 * settings.z);
  float t = time * settings.x;
  // Long crests along X, with curved fronts and varying spacing along Z.
  float warp = sin(dot(p, vec2(0.12, 0.26)) + t * 0.32);
  float crest = dot(p, vec2(0.14, 1.0)) - t * 2.2 + 1.5 * warp;
  float crossCrest = dot(p, vec2(-0.43, 0.81)) + t * 1.37 - 0.8 * warp;
  float primary = sin(crest) * (1.0 - smoothstep(1.0, 3.14, fwidth(crest)));
  float secondary = sin(crossCrest) * (1.0 - smoothstep(1.0, 3.14, fwidth(crossCrest)));
  float envelope = 0.72 + 0.28 * sin(dot(p, vec2(0.09, -0.17)) + t * 0.43);
  vec2 slope = (vec2(0.20, 1.0) * primary * envelope + vec2(-0.21, 0.39) * secondary) * (0.018 * settings.y);
  return vec3(slope.x, 0.0, slope.y);
}
`;
