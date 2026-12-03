# Void Crew

A first-person, grid-based crew dungeon crawler set aboard a derelict spaceship — built with React, Three.js and Vite.

**Play it here: https://bencepapa.github.io/voidcrew/**

## Run locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. (Optional) Set `GEMINI_API_KEY` in `.env.local` if you want to run the texture-generation scripts under `scripts/`
3. Run the app:
   `npm run dev`

Asset pipeline, scripts, dev tools (actor editor, `?map=`, console helpers) and which files to edit when adding textures, props or actors: see [TOOLS.md](TOOLS.md). The combat plan and the suggested order of work: see [DESIGN.md](DESIGN.md).

## Shared and built-in textures

In the Asset Manager, edit a built-in texture's name, appearance, or maps. Your changes preview immediately and stay in a local draft. The yellow bar publishes the draft or discards it. **Restore repo version** previews the code-defined version and queues a restore for the same Publish button. Maps keep their texture IDs. Shared textures bundled in the project can also be edited. A published shared revision takes precedence when its revision number is higher than the bundled one.

Built-in textures, decals, pickup images, stills (including loading images), skies, recorded samples, props and NPCs use the Asset Manager's local draft, Publish and restore flow. A publish appends to the single index at `void-textures/builtin/index/r<n>.json`. Files are immutable under `void-textures/builtin/<kind>/<id>/r<rev>/`. The first publish uploads the complete asset and later publishes reuse unchanged files. Restore appends an index revision that selects the repo version and leaves store files intact. Connected games check the index once per page load and fetch only media they use or display. `?shared=none` uses the repo and its synced snapshot. Bundled shared images, sounds, props, door types and NPCs publish through their shared asset folders. The game uses a newer revision when it finds one.

Run `npm run builtin:ledger` after changing a built-in definition or file. Include `src/game/builtinLedger.json` and any changes to the generated `src/game/builtinImages.json` and `src/game/builtinActorFiles.json`. For props and NPCs the ledger covers editable appearance and the NPC sheet files. Prop kinds and NPC behavior come from code. The repo appearance includes `src/props/*.json`, NPC frame offsets and `src/game/actorSizes.json`. `npm run check` reports stale hashes or an outdated image catalog. A published asset wins as a whole when its timestamp is newer than the repo version. `npm run pull:shared` records current overrides in `src/game/sharedBuiltins.json` and writes the referenced files under `public/builtin/`. The sync records the index revision and base hash so later repo changes and restores can supersede an override. `npm run pack -- --offline` uses the synced snapshot.

The existing Supabase editor insert, anonymous read, and JSON upload policies cover this layout. Follow the [shared store setup](supabase/README.md).

## Maps

Maps are JSON files in `src/maps/` (parsed by `src/game/mapFormat.ts`): a `layout` grid (`W` wall, `.` floor, `D` door) plus optional per-cell layers, each a grid of characters with a `legend` (characters not in it, like `.`, take the layer's default):

- `floor` - floor height (default 0)
- `ceiling` - ceiling height (default: floor + 1; a door cell is always one panel tall)
- `floorTexture`, `wallTexture`, `ceilingTexture` - texture sets per cell

Heights are in wall heights (one wall panel), in steps of 0.25. Where neighboring cells' heights differ, the renderer walls off the difference: a step face below a higher floor, a strip above a lower ceiling, and tall walls stack panels (a part-height panel shows the top or bottom band of the texture). The party steps up or down 0.25 freely, jumps down anything deeper, and can't climb 0.5 or more without a ladder; a passage needs 0.75 of headroom. `ladders` (`{ "x", "y", "wall" }`: the lower cell and its side toward the ledge) stand against a step face: in grid movement, step toward one to climb it (up only while facing it; backing down is fine), in free movement push toward it to climb and away to climb down, and walking over the ledge above one gets onto it. `bridges` (`{ "x", "y", "height", "axis": "NS" | "EW" }`) span a tall cell at a height, System Shock style: an upper passage crosses over whatever runs along the cell's floor; you step onto one only from its ends, and jump down off it (`X` / Jump Down in grid movement, or just walk off its side in free movement). `lights` add ceiling lights. `windows` (`{ "x", "y", "wall", "width" }`: the leftmost cell seen facing the wall, and how many panels) look out onto space: the `window1` frame panel, or the deck's own (`"textures": { "window": "medwindow1" }`, likewise `wall`, `floor`, `ceiling`, `door`, `liftDoor` and `doorFrame`) (a wider window: `window1_left`, `window1_mid` repeated, `window1_right` - cut by `npm run texture:window-strip -- --diffuse strip.png --depth strip_depth.png` from a three-panel strip, its mullions warped onto the seams) with its opening recessed into the wall and wired safety glass at the back, through which a starfield is looked up by view direction - infinitely far away from any angle. `props` (`{ "prop", "x", "y", "at", "rotation" }`: a `PROP_TYPES` name from `src/game/props.ts`, e.g. `crate1`; `at` a side, corner (`NE`...) or `center` of the cell it's pushed toward; `rotation` in degrees) stand in walkable cells as relief boxes textured like the walls: grid movement passes them, free movement collides with their footprint. `lifts` (`{ "x", "y", "button", "to" }`: the cabin behind a lift door, the wall its call button decal is on, and the map it goes to) connect decks: touching the button (clicking or tapping it, stepping into it, or Use / Space facing it) shuts the door, rides - the cabin shakes and shaft lights sweep past - swaps in the other map mid-ride while the lights dip, and opens the door there. A decal with `"action": "lift"` is the button. `doors` (a lift door can carry a `label`, stacked with `
` or run down the panel with `"labelVertical": true`), `decals`, the `deck` number and the `start` pose complete the file.

## Decals

Bullet holes, stains, stencils and signs are projected onto the walls, floors and ceilings (three.js `DecalGeometry`), so they follow the relief steps; a decal wider than its wall panel continues onto the next panels of a straight wall. They're placed per map (`decals` in the map file: the cell, the surface - a wall direction, `floor` or `ceiling` - and `px`/`py` in surface pixels, 256 per cell, row 0 at the top of the wall's first panel above the floor), and live in `public/decals/<name>/` (`diffuse.png` with alpha, optional `normal.png`), listed in `public/decals/index.json`.

- `npm run decals:text -- --text "ENGINE ROOM" --name text_engine_room` - stenciled text from a built-in 5x7 pixel font (spelled right, unlike AI lettering), in the walls' dark red by default
- `npm run decals:import -- --sheet sheet.png [--depth sheet_depth.png] [--flat a,b] --grid 3x3 --names a,b,... --sizes 16,48,...` - cuts a grid sheet drawn on flat magenta into decals; sizes are the in-game widths in surface pixels, `-` skips a cell; `--flat` decals (paint, stains) get no normal map from the depth sheet
- `npm run decals:test` - regenerates the map's stenciled number and text decals
- `npm run decals:lift-buttons` - the lift call buttons (a steel plate with an arrow and the deck number)
- `npm run textures:trim` - cuts the repeating trim textures from the decals: worn yellow paint for ladders (`public/textures/trim_paint`) and hazard stripes for bridge edges (`trim_hazard`); replace either `diffuse.png` with a dedicated texture any time

Painted decals read best on walls and the flat diamond plate: seen at the low angle of a floor, the grate floor's slots cut them to pieces.

The current set came from one 3x3 sheet:

```
npm run decals:import -- --sheet decals.png --depth decals_depth.png --grid 3x3 --names bullet_hole,bullet_holes,scorch,oil,claw_marks,arrow,warning,hazard_stripes,patch_plate --sizes 40,72,110,90,90,96,96,128,72 --flat oil,arrow,warning,hazard_stripes
```

Gemini prompt for a sheet (then, in a fresh chat with the sheet attached, the depth prompt - only needed for damage like holes and gouges):

> Create a sprite sheet of 9 pixel-art decals for a sci-fi spaceship dungeon crawler, arranged in a 3x3 grid of equal square cells. Each decal is centered in its own cell with a generous empty margin and does not touch the cell borders. Background: perfectly flat, uniform pure magenta (#FF00FF) everywhere outside the decals - no gradient, texture, shadow, glow, border or grid lines. Do not use magenta, pink or purple anywhere inside the decals. Orthographic front view, as if painted on or damaged into a flat metal wall; even flat lighting with no directional shading and no drop shadows. Gritty, worn pixel art with chunky pixels and a limited palette, matching dark gunmetal walls with faded dark red (#9C1B1A) and yellow-black hazard paint. Decals, left to right, top to bottom: 1. ..., 2. ..., ...

> Convert this image into a grayscale height map with exactly the same layout and shapes. Paint, stains, stencils and dirt are flat: exactly 50% gray (#808080), the same as the background, with all color, texture and lighting removed. Only physical damage has height: holes, gouges and scratches are darker the deeper they go (a hole's center near black); raised, torn metal rims are slightly lighter than 50% gray. No shadows, no lighting.

## Controls

Grid movement (default):

- Keyboard: `W`/`↑` forward, `S`/`↓` step back, `A`/`←` turn left, `D`/`→` turn right, `X` jump down off a bridge
- Mouse: moving it glances left/right (up to 60°); the view drifts back to center when the mouse rests
- Mouse drag, or touch on the right half: drag sideways to glance around; let go while looking well to one side to turn that way (the turn carries on from where you let go), or back near the middle to not turn. Up/down drags step
- Touch, left half of the view: drag up = forward, down = step back; drag left/right turns as if grabbing the view (drag left = turn right)

Free movement (untick "Grid movement" in the debug panel):

- Keyboard: hold `W`/`S` (or `↑`/`↓`) to move, `A`/`D` to strafe, `Q`/`E` (or `←`/`→`) to turn
- Mouse: click the view for mouselook (`Esc` releases)
- Touch: a virtual joystick appears where you press - left half of the view moves (and strafes), right half turns
- Walking into a closed door opens it

On phones (narrow or short screens) the game fills the screen with translucent overlay panels; the action and debug menu sits behind the ☰ button.

## Project layout

- `src/maps/` — map files (JSON, see Maps above)
- `src/game/` — map loading, movement rules, and game state
- `src/components/GameViewport.tsx` — the Three.js first-person renderer
- `src/render/reliefMesh.ts` — builds stepped wall geometry from a height map (the "Relief mesh" wall type)
- `src/components/DebugPanel.tsx` — in-game panel for switching wall texture sets and tuning rendering settings live
- `public/textures/` — wall texture sets (diffuse + normal maps) used by the renderer
- `concept/` — early concept art and AI-generated texture experiments
- `scripts/` — Gemini-based texture generation and pixel-art downscaling helpers

## Relief walls

The "Relief mesh" wall type turns a texture set's `depth.png` into real stepped geometry. Works best with a height map that:

- is pixel-aligned with `diffuse.png` (same resolution, or an exact multiple)
- uses a few flat gray levels (white = sticks out toward the player), rather than smooth gradients
- has the main wall surface as its most common gray - that level sits flush with the grid, lower levels recess, higher ones protrude

While `npm run dev` is running, saving any file under `public/textures/` rebuilds the walls in place, so a height map can be painted in GIMP/Aseprite with a live preview.

To turn a large AI-generated texture + depth map (e.g. 1024px JPEGs) into a clean texture set, run:

```
npm run texture:process -- --diffuse <color image> --depth <depth image> --out public/textures/<name>
```

It denoises and downscales to 256px pixel art (32 colors), bakes the depth into a few flat levels, fills the thin dark outlines AI depth maps draw between raised parts (e.g. pipes and their clamps), and derives `normal.png` from the depth. Run it without arguments to see the tuning options.
