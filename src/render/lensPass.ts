import * as THREE from "three";
import { Pass } from "three/addons/postprocessing/Pass.js";
import { screenToCamera } from "./lens";
import { renderMainScene } from "./viewport/mainSceneRender";

// The fisheye lens as a composer pass (see lens.ts), standing in for the RenderPass: the scene into a target of
// its own, then that picture drawn on a fine grid whose texture coordinates carry the distortion. Built-in
// materials only. The target is larger than the screen, since the lens magnifies the middle of the picture.

const GRID = 64;
// how much larger than the screen the scene's target is, a side: 1 + k up to SUPERSAMPLE, then slowly on up to
// MAX_SUPERSAMPLE (a strong lens magnifies the middle far more than any affordable target makes up for)
const SUPERSAMPLE = 1.4;
const MAX_SUPERSAMPLE = 2;

export class LensPass extends Pass {
  k = 0;
  private target: THREE.WebGLRenderTarget | null = null;
  private width = 1;
  private height = 1;
  private built = "";
  private readonly geometry = new THREE.PlaneGeometry(2, 2, GRID, GRID);
  private readonly material = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, toneMapped: false, fog: false,
    // (the alpha is passed on as it is: it carries the heat haze's mark, see heatHaze.ts)
    blending: THREE.NoBlending });
  private readonly grid = new THREE.Mesh(this.geometry, this.material);
  private readonly view = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(private readonly scene: THREE.Scene, private readonly camera: THREE.PerspectiveCamera, private readonly samples: number) {
    super();
    this.needsSwap = false;
    this.enabled = false;
    this.grid.frustumCulled = false;
  }

  override setSize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const wanted = this.k <= 0.5 ? Math.min(SUPERSAMPLE, 1 + this.k) : Math.min(MAX_SUPERSAMPLE, SUPERSAMPLE + (this.k - 0.5) * 0.4);
    const scale = Math.min(wanted, renderer.capabilities.maxTextureSize / Math.max(this.width, this.height));
    const width = Math.max(1, Math.round(this.width * scale));
    const height = Math.max(1, Math.round(this.height * scale));
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: this.samples });
      this.material.map = this.target.texture;
      this.material.needsUpdate = true;
    } else if (this.target.width !== width || this.target.height !== height) this.target.setSize(width, height);
    this.shape(this.camera.aspect);
    renderer.setRenderTarget(this.target);
    renderMainScene(this.scene, () => renderer.render(this.scene, this.camera));
    renderer.setRenderTarget(read);
    renderer.render(this.grid, this.view);
  }

  private shape(aspect: number) {
    const key = `${this.k}|${aspect}`;
    if (key === this.built) return;
    this.built = key;
    const position = this.geometry.getAttribute("position");
    const uv = this.geometry.getAttribute("uv");
    const p = { x: 0, y: 0 };
    for (let i = 0; i < position.count; i++) {
      p.x = position.getX(i);
      p.y = position.getY(i);
      screenToCamera(p, aspect, this.k);
      uv.setXY(i, (p.x + 1) / 2, (p.y + 1) / 2);
    }
    uv.needsUpdate = true;
  }

  // the target given back while the lens is off
  release() {
    this.target?.dispose();
    this.target = null;
    this.material.map = null;
  }

  override dispose() {
    this.release();
    this.geometry.dispose();
    this.material.dispose();
  }
}
