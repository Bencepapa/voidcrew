import assert from "node:assert/strict";
import {
  Group, LOD, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Scene, Texture,
  WebGLRenderTarget, type WebGLRenderer,
} from "three";
import { warmScene } from "./sceneWarmup";

const scene = new Scene();
const camera = new PerspectiveCamera();
const group = new Group();
group.visible = false;
scene.add(group, new PointLight(), new PointLight());
const detached = new LOD();
const geometry = new PlaneGeometry();
function loadedTexture() {
  const texture = new Texture({ width: 1, height: 1 });
  texture.needsUpdate = true;
  return texture;
}
const map = loadedTexture();
const sampler = loadedTexture();
const resident = loadedTexture();
const dirty = loadedTexture();
const unloaded = new Texture();
const shared = new MeshBasicMaterial({ map });
const alternate = new MeshBasicMaterial({ map: unloaded });
group.add(new Mesh(geometry, shared));
detached.addLevel(new Mesh(geometry, shared), 0);
const far = new Mesh(geometry, alternate);
far.visible = false;
detached.addLevel(far, 10);

const original = new WebGLRenderTarget(2, 2);
let target: WebGLRenderTarget | null = original;
const targets: (WebGLRenderTarget | null)[] = [];
const uploads: Texture[] = [];
let finalized = 0;
let ready = false;
let uploadStarted!: () => void;
const uploadedFirstTexture = new Promise<void>(resolve => { uploadStarted = resolve; });
const programs: { program: object; isReady: () => boolean; getUniforms: () => void }[] = [];
let draws = 0;
const renderer = {
  compileAsync() {
    targets.push(target);
    assert.equal(detached.parent, scene);
    assert.equal(group.visible, false);
    assert.equal(far.visible, false);
    programs.push({ program: {}, isReady: () => ready, getUniforms: () => {
      assert.equal(ready, true);
      finalized++;
    } });
    return uploadedFirstTexture.then(() => {
      assert.equal(detached.parent, null);
      assert.equal(targets.length, 2);
      setTimeout(() => { ready = true; }, 0);
    });
  },
  getRenderTarget: () => target,
  getActiveCubeFace: () => 0,
  getActiveMipmapLevel: () => 0,
  setRenderTarget: (value: WebGLRenderTarget | null) => { target = value; },
  initTexture: (texture: Texture) => {
    uploads.push(texture);
    uploadStarted();
  },
  info: { programs },
  properties: { get: (object: Texture) => ({
    __version: object === resident ? resident.version : object === dirty ? dirty.version - 1 : undefined,
    uniforms: { sampler: { value: sampler } },
  }) },
} as unknown as WebGLRenderer;

const report = await warmScene({
  renderer, scene, camera, detachedProps: [detached], extraTextures: [map, unloaded, original.texture, resident, dirty],
  isDisposed: () => false,
  draw() {
    assert.equal(finalized, 2);
    assert.equal(target, original);
    assert.equal(detached.parent, null);
    draws++;
  },
});
assert.equal(targets[0], null);
assert.notEqual(targets[1], original);
assert.deepEqual(uploads, [map, dirty, sampler]);
assert.equal(report.programs, 2);
assert.equal(report.textures, 3);
assert(report.compileMs >= report.compileSubmitMs);
assert.equal(draws, 1);
