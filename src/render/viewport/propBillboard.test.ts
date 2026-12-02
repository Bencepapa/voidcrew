import assert from "node:assert/strict";
import { register } from "node:module";
import {
  DoubleSide, Group, MeshNormalMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, ShaderLib, Texture, Vector3,
  type Material,
} from "three";
import { copyPropBillboardShader, createPropBillboardView, PropBillboard } from "./propBillboard";
import { freezeStaticProp, updateStaticPropTransforms } from "./staticPropTransforms";

register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { createLightGridUniforms, disposeLightGrid } = await import("../lightGrid");
const { createPropAlphaMaterial, updatePropAlphaMaterial } = await import("./propAlpha");

const view = createPropBillboardView();
const material = new MeshStandardMaterial({ map: new Texture(), alphaTest: 0.5, side: DoubleSide });
material.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "transformed.x += 0.1;\n#include <project_vertex>");
};
const sprite = new PropBillboard(new PlaneGeometry(2, 4), material);
sprite.position.y = 2;
sprite.configure(view, sprite.position.y);

function compile(material: Material, source: { vertexShader: string; fragmentShader: string }) {
  const shader = { ...source, uniforms: {} as Record<string, unknown> };
  type CompileArgs = Parameters<Material["onBeforeCompile"]>;
  material.onBeforeCompile(shader as CompileArgs[0], {} as CompileArgs[1]);
  assert.equal(shader.uniforms.uPropBillboardView, view);
  assert.match(shader.vertexShader, /billboardWorld = modelMatrix \* instanceMatrix/);
  assert.match(shader.vertexShader, /cameraPosition\.xz - billboardWorld\[3\]\.xz/);
  assert.match(shader.vertexShader, /transformed = billboardRotation \* transformed;/);
  assert.equal(shader.fragmentShader, source.fragmentShader);
  return shader.vertexShader;
}

const vertex = compile(material, ShaderLib.standard);
assert.match(vertex, /objectNormal = billboardRotation \* objectNormal;[\s\S]*#include <defaultnormal_vertex>/);
assert.match(vertex, /transformed\.x \+= 0\.1;[\s\S]*transformed = billboardRotation \* transformed;[\s\S]*#include <project_vertex>/);
assert.match(material.customProgramCacheKey(), /\|prop-billboard/);
compile(sprite.customDepthMaterial!, ShaderLib.depth);
compile(sprite.customDistanceMaterial!, ShaderLib.distance);
assert.equal(sprite.customDepthMaterial!.alphaTest, 0.5);
const faces = new MeshNormalMaterial();
assert.equal(copyPropBillboardShader(material, faces), true);
compile(faces, ShaderLib.normal);

const clone = sprite.clone();
assert.equal(clone.customDepthMaterial, sprite.customDepthMaterial);
assert.equal(clone.customDistanceMaterial, sprite.customDistanceMaterial);
const blendedSprite = sprite.clone();
blendedSprite.castShadow = true;
const lightGrid = createLightGridUniforms();
const blended = createPropAlphaMaterial(blendedSprite, lightGrid)!;
assert.equal(blendedSprite.material, blended);
assert.notEqual(blended, material);
assert.equal(blendedSprite.castShadow, false);
assert.equal(blended.transparent, true);
assert.equal(blended.depthWrite, false);
assert.equal(blended.alphaTest, 0);
assert.equal(blended.fog, true);
assert.equal(material.alphaTest, 0.5);
updatePropAlphaMaterial(blended, { alphaBlend: true, opacity: 0.25 });
assert.equal(blended.opacity, 0.25);
const blendedShader = { ...ShaderLib.standard, uniforms: {} as Record<string, unknown> };
type CompileArgs = Parameters<Material["onBeforeCompile"]>;
blended.onBeforeCompile(blendedShader as CompileArgs[0], {} as CompileArgs[1]);
assert.equal(blendedShader.uniforms.uPropBillboardView, view);
assert.match(blendedShader.fragmentShader, /uLgReach/);
blended.dispose();
disposeLightGrid(lightGrid);

const contactShadow = new Group();
const prop = new Group().add(clone, contactShadow);
prop.rotation.y = Math.PI / 3;
freezeStaticProp(prop, "billboard");
prop.traverse(object => {
  assert.equal(object.matrixAutoUpdate, false);
  assert.equal(object.matrixWorldAutoUpdate, false);
  object.updateMatrix = () => { throw new Error("Frozen prop recomputed its matrix"); };
});
prop.updateMatrixWorld(true);

const camera = new PerspectiveCamera();
camera.position.set(5, 2, 0);
camera.updateMatrixWorld();
const ray = new Raycaster(camera.position, new Vector3(-5, 0, 0.75).normalize());
ray.camera = camera;
const matrix = clone.matrixWorld.clone();
assert.equal(ray.intersectObject(clone)[0]?.object, clone);
assert.ok(clone.matrixWorld.equals(matrix));
ray.ray.direction.set(-5, 0, 1.25).normalize();
assert.equal(ray.intersectObject(clone).length, 0);

camera.position.set(0, 5, 0);
camera.updateMatrixWorld();
view.value.set(0, 1, 1);
ray.ray.set(camera.position, new Vector3(0, -1, 0));
assert.ok(Math.abs(ray.intersectObject(clone)[0].point.y - 0.00475) < 1e-6);
assert.ok(clone.matrixWorld.equals(matrix));

const moved = new Group().add(sprite);
freezeStaticProp(moved, "billboard");
moved.position.x = 2;
updateStaticPropTransforms(moved);
assert.equal(sprite.matrixWorld.elements[12], 2);

// a blended prop stays pickable in the editor
let pickable = 0;
blendedSprite.traverse(object => { if (object.userData.pickTransparentProp) pickable++; });
if (!pickable) throw new Error("blended prop is not pickable");
