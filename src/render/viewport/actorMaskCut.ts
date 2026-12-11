import * as THREE from "three";

// Where the actor's cover mask is set (see game/actorMask.ts), an attachment is
// left out, so the figure behind it shows: its own light and glow, no second draw.
export function createMaskCut() {
  return {
    uCutMask: { value: null as THREE.Texture | null },
    uCutSheet: { value: null as THREE.Texture | null },
    // the actor's current cell on its sheet: u0, v0, u1, v1 (swapped when mirrored or upside down)
    uCutRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    // the attachment's place on the actor's quad, and that quad's size
    uCutChild: { value: new THREE.Matrix4() },
    uCutSize: { value: new THREE.Vector2(1, 1) },
    uCutChannel: { value: new THREE.Vector3(1, 0, 0) },
  };
}
export type MaskCut = ReturnType<typeof createMaskCut>;

export function cutByMask(material: THREE.Material, uniforms: MaskCut) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}|actor-mask-cut`;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = "uniform mat4 uCutChild;\nvarying vec2 vCutAt;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvCutAt = (uCutChild * vec4(transformed, 1.0)).xy;");
    shader.fragmentShader = [
      "uniform sampler2D uCutMask;", "uniform sampler2D uCutSheet;", "uniform vec4 uCutRect;",
      "uniform vec2 uCutSize;", "uniform vec3 uCutChannel;", "varying vec2 vCutAt;", "",
    ].join("\n") + shader.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      {
        vec2 cutCell = vCutAt / uCutSize + 0.5;
        if (cutCell.x >= 0.0 && cutCell.x <= 1.0 && cutCell.y >= 0.0 && cutCell.y <= 1.0) {
          vec2 cutUv = mix(uCutRect.xy, uCutRect.zw, cutCell);
          if (dot(textureLod(uCutMask, cutUv, 0.0).rgb, uCutChannel) > 0.5 && textureLod(uCutSheet, cutUv, 0.0).a > 0.5) discard;
        }
      }`);
  };
}
