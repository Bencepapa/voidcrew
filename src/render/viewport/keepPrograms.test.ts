import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh, Scene, ShaderMaterial } from "three";
import { keepPrograms, keepShaderSources } from "./keepPrograms";

test("each compiled shader is held once, and none any more when there are too many", () => {
  const programs = [{ usedTimes: 1 }, { usedTimes: 3 }], renderer = { info: { programs } } as never;
  keepPrograms(renderer);
  keepPrograms(renderer);
  assert.deepEqual(programs.map((p) => p.usedTimes), [2, 4]);
  const many = Array.from({ length: 601 }, () => ({ usedTimes: 1 }));
  keepPrograms({ info: { programs: many } } as never);
  assert.ok(many.every((p) => p.usedTimes === 1));
});

test("one drawn material of each hand-written shader is never let go", () => {
  const renderer = {}, scene = new Scene(), source = { vertexShader: "v", fragmentShader: "f" };
  const make = (more = {}) => {
    const material = new ShaderMaterial({ ...source, ...more });
    let freed = 0;
    material.addEventListener("dispose", () => { freed++; });
    scene.add(new Mesh(undefined, material));
    return { material, freed: () => freed };
  };
  const first = make(), second = make(), other = make({ fragmentShader: "g" });
  const undrawn = new ShaderMaterial({ vertexShader: "v", fragmentShader: "h" });
  scene.add(new Mesh(undefined, undrawn));
  const dispose = undrawn.dispose;
  keepShaderSources(renderer, [scene]);
  for (const one of [first, second, other]) one.material.dispose();
  assert.deepEqual([first.freed(), second.freed(), other.freed()], [0, 1, 0]);
  assert.equal(undrawn.dispose, dispose);
  // the next map's own: let go as ever, and another renderer has its own
  const later = make();
  keepShaderSources(renderer, [scene]);
  later.material.dispose();
  assert.equal(later.freed(), 1);
  const pass = make();
  keepShaderSources({}, [], [pass.material]);
  pass.material.dispose();
  assert.equal(pass.freed(), 0);
});
