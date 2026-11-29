import { Mesh, OrthographicCamera, type PMREMGenerator, type ShaderMaterial, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { withReflectionTarget } from "./reflectionCapture";
import { trackShaderCompilation } from "./roomShaderPrecompile";

// PMREMGenerator exposes cubemap conversion precompilation, but initializes
// the size-dependent GGX material only when it allocates its targets.
type FilterInternals = {
  _setSize?: (size: number) => void;
  _allocateTargets?: () => WebGLRenderTarget;
  _ggxMaterial?: ShaderMaterial | null;
  _lodMeshes?: Mesh[];
};

const pending = new WeakMap<PMREMGenerator, () => boolean>();

export function precompileRoomFilter(renderer: WebGLRenderer, filter: PMREMGenerator, size: number) {
  const current = pending.get(filter);
  if (current) return { programs: 0, ready: current };
  const internals: FilterInternals = filter as unknown as FilterInternals;
  const { _setSize, _allocateTargets } = internals;
  if (!_setSize || !_allocateTargets || internals._ggxMaterial !== null) return;
  const compilation = trackShaderCompilation(renderer, () => {
    _setSize.call(filter, size);
    const target = _allocateTargets.call(filter);
    try {
      withReflectionTarget(renderer, () => {
        renderer.setRenderTarget(target);
        filter.compileCubemapShader();
        const material = internals._ggxMaterial;
        const geometry = internals._lodMeshes?.[1]?.geometry;
        if (material && geometry) renderer.compile(new Mesh(geometry, material), new OrthographicCamera());
      });
    } finally {
      target.dispose();
    }
  });
  if (!compilation?.programs) return;
  const { programs, ready: compiled } = compilation;
  const deadline = performance.now() + 5000;
  function ready() {
    if (performance.now() < deadline && !compiled()) return false;
    pending.delete(filter);
    return true;
  }
  pending.set(filter, ready);
  return { programs, ready };
}
