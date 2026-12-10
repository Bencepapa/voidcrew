# src/story: the game's story folder

Every `*.twee` file directly in this folder is a bundled story source. The Asset Manager's **Dialogues** panel also accepts story Twee files.
The panel uses its world filter (or the active world when set to All) for story uploads. The runtime merges these sources by filename stem,
with published revisions overriding bundled sources and local drafts overriding both. The release importer puts published revisions in
`published/<world>/`, where the game can read them offline. The reference example lives in
`example/` (a copy of `concept/story-example/`): it is not loaded; to try it, copy its files one level up (into this folder).
The one exception is the playable test story `tesztsztori-*.twee`, see the last section.

## How a story folder works

- One file per job, the file name (without `.twee`) is its id. `:: FileData` at the top says what it is (`@kind campaign | chapter | global`).
  - **campaign**: the chapter chain (`@start`, `@next` rules) and the variables that live for the whole game. A global-only story needs no campaign.
  - **chapter**: one chapter's NPC talks, events, quests; its variables are dropped when the chapter closes.
  - **global**: NPCs and reactions that are always there (their variables live for the whole game).
- Dialogue syntax, commands (`@set @give @take @reward @quest @shop @end @goto @endchapter @emit`), expressions and scopes: see
  `concept/story-example/README.md`. The engine is `src/game/story/`.
- At load the static checker runs; errors and warnings are logged **once** to the browser console as `[story] file/Passage: message`.
- A Twee file with an `@npc` entry can omit FileData and defaults to global. The panel checks the world's combined bundle and
  previews a selected passage with its own variables, inventory and party. If a checked file needs another local draft, publish that draft too.

## Writing in Twine with Harlowe

Export Harlowe as Twee or upload a text file with the same `:: Passage` headers. The [author example](example/harlowe.twee)
is outside the game's bundled story glob. Import it into Twine and use **Test** to exercise its `debug-startup` values.
The Dialogues panel stores and publishes the original text. The game, checker, preview and revision comparison build
from the same conversion. Preview values can be edited before running a passage.

| Supported Harlowe | Game behavior |
|---|---|
| `(set: $x to 0, $y to $x + 2)`, `(set: $x to it - 1)` | All right-hand sides in one macro read the values from before its assignments. `it` is the current assignment target. Values can be numbers, booleans and quoted strings. `+` and `-` work on numbers, and `+` joins strings. |
| `(if: condition)[…](else-if: condition)[…](else:)[…]` | Hooks can span lines and nest. Conditions support `is`, `is not`, `<`, `>`, `<=`, `>=`, `and`, `or`, `not` and parentheses. Keep the clauses adjacent, with optional whitespace between them. |
| `(link-goto: "text", "Passage")`, `(link-goto: "Passage")`, `[[text->Passage]]`, `[[Passage<-text]]`, `[[Passage]]` | Adds a choice with a literal label and target. |
| `(go-to: "Passage")` | Switches immediately to a literal target and stops the current passage. |
| `(print: $x)`, bare `$x` in prose | Prints the value as plain text at that point in the passage. |
| Plain `@` lines | Uses the game dialect unchanged, including inside hooks. Twine displays the lines as text. |
| `@bind $has_potion = has(potion)` | Declares a read-only boolean for the whole file, queried from inventory on each read. Put it outside hooks or in FileData. Set the preview inventory to exercise it. In Twine, give it a test value in a debug passage. |
| Tags beginning with `debug-` | The game skips the whole passage, including its variable assignments. |

Variable names use ASCII letters, digits and underscores and start with a letter or underscore. Harlowe variables use the
story file's normal scope. An explicit `@var x` in FileData takes precedence. Otherwise the converter declares `$x` from its
first assignment in source order, using a literal value or a default for the expression's type. Variables with no assignment
start at zero. A `@bind` value comes from the game and is never saved as a story variable.

Use `@npc` to attach an entry to an NPC or `@on` to register an event. In Harlowe files, `@on` also supplies the `[on]` tag
if needed. FileData is optional and its kind defaults to global. A Harlowe export with only plain dialogue and links still uses
the simple dialogue library. Without StoryData, a macro, a Harlowe lifecycle tag or `@bind` selects Harlowe conversion.
An explicit non-Harlowe StoryData format keeps the existing import behavior.

You can mix Harlowe with native `@if` / `@else` / `@endif` and `@set`. Put native commands on their own physical lines
and use native variable syntax there (`@set visits += 1`). Native condition blocks must start and end within the same hook
or passage body. Put a guarded link inside a native condition block. Passage header commands such as `@npc` and `@when`
apply to the whole passage, so place them at the top.

Other Harlowe macros and markup produce checker errors with the file, passage and original line and block publishing.
This includes `(display:)`, `(either:)`, `(random:)`, and passages tagged `startup`, `header` or `footer`.
See the [Harlowe manual](https://twine2.neocities.org/3) for the full Twine language.

## NPCs

A passage with `@npc <id>` is a talk entry. `<id>` is the placed actor's **type** (`ActorSpec.actor`, e.g. `smith`); a trailing
variant number is ignored when only the bare name has an entry (`smith1` finds `smith`). The actor must be a friendly NPC.
When the story has an entry for it, the story talk runs in
the normal dialogue window, otherwise the old library/shop path runs unchanged. A story `@shop` without an id opens the NPC's own shop.

## Events the game raises

| Event | Argument | When |
|---|---|---|
| `enemy_dead` | actor type | an enemy is destroyed (once per actor) |
| `item_picked` | item id | something goes into the haul (loose item, crate, wreck) |
| `level_exit` | map id | the party takes a gate or stairs off a map |
| `map_entered` | map id | a map is arrived on (any way: lift, gate, stairs, boarding) |
| `chapter_start` | none | raised by the engine for every started chapter |
| `area_entered` | `map:zone` | the party enters a named sound zone (`acoustics`) |
| `door_opened` | door id (or `x,y`) | a door changes from shut to open |
| `terminal_used` | terminal id | a terminal screen is shown |
| `member_down` | crew id | a crewmate goes from standing to 0 HP |
| `hp_low` | crew id | a crewmate crosses below 25% of max HP (once per crossing) |
| `time` | play minutes | each new game minute (the game clock pauses with the editor and the pause windows) |

Use them as `@on enemy_dead tyrant` in an `[on]` or `[banter]` passage (the argument is optional). Each game event fires once per transition,
not every frame. `[on]` text goes to the game log; a banter line is shown as `NAME: text` with its optional reply after the delay.
The game has no resting, so there is no `rest` event.

### `@window` event windows

An `[on]` passage with an `@window` header line opens a dialogue window with its text and `[[choices]]` instead of only logging it.
If a fight, a shop, another dialogue or a cutscene (lift, gate, stairs) is on, the window waits for the next calm moment. Without
`@window` an `[on]` passage behaves as before.

## Crew commands (step 2)

| Command | Meaning |
|---|---|
| `@stat <who> <STAT> +N\|-N [10m]` | change HP or EN (MP/MANA/ENERGY are names for EN) of a crew id, `active` (the party) or `all` (the world's crew). `10m` = ten game minutes, then the change is reversed. |
| `@party join <who>` / `@party leave <who>` | move a crew member into or out of the four party slots. Leaving benches the member (stats and equipment are kept); the party is never empty. The log says who joined or left (in a scene: where the beat falls; add `quiet` to say nothing). The membership is saved with the game (`Meta.party`), and the HUD, combat and `party()` follow it. |
| `@roll <who> <STAT> <target> -> SuccessPassage \| FailPassage` | a check against an existing crew stat: `d20 + floor(stat / 5) >= target` (the formula lives in `src/game/story/storyCrew.ts`). It branches like `@goto`. The log gets one short line (`HP check: 14 / 12 – success`); the Debug panel's Story section can switch to success/failure only. |
| `stat(who, STAT)` | in a condition: the crew member's HP or EN. |
| `party(who)` | in a condition: whether the member is in the active party (follows join/leave). |

Unknown stats or crew ids are checker errors. The story preview (Dialogue panel) can set stats, force a roll's success/failure or leave it
random, and fire an event by hand.

The dice formula: no external ruleset is bundled in this repo, so `@roll` uses `d20 + floor(stat / 5) >= target`; `statModifier`,
`rollD20` and `resolveCheck` in `src/game/story/storyCrew.ts` are the single source. Tests and the preview inject the RNG.

## Scenes

A passage with an `@scene` header line is played step by step, and the game is the story's while it is on: no HUD, no
movement, no keys. It starts like any passage: from an `[on]` passage (it opens by itself, no `@window` needed), an NPC
entry or a link; the passages reached from a scene stay in it. Each text line is shown alone and waits for a click or Enter;
the choices come after the last one. State commands take effect at once, so Skip loses nothing.

| Command | Meaning |
|---|---|
| `@black on\|off [seconds]` | black the screen out, or show the world again (fading) |
| `@sfx <id>` | play a sound once: a sample id, or a file `public/sounds/<id>.mp3` |
| `@move [cells]` | the party steps that many cells forward (default 1) where the beat falls; stops at a wall, a drop or a door |
| `@clear` | the line on screen goes away until the next line (e.g. `(after: 5s)[` + newline + `@clear` + newline + `]`) |
| `@image <name> [seconds]` / `@image off [seconds]` | a still picture (`public/story/<name>.webp`) over the world, fading in; `off` shows the world again |
| `@hide <prop>` / `@show <prop>` | keep a map prop (its id, else the first of that type) out of sight, also after the scene, until `@show` or a reload |
| `@wait <seconds>` | pause |
| `@as [who]` | who says the following lines (portrait `portraits/<who>.webp`); without an id: the narrator. Reset by each passage |
| `@name <who> <New name>` | name a character (saved); shown on the party card and as the speaker |
| `{name:<who>}` | that name inside a scene's or a dialogue window's text |

### Timing and sound in Harlowe

`(after: 2s)[…]` runs its block 2 seconds after the passage started (nested: after the outer block). A passage with such a
block is timed: its lines replace each other by themselves, a click cuts the current wait short, `(go-to:)` in a block
moves on. `($sfx: "id")` plays a sound once, `($ambient: "id")` loops it while the passage on screen asks for it. In Twine
both are the author's own macros, defined in a passage tagged `startup twine-only`; the game skips `twine-only` passages.
In a scene a line written `NAME: text` is said by `name`.

### Camera and props

| Command | Meaning |
|---|---|
| `@campose name forward= side= h= pitch= yaw= fov=` | FileData: a camera position from the party's cell and facing (cells; `h` above the standing eye; degrees, pitch + is up) |
| `@camera name [seconds]` / `@camera game [seconds]` | glide to it, or back to the game's camera |
| `@object prop move forward= side= h= tilt= turn= time=` | move a prop (its id on the map, else the first of that type) from where the map has it |

Both last as long as the scene: when it closes, the camera and the props are as before.

The draft of the opening scene is `tesztsztori-nyito.twee`, played on the `tesztsztori-sir` map (a coffin in a night grave):
`?map=tesztsztori-sir&world=fantasy`. It has no `@once` on purpose: every load of the page plays it from the start.

The second draft is `tesztsztori-nyito2.twee` on `tesztsztori-sir2` (`?map=tesztsztori-sir2&world=fantasy`): the sleeper
under clods of earth, a lantern and a digger by the grave. It uses two more scene commands:

- `@glow strength= rays= threshold= source=prop time=`: bloom and rays over the map's own while the scene is on; with
  `source` the rays come from that prop instead of the sun. `@glow off [seconds]` gives the map's back.
- `@blur 0..1 [seconds]`: blurred, doubled sight, cleared with `@blur 0 4`.
- `@sun down|up|0..1 [seconds]`: fade to dusk (`down` or `1`), restore the map lighting (`up` or `0`), or set a partial dusk.
  The default duration is zero. Use it as a scene beat or in a regular `[on]` passage. The change lasts until the next `@sun`
  or until the player leaves the map. Adventure mode also dispatches map and named zone entry events.

The third draft is `tesztsztori-nyito3.twee`: the same map and words, but stills (`public/story/nyito3-1..3.webp`, seen from the
skeleton's grave) under the dialogue and the 3D view only at the end, without the digger (`@hide digger`). It opens with
`?map=tesztsztori-sir2&world=fantasy&intro=3`: `?intro=3` makes the map's `map_entered` argument `tesztsztori-sir2#3` (`mapEntryArg`
in `tesztsztori-switch.ts`), so the second draft stays quiet.

A prop type with `sceneOnly` (the clods) is seen only while a scene has moved the camera.

## Saving

The story state is saved per world in the game's save (`Meta.storyStates`) whenever it changes, and restored at start. Existing fantasy
saves with `Meta.storyState` are read through the same versioned format. Rebuilding the story adds defaults for new declarations and keeps saved values.
Saving waits while a dialogue,
a shop or a cutscene (lift ride, gate or stairs transit) is on and happens as soon as it ends. "Reset save" on the base screen restarts the story.

## Testing with the debug panel

Open the debug panel, section **Story** (available when story sources are loaded): the active chapter, whether saving is allowed, the running
passage, a **jump to chapter** select, the campaign / chapter / global variables and quest states (all editable, saved at once), and a log of the last 50 effects
(`give`, `take`, `shop`, `text`, `questChanged`, `chapterStarted`, `error` ...).
Run the pure tests with `npx tsx src/game/story/<name>.test.ts`.

## The test story (tesztsztori)

A playable copy of the example (`concept/story-example/`, left untouched) with a town and a labyrinth map to play it on. Everything new carries
the prefix `tesztsztori`; `TESZTSZTORI-REMOVE.md` lists what to delete to remove it all.

**Start it:** `npm run dev`, then open `http://localhost:3000/?world=fantasy&map=tesztsztori` (the labyrinth is `?map=tesztsztori-labirintus`). In the
editor, picking one of the two maps from the Map panel moves `?map=` in the URL: reload the page and the story is on. Without a reload the story layer
stays as it was at page load (the NPCs then only say a fallback line).

**The switch** (`tesztsztori-switch.ts`, read by `load.ts`): the `tesztsztori-*.twee` files only count when `?map=` names a map starting with `tesztsztori`,
or `?story=on` is in the URL, or `localStorage.setItem("voidcrew-story", "on")`; `?story=off` / `"off"` always turns it off. On any other page the game
is exactly as before (no intro line in the log, no Story section in the debug panel). Files that do not start with `tesztsztori` are never switched.

**What is where** (cell x,y; the town is 12x12, the labyrinth 12x11):
- Town `tesztsztori`: start (2,3); smith Borbás `tesztsztori_kovacs` (4,3, shop `smith-shop`), innkeeper Lana `tesztsztori_lana` (7,2),
  the kneeling Count Varga `tesztsztori_zsarnok` (9,2, friendly, the judgement talk); south-west the cellar (the room under the gap at (3,5)) with 3 frost ore
  (`tesztsztori_fagyerc` at (1,8), (1,9), (2,9)) and, in a dead-end nook at its south end, Lana's ring (`tesztsztori_gyuru` at (5,10)); south-east the throne
  room (gap at (8,5)) with the hostile Count Varga (9,8); gate "Labirintus" at (1,1).
- Labyrinth `tesztsztori-labirintus`: arrival gate "Bejárat" (1,1) (also the way back to the town); the pilgrim `tesztsztori_zarandok` in the dead-end pocket at (10,1);
  the captain `tesztsztori_kapitany` (8,9) next to the gate "Kijárat" (10,9). Both gates lead to the town; leaving by either raises `level_exit tesztsztori-labirintus`.

**Design decisions**
- *The tyrant.* The story binds NPC talks to friendly actors and `enemy_dead` to hostile ones, and an actor cannot be both. So the type `tesztsztori_zsarnok`
  is placed twice: a friendly, kneeling Varga (judgement talk: "Megkíméled" ends chapter 1 as spared; "Végzel vele" only sends the player to the fight) and a hostile
  one in the throne room (a tougher ogre: 160 hp; killing him raises `enemy_dead tesztsztori_zsarnok`, which ends chapter 1 as killed). Either one closes the chapter;
  the other one is then just there (the judgement entry is a chapter-1 passage, so the kneeling Varga falls back to the silent line afterwards).
- *Items.* `@give` puts an item id straight into the backpack, and `has()` counts the same id, so all three are plain `ITEM_TYPES` entries (copied sprites in
  `public/textures/item_tesztsztori_*`). The runic sword is a trophy item, not a wieldable weapon: the fantasy weapons are all ranged and a new `WEAPON_TYPES`
  entry would show up in shops; to make it wieldable later, `@give weapon:spear` (an existing weapon id) works and `has("weapon:spear")` counts it.
- *Actors.* `tesztsztori_kovacs/lana/kapitany/zarandok` are `smith1`'s stats (friendly, harmless) on the mage1, thief1, goblin2, mage1 sheets; `tesztsztori_zsarnok` is `ogre1`'s sheet and stats, tougher.
  They carry a fallback dialogue (`src/dialogues/tesztsztori.twee`, the smith: the normal `void-fantasy` smith) because an NPC must have a dialogue or shop to be talkable; the
  story wins whenever it has an entry.
- *Banter.* The party remarks are by `balzaali` and `skeleton` (the fantasy crew) instead of the example's `mira` / `rook`.

**What you will notice on other maps:** nothing, as long as the switch is off. With `?story=on` on any map: the chapter-1 intro line in the log, the Story section in the
debug panel, and `item_picked` / `map_entered` / `level_exit` / `enemy_dead` events reaching the story (which only reacts to the prefixed ones).
Run `npx tsx src/game/story/tesztsztori.test.ts` (checker + scenarios) and `npx tsx src/game/tesztsztoriMaps.test.ts` (maps through the game's parser).
