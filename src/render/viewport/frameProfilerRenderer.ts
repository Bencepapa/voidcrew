import type { WebGLRenderer } from "three";
import { profBegin, profEnabled, profEnd, profWork } from "./frameProfiler";
import type { FrameSection } from "./frameProfilerHistory";

type GlMethod = {
  [K in keyof WebGL2RenderingContext]: WebGL2RenderingContext[K] extends (...args: never[]) => unknown ? K : never;
}[keyof WebGL2RenderingContext];

const instrumented = profEnabled ? new WeakSet<WebGLRenderer>() : undefined;

export function profileViewportRenderer(renderer: WebGLRenderer) {
  if (!instrumented || instrumented.has(renderer)) return;
  const context = renderer.getContext();
  if (!("texStorage3D" in context)) return;
  const gl = context;
  instrumented.add(renderer);

  function instrument(section: FrameSection, methods: readonly GlMethod[]) {
    for (const method of methods) {
      const original = gl[method] as (...args: unknown[]) => unknown;
      Object.defineProperty(gl, method, {
        configurable: true,
        writable: true,
        value(...args: unknown[]) {
          profBegin(section);
          try {
            return original.apply(gl, args);
          } finally {
            profEnd(section);
          }
        },
      });
    }
  }

  // Three uploads on first use (and on texture version changes) inside render().
  instrument("textureUpload", [
    "texImage2D", "texImage3D", "texSubImage2D", "texSubImage3D", "texStorage2D", "texStorage3D",
    "compressedTexImage2D", "compressedTexImage3D", "compressedTexSubImage2D", "compressedTexSubImage3D", "generateMipmap",
  ]);
  instrument("bufferUpload", ["bufferData", "bufferSubData"]);
  // Linking can return before the driver finishes. Three queries the new
  // program on first use, where a blocking wait can show up.
  instrument("shaderCompile", [
    "compileShader", "linkProgram", "getProgramParameter", "getProgramInfoLog", "getShaderParameter",
  ]);
  renderer.initTexture = profWork("textureUpload", renderer.initTexture);
  renderer.compile = profWork("shaderCompile", renderer.compile);
}
