# Render experiments and profiling switches

**Debug → Experimental** exposes the six render experiments and the FPS
overlay. The controls apply to the current page session. Changing a render
experiment rebuilds the viewport so it can update its geometry and effects.

Append these query parameters to a local development URL. Use `&` to combine
them. Each link below uses the default Vite port. Set **Debug → Graphics →
Reflections** to **Off** for the crate and grass A/B trials. The benchmark
scripts set that option in their own browser contexts.

## Map load

Use `noWarmup=1` and reload to skip GPU warmup in development. With warmup
enabled, `window.__voidcrewWarmup` reports the final warmup gate (`ms`), new
shader programs, and texture upload calls. `compileMs` covers submission,
linking and shader reflection. `compileSubmitMs` measures submission alone and
`compileLeadMs` shows how early the first submission began. `uploadMs` is active
upload time, including `earlyUploadMs` during asset loading. Compile and upload
times can overlap. `slices` and `sliceWaitMs` count the final pass's yields and
time spent waiting to resume. `atlasMs` and `drawMs` time atlas baking and the
initial draw. Compare `window.__voidcrewBuild.readyAt` across reloads for the
effect on total load time.

## Props and vegetation

| Parameter | Effect |
| --- | --- |
| `crateInstances=1` | Batch visible crate meshes and reuse unchanged instance matrices. Uses the same batching as the static prop experiment. |
| `crateInstances=always-upload` | Batch crates and upload their instance matrices every frame. Comparison for the matrix-reuse trial. |
| `grassInstances=1` | Batch visible static prop meshes across the map by geometry, material and selected LOD, including bushes, fences and crates. Supports room material reflections in the textured game view. Editing uses individual objects. |
| `earlyGrassLod=1` | Multiply the existing medium and tall grass LOD distances by 0.65. |
| `oldFenceLod=0`, `oldFenceLod=1` | Build both fence meshes on smooth-relief maps. Start with the new or old LOD respectively. Development builds support the live switch by default. |
| `oldPropShadows` | Start with the original individual prop contact shadows. In development, set `window.__voidcrewOldPropShadows` to `true` for the original path or `false` for the instanced path without reloading. |

For a same-session fence comparison, keep the camera and settings fixed and
assign `window.__voidcrewOldFenceLod` in the browser console in this order:
`true`, `false`, `false`, `true`. In development, call
`window.__voidcrewRenderInfo()` to report submitted triangles after each
switch. For per-form triangle counts with the side-wall contribution, run
`npx tsx scripts/measure-fence-lod.ts`. The script estimates fence geometry
only and also accepts a smooth-relief map JSON plus `--wd` and `--lodScale`.

[Crate fixture](http://localhost:3000/voidcrew/?world=scifi&map=instancing-test&play=off&shared=none&crateInstances=1)

## Reflections

The capture and profiling switches below apply in Vite development builds.
The reflection test and mode overrides also work in regular builds.

| Parameter | Effect |
| --- | --- |
| `reflectionTest=1`, `reflectionTest=0` | Show or hide the test sphere. The reflection test room shows it by default. |
| `puddleSSR=off`, `only`, `hybrid` | Override the puddle SSR mode. The main Reflections setting must be enabled. |
| `surfaceSSR=off`, `all`, `wall`, `floor`, `ceiling` | Override the reflective-surface SSR scope. |
| `surfaceSSRTest=1`, `surfaceSSRTest=cubemap` | Polish the test surfaces. The cubemap variant uses the same polish for comparison. |
| `roomCaptureHeight=eye` | Override the map's cubemap height and capture everywhere at half a cell above the local floor, capped at half the local room height. |
| `roomCapturePerf=1` | Record room-capture phases in the browser Performance timeline. |
| `roomCapturePrecompile=0` | Disable capture shader precompilation for comparison. |
| `roomCaptureDeferPublish=0` | Apply the cubemap in the frame that filters it, for comparison. |
| `roomCapturePreparePresentation=0` | Disable precompilation of the materials that consume the cubemap. |
| `roomCapturePrepareFilter=0` | Disable PMREM conversion and filtering shader precompilation. |

## Editor profiling

Set `window.__voidcrewStaticMatrices` to `false` in the browser console to
restore automatic matrix updates for static scene content on the next frame.
Set it to `true` to freeze the placed transforms again. The default is `true`.
Use `window.__voidcrewFrameProf.reset()` after each switch and compare
`summary()` at the same camera position. `matrixWorld` measures the main
scene's matrix update, while `mainRender` measures its draw. `sceneObjects`
counts the scene root and attached descendants, sampled once per second.

`spikes(ms)` returns up to 30 frames since reset, longest first, with exclusive
section times and the unassigned time in `other`. Program, texture and geometry
deltas compare the start and end of the callback. Draw call and triangle deltas
compare consecutive main draws on the same renderer. `tasks(minMs)` filters the
last 200 recorded callbacks by their synchronous duration in milliseconds.

Use `editorPerf=1` to record edit phases and enable the browser benchmark's
edit hook. To disable sight culling temporarily in a development viewport, set
`window.__voidcrewNoCull = true` in the browser console. Set it to `false` to
restore normal culling.

See [performance measurements](performance-baseline.md) for the fixture,
benchmark commands and results.
