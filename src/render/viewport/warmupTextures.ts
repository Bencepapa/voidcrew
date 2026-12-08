import type { Material, Object3D, Texture, WebGLRenderer } from "three";

export function warmupTextures(renderer: WebGLRenderer, roots: Iterable<Object3D>, extras: Iterable<Texture> = []) {
  const textures = new Set<Texture>();
  const materials = new Set<Material>();
  function collect(value: unknown) {
    if (Array.isArray(value)) value.forEach(collect);
    else if ((value as Texture | null)?.isTexture && !(value as Texture).isRenderTargetTexture) {
      textures.add(value as Texture);
    }
  }
  for (const texture of extras) collect(texture);
  for (const root of roots) root.traverse(object => {
    const material = (object as Object3D & { material?: Material | Material[] }).material;
    if (Array.isArray(material)) material.forEach(entry => materials.add(entry));
    else if (material) materials.add(material);
  });
  for (const material of materials) {
    Object.values(material).forEach(collect);
    // Includes ShaderMaterial and samplers installed by onBeforeCompile.
    const { uniforms } = renderer.properties.get(material) as { uniforms?: Record<string, { value: unknown }> };
    if (uniforms) for (const uniform of Object.values(uniforms)) collect(uniform.value);
  }
  return textures;
}

export function needsWarmupUpload(renderer: WebGLRenderer, texture: Texture) {
  if (!texture.version || !texture.image) return false;
  // Match Three's per-context version check. A dirty texture still uploads.
  const { __version } = renderer.properties.get(texture) as { __version?: number };
  return __version !== texture.version;
}

export function createEarlyTextureWarmup(renderer: WebGLRenderer, textures: Set<Texture>, isDisposed: () => boolean) {
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let ms = 0;
  let uploaded = 0;
  function schedule() {
    if (!textures.size || stopped || scheduled !== undefined || isDisposed()) return;
    scheduled = setTimeout(() => {
      scheduled = undefined;
      if (isDisposed()) return;
      const start = performance.now();
      try {
        for (const texture of textures) {
          if (!texture.version || !texture.image) continue;
          if (needsWarmupUpload(renderer, texture)) {
            renderer.initTexture(texture);
            uploaded++;
          }
          textures.delete(texture);
          if (performance.now() - start >= 32) {
            schedule();
            break;
          }
        }
      } catch {
        // Let the final pass retry and report the error if it persists.
        stopped = true;
      } finally {
        ms += performance.now() - start;
      }
    }, 0);
  }
  return {
    schedule,
    include(root: Object3D) {
      if (stopped || isDisposed()) return;
      for (const texture of warmupTextures(renderer, [root])) textures.add(texture);
      schedule();
    },
    finish() {
      stopped = true;
      clearTimeout(scheduled);
      return { ms, uploaded };
    },
  };
}
