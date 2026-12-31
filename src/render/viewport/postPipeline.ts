import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createLookResolver, type ResolvedLook } from "../../game/look";
import { mapGlowStrength } from "../../game/renderLook";
import type { GameMap } from "../../game/types";
import { WORLDS } from "../../game/worlds";
import { createColorLookPass, type ColorLookPass } from "../colorLookPass";
import { DarkFantasyShader, updateDarkFantasyUniforms } from "../darkFantasyShader";
import { cameraLens, lensK } from "../lens";
import { stageBlur, stageGlow } from "../../game/story/sceneStage";
import { GlowPass } from "../glowPass";
import { HeatHazeShader } from "../heatHaze";
import { pointOnScreen, sunOnScreen } from "../sunOnScreen";
import { sunDirection } from "../skySampling";
import { mixGlow, type SceneLight } from "./sceneLight";
import { skySun } from "./sky";
import { LensPass } from "../lensPass";
import { geometryViewMaterial } from "./materials";
import { copyPropBillboardShader, PropBillboard } from "./propBillboard";
import { profBegin, profEnd } from "./frameProfiler";
import { renderMainScene } from "./mainSceneRender";
import type { GeometryViewId, ViewportSettings } from "./settings";

interface PostPipelineContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  settingsRef: { readonly current: ViewportSettings };
  latestMapRef: { readonly current: GameMap };
}

// Time the composer's scene pass separately from its effects.
class ProfiledScenePass extends RenderPass {
  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget,
    deltaTime: number, maskActive: boolean) {
    renderMainScene(this.scene, () => super.render(renderer, write, read, deltaTime, maskActive));
  }
}

export function createPostPipeline({ renderer, scene, camera, settingsRef, latestMapRef }: PostPipelineContext) {
  function renderScene() {
    renderMainScene(scene, () => renderer.render(scene, camera));
  }
  const cutoutFaceMaterials = new Map<THREE.Material, THREE.MeshNormalMaterial>();
  const billboardWireMaterials = new Map<THREE.Material, THREE.Material>();
  function billboardWireMaterial(material: THREE.Material): THREE.Material {
    let wire = billboardWireMaterials.get(material);
    if (!wire) {
      wire = geometryViewMaterial("wireframe")!.clone();
      copyPropBillboardShader(material, wire);
      wire.allowOverride = false;
      billboardWireMaterials.set(material, wire);
    }
    return wire;
  }
  function cutoutFaceMaterial(material: THREE.Material): THREE.Material {
    const { map } = material as THREE.MeshStandardMaterial;
    if (!map || !material.alphaTest) return material;
    let faces = cutoutFaceMaterials.get(material);
    if (!faces) {
      // MeshNormalMaterial has no diffuse map. Keep just the alpha mask so
      // the geometry view shows the same silhouette as the textured view.
      faces = new THREE.MeshNormalMaterial({ side: material.side });
      faces.allowOverride = false;
      faces.onBeforeCompile = (shader) => {
        if (map.matrixAutoUpdate) map.updateMatrix();
        shader.uniforms.cutoutMap = { value: map };
        shader.uniforms.cutoutTransform = { value: map.matrix };
        shader.uniforms.cutoutThreshold = { value: material.alphaTest };
        shader.vertexShader = shader.vertexShader
          .replace("#include <uv_pars_vertex>", "#include <uv_pars_vertex>\nvarying vec2 cutoutUv;\nuniform mat3 cutoutTransform;")
          .replace("#include <uv_vertex>", "#include <uv_vertex>\ncutoutUv = (cutoutTransform * vec3(uv, 1.0)).xy;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <uv_pars_fragment>", "#include <uv_pars_fragment>\nvarying vec2 cutoutUv;\nuniform sampler2D cutoutMap;\nuniform float cutoutThreshold;")
          .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (texture2D(cutoutMap, cutoutUv).a < cutoutThreshold) discard;");
      };
      copyPropBillboardShader(material, faces);
      cutoutFaceMaterials.set(material, faces);
    }
    return faces;
  }
  // The optional post-processes: the scene (through the fisheye lens when that is on, see lensPass.ts) into a half-float target (MSAA when antialiasing is on), the
  // output pass (tone mapping, sRGB), then the map's colour look (a LUT, see colorLookPass.ts), then the
  // dark fantasy colour pass last, to the screen; a pass that isn't on is skipped. Textured view only, and
  // only when one of them is on: otherwise the scene is drawn straight to the screen as ever.
  let post: { composer: EffectComposer; scene: RenderPass; lens: LensPass; haze: ShaderPass; glow: GlowPass; pass: ShaderPass; look: ColorLookPass; ratio: number; w: number; h: number } | null = null;
  const resolveLook = createLookResolver();
  // the colour look to draw now: the map's own, else its world's default (null: none, or switched off)
  function currentLook(s: ViewportSettings): ResolvedLook | null {
    if (s.postLookOff) return null;
    const m = latestMapRef.current;
    return resolveLook(m.look, WORLDS[m.world]?.defaultLook);
  }
  function renderPost(s: ViewportSettings, look: ResolvedLook | null) {
    const size = renderer.getSize(new THREE.Vector2());
    const ratio = renderer.getPixelRatio();
    if (!post) {
      const target = new THREE.WebGLRenderTarget(size.x * ratio, size.y * ratio, { type: THREE.HalfFloatType, samples: s.antialias ? 4 : 0 });
      const composer = new EffectComposer(renderer, target);
      composer.setPixelRatio(ratio);
      composer.setSize(size.x, size.y);
      const scenePass = new ProfiledScenePass(scene, camera);
      composer.addPass(scenePass);
      const lens = new LensPass(scene, camera, s.antialias ? 4 : 0);
      composer.addPass(lens);
      const haze = new ShaderPass(HeatHazeShader);
      composer.addPass(haze);
      const glow = new GlowPass();
      composer.addPass(glow);
      composer.addPass(new OutputPass());
      const lookPass = createColorLookPass();
      composer.addPass(lookPass.pass);
      const pass = new ShaderPass(DarkFantasyShader);
      composer.addPass(pass);
      post = { composer, scene: scenePass, lens, haze, glow, pass, look: lookPass, ratio, w: size.x, h: size.y };
    } else if (post.ratio !== ratio || post.w !== size.x || post.h !== size.y) {
      post.composer.setPixelRatio(ratio);
      post.composer.setSize(size.x, size.y);
      post.ratio = ratio;
      post.w = size.x;
      post.h = size.y;
    }
    const k = cameraLens(camera);
    post.lens.k = k;
    post.lens.enabled = k > 0;
    post.scene.enabled = !k;
    if (!k) post.lens.release();
    const u = post.pass.uniforms;
    updateDarkFantasyUniforms(u, s);
    post.pass.enabled = s.postDark;
    post.look.apply(look);
    const staged = camera.userData.sceneLight as SceneLight | undefined;
    const light = mixGlow({ glow: mapGlowStrength(s), threshold: s.glowThreshold, rays: s.godRays }, staged);
    post.glow.glow = light.glow;
    post.glow.threshold = light.threshold;
    post.glow.rays = !(light.rays > 0) ? 0
      : light.at ? light.rays * pointOnScreen(camera, light.at, post.glow.sun)
      : s.skyLightIntensity > 0 ? light.rays * sunOnScreen(camera, s.skyLightAzimuth, s.skyLightElevation, post.glow.sun) : 0;
    post.glow.blur = staged?.blur ?? 0;
    post.glow.enabled = post.glow.glow > 0 || post.glow.rays > 0 || post.glow.blur > 0;
    const sheets = hazeSheets(s);
    post.haze.enabled = !!sheets;
    if (sheets) {
      post.haze.uniforms.uTime.value = (performance.now() / 1000) % 10000;
      post.haze.uniforms.uFine.value = (sheets.userData.fine as number | undefined) ?? 1;
      sheets.visible = true;
    }
    try {
      post.composer.render();
    } finally {
      if (sheets) sheets.visible = false;
    }
  }
  // how bright the sun's disc is against the glow's threshold
  const SUN_DISC = 4;
  // (drawn where the map has rays; while a story scene's own source has them it stays in the sky, too dim to cast any)
  function showSun(s: ViewportSettings) {
    const light = mixGlow({ glow: mapGlowStrength(s), threshold: s.glowThreshold, rays: s.godRays }, camera.userData.sceneLight as SceneLight | undefined);
    if ((light.at ? s.godRays > 0 : light.rays > 0) && s.skyLightIntensity > 0) {
      skySun.direction.value.set(...sunDirection(s.skyLightAzimuth, s.skyLightElevation));
      skySun.color.value.set(s.skyLightColor).multiplyScalar(light.at ? 1 : SUN_DISC);
    } else skySun.color.value.setScalar(0);
  }
  const glowing = (s: ViewportSettings) => !!camera.userData.sceneLight || mapGlowStrength(s) > 0 || (s.godRays > 0 && s.skyLightIntensity > 0);
  // the heat haze to draw now (see heatHaze.ts); left out on the lighter particle settings
  function hazeSheets(s: ViewportSettings): THREE.Object3D | undefined {
    const group = scene.userData.heatHaze as THREE.Object3D | undefined;
    return s.particleQuality >= 0.5 && group?.userData.count ? group : undefined;
  }
  function warmupOutputs(reflections: boolean): readonly ("screen" | "linear")[] {
    const s = settingsRef.current;
    const map = latestMapRef.current;
    if (s.geometryView !== "textured") return ["screen"];
    if (s.postDark || currentLook(s) || mapGlowStrength(s) > 0 || (s.godRays > 0 && s.skyLightIntensity > 0)) {
      return ["linear"];
    }
    const now = performance.now();
    const haze = s.particleQuality >= 0.5 && map.smokes?.some(spec => spec.effect === "haze");
    // The lens can turn off overhead, and a staged effect can end during play.
    return reflections || lensK(s.fisheye) || haze || map.triggers?.length || stageGlow(now) || stageBlur(now)
      ? ["screen", "linear"] : ["screen"];
  }
  function renderGeometryView(view: GeometryViewId, s: ViewportSettings) {
    scene.overrideMaterial = geometryViewMaterial(view);
    showSun(s);
    if (view === "textured") {
      const look = currentLook(s);
      if (s.postDark || look || cameraLens(camera) || hazeSheets(s) || glowing(s)) {
        profBegin("postProcessing");
        renderPost(s, look);
        profEnd("postProcessing");
        return;
      }
    }
    if (view !== "faces" && view !== "wireframe") {
      renderScene();
      return;
    }
    profBegin("materials");
    const originals: { mesh: THREE.Mesh; material: THREE.Mesh["material"] }[] = [];
    scene.traverseVisible((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material;
      const replacement = view === "wireframe"
        ? !Array.isArray(material) && object instanceof PropBillboard ? billboardWireMaterial(material) : material
        : Array.isArray(material)
          ? material.some((face) => face.alphaTest) ? material.map(cutoutFaceMaterial) : material
          : cutoutFaceMaterial(material);
      if (replacement === material) return;
      originals.push({ mesh, material });
      mesh.material = replacement;
    });
    profEnd("materials");
    try {
      renderScene();
    } finally {
      profBegin("materials");
      for (const { mesh, material } of originals) mesh.material = material;
      profEnd("materials");
    }
  }

  // the passes' own hand-written shaders (see keepShaderSources)
  const shaderMaterials = (): THREE.ShaderMaterial[] => (post?.composer.passes ?? []).flatMap(pass =>
    Object.values(pass).filter((value): value is THREE.ShaderMaterial => !!(value as THREE.ShaderMaterial | null)?.isShaderMaterial));

  function dispose() {
    post?.composer.dispose();
    post?.look.dispose();
    post?.lens.dispose();
    post?.glow.dispose();
    post = null;
  }

  // Released with the scene materials, after the composer.
  function disposeFaceMaterials() {
    for (const mat of cutoutFaceMaterials.values()) mat.dispose();
    for (const mat of billboardWireMaterials.values()) mat.dispose();
    billboardWireMaterials.clear();
  }

  return { shaderMaterials, renderGeometryView, warmupOutputs, dispose, disposeFaceMaterials };
}
