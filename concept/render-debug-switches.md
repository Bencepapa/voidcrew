# Render experiments and profiling switches

Append these query parameters to a local development URL. Use `&` to combine
them. Each link below uses the default Vite port. Set **Debug → Graphics →
Reflections** to **Off** for the crate and grass A/B trials. The benchmark
scripts set that option in their own browser contexts.

## Props and vegetation

| Parameter | Effect |
| --- | --- |
| `crateInstances=1` | Batch visible crate meshes and reuse unchanged instance matrices. Available in textured views with reflections off. |
| `crateInstances=always-upload` | Batch crates and upload their instance matrices every frame. Comparison for the matrix-reuse trial. |
| `grassInstances=1` | Reuse 4×4-cell batches for matching grass meshes and LODs. Runs in the textured game view with reflections off. Editing uses individual objects. |
| `earlyGrassLod=1` | Multiply the existing medium and tall grass LOD distances by 0.65. |

[Crate fixture](http://localhost:3000/voidcrew/?world=scifi&map=instancing-test&play=off&shared=none&crateInstances=1) ·
[Grass fixture with early LOD](http://localhost:3000/voidcrew/?world=fantasy&map=grass-instancing-test&play=off&shared=none&earlyGrassLod=1)

## Particles

Use `smokeDistanceLod=1` to fade out alternate smoke puffs between 3 and 5
cells from the camera. The remaining puffs get a modest opacity increase.
Fire and already-thinned smoke styles keep their usual particle counts.
Compare both modes with `node scripts/performance-viewport-ab.mjs --smoke`.

Use `snowDistanceLod=1` to fade out approximately half of the snowflakes
between 4 and 6 horizontal cells from the camera. Rain uses its usual
particle density. Compare both modes with `node scripts/performance-viewport-ab.mjs --snow`.

## Reflections

The capture and profiling switches below apply in Vite development builds.
The reflection test and mode overrides also work in regular builds.

| Parameter | Effect |
| --- | --- |
| `reflectionTest=1`, `reflectionTest=0` | Show or hide the test sphere. The reflection test room shows it by default. |
| `puddleSSR=off`, `only`, `hybrid` | Override the puddle SSR mode. The main Reflections setting must be enabled. |
| `surfaceSSR=off`, `all`, `wall`, `floor`, `ceiling` | Override the reflective-surface SSR scope. |
| `surfaceSSRTest=1`, `surfaceSSRTest=cubemap` | Polish the test surfaces. The cubemap variant uses the same polish for comparison. |
| `roomCaptureHeight=eye` | Capture at half a cell above the local floor, capped at half the local room height. |
| `roomCapturePerf=1` | Record room-capture phases in the browser Performance timeline. |
| `roomCapturePrecompile=0` | Disable capture shader precompilation for comparison. |
| `roomCaptureDeferPublish=0` | Apply the cubemap in the frame that filters it, for comparison. |
| `roomCapturePreparePresentation=0` | Disable precompilation of the materials that consume the cubemap. |
| `roomCapturePrepareFilter=0` | Disable PMREM conversion and filtering shader precompilation. |

## Editor profiling

Use `editorPerf=1` to record edit phases and enable the browser benchmark's
edit hook. To disable sight culling temporarily in a development viewport, set
`window.__voidcrewNoCull = true` in the browser console. Set it to `false` to
restore normal culling.

See [performance measurements](performance-baseline.md) for the fixture,
benchmark commands and results.
