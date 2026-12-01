const billboardBasis = `
mat4 billboardWorld = modelMatrix;
#ifdef USE_INSTANCING
  billboardWorld = modelMatrix * instanceMatrix;
#endif
vec2 billboardToEye = cameraPosition.xz - billboardWorld[3].xz;
vec2 billboardForward = uPropBillboardView.z > 0.5
  ? uPropBillboardView.xy : billboardToEye;
float billboardLength = length(billboardForward);
billboardForward = billboardLength > 1e-6 ? billboardForward / billboardLength : vec2(0.0, 1.0);
vec2 billboardLocal = vec2(
  dot(normalize(billboardWorld[0].xz), billboardForward),
  dot(normalize(billboardWorld[2].xz), billboardForward));
mat3 billboardRotation = mat3(
  vec3(billboardLocal.y, 0.0, -billboardLocal.x),
  vec3(0.0, 1.0, 0.0),
  vec3(billboardLocal.x, 0.0, billboardLocal.y));
if (uPropBillboardView.z > 0.5) {
  billboardRotation *= mat3(1.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0);
}
`;

export function propBillboardVertexShader(source: string) {
  return source
    .replace("#include <common>", `#include <common>
uniform vec3 uPropBillboardView;
uniform vec3 uPropBillboardIcon;`)
    .replace("#include <uv_vertex>", `#include <uv_vertex>
${billboardBasis}`)
    .replace("#include <defaultnormal_vertex>", `objectNormal = billboardRotation * objectNormal;
#ifdef USE_TANGENT
  objectTangent = billboardRotation * objectTangent;
#endif
#include <defaultnormal_vertex>`)
    // Apply after local deformation so all downstream world positions, including light-grid probes, agree.
    .replace("#include <project_vertex>", `
if (uPropBillboardView.z > 0.5) {
  transformed *= uPropBillboardIcon.x;
  transformed.z += uPropBillboardIcon.y;
  transformed = billboardRotation * transformed;
  transformed.y -= uPropBillboardIcon.z;
} else {
  transformed = billboardRotation * transformed;
}
#include <project_vertex>`);
}
