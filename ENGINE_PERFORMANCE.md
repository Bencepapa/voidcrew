# Speed-ups found while building Voidrogue on this engine

[Voidrogue](https://github.com/Bencepapa/voidrogue) draws its decks with this engine, from above and on phones too. This is what made it
faster, where each change lives, and what another game or the Voidcrew game itself has to do to have it. Everything under
"In the engine" is on the branch `feat/cell-reveal`; all of it is off, or changes nothing you see, unless stated.

## In the engine

| What | Where | Who has it | Commit |
|---|---|---|---|
| **Compiled shaders outlive their map.** three deletes a program with the last material that uses it, so every map change compiled nearly the same shaders again. In Voidrogue about 95% of them were identical, word for word. | `src/render/viewport/keepPrograms.ts`, called in the cleanup of `GameViewport.tsx` | Everybody. At most 600 programs are kept. | bc326e1 |
| **Flat walls are two triangles.** With `displacementScale: 0` the wall geometry is no longer subdivided, and the displacement map is not bound. | `src/render/viewport/baseGeometry.ts`, `GameViewport.tsx` | Whoever sets `displacementScale: 0`. | d7c40d0 |
| **One texture unit less for reflecting surfaces.** Some phones allow 16, and materials that needed more were not drawn. | `src/render/viewport/roomMetal.ts` | Everybody. | f874e5b |
| **No item pictures are loaded** by a game that has no items of the engine. | `noLoot` prop of `GameViewport` | Whoever passes it. | 4a6009d |
| **Finer heat haze**: smaller and quicker waves. It is a matter of looks and costs the same. | `src/render/heatHaze.ts`, `userData.fine` on the group of haze sheets | Whoever sets it. | d7c40d0 |
| **Hand-written shaders are kept, too.** three gives the source of a `ShaderMaterial` a number that it forgets with the last material that has it, so the kept program is not found again: one drawn material of each source is never let go. From the crypt back to the cemetery of the Voidcrew game: 38 programs linked at first, 8 with `keepPrograms` alone, none with both. | `keepShaderSources` in `src/render/viewport/keepPrograms.ts` | Everybody. | |
| **The first map gets ready behind the main menu**, not drawn and not heard. A new game from there does not start the page anew. | `src/components/mainMenu/useMenuPreload.ts`, `beginNewGame` in `App.tsx` | The open worlds of the Voidcrew game. | |

## Only in Voidrogue so far, worth taking over

1. **Flat tiles are drawn together.** Each floor tile and wall panel is a draw call of its own. `src/view3d/tiles.ts` gathers the visible flat ones of
   each material into one call just before the scene is drawn, so culling and light stay as they are. It pays off most when much of the
   map is in sight. It leaves out everything with relief, shadows or an `onBeforeRender` of its own.

## A trap

`roomMaterialReflections: false` only hides the room reflections. The rooms are still captured, six faces for each room you enter, and that
is exactly while somebody walks. To be rid of the cost, set `reflectionMode: "off"` as well (`effectiveReflectionModes` decides by that alone).
A map with a reflecting material turns the capture on by itself, unless it says `roomReflections: false`.
In the engine this could be mended in `src/render/viewport/puddleProps.ts`: no capture when neither `metalEnabled` nor `showDebug` is set.

## How it was measured

- Programs: count `linkProgram` and `deleteProgram` on `WebGL2RenderingContext.prototype`, and keep the sources to see which come twice.
- Frames while walking: a CPU profile over 40 steps (`Profiler` of the DevTools protocol). Look at a moving camera, not at a still picture: the room
  captures and everything done once per step do not show in the latter.
- The numbers come from a software renderer. The counts hold anywhere; times on a real graphics card are other ones.
