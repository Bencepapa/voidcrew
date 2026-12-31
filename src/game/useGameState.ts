import { reachable, slotsOf } from "./partySlots";
import { bootRun } from "./save/boot";
import { restoredActors, restoredOperables } from "./save/restoreLevel";
import { actorsKeyOf, crewSave, restoredCrew, type RunSave } from "./save/saveFormat";
import { saveTimers } from "./save/timers";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FIRE_ACTOR_DAMAGE, FIRE_BURN_MS, FIRE_DAMAGE, fireCells } from "./fire";
import { WORLDS } from "./worlds";
import { MAPS, cellAt, doorAt, doorCrossed, floorHeight, liftAt, liftDoorOf } from "./map";
import { DIR_VECTOR, behindOf, leftOf, rightOf, stepForward } from "./movement";
import { CLIMB_MS_PER_HEIGHT, jumpDown, passage } from "./heights";
import type { Crewmate, Direction, GameMap, MapItem, Vec2, PropSpec } from "./types";
import { crewOf } from "./crew";
import { variantOf } from "./variation";
import { ITEM_TYPES, isSharedPickupId, itemSpot, rollLoot, stacksText, stacksValue } from "./items";
import type { ItemStack, LootSpill } from "./items";
import {
  DROP_PER_CELL, armDrops, autoExempt, dropLootKey, itemsOnCell, landingCell, liveDrops, makeDrop, pickSpot, planInventoryDrop, platesKey, sameCell, spotCandidates,
  type DroppedItem,
} from "./dropItem";
import { PROP_TYPES, propBlocksAirborne, propHeight, propPlacement } from "./props";
import type { ShipMood } from "./variation";
import { carryEditorActors } from "./editorActorTransition";
import { clearLevelKeys, clearLevelLocks, levelScope, restoreCrew } from "./levelRestart";
import { ACTOR_TYPES, SPOTTED_MS, actorAt, actorFromSpec, actorWake, createActors, faceParty, partyHitChance, scared, spawnActors as spawnFromSpecs, stepActors, type Spotted } from "./actors";
import { onSharedActorsChanged } from "../editor/sharedActors";
import { moodOdds } from "./variation";
import type { ActorState } from "./actors";
import { gameClock } from "./clock";
import { afterArmor, armorOf } from "./armor";
import { FIRE_EFFECT, shieldOf, type EffectKind, INFLICTS, addEffect, clearEffects, hasEffect, tickEffects } from "./statusEffects";
import { AIM_TIME_RATE, applyHit, rollAmount, type Weapon } from "./combat";
import { MELEE_RANGE, MISSILE_HEIGHT, frontAttack, isMelee, missileStop, strikeEnd, type PartyStrike } from "./frontAttack";
import { resolveFrontStrike } from "./frontStrike";
import { getMeta, getParty, saveParty, setCredits, setStoryFlag } from "./meta";
import { resetStageSun } from "./story/sceneStage";
import { storyCryptMended, storyEvent, storyInventoryChanged, storySetCombat, storySetCutscene } from "./story/storyRuntime";
import { storyMap } from "./story/playedMap";
import { joinParty, leaveParty, normalizeParty } from "./party";
import { applyStatDelta, normalizeStat, statValue, type StoryStat } from "./story/storyCrew";
import { setStoryGameBridge, type StoryGameBridge } from "./story/storyGameBridge";
import { approachFacing, approachPath } from "./story/approach";
import { crewTransitions, storyLocationEvents } from "./story/storyEvents";
import { mapArrived, takeHeldArrival } from "./story/directArrival";
import { addToInventory, changeInventory, getInventory, handWeapon, haulOf, startRun, useInventory } from "./inventoryStore";
import { LEFT, removeItem, countOf, effectiveHand, handLoc, handView, handsOf, parseLoc, quickCrew, slotAt, takeSlot, type HandIndex, type Loc } from "./inventory";
import { readyAtOf, withCooldown, type ReadyAt } from "./handCooldown";
// how long a rest takes (ms; the world runs on meanwhile)
import { REST_MS, endRestView, startRestView } from "../render/viewport/restView";
import { SPELLS, castProblem, spellComponent } from "./spells";
import { coolSpell, spellReadyAt } from "./spellStore";
import { lightSourceDuration } from "./lightSource";
import { catchWisp as catchWispRule } from "./wisp";
import { catchSalamander as catchSalamanderRule } from "./salamander";
import { clearLightSpell, startLightSpell } from "./lightSourceStore";
import { componentsNow, spendComponent } from "./workshopStore";
import { isWeaponItem, itemName, itemRules } from "./itemRules";
import { itemInfo } from "./itemInfo";
import { useAtmosphere } from "./useAtmosphere";
import { WINDOW_AIR_ACTION, type AirAction, type WindowFace } from "./windowGlass";
import { applyUse } from "./itemUse";
import { hasKey, t, type Key } from "../i18n";
import { HACKER_ROLE, HACK_ENERGY, HACK_MS, conditionsMet, parseAction, triggerMatches, unlockedFlag } from "./story";
import type { Lock, StoryEvent } from "./story";
import { lockedAway, planShip } from "./shipPlan";
import { gateLink, loadingImageFor, resolveArrival, stairsLink, type LinkKind, type MapLink } from "./mapLinks";
import type { EnemyWindowRay, ShotResult } from "./combat";
import { cellKey, visibleCells } from "./visibility";
import { enemiesOff, storedPickupMode } from "./playPrefs";
import { playActive, trapsActive, usePlayActive } from "./playMode";
import { applyWorldDrop, planWorldDrop, type DropTarget } from "./worldDrop";
import { setSlotUseHandler, setWorldDropHandler } from "./worldDropHandler";
import { holdEnemies, isEnemy } from "./enemiesOff";
import { clickPickup, inPickupReach, resolvePickupMode, stepCollects } from "./pickupMode";
import { reviveCrew, wipeOutcome } from "./editorWipe";
import { pickVictim } from "./operables";
import { lockedMessage } from "./keys";
import { useOperables } from "./useOperables";
import { emittersOn } from "./emitterStore";
import { useLocks } from "./useLocks";
import { keyItemOf } from "./propLocks";
import { useActorAttachments } from "./useActorAttachments";
import { useAttachments } from "./useAttachments";
import { loadGraphics } from "../render/graphics";
import { CREATURE_ID, createCreatureWatch, settlesDown, spawnCreatures, tickCreatures } from "./creatureRuntime";
import { NOISE_RADIUS } from "./perchedCreatures";
import { neutralCalm } from "./neutralActors";
import type { ResolvedPerch } from "./perchPositions";
import { texturePerchesOf } from "../editor/texturePerches";
import { emitDoorSound } from "./doorSoundEvents";

// no cell burns (the fire is not armed, see trapsActive)
const NO_FIRE: ReadonlySet<string> = new Set();

// What a log line is, which colours it (see LogPanel): ordinary news (the
// default), the map editor's own lines, errors (an edit refused, a save that
// failed), success (a save that worked), and - for the game's events, tagged as they are got to - healing,
// damage taken or dealt, danger and warnings.
const actorName = (a: ActorState) => ACTOR_TYPES[a.type].name.toLowerCase().replace(/^an? /, "");

// a step of an NPC the story walks up to the party
const APPROACH_STEP_MS = 800;

export type LogKind = "info" | "editor" | "error" | "warn" | "success" | "heal" | "damage" | "danger";

export interface LogEntry {
  id: number;
  text: string;
  kind?: LogKind;
}

// A lift ride in progress (performance.now() times), for the viewport's
// effects: the cabin shakes and the shaft's lights sweep past. The next
// map is swapped in `swapAt` ms into it, while the cabin lights dip.
export interface LiftRide {
  start: number;
  duration: number;
  swapAt: number;
  up: boolean;
}

// A change of map through a link (a gate - see mapLinks.ts) in progress
// (performance.now() times), for the viewport: the screen fades to black over
// `duration` ms, the next map is swapped in behind it, and it fades back in
// once that has loaded. `image`: the loading screen's picture on the way.
export interface MapTransit {
  kind: LinkKind;
  start: number;
  duration: number;
  // how far into it (0..1) the fade to black begins
  fadeFrom: number;
  image?: string;
  // stairs: up or down, and whether the view turns (a spiral) on the way
  up?: boolean;
  spiral?: boolean;
}

// what a gate asks of the party: where it leads, and the question to put
export interface LinkPrompt {
  link: MapLink;
  // the names of the map left and of the one it leads to
  from: string;
  to: string;
}

let logId = 0;

// The ship's alert (see useGameState's alert): 0..ALERT_MAX, rising with
// the time aboard (all of it in ALERT_FULL_S seconds, at a middling
// security) and with the noise the crew makes; its levels - calm,
// suspicious, alert, lockdown - start at these values.
export const ALERT_MAX = 100;
export const ALERT_LEVELS = [0, 34, 67, 100];
export const ALERT_NAMES = ["calm", "suspicious", "alert", "lockdown"];
const ALERT_FULL_S = 480;
export const ALERT_NOISE = { shot: 4, kill: 8, hack: 8, wrongCode: 4, force: 6, breaker: 6 };
// prying a door open without power (real ms)
const FORCE_DOOR_MS = 2200;
// at lockdown, how often every unit is told where the crew is (game ms)
const LOCKDOWN_HUNT_MS = 4000;
// reinforcements: how often by default (game s), and how many by default
const ARRIVE_EVERY_S = 30;
// the ids of reinforcements (see ActorWake) start here
const SPAWN_ID = 1000;
const levelOf = (alert: number) => ALERT_LEVELS.reduce((level, from, i) => (alert >= from ? i : level), 0);

const DOOR_ANIM_MS = 450;
// the story hears of an opened door once it has been seen open: a scene stops the world, the door with it
const DOOR_SEEN_MS = 900;
// loot worth this much (credits) shows on the map as a lot
const LOOT_BIG = 60;
// roughly the walk to and from a ladder around the climb itself (the
// viewport's move duration)
const CLIMB_WALK_MS = 250;
// a lift ride: the door shuts, then the cabin travels
const LIFT_CLOSE_MS = 600;
const LIFT_RIDE_MS = 3600;
const LIFT_SWAP_AT = 1700;
// after a slow load, the cabin sits still this long before the doors open
const LIFT_SETTLE_MS = 700;
// a gate: the screen fades out this long before the next map is swapped in;
// once it has loaded the party can act again after TRANSIT_SETTLE_MS
const GATE_FADE_MS = 700;
// stairs: the view walks onto them for this long, fading out over the last
// part of it (from STAIRS_FADE_FROM of the way)
const STAIRS_MS = 1500;
const STAIRS_FADE_FROM = 0.4;
const TRANSIT_SETTLE_MS = 250;

const BLOCKED_MESSAGES: Record<"wall" | "ledge" | "low" | "prop", string> = {
  wall: "A bulkhead blocks the way.",
  ledge: "The ledge is too high to climb.",
  low: "The passage is too low.",
  prop: "Something is in the way.",
};
// how often the actors take their next steps
const ACTOR_TICK_MS = 100;
// a lift door shuts this long after the last time someone passed through it
const LIFT_DOOR_CLOSE_MS = 15000;

// a lock as it is on this ship: its code (if a code lock with one), and the
// door's label (for its keypad)
type ActiveLock = Lock & { pin?: string; label?: string };

export function doorCellKey(cell: Vec2): string {
  return `${cell.x},${cell.y}`;
}

// the direction from a cell to a neighbor
function directionTo(from: Vec2, to: Vec2): Direction | undefined {
  return (Object.keys(DIR_VECTOR) as Direction[]).find(
    (d) => from.x + DIR_VECTOR[d].x === to.x && from.y + DIR_VECTOR[d].y === to.y,
  );
}

export function useGameState(initialMap: GameMap, variation: { seed: number; mood: ShipMood } | null, interactionBlocksMovement: { readonly current: boolean }, seed: number, resetEditorActors: boolean, usesExternalControls: (map: GameMap) => boolean, ahead: { seed: number; mood: ShipMood } | null = null) {
  // (`ahead`: the run that is about to be played, under the main menu - its map and its NPCs are there already, nothing happens yet)
  const shown = variation ?? ahead;
  // the deck as its map has it; `map` - what's played - is its variation
  // (see variation.ts), unless there's none (the editor shows everything)
  const [fullMap, setMap] = useState<GameMap>(initialMap);
  const externalControls = usesExternalControls(fullMap);
  // the page was started from a save (see save/boot.ts): the state below begins as it was. The effects that set a level up
  // leave it alone while `starting` - until they all have run once (twice, in React's strict mode).
  const [saved] = useState(() => bootRun(initialMap.id));
  const starting = useRef(saved);
  useEffect(() => {
    const timer = setTimeout(() => { starting.current = null; });
    return () => clearTimeout(timer);
  }, []);
  const [loadRevision, setLoadRevision] = useState(0);
  const loadMap = useCallback((to: GameMap) => {
    setMap(to);
    setLoadRevision(revision => revision + 1);
  }, []);
  // the ship's power thrown back on: its lights up (only its lights change -
  // see variantOf - so the view relights in place)
  const [lightsUp, setLightsUp] = useState(saved?.lightsUp ?? false);
  // the containers emptied and the loose items taken (see lootKey), and the items the party dropped from
  // its inventory (see dropItem.ts: kept for the run in memory and in a saved game, never in a map file)
  const [looted, setLooted] = useState<ReadonlySet<string>>(() => new Set(saved?.looted));
  const [drops, setDrops] = useState<readonly DroppedItem[]>(saved?.drops ?? []);
  const dropIdRef = useRef(Math.max(0, ...drops.map(({ id }) => id)));
  // the deck and variation the party is in: what it dropped lies in this scope only (a deck visited again in the
  // same run has its drops back; another seed's variation does not)
  const dropScope = levelScope(seed, fullMap.id);
  const [levelRevision, setLevelRevision] = useState(0);
  const mended = storyCryptMended();
  const playedMap = useMemo(
    () =>
      shown === null || externalControls
        ? fullMap
        : variantOf(storyMap(fullMap, mended), shown.seed, lightsUp ? { ...shown.mood, light: "bright" } : shown.mood),
    [fullMap, mended, shown, lightsUp, externalControls],
  );
  // the drops of this deck, appended to the played map's items (so they are picked up, clicked, dragged and drawn
  // like the rest); never while editing - the editor's map is the map file's
  const hereDrops = useMemo(() => (variation === null ? [] : drops.filter((d) => d.scope === dropScope)), [variation, drops, dropScope]);
  const map = useMemo(
    () => (hereDrops.length ? { ...playedMap, items: [...(playedMap.items ?? []), ...hereDrops.map((d) => d.spec)] } : playedMap),
    [playedMap, hereDrops],
  );
  // the drops still lying there (not picked up again)
  const liveDropSpecs = useMemo(
    () => liveDrops(hereDrops, dropScope, (id) => looted.has(dropLootKey(dropScope, id))),
    [hereDrops, dropScope, looted],
  );
  const dropsRef = useRef(drops);
  dropsRef.current = drops;
  const mapRef = useRef(map);
  mapRef.current = map;
  const fullMapRef = useRef(fullMap);
  fullMapRef.current = fullMap;
  const seedRef = useRef(seed);
  seedRef.current = seed;
  const variationRef = useRef(variation);
  variationRef.current = variation;
  const shownRef = useRef(shown);
  shownRef.current = shown;
  // arriving in the lift, facing its door
  // (a saved place the map has built over since is given up)
  const [savedPlace] = useState(() => saved && !["wall", undefined].includes(cellAt(map, saved.pos.x, saved.pos.y)) ? saved : null);
  const [pos, setPos] = useState<Vec2>(savedPlace?.pos ?? map.start.cell);
  const [dir, setDir] = useState<Direction>(savedPlace?.dir ?? map.start.facing);
  // the height the party stands at: the cell's floor, or a bridge above it
  const [elevation, setElevation] = useState(() => savedPlace?.elevation ?? floorHeight(map, map.start.cell.x, map.start.cell.y));
  // EXPERIMENT (measurement): __voidcrewTeleport(x, y, facing) jumps the party, dev console only
  (globalThis as unknown as { __voidcrewTeleport?: unknown }).__voidcrewTeleport = (x: number, y: number, facing?: Direction) => { if (x < 0) return { w: map.width, h: map.height, start: map.start, props: (map.props ?? []).map((p) => [p.cell.x, p.cell.y]) }; setPos({ x, y }); if (facing) setDir(facing); setElevation(floorHeight(map, x, y)); };
  // Party membership is the story's @party join/leave (persisted in the meta); a benched member keeps its stats here.
  const benchedRef = useRef<Record<string, Crewmate>>({});
  const partyIdsRef = useRef<string[]>([]);
  const [crew, setCrew] = useState<Crewmate[]>(() => {
    const world = initialMap.world;
    const all = crewOf(world).map((c) => (saved && restoredCrew([...saved.crew, ...saved.benched], [c])[0]) || c);
    const ids = normalizeParty(world, getParty(world));
    partyIdsRef.current = ids;
    for (const member of all) if (!ids.includes(member.id)) benchedRef.current[member.id] = member;
    // (a saved party stands in its own order)
    return saved ? ids.flatMap((id) => all.filter((member) => member.id === id)) : all.filter((member) => ids.includes(member.id));
  });
  const crewRef = useRef(crew);
  crewRef.current = crew;
  // stats @stat changed with a duration: the reverse delta is applied when the play clock reaches it
  const timedStatsRef = useRef<{ who: string; stat: StoryStat; delta: number; endsAt: number }[]>(saved?.timedStats ?? []);
  // the saved party of the current map's world, rested; the bench is rested with it
  const freshParty = useCallback(() => {
    const world = mapRef.current.world;
    const all = crewOf(world);
    const ids = normalizeParty(world, getParty(world));
    partyIdsRef.current = ids;
    benchedRef.current = Object.fromEntries(all.filter((c) => !ids.includes(c.id)).map((c) => [c.id, c]));
    return ids.flatMap((id) => all.filter((c) => c.id === id));
  }, []);
  // swap the active crew for `ids`: the ones leaving are benched with their stats and equipment as they are
  const applyParty = useCallback((ids: string[]) => {
    const world = mapRef.current.world;
    const roster = crewOf(world);
    const next: Crewmate[] = [];
    for (const id of ids) {
      const member = crewRef.current.find((c) => c.id === id) ?? benchedRef.current[id] ?? roster.find((c) => c.id === id);
      if (member) next.push(member);
      delete benchedRef.current[id];
    }
    for (const member of crewRef.current) if (!ids.includes(member.id)) benchedRef.current[member.id] = member;
    for (const member of roster) if (!ids.includes(member.id) && !benchedRef.current[member.id]) benchedRef.current[member.id] = member;
    crewRef.current = next;
    setCrew(next);
    partyIdsRef.current = ids;
    saveParty(world, ids);
  }, []);
  const joinMember = useCallback((who: string) => {
    const next = joinParty(mapRef.current.world, partyIdsRef.current, who);
    if (!next) return false;
    applyParty(next);
    return true;
  }, [applyParty]);
  const leaveMember = useCallback((who: string) => {
    const next = leaveParty(partyIdsRef.current, who);
    if (!next) return false;
    applyParty(next);
    return true;
  }, [applyParty]);
  const storyGlass = useRef<StoryGameBridge["glass"]>(() => {});
  // the story's live crew commands and stat queries (see storyRuntime.ts / storyGameBridge.ts)
  // (set below, where the actors are)
  const approachRef = useRef<(uid: string, away?: boolean) => void>(() => {});
  useEffect(() => {
    setStoryGameBridge({
      crew: () => crewRef.current,
      stat: (who, name) => {
        const stat = normalizeStat(name);
        const member = crewRef.current.find((c) => c.id === who) ?? benchedRef.current[who];
        return stat && member ? statValue(member, stat) : undefined;
      },
      changeStat: (who, name, delta, durationMs) => {
        const stat = normalizeStat(name);
        if (!stat) return;
        const before = crewRef.current.find((c) => c.id === who) ?? benchedRef.current[who];
        if (!before) return;
        // what really changed after clamping: only that much is taken back when it expires
        const applied = statValue(applyStatDelta(before, stat, delta), stat) - statValue(before, stat);
        if (crewRef.current.some((c) => c.id === who)) {
          crewRef.current = crewRef.current.map((c) => (c.id === who ? applyStatDelta(c, stat, delta) : c));
          setCrew(crewRef.current);
        } else if (benchedRef.current[who]) {
          benchedRef.current = { ...benchedRef.current, [who]: applyStatDelta(benchedRef.current[who], stat, delta) };
        }
        if (applied && durationMs && durationMs > 0) timedStatsRef.current.push({ who, stat, delta: -applied, endsAt: gameClock.now() + durationMs });
      },
      join: joinMember,
      leave: leaveMember,
      glass: (action, cell, side) => storyGlass.current(action, cell, side),
      walk: (cells) => {
        let at = posRef.current;
        let y = elevationRef.current;
        let moved = 0;
        for (; moved < cells; moved++) {
          const next = stepForward(at, dirRef.current);
          const way = passage(mapRef.current, at, y, next, dirRef.current);
          if (way.kind === "blocked" || doorCrossed(mapRef.current, at, next)) break;
          at = next;
          y = way.y;
        }
        if (moved) { setPos(at); setElevation(y); }
        return moved;
      },
      place: ({ x, y, facing }) => {
        const m = mapRef.current;
        if (cellAt(m, x, y) !== "floor") return false;
        posRef.current = { x, y };
        dirRef.current = facing;
        elevationRef.current = floorHeight(m, x, y);
        setPos(posRef.current);
        setDir(facing);
        setElevation(elevationRef.current);
        return true;
      },
      approach: (uid, away) => approachRef.current(uid, away),
    });
    return () => setStoryGameBridge(null);
  }, [joinMember, leaveMember]);
  // a temporary @stat expires on the play clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = gameClock.now();
      const due = timedStatsRef.current.filter((m) => m.endsAt <= now);
      if (!due.length) return;
      timedStatsRef.current = timedStatsRef.current.filter((m) => m.endsAt > now);
      let active = false;
      for (const m of due) {
        if (crewRef.current.some((c) => c.id === m.who)) {
          crewRef.current = crewRef.current.map((c) => (c.id === m.who ? applyStatDelta(c, m.stat, m.delta) : c));
          active = true;
        } else if (benchedRef.current[m.who]) {
          benchedRef.current = { ...benchedRef.current, [m.who]: applyStatDelta(benchedRef.current[m.who], m.stat, m.delta) };
        }
      }
      if (active) setCrew(crewRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  // when each hand's weapon is ready again (game time; per crewmate and hand, see handCooldown.ts)
  const [readyAt, setReadyAt] = useState<ReadyAt>(saved?.readyAt ?? {});
  const readyAtRef = useRef(readyAt);
  readyAtRef.current = readyAt;
  // the crewmate aiming (bullet time), if any, and with which hand's weapon
  const [aim, setAim] = useState<{ crew: number; hand: HandIndex } | null>(null);
  const aimRef = useRef(aim);
  // a shot of the current use is out (a burst's first, say)
  const aimFiredRef = useRef(false);
  aimRef.current = aim;
  // aiming is combat: an `[on] @window` waits for it to end
  useEffect(() => { storySetCombat(aim !== null); }, [aim]);
  // crew HP transitions reach the story once each (member_down, hp_low), not every frame
  const prevCrewRef = useRef<Crewmate[] | null>(null);
  useEffect(() => {
    const prev = prevCrewRef.current;
    prevCrewRef.current = crew;
    if (!prev || variation === null) return;
    const changed = crewTransitions(prev, crew);
    for (const id of changed.downed) storyEvent("member_down", id);
    for (const id of changed.low) storyEvent("hp_low", id);
  }, [crew, variation]);
  // when the party was last hit (real time), for a red flash
  const [hurtAt, setHurtAt] = useState(0);
  // how long since a fire last burnt (see fire.ts)
  const burnClockRef = useRef(0);
  // where a camera last saw the crew, and till when the robots know it
  // (see SPOTTED_MS)
  const spottedRef = useRef<Spotted | null>(null);
  // how much of the party each actor sees past cover (0..1, by actor id),
  // measured in the scene by the viewport; unmeasured: fully exposed
  const enemyWindowRayRef = useRef<EnemyWindowRay | null>(null);
  const partyCoverRef = useRef(new Map<number, number>());
  // testing: hits never take a crewmate below 1 HP
  const immortalRef = useRef(false);
  const setImmortalCrew = useCallback((on: boolean) => {
    immortalRef.current = on;
  }, []);
  // testing: steps go anywhere on the map - through walls, doors, props
  // and actors
  const noclipRef = useRef(false);
  const setNoclip = useCallback((on: boolean) => {
    noclipRef.current = on;
  }, []);
  // the map editor is on (see editorWipe.ts: a wipe then is a revival in place)
  const editingRef = useRef(false);
  const setEditing = useCallback((on: boolean) => {
    editingRef.current = on;
  }, []);
  const [log, setLog] = useState<LogEntry[]>(() => saved ? [{ id: logId++, text: t("save.loaded", { map: initialMap.name }), kind: "success" }] : variation === null ? [] : [
    { id: logId++, text: WORLDS[initialMap.world].loop === "open" ? `You enter ${initialMap.name}.` : `You board the USV Horizon, ${initialMap.name}.` },
  ]);
  const [openingDoor, setOpeningDoor] = useState<Vec2 | null>(null);
  // door cells whose panel is up, keyed "x,y" (see doorCellKey); doors stay
  // open once opened
  const [openDoors, setOpenDoors] = useState<ReadonlySet<string>>(() => new Set(saved?.openDoors));
  // a lift is taking the party to another deck (from the button press until
  // the doors open there); `ride` is its travelling part
  const [inLift, setInLift] = useState(false);
  const [ride, setRide] = useState<LiftRide | null>(null);
  // a gate is taking the party to another map (from the confirmation until the
  // new map has loaded and faded in)
  const [transit, setTransit] = useState<MapTransit | null>(null);
  const transitBusyRef = useRef(false);
  // (the story saves between scenes: not while a lift ride or a map transit is on)
  useEffect(() => {
    storySetCutscene(inLift || transit !== null);
  }, [inLift, transit]);
  // the link cell ("<map>:<x>,<y>") that asks nothing of the party - the one it
  // just arrived at, or stayed on - until it steps off it
  const [quietLink, setQuietLink] = useState<string | null>(() => saved ? `${map.id}:${pos.x},${pos.y}` : null);

  const pushLog = useCallback((text: string, kind?: LogKind) => {
    setLog((prev) => [...prev.slice(-200), { id: logId++, text, kind }]);
  }, []);

  // Lift doors close LIFT_DOOR_CLOSE_MS after the last passage: entering or
  // leaving the door cell (re)starts the countdown. It never closes on the
  // player - while they stand in the doorway it checks again shortly.
  const posRef = useRef(pos);
  posRef.current = pos;
  const dirRef = useRef(dir);
  dirRef.current = dir;
  const elevationRef = useRef(elevation);
  elevationRef.current = elevation;
  const openDoorsRef = useRef(openDoors);
  openDoorsRef.current = openDoors;
  const prevPosRef = useRef(pos);
  const closeTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = closeTimers.current;
    const schedule = (cell: Vec2, delay: number) => {
      const key = doorCellKey(cell);
      clearTimeout(timers.get(key));
      timers.set(
        key,
        setTimeout(() => {
          timers.delete(key);
          const here = posRef.current;
          if (here.x === cell.x && here.y === cell.y) {
            schedule(cell, 1000);
            return;
          }
          if (!openDoorsRef.current.has(key)) return;
          setOpenDoors((prev) => {
            const next = new Set(prev);
            next.delete(key);
            return next;
          });
          pushLog("The lift door slides shut.");
        }, delay),
      );
    };
    for (const cell of [prevPosRef.current, pos]) {
      if (cellAt(map, cell.x, cell.y) === "door" && doorAt(map, cell.x, cell.y).kind === "lift") {
        schedule(cell, LIFT_DOOR_CLOSE_MS);
      }
    }
    prevPosRef.current = pos;
  }, [pos, map, pushLog]);
  useEffect(() => {
    const timers = closeTimers.current;
    return () => timers.forEach((t) => clearTimeout(t));
  }, []);

  // the map whose scene the viewport has built and shows (see sceneReady);
  // nothing moves while the current one is still loading
  const readyMapRef = useRef<string | null>(null);
  // a lift arrival waiting for its deck to load
  const pendingArrivalRef = useRef<{ mapId: string; arrive: () => void } | null>(null);
  const sceneReady = useCallback((mapId: string) => {
    readyMapRef.current = mapId;
    gameClock.release();
    const pending = pendingArrivalRef.current;
    if (pending?.mapId === mapId) {
      pendingArrivalRef.current = null;
      pending.arrive();
    }
  }, []);

  // no moving or turning until a ladder climb or a lift ride is over, or
  // while the map loads
  const busyUntilRef = useRef(0);
  const levelGeneration = useRef(0);
  const afterLevelDelay = useCallback((callback: () => void, delay: number) => {
    const generation = levelGeneration.current;
    setTimeout(() => {
      if (generation === levelGeneration.current) callback();
    }, delay);
  }, []);
  const busy = () => interactionBlocksMovement.current || underWay();
  // (the settings window holds the party still too, and a game can be saved from there)
  const underWay = () =>
    // (a wipe from play doesn't pin the party while the editor is on: it walks about to look at the map)
    (wipedRef.current !== null && !editingRef.current) ||
    transitBusyRef.current ||
    performance.now() < busyUntilRef.current ||
    readyMapRef.current !== mapRef.current.id ||
    aimRef.current !== null ||
    terminalRef.current !== null ||
    keypadRef.current !== null;

  // The whole crew down (real time): the run is lost. The view sinks to
  // the floor and fades; the actors stop hunting and go back to their
  // rounds; nothing more can be done.
  const [wipedAt, setWipedAt] = useState<number | null>(null);
  const wipedRef = useRef(wipedAt);
  wipedRef.current = wipedAt;

  // One tick of the alert (ACTOR_TICK_MS of game time): it rises; a new
  // level is announced and wakes the actors waiting for it; the
  // reinforcements due arrive; at lockdown every unit is told where the
  // crew is.
  const lastHuntRef = useRef(0);
  const alertTick = (m: GameMap) => {
    const now = gameClock.now();
    const security = moodOdds(variationRef.current!.mood, "locks");
    const rate = (ALERT_MAX / ALERT_FULL_S) * (security > 1 ? 1.4 : security < 1 ? 0.7 : 1);
    raiseAlert((rate * ACTOR_TICK_MS * gameClock.rate()) / 1000);
    const level = levelOf(alertRef.current);
    if (Math.round(alertRef.current) !== alertShownRef.current) {
      alertShownRef.current = Math.round(alertRef.current);
      setAlertShown(alertShownRef.current);
    }
    let actors = actorsRef.current;
    if (level !== alertLevelRef.current) {
      const up = level > alertLevelRef.current;
      alertLevelRef.current = level;
      if (up) {
        pushLog(
          level === 3
            ? "SHIP SECURITY: LOCKDOWN. Every unit aboard is hunting you."
            : level === 2
              ? "SHIP SECURITY: ALERT. Your IDs are flagged - drones are powering up."
              : "Ship security: suspicious. Something is checking your IDs.",
          "danger",
        );
        // the ones waiting for it wake (and know roughly where the crew is)
        actors = actors.map((a) => {
          const spec = m.actors?.[a.id];
          const wake = spec && actorWake(spec, stanceRef.current ?? variationRef.current!.mood.robots);
          if (!wake || wake.level > level || (!a.dormant && !a.fooled)) return a;
          return { ...a, dormant: false, fooled: false };
        });
      }
    }
    // reinforcements (on the deck shown)
    (m.actors ?? []).forEach((spec, index) => {
      const wake = spec.wake;
      if (wake?.mode !== "arrive" || spec.dormant || level < wake.level || !ACTOR_TYPES[spec.actor]) return;
      const due = nextArrivalRef.current.get(index) ?? now;
      if (now < due) return;
      const standing = actors.filter((a) => a.spawnOf === index && a.diedAt === null).length;
      const party = posRef.current;
      const blocked = actors.some((a) => a.diedAt === null && a.cell.x === spec.cell.x && a.cell.y === spec.cell.y);
      if (standing >= (wake.max ?? 1) || blocked || (party.x === spec.cell.x && party.y === spec.cell.y)) return;
      nextArrivalRef.current.set(index, now + (wake.every ?? ARRIVE_EVERY_S) * 1000);
      const arrival = actorFromSpec(m, spec, spawnIdRef.current++, now);
      actors = [...actors, { ...arrival, spawnOf: index, hostile: true, lastSeenAt: now, lastSeenCell: { ...party } }];
      pushLog(`${ACTOR_TYPES[spec.actor].name} arrives${standing ? " - another one" : ""}.`, "danger");
    });
    // lockdown: every unit knows where the crew is
    if (level === 3 && now - lastHuntRef.current > LOCKDOWN_HUNT_MS) {
      lastHuntRef.current = now;
      const party = { ...posRef.current };
      actors = actors.map((a) =>
        a.diedAt !== null || a.dormant || a.friendly || ACTOR_TYPES[a.type].passive || ACTOR_TYPES[a.type].neutral ? a : { ...a, fooled: false, hostile: true, lastSeenAt: now, lastSeenCell: party },
      );
    }
    if (actors !== actorsRef.current) updateActorsRef.current(actors);
  };
  const alertShownRef = useRef(Math.round(saved?.alert ?? 0));
  // (set further down, once they can be)
  const throwBreakerRef = useRef(() => {});
  const setPowerRef = useRef<(on: boolean) => boolean>(() => false);
  const setStanceRef = useRef<(stance: "dormant" | "fooled" | "hostile") => void>(() => {});
  const setFixturesRef = useRef<(which: "turrets" | "cameras", mode: "ally" | "off" | "hostile") => void>(() => {});
  // the security room's word on the ship's turrets and cameras (for the
  // decks still to come too)
  const fixturesRef = useRef<{ turrets?: "ally" | "off" | "hostile"; cameras?: "off" | "hostile" }>(saved?.fixtures ?? {});

  // a turret or a camera as the security room has set them
  const applyFixtureMode = (a: ActorState): ActorState => {
    const type = ACTOR_TYPES[a.type];
    if (!type.stationary || a.diedAt !== null) return a;
    const mode = type.watcher ? fixturesRef.current.cameras : fixturesRef.current.turrets;
    if (!mode) return a;
    if (mode === "off") return { ...a, dormant: true, hostile: false, ally: false, watching: false };
    if (mode === "ally") return { ...a, dormant: false, fooled: false, hostile: false, ally: true };
    return { ...a, dormant: false, ally: false };
  };

  // (the last crewmate fallen: the run lost - aiming dropped, the actors
  // calmed down; true if so)
  const wipeIfDownRef = useRef<() => boolean>(() => false);
  wipeIfDownRef.current = () => {
    const outcome = wipeOutcome(crewRef.current, wipedRef.current !== null, editingRef.current);
    if (outcome === "none") return false;
    if (outcome === "revive") {
      // the map editor is on: nothing is lost for it - the crew gets up again where it is (no wipe
      // state, no respawn, no other map, no failed run; the map and its unsaved edits are not touched)
      crewRef.current = reviveCrew(crewRef.current);
      setCrew(crewRef.current);
      pushLog(t("editor.crewRevived"), "editor");
      return true;
    }
    pushLog("The whole crew is down.", "danger");
    wipedRef.current = performance.now();
    setWipedAt(wipedRef.current);
    if (aimRef.current) {
      gameClock.setRate(1);
      aimRef.current = null;
      setAim(null);
    }
    updateActorsRef.current(actorsRef.current.map((a) => ({ ...a, hostile: false, lastSeenCell: null, volleyLeft: 0 })));
    return true;
  };

  // The ship's alert: up with time aboard (faster on a ship with tight
  // security - its `locks` mood) and with noise; each level up wakes the
  // actors waiting for it (see ActorWake), and at lockdown every unit hunts
  // the crew. Game time: bullet time slows it too.
  const alertRef = useRef(saved?.alert ?? 0);
  // the robots' stance as the security room set it (see "stance:" actions),
  // in place of the ship's own
  const stanceRef = useRef<"dormant" | "fooled" | "hostile" | null>(saved?.stance ?? null);
  const [alertShown, setAlertShown] = useState(alertShownRef.current);
  const alertLevelRef = useRef(saved?.alertLevel ?? 0);
  const raiseAlert = useCallback((amount: number) => {
    alertRef.current = Math.max(0, Math.min(ALERT_MAX, alertRef.current + amount));
  }, []);

  // (the deck's actors as the map has them: when they change, they're made
  // again - not when only its lights do)
  const actorsKey = useMemo(() => JSON.stringify([map.actors ?? [], map.creatures ?? []]), [map.actors, map.creatures]);

  // the deck's actors, reset with each deck; they walk on while the deck
  // is shown
  const [actors, setActors] = useState<ActorState[]>(() => createActors(map, gameClock.now()));
  const actorsRef = useRef(actors);
  actorsRef.current = actors;
  // the actors destroyed on this run (by variation, deck and index in the
  // deck's full map): they stay wrecks when the deck is come back to
  const killedRef = useRef(new Set<string>(saved?.killed));
  // the wisps caught on this run: they stay caught when the deck is come back to
  const caughtWispsRef = useRef(new Set<string>(saved?.wisps));
  // the salamanders caught on this run: they stay caught when the deck is come back to
  const caughtSalamandersRef = useRef(new Set<string>(saved?.salamanders));
  const [kills, setKills] = useState(killedRef.current.size);
  const actorKey = useCallback(
    (m: GameMap, id: number) =>
      id >= SPAWN_ID
        ? `${levelScope(seedRef.current, m.id)}|spawn ${id}`
        : `${levelScope(seedRef.current, m.id)}|actor ${m.actors?.[id]?.uid ?? id}`,
    [],
  );
  // what the NPCs carry (see useActorAttachments.ts): drawn on them, dropped where they die
  const { saveActorAttachments, actorAttachmentPresenceRef, syncActorAttachments, actorDeathDrops, resetActorAttachments, clearActorAttachments } =
    useActorAttachments({ saved: saved?.carried, active: variation !== null, mapRef, readFlags: () => new Set([...flagsRef.current, ...getMeta().story]) });
  const dropActorLoot = (cell: Vec2, stacks: ItemStack[]) => {
    const items = mapRef.current.items ?? [];
    const taken = items.filter((it) => sameCell(it.cell, cell)).map((it) => itemSpot(it.offset, items.indexOf(it)));
    const scope = levelScope(seedRef.current, fullMapRef.current.id);
    const made = stacks.map(({ item, count }) => {
      const spot = pickSpot(spotCandidates(false, { x: 0, y: 1 }), taken);
      taken.push(spot);
      return makeDrop({ id: ++dropIdRef.current, scope, item, count, cell, spot, party: posRef.current });
    });
    setDrops((prev) => [...prev, ...made]);
  };
  const updateActors = useCallback(
    (next: ActorState[]) => {
      for (const a of next) {
        if (a.diedAt === null || ACTOR_TYPES[a.type]?.ambient) continue;
        const key = actorKey(mapRef.current, a.id);
        if (!killedRef.current.has(key)) {
          killedRef.current.add(key);
          setKills(killedRef.current.size);
          if (variationRef.current !== null) storyEvent("enemy_dead", a.type);
          const loot = actorDeathDrops(a);
          if (loot.length) dropActorLoot(a.cell, loot);
        }
      }
      syncActorAttachments(next, (id) => actorKey(mapRef.current, id));
      actorsRef.current = next;
      setActors(next);
    },
    // (dropActorLoot reads refs and state setters only)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [actorKey, actorDeathDrops, syncActorAttachments],
  );
  const updateActorsRef = useRef(updateActors);
  updateActorsRef.current = updateActors;
  // `@approach`: an NPC walks up to the party, step by step (the story window holds the game clock: the App lets it run
  // while someone is on the way)
  const [storyWalking, setStoryWalking] = useState(false);
  const approachTimers = useRef<number[]>([]);
  useEffect(() => () => approachTimers.current.forEach((timer) => window.clearTimeout(timer)), [map.id]);
  approachRef.current = (uid, away) => {
    const m = mapRef.current;
    const id = m.actors?.findIndex((spec) => spec.uid === uid) ?? -1;
    if (!actorsRef.current.some((a) => a.id === id && a.diedAt === null)) {
      console.warn(`Story: no NPC "${uid}" here to walk up`);
      return;
    }
    const party = posRef.current;
    // going, it walks the same way back out of sight, then is at its own place again: it would else stand in the way
    const here = actorsRef.current.find((a) => a.id === id)!.cell;
    const way = approachPath(m, party, dirRef.current).reverse();
    const path = away ? (sameCell(way[0], here) ? way : [here]) : way.reverse();
    const goHome = () => {
      const spec = m.actors![id], at = spec.cell, y = floorHeight(m, at.x, at.y);
      updateActorsRef.current(actorsRef.current.map((a) => a.id !== id ? a : {
        ...a, cell: at, from: at, y, fromY: y, facing: spec.facing, patrol: [at], moveStart: gameClock.now() - 1e6,
      }));
    };
    const turn = () => updateActorsRef.current(actorsRef.current.map((a) => a.id !== id ? a : { ...a, facing: approachFacing(path, path.length, party) }));
    const step = (at: number) => {
      const from = path[Math.max(0, at - 1)], to = path[at], last = at === path.length - 1;
      updateActorsRef.current(actorsRef.current.map((a) => a.id !== id ? a : {
        ...a, from, fromY: floorHeight(m, from.x, from.y), cell: to, y: floorHeight(m, to.x, to.y),
        moveStart: at ? gameClock.now() : gameClock.now() - 1e6, moveMs: APPROACH_STEP_MS,
        facing: away && at === 0 ? a.facing : approachFacing(path, at, party),
        // (he stays where he stopped: friendly, so wandering mode does not hold him, and waiting for good)
        friendly: true, patrol: [to], waitUntil: Number.MAX_SAFE_INTEGER,
      }));
      if (last) approachTimers.current.push(window.setTimeout(() => { if (away) goHome(); else turn(); setStoryWalking(false); }, APPROACH_STEP_MS));
      else approachTimers.current.push(window.setTimeout(() => step(at + 1), at ? APPROACH_STEP_MS : 0));
    };
    setStoryWalking(true);
    step(0);
  };
  // the level's resting creatures (see creatureRuntime.ts): rolled with the actors at level load, onto these perches
  const creaturePerchesRef = useRef<readonly ResolvedPerch[]>([]);
  const creatureWatch = useRef(createCreatureWatch()).current;
  const levelCreatures = useCallback((current: GameMap, now: number) => {
    const spawned = spawnCreatures(current, {
      scope: levelScope(seedRef.current, current.id), seed: seedRef.current, now, texturePerches: texturePerchesOf, ambientCap: loadGraphics().ambientCreatures,
      flags: new Set([...flagsRef.current, ...getMeta().story]),
    });
    creaturePerchesRef.current = spawned.perches;
    creatureWatch.reset();
    return spawned.actors;
  }, [creatureWatch]);
  const defaultActors = useCallback((current: GameMap) => {
    const now = gameClock.now();
    const variation = shownRef.current;
    return [
      ...createActors(current, now, alertLevelRef.current, variation === null, stanceRef.current ?? variation?.mood.robots).map(a => settlesDown(a, now)),
      ...levelCreatures(current, now),
    ].filter(a => !(variation !== null && (
      (ACTOR_TYPES[a.type]?.wisp && caughtWispsRef.current.has(actorKey(current, a.id))) ||
      (ACTOR_TYPES[a.type]?.salamander && caughtSalamandersRef.current.has(actorKey(current, a.id)))
    ))).map(a =>
      killedRef.current.has(actorKey(current, a.id)) ? { ...a, hp: 0, diedAt: now - 1e6 } : applyFixtureModeRef.current(a),
    );
  }, [actorKey, levelCreatures]);
  const showAllActors = shown === null;
  const restartActorLayout = useRef(false);
  const previousActorLayout = useRef<{ map: GameMap; fullMap: GameMap; seed: number; all: boolean } | null>(null);
  useEffect(() => {
    const previous = previousActorLayout.current;
    previousActorLayout.current = { map, fullMap, seed, all: showAllActors };
    const defaults = defaultActors(map);
    const preserve = !resetEditorActors && !restartActorLayout.current;
    if (!showAllActors) restartActorLayout.current = false;
    if (preserve && previous?.fullMap === fullMap && previous.seed === seed && previous.all !== showAllActors) {
      const carried = carryEditorActors(previous.map, map, actorsRef.current, defaults, nextArrivalRef.current, showAllActors);
      nextArrivalRef.current = carried.arrivals;
      updateActors(carried.actors);
      return;
    }
    nextArrivalRef.current.clear();
    resetActorAttachments();
    // (the NPCs of a saved game, as far as the map still has them)
    const then = starting.current;
    if (then) {
      const back = restoredActors(then, map, defaults, (type) => !!ACTOR_TYPES[type]);
      nextArrivalRef.current = new Map(back.arrivals);
      updateActors(back.actors);
      return;
    }
    updateActors(defaults);
    // Geometry edits and preference changes alone do not recreate actors.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.id, actorsKey, seed, showAllActors, defaultActors, updateActors]);
  useEffect(() => onSharedActorsChanged(ids => {
    const current = mapRef.current;
    const creatures = current.creatures?.some(row => ids.has(row.actor));
    if (!current.actors?.some(spec => ids.has(spec.actor)) && !creatures) return;
    // (creatures of an NPC that has just come in: the level's creatures rolled again - the same ones, as at its load)
    const now = gameClock.now();
    const rolled = levelCreatures(current, now); // (the perches too: a flier placed by hand may only now be known as one)
    let settled = false;
    const retained = actorsRef.current.filter(a => ACTOR_TYPES[a.type] && !(creatures && a.id >= CREATURE_ID)).map(a => {
      const next = a.diedAt === null ? settlesDown(a, now) : a;
      settled ||= next !== a;
      return next;
    });
    const occupied = new Set(retained.map(a => a.id));
    const added = createActors(current, now, alertLevelRef.current, shownRef.current === null,
      stanceRef.current ?? shownRef.current?.mood.robots)
      .filter(a => ids.has(a.type) && !occupied.has(a.id)).map(a => settlesDown(a, now))
      .concat(creatures ? rolled : [])
      .map(a => killedRef.current.has(actorKey(current, a.id)) ? { ...a, hp: 0, diedAt: now - 1e6 } : a);
    if (settled || added.length || retained.length !== actorsRef.current.length) updateActors([...retained, ...added]);
  }), [actorKey, levelCreatures, updateActors]);
  // (defined further down)
  const applyFixtureModeRef = useRef((a: ActorState) => a);
  // reinforcements: when each "arrive" actor comes next (by its index)
  const nextArrivalRef = useRef(new Map<number, number>());
  const spawnIdRef = useRef(saved?.nextSpawn ?? SPAWN_ID);
  // the map editor: the world holds still (no enemies moving or firing)
  const frozenRef = useRef(false);
  const setWorldFrozen = useCallback((on: boolean) => {
    frozenRef.current = on;
  }, []);
  const { air, vacuumCells } = useAtmosphere({
    saved: saved?.air,
    map, doors: openDoors, scope: JSON.stringify([map.id, loadRevision, levelRevision, seed]),
    paused: () => frozenRef.current || readyMapRef.current !== map.id || inLift || transit !== null || wipedRef.current !== null,
    position: () => posRef.current, crew: () => crewRef.current, immortal: () => immortalRef.current,
    updateCrew: (next, hurt) => {
      crewRef.current = next;
      setCrew(next);
      if (hurt) {
        setHurtAt(performance.now());
        wipeIfDownRef.current();
      }
    },
    warn: (message) => pushLog(message, "warn"),
  });
  const changeAir = useCallback((kind: AirAction, cell: Vec2, side: Direction, silent = false) => {
    if (mapRef.current.world !== "scifi" || !air.change(kind, cell, side)) return false;
    if (!silent) {
      const message = kind === "crack-glass" ? "air.cracked" : kind === "break-glass" ? "air.breach" : "air.sealed";
      pushLog(t(message), kind === "seal-breach" ? "success" : "warn");
    }
    return true;
  }, [air, pushLog]);
  storyGlass.current = (action, cell, side) => {
    if (mapRef.current.world !== "scifi" || !air.hasWindow(cell, side)) {
      pushLog(t("air.windowMissing", { ...cell, side }), "warn");
      return;
    }
    changeAir(WINDOW_AIR_ACTION[action], cell, side);
  };
  const damageWindow = useCallback((face: WindowFace) => {
    if (mapRef.current.world !== "scifi" || !mapRef.current.windowShots) return;
    const action = air.shot(face, Math.random);
    if (action) changeAir(action, face.cell, face.side);
  }, [air, changeAir]);
  // the map editor: to another deck outright (no lift ride), at its start
  const enterMap = useCallback((to: GameMap) => {
    closeTimers.current.forEach((t) => clearTimeout(t));
    closeTimers.current.clear();
    prevPosRef.current = to.start.cell;
    // (entering the map we are already on - an open world's party waking at its
    // start - builds no new scene, so nothing would say "ready" again: it stays
    // ready, or the party could never move after it)
    if (to.id !== mapRef.current.id) readyMapRef.current = null;
    loadMap(to);
    setPos(to.start.cell);
    setDir(to.start.facing);
    setElevation(floorHeight(to, to.start.cell.x, to.start.cell.y));
    setOpenDoors(new Set());
  }, [loadMap]);
  // the map editor: the party moved along with everything on the map (the
  // grid grew or shrank at its north or west edge)
  const shiftParty = useCallback((dx: number, dy: number) => {
    setPos((p) => ({ x: p.x + dx, y: p.y + dy }));
    prevPosRef.current = { x: prevPosRef.current.x + dx, y: prevPosRef.current.y + dy };
  }, []);
  // the map editor: the deck as edited, in place of the current one
  const replaceMap = useCallback((next: GameMap) => {
    if (next.id === mapRef.current.id) setMap(next);
  }, []);
  // Play / wander mode (see playMode.ts): a line when it changes
  const playing = usePlayActive();
  const playingRef = useRef(playing);
  useEffect(() => {
    if (playingRef.current === playing) return;
    playingRef.current = playing;
    pushLog(t(playing ? "play.logOn" : "play.logOff"), playing ? "warn" : undefined);
  }, [playing, pushLog]);
  useEffect(() => {
    const timer = setInterval(() => {
      const m = mapRef.current;
      if (readyMapRef.current !== m.id || frozenRef.current) return;
      if (variationRef.current && wipedRef.current === null) alertTick(m);
      // (a downed crew is nowhere to them: they lose it and go back)
      const spotted = spottedRef.current && gameClock.now() < spottedRef.current.until ? spottedRef.current : null;
      // the resting creatures first: startled off their perches, or settling on one (see perchedCreatures.ts)
      const dropScopeNow = levelScope(seedRef.current, fullMapRef.current.id);
      const now = gameClock.now();
      const rested = tickCreatures(actorsRef.current, {
        now,
        party: wipedRef.current !== null ? null : posRef.current,
        noises: creatureWatch.take(openDoorsRef.current, dropsRef.current.filter((d) => d.scope === dropScopeNow)),
        perches: creaturePerchesRef.current,
        props: m.props,
      });
      const stepResult = stepActors(
        m,
        rested as ActorState[],
        now,
        wipedRef.current !== null ? { x: -1000, y: -1000 } : posRef.current,
        (cell) => openDoorsRef.current.has(doorCellKey(cell)),
        elevationRef.current,
        spotted,
      );
      // testing: "Enemies inactive" - the hostile ones stay as they were and do no harm (the friendly
      // ones, the crew's own turrets and the story go on). They are inactive too while the world is
      // only wandered (the Play button is not pressed, see playMode.ts)
      const inactive = !playActive() || enemiesOff();
      const stepped = inactive ? holdEnemies(actorsRef.current, stepResult.actors, (actor) => {
        const type = ACTOR_TYPES[actor.type];
        return isEnemy(actor) && !type.ambient && !(actor.rest && (type.passive || neutralCalm(type, actor, now)));
      }) : stepResult.actors;
      const attacks = inactive ? [] : stepResult.attacks;
      const alarms = inactive ? [] : stepResult.alarms;
      const allyShots = inactive
        ? stepResult.allyShots.filter((shot) => {
            const shooter = stepped.find((a) => a.id === shot.actor);
            return !shooter || !isEnemy(shooter);
          })
        : stepResult.allyShots;
      const seenBy = inactive ? null : stepResult.spotted;
      // (a fight is heard: it startles the resting creatures round it)
      for (const hit of [...attacks, ...allyShots]) {
        const at = stepped.find((a) => a.id === hit.actor)?.cell;
        if (at) creatureWatch.noise(at, NOISE_RADIUS.combat);
      }
      // a camera sees the crew: every robot on guard knows where, a while
      if (seenBy) {
        if (!spotted) pushLog("A camera marks your position - the robots are coming.", "danger");
        spottedRef.current = { cell: seenBy, until: gameClock.now() + SPOTTED_MS };
      }
      let next = stepped;
      // the crew called in: by a camera, or a robot finding it where it
      // mustn't be
      for (const alarm of alarms) {
        const who = next.find((a) => a.id === alarm.actor);
        const type = who && ACTOR_TYPES[who.type];
        raiseAlert(alarm.alert);
        pushLog(
          type?.watcher
            ? `${type.name} spots you - security is alerted.`
            : `${type?.name ?? "Something"} challenges you: restricted area. Security is alerted.`,
          "danger",
        );
      }
      // the fights between actors (and the crew's turrets firing at the
      // robots): the hurt take fright; the deaths the party sees are told
      for (const shot of allyShots) {
        const now = gameClock.now();
        const from = next.find((a) => a.id === shot.actor)?.cell;
        next = next.map((a) => {
          if (a.id !== shot.target || a.diedAt !== null || ACTOR_TYPES[a.type]?.ambient) return a;
          const hp = Math.max(0, a.hp - shot.damage);
          // (it doesn't take the hit for the crew's)
          const hit = { ...a, hp, hitAt: now, lastSeenAt: now, diedAt: hp ? null : now };
          return hp ? scared(hit, shot.damage, now, from) : hit;
        });
        const target = next.find((a) => a.id === shot.target);
        const shooter = next.find((a) => a.id === shot.actor);
        if (target && shooter && target.diedAt !== null) {
          const whose = shooter.ally ? "Your turret" : ACTOR_TYPES[shooter.type].name;
          pushLog(`${whose} kills ${ACTOR_TYPES[target.type].name.toLowerCase()}.`);
        }
      }
      // fire (see fire.ts): every so often it burns a crewmate standing in
      // it, and anything else in it - a hazard like a trap, so it is on only while playing (the
      // fire itself still burns and lights the deck; the ship's simulation goes on)
      const burning = trapsActive() ? fireCells(m, emittersOn(m)) : NO_FIRE;
      burnClockRef.current = burning.size ? burnClockRef.current + ACTOR_TICK_MS : 0;
      const burnNow = burnClockRef.current >= FIRE_BURN_MS;
      if (burnNow) {
        burnClockRef.current = 0;
        const now = gameClock.now();
        next = next.map((a) => {
          const type = ACTOR_TYPES[a.type];
          if (a.diedAt !== null || a.inVentUntil || type.ambient || type.crawler || type.ceiling || (type.elevation ?? 0) > 0 || !burning.has(`${a.cell.x},${a.cell.y}`)) return a;
          const hp = Math.max(0, a.hp - FIRE_ACTOR_DAMAGE);
          const hit = { ...a, hp, hitAt: now, diedAt: hp ? null : now };
          if (!hp) pushLog(`${type.name} burns.`);
          return hp ? scared(hit, FIRE_ACTOR_DAMAGE, now, a.cell) : hit;
        });
      }
      if (next !== actorsRef.current) updateActors(next);
      const here = posRef.current;
      if (burnNow && wipedRef.current === null && burning.has(`${here.x},${here.y}`)) {
        const standing = crewRef.current.filter((c) => c.hp > 0);
        if (standing.length) {
          const victim = standing[Math.floor(Math.random() * standing.length)];
          const damage = FIRE_DAMAGE[0] + Math.floor(Math.random() * (FIRE_DAMAGE[1] - FIRE_DAMAGE[0] + 1));
          const hp = Math.max(immortalRef.current ? Math.min(1, victim.hp) : 0, victim.hp - damage);
          crewRef.current = crewRef.current.map((c) => (c.id === victim.id ? { ...c, hp } : c));
          setCrew(crewRef.current);
          setHurtAt(performance.now());
          pushLog(`The fire burns ${victim.name} for ${damage}.` + (hp === 0 ? ` ${victim.name} goes down!` : ""), hp === 0 ? "danger" : "damage");
          if (hp > 0) addEffect(victim.id, FIRE_EFFECT.kind, gameClock.now(), FIRE_EFFECT.ms, FIRE_EFFECT.power);
          wipeIfDownRef.current();
        }
      }
      // their shots may land on a random conscious crewmate: the farther
      // and the better covered the party, the likelier they miss
      for (const attack of attacks) {
        const standing = crewRef.current.filter((c) => c.hp > 0);
        if (!standing.length) break;
        const attacker = next.find((a) => a.id === attack.actor);
        const name = attacker ? ACTOR_TYPES[attacker.type].name : "Something";
        const chance = attacker
          ? partyHitChance(ACTOR_TYPES[attacker.type], attack.distance, partyCoverRef.current.get(attacker.id) ?? 1)
          : 1;
        const odds = ` (${Math.round(chance * 100)}%)`;
        if (Math.random() >= chance) {
          pushLog(`${name} fires and misses${odds}.`);
          if (m.world === "scifi" && m.windowShots && attacker && !ACTOR_TYPES[attacker.type].melee) {
            const face = enemyWindowRayRef.current?.(attacker.id, posRef.current, elevationRef.current, ACTOR_TYPES[attacker.type].attackRange);
            if (face) damageWindow(face);
          }
          continue;
        }
        const type = attacker ? ACTOR_TYPES[attacker.type] : undefined;
        const targets = m.world === "fantasy" && type
          ? reachable(crewRef.current, slotsOf(crewRef.current.map((c) => c.id)), !!type.melee || type.attackRange <= MELEE_RANGE)
          : standing;
        const victim = targets[Math.floor(Math.random() * targets.length)];
        // (the armour takes some off)
        const armor = armorOf(getInventory(), victim.id, shieldOf(victim.id, gameClock.now()));
        const damage = afterArmor(attack.damage, armor);
        const hp = Math.max(immortalRef.current ? Math.min(1, victim.hp) : 0, victim.hp - damage);
        crewRef.current = crewRef.current.map((c) => (c.id === victim.id ? { ...c, hp } : c));
        setCrew(crewRef.current);
        setHurtAt(performance.now());
        pushLog(
          `${name} hits ${victim.name} for ${damage}${armor > 0 ? ` (armour ${armor})` : ""}${odds}.` +
            (hp === 0 ? ` ${victim.name} goes down!` : ""),
          hp === 0 ? "danger" : "damage",
        );
        // (a hit may leave an effect: bleeding, poison, a stun...)
        const inflicts = attacker ? INFLICTS[attacker.type] : undefined;
        if (inflicts && hp > 0 && Math.random() < inflicts.chance) {
          addEffect(victim.id, inflicts.kind, gameClock.now(), inflicts.ms, inflicts.power);
          pushLog(t(`fantasyUi.effect.${inflicts.kind}.got` as Key, { name: victim.name }), "warn");
        }
        if (wipeIfDownRef.current()) break;
      }
    }, ACTOR_TICK_MS);
    return () => clearInterval(timer);
  }, [damageWindow, pushLog, updateActors]);

  // the effects hurt every second (poison, bleeding, burning); a downed crewmate has none
  useEffect(() => {
    const timer = setInterval(() => {
      // (nor while the clock stands: a pause, a saved game loading)
      if (wipedRef.current !== null || gameClock.rate() === 0) return;
      const hurt = tickEffects(gameClock.now());
      if (!hurt.length) return;
      let changed = false;
      for (const h of hurt) {
        const victim = crewRef.current.find((c) => c.id === h.id);
        if (!victim || victim.hp <= 0) { clearEffects(h.id); continue; }
        const hp = Math.max(immortalRef.current ? Math.min(1, victim.hp) : 0, victim.hp - h.damage);
        crewRef.current = crewRef.current.map((c) => (c.id === victim.id ? { ...c, hp } : c));
        changed = true;
        if (hp === 0) { pushLog(`${victim.name} goes down!`, "danger"); clearEffects(victim.id); }
      }
      if (changed) { setCrew(crewRef.current); setHurtAt(performance.now()); wipeIfDownRef.current(); }
    }, 1000);
    return () => clearInterval(timer);
  }, [pushLog]);

  // Combat (see combat.ts): a crewmate uses their weapon - a heal at once, a
  // shot by aiming in bullet time (the aiming overlay resolves it)
  const endAim = useCallback(() => {
    gameClock.setRate(1);
    aimRef.current = null;
    setAim(null);
  }, []);
  // a story @party change can renumber the crew under an aim: end it rather than aim at someone else
  const partyKey = crew.map((c) => c.id).join(",");
  const prevPartyKeyRef = useRef(partyKey);
  useEffect(() => {
    if (prevPartyKeyRef.current !== partyKey && aimRef.current) endAim();
    prevPartyKeyRef.current = partyKey;
  }, [partyKey, endAim]);
  // living enemies within a weapon's reach and in sight of the party
  const targetsInReach = useCallback((range: number) => {
    const here = posRef.current;
    const sight = visibleCells(mapRef.current, here.x, here.y, Math.ceil(range), (k) => openDoorsRef.current.has(k));
    return actorsRef.current.filter(
      (a) =>
        a.diedAt === null &&
        !a.friendly &&
        !ACTOR_TYPES[a.type]?.ambient &&
        !a.inVentUntil &&
        sight.has(cellKey(a.cell.x, a.cell.y)) &&
        Math.hypot(a.cell.x - here.x, a.cell.y - here.y) <= range,
    );
  }, []);
  // Void Fantasy's attack (Eye of the Beholder style, see frontAttack.ts): no aiming, the cell in front; the
  // viewport draws partyStrikesRef's trails
  const partyStrikesRef = useRef<PartyStrike[]>([]);
  const strikeFront = useCallback(
    (index: number, mateName: string, weapon: Weapon, cool: () => void, spell = false): number | null => {
      const map = mapRef.current;
      const level = elevationRef.current;
      const facing = dirRef.current;
      const melee = isMelee(weapon);
      const now = gameClock.now();
      const attack = frontAttack({
        actors: actorsRef.current, typeOf: (name) => ACTOR_TYPES[name], now, here: posRef.current, level, facing, member: slotsOf(crewRef.current.map((c) => c.id))[index] ?? index, weapon,
        stop: (from, to) =>
          missileStop(map, from, to, level + MISSILE_HEIGHT, (a, b) => {
            const door = doorCrossed(map, a, b);
            return !!door && !openDoorsRef.current.has(doorCellKey(door));
          }, (cell) => propBlocksAirborne(map, cell)),
      });
      if (attack.kind === "unreachable") {
        pushLog(t("combat.backRow", { who: mateName }), "warn");
        return null;
      }
      const to = strikeEnd(attack, facing, melee, level);
      if (to) partyStrikesRef.current.push({ at: now, melee, spell, to });
      const result = resolveFrontStrike({
        attack, actors: actorsRef.current, weapon, melee, mateName, now,
        nameOf: actorName,
        afterHit: (a, damage) => scared(a, damage, now, posRef.current),
        cover: attack.kind === "actor" ? (partyCoverRef.current.get(attack.actor) ?? 1) : 1,
        say: (key, values) => t(key, values),
      });
      if (result.hits) updateActors(result.actors);
      for (const line of result.logs) pushLog(line.text, line.tone);
      raiseAlert(ALERT_NOISE.shot + (result.killed ? ALERT_NOISE.kill : 0));
      cool();
      return attack.kind === "actor" && result.hits && !result.killed ? attack.actor : null;
    },
    [pushLog, updateActors, raiseAlert],
  );
  const burnActor = useCallback(
    (id: number, ticks: number) => {
      const target = actorsRef.current.find((a) => a.id === id);
      if (!target || target.diedAt !== null) return;
      pushLog(t("fantasyUi.burn.caught", { target: actorName(target) }));
      for (let i = 1; i <= ticks; i++) {
        afterLevelDelay(() => {
          const now = gameClock.now();
          updateActors(actorsRef.current.map((a) =>
            a.id === id && a.diedAt === null ? applyHit(a, "torso", { name: "Fire", kind: "shot", amount: [1, 1], cooldownMs: 0, range: 1, accuracy: 1, falloff: 0, sway: 0, aimZoom: 1 }, now).actor : a));
        }, i * 1000);
      }
    },
    [pushLog, updateActors, afterLevelDelay],
  );
  const fireWeapon = useCallback(
    (index: number, handShown: HandIndex) => {
      const mate = crewRef.current[index];
      // (a two-handed weapon is the right hand's, whichever box it was clicked in)
      const hand = mate ? effectiveHand(getInventory(), mate.id, handShown, itemRules) : handShown;
      const weapon = mate && handWeapon(mate.id, hand);
      if (!weapon || aimRef.current || busy()) return;
      if (mate.hp === 0) {
        pushLog(`${mate.name} is down.`, "danger");
        return;
      }
      if (gameClock.now() < readyAtOf(readyAtRef.current, mate.id, hand)) {
        pushLog(`${mate.name}'s ${weapon.name.toLowerCase()} isn't ready.`, "warn");
        return;
      }
      const cool = () => setReadyAt((prev) => withCooldown(prev, mate.id, hand, gameClock.now(), weapon.cooldownMs));
      if (weapon.kind === "heal") {
        const hurt = crewRef.current
          .filter((c) => c.hp > 0 && c.hp < c.maxHp)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (!hurt) {
          pushLog("Nobody needs patching up.", "warn");
          return;
        }
        const amount = Math.min(hurt.maxHp - hurt.hp, rollAmount(weapon.amount));
        crewRef.current = crewRef.current.map((c) => (c.id === hurt.id ? { ...c, hp: c.hp + amount } : c));
        setCrew(crewRef.current);
        pushLog(hurt.id === mate.id ? `${mate.name} takes a stim: +${amount} HP.` : `${mate.name} patches up ${hurt.name}: +${amount} HP.`, "heal");
        cool();
        return;
      }
      // Void Fantasy: no aiming - the attack goes at the cell in front (see frontAttack.ts)
      if (mapRef.current.world === "fantasy") {
        strikeFront(index, mate.name, weapon, cool);
        return;
      }
      if (!targetsInReach(weapon.range ?? 1).length) {
        pushLog(`${mate.name}: no target in reach.`, "warn");
        return;
      }
      gameClock.setRate(AIM_TIME_RATE);
      aimRef.current = { crew: index, hand };
      aimFiredRef.current = false;
      setAim({ crew: index, hand });
    },
    [pushLog, targetsInReach, strikeFront],
  );
  // A spell cast from the spell book (Void Fantasy, see spells.ts): its caster's mana and (unless it is energy
  // magic) a component go, it strikes the cell in front like a weapon or starts the light spell, then cools down.
  // False: not now (the log says why).
  const castSpell = useCallback(
    (id: string): boolean => {
      const spell = SPELLS[id];
      if (!spell || aimRef.current || busy()) return false;
      const index = crewRef.current.findIndex((c) => c.id === spell.caster);
      const mate = crewRef.current[index];
      const name = t(`fantasyUi.spell.${id}` as Key);
      const now = gameClock.now();
      if (mate && hasEffect(mate.id, "stun", now)) {
        pushLog(t("fantasyUi.effect.stun.blocked", { name: mate.name }), "warn");
        return false;
      }
      const problem = castProblem(spell, { caster: mate, components: componentsNow(), readyAt: spellReadyAt(id), now, ingredients: spell.ingredient ? countOf(getInventory(), spell.ingredient) : 0 });
      if (problem) {
        pushLog(t(`fantasyUi.castFail.${problem}` as Key, { who: mate?.name ?? "", spell: name, mana: spell.mana }), "warn");
        return false;
      }
      const finish = () => {
        crewRef.current = crewRef.current.map((c) => (c.id === mate.id ? { ...c, en: Math.max(0, c.en - spell.mana) } : c));
        setCrew(crewRef.current);
        const component = spellComponent(spell);
        if (component !== null) spendComponent(component);
        if (spell.ingredient) changeInventory((inv) => removeItem(inv, spell.ingredient!, 1).inv);
        coolSpell(id, gameClock.now(), spell.cooldownMs);
        pushLog(t("fantasyUi.cast", { who: mate.name, spell: name, mana: spell.mana }));
      };
      if (spell.action.kind === "strike") {
        const { burn } = spell.action;
        const struck = strikeFront(index, mate.name, spell.action.weapon, finish, true);
        if (burn && struck !== null && Math.random() < burn.chance) burnActor(struck, burn.ticks);
      } else if (spell.action.kind === "ward") {
        const hurt = crewRef.current.filter((c) => c.hp > 0).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? mate;
        addEffect(hurt.id, "shield", gameClock.now(), spell.action.ms, spell.action.defense);
        pushLog(t("fantasyUi.ward.cast", { target: hurt.name, n: spell.action.defense }), "heal");
        finish();
      } else if (spell.action.kind === "fear") {
        const { ms, range, resist } = spell.action;
        const attack = frontAttack({
          actors: actorsRef.current, typeOf: (type) => ACTOR_TYPES[type], now, here: posRef.current, level: elevationRef.current, facing: dirRef.current, member: index, weapon: { range },
          stop: (from, to) => missileStop(mapRef.current, from, to, elevationRef.current + MISSILE_HEIGHT, (a, b) => {
            const door = doorCrossed(mapRef.current, a, b);
            return !!door && !openDoorsRef.current.has(doorCellKey(door));
          }, (cell) => propBlocksAirborne(mapRef.current, cell)),
        });
        const target = attack.kind === "actor" ? actorsRef.current.find((a) => a.id === attack.actor) : undefined;
        if (!target) {
          pushLog(t("fantasyUi.castFail.target", { spell: name }), "warn");
          return false;
        }
        finish();
        const who = actorName(target);
        if (Math.random() < resist) pushLog(t("fantasyUi.fear.resisted", { target: who }), "warn");
        else {
          updateActors(actorsRef.current.map((a) => (a.id === target.id ? { ...a, fearedUntil: now + ms, fleeFrom: { ...posRef.current }, hostile: true, waitUntil: 0 } : a)));
          pushLog(t("fantasyUi.fear.fled", { target: who }));
        }
      } else {
        startLightSpell(spell.id, now, lightSourceDuration("spell"));
        finish();
      }
      return true;
    },
    [pushLog, strikeFront, burnActor, updateActors],
  );
  // Rest (Void Fantasy, the Rest button): the party sits down for a few seconds - the world runs on, nobody acts -
  // and the mana comes back. Not with an enemy in sight; not twice at once.
  const resting = useRef(false);
  const rest = useCallback((): boolean => {
    if (resting.current || aimRef.current || busy()) return false;
    if (targetsInReach(8).length) {
      pushLog(t("fantasyUi.restDanger"), "warn");
      return false;
    }
    if (crewRef.current.every((c) => c.hp <= 0 || c.en >= c.maxEn)) {
      pushLog(t("fantasyUi.restNothing"));
      return false;
    }
    resting.current = true;
    busyUntilRef.current = performance.now() + REST_MS;
    startRestView(performance.now());
    pushLog(t("fantasyUi.restStart"));
    afterLevelDelay(() => {
      resting.current = false;
      endRestView();
      crewRef.current = crewRef.current.map((c) => (c.hp > 0 ? { ...c, en: c.maxEn } : c));
      setCrew(crewRef.current);
      pushLog(t("fantasyUi.restDone"), "success");
    }, REST_MS);
    return true;
  }, [pushLog, targetsInReach, afterLevelDelay]);
  // what a hand or a quick slot holds, used: an item with a use (items.ts) is used up one at a time; anything else
  // says what it is
  const useHeld = useCallback(
    (mate: Crewmate, slot: { item: string; uid?: number }, loc: Loc): boolean => {
      const type = ITEM_TYPES[slot.item];
      if (!type?.use) {
        const info = itemInfo(slot.item, { t: (key, values) => t(key as Key, values), has: hasKey }, slot.uid, getMeta().weapons);
        pushLog(`${info.name}: ${info.lines.join(" ")}`);
        return true;
      }
      if (aimRef.current || busy()) return true;
      const outcome = applyUse(crewRef.current, mate.id, type.use, rollAmount);
      if (!outcome.ok) {
        pushLog(outcome.reason === "down" ? `${mate.name} is down.` : type.use.oxygen ? t("air.canisterFull", { name: mate.name }) : `Nobody needs the ${type.name.toLowerCase()} now.`, outcome.reason === "down" ? "danger" : "warn");
        return true;
      }
      changeInventory((inv) => takeSlot(inv, loc, itemRules, 1)?.inv ?? null);
      crewRef.current = outcome.crew;
      setCrew(outcome.crew);
      const target = outcome.crew.find((c) => c.id === outcome.target)!;
      const gains = [outcome.hp > 0 ? `+${outcome.hp} HP` : "", outcome.en > 0 ? `+${outcome.en} EN` : ""].filter(Boolean).join(", ");
      pushLog(outcome.o2 ? t("air.canisterUsed", { name: mate.name, n: outcome.o2 }) : `${mate.name} uses the ${type.name.toLowerCase()}${target.id === mate.id ? "" : ` on ${target.name}`}: ${gains}.`, "heal");
      return true;
    },
    [pushLog],
  );
  // A click on a crewmate's hand box: use what the hand holds. A weapon is
  // used as the weapon button was (the one in the right hand is the one in
  // use, so a left-hand weapon swaps in first); an item with a use (items.ts)
  // is used up one at a time; anything else says what it is.
  const activateHand = useCallback(
    (index: number, hand: HandIndex): boolean => {
      const mate = crewRef.current[index];
      if (!mate) return false;
      const view = handView(getInventory(), mate.id, itemRules);
      const slot = hand === LEFT ? (view.left ?? (view.leftBlocked ? view.right : null)) : view.right;
      if (!slot) return true;
      if (isWeaponItem(slot.item)) {
        // (each hand fires its own weapon, on its own cooldown: no swapping; a stunned one cannot)
        if (hasEffect(mate.id, "stun", gameClock.now())) {
          pushLog(t("fantasyUi.effect.stun.blocked", { name: mate.name }), "warn");
          return true;
        }
        fireWeapon(index, hand);
        return true;
      }
      return useHeld(mate, slot, handLoc(mate.id, hand));
    },
    [fireWeapon, useHeld],
  );
  // a click on a quick slot: the potion or food in it is used
  const activateQuick = useCallback(
    (index: number, quick: number): boolean => {
      const mate = crewRef.current[index];
      if (!mate) return false;
      const slot = handsOf(getInventory(), quickCrew(mate.id))[quick];
      return slot ? useHeld(mate, slot, handLoc(quickCrew(mate.id), quick as HandIndex)) : true;
    },
    [useHeld],
  );
  // (a burst cut short still cools the weapon down)
  const cancelAim = useCallback(() => {
    const current = aimRef.current;
    if (!current) return;
    if (aimFiredRef.current) {
      const mate = crewRef.current[current.crew];
      const cooldown = handWeapon(mate.id, current.hand)?.cooldownMs ?? 0;
      setReadyAt((prev) => withCooldown(prev, mate.id, current.hand, gameClock.now(), cooldown));
    }
    endAim();
  }, [endAim]);
  // the aiming overlay's shot: what it hit (or didn't); the burst's last
  // one ends the aiming
  const resolveShot = useCallback(
    (result: ShotResult, last = true) => {
      const current = aimRef.current;
      if (!current) return;
      const mate = crewRef.current[current.crew];
      const weapon = handWeapon(mate.id, current.hand);
      if (!weapon) return;
      const now = gameClock.now();
      if (result.kind === "actor") {
        const target = actorsRef.current.find((a) => a.id === result.actor);
        if (target && target.diedAt === null && !ACTOR_TYPES[target.type]?.ambient) {
          const hit = applyHit(target, result.part, weapon, now, !!result.crit);
          const type = ACTOR_TYPES[target.type];
          // (a living one takes fright - see scared)
          const hurt = hit.killed ? hit.actor : scared(hit.actor, hit.damage, now, posRef.current);
          if (!target.playingDead && hurt.playingDead) pushLog(`The ${type.name.toLowerCase().replace(/^an? /, "")} drops - dead?`);
          updateActors(actorsRef.current.map((a) => (a.id === target.id ? hurt : a)));
          pushLog(
            `${mate.name} hits the ${(result.crit ?? type.parts[result.part].label).toLowerCase()}` +
              `${result.crit ? " (critical!)" : ""} for ${hit.damage}` +
              (hit.killed ? " - it's destroyed!" : hit.effect ? ` - ${hit.effect}.` : "."),
            hit.effect ? "warn" : undefined,
          );
        }
      } else {
        pushLog(`${mate.name} misses${result.hit === "nothing" ? "." : ` and hits the ${result.hit}.`}`);
        if (result.window && !isMelee(weapon)) damageWindow(result.window);
      }
      aimFiredRef.current = true;
      creatureWatch.noise(posRef.current, NOISE_RADIUS.shot);
      raiseAlert(ALERT_NOISE.shot + (result.kind === "actor" && actorsRef.current.find((a) => a.id === result.actor)?.diedAt != null ? ALERT_NOISE.kill : 0));
      if (!last) return;
      setReadyAt((prev) => withCooldown(prev, mate.id, current.hand, now, weapon.cooldownMs));
      endAim();
    },
    [damageWindow, endAim, pushLog, updateActors],
  );
  // a new deck: no aiming carries over
  useEffect(() => {
    if (aimRef.current) endAim();
  }, [map, endAim]);

  const turnL = useCallback(() => {
    if (!busy()) setDir((d) => leftOf(d));
  }, []);
  const turnR = useCallback(() => {
    if (!busy()) setDir((d) => rightOf(d));
  }, []);

  // ---- The story (see story.ts): the run's flags, the triggers fired, the
  // terminal being read. (Its functions read refs: the latest map, flags
  // and crew, whenever they're called.)
  const [flags, setFlags] = useState<ReadonlySet<string>>(() => new Set(saved?.flags));
  const flagsRef = useRef(flags);
  const firedRef = useRef(new Set<string>(saved?.fired));
  const [terminal, setTerminal] = useState<{ id: string; title: string; text: string } | null>(null);
  const terminalRef = useRef(terminal);
  terminalRef.current = terminal;
  const hasFlag = useCallback(
    (flag: string) => (flag.startsWith("story.") ? getMeta().story.includes(flag) : flagsRef.current.has(flag)),
    [],
  );
  const raiseFlag = useCallback((flag: string, on: boolean) => {
    if (flag.startsWith("story.")) {
      setStoryFlag(flag, on);
      return;
    }
    if (flagsRef.current.has(flag) === on) return;
    const next = new Set(flagsRef.current);
    if (on) next.add(flag);
    else next.delete(flag);
    flagsRef.current = next;
    setFlags(next);
  }, []);
  // the crew's hacker, if they're standing
  const hacker = () => crewRef.current.find((c) => c.role === HACKER_ROLE && c.hp > 0);
  const lockedText = (lock: Lock) => lock.keyItem && !lock.code
    ? lock.message || t(lock.hack ? "operable.doorKeyPickHint" : "operable.doorKeyNeeded")
    : lockedMessage(lock, hacker()?.name);
  // A lock opened, if it can be: its key known (at once), else hacked (when
  // `hack` - the hacker's energy and some time); `done` once it's open.
  // False: it stays shut (and the party has been told why).
  // the hacker breaks a lock: energy now, the lock open after a while
  // (false: they can't)
  const hackLock = useCallback(
    (lock: ActiveLock, done: () => void): boolean => {
      const picking = !!lock.keyItem && !lock.code;
      const h = picking ? crewRef.current.find((c) => c.hp > 0) : hacker();
      if (!lock.hack || !h) {
        pushLog(lockedText(lock), "warn");
        return false;
      }
      const cost = HACK_ENERGY * lock.hack;
      if (h.en < cost) {
        pushLog(picking ? t("operable.doorPickEnergy", { name: h.name, cost }) : `${h.name} is too drained to hack it (needs ${cost} EN).`, "warn");
        return false;
      }
      crewRef.current = crewRef.current.map((c) => (c.id === h.id ? { ...c, en: c.en - cost } : c));
      setCrew(crewRef.current);
      const ms = HACK_MS * lock.hack;
      busyUntilRef.current = performance.now() + ms;
      pushLog(picking ? t("operable.doorPicking", { name: h.name, cost }) : `${h.name} jacks into the lock... (-${cost} EN)`);
      raiseAlert(ALERT_NOISE.hack);
      afterLevelDelay(() => {
        pushLog(picking ? t("operable.doorPicked", { name: h.name }) : `${h.name} cracks it: the lock clicks open.`, "success");
        done();
      }, ms);
      return true;
    },
    [afterLevelDelay, pushLog],
  );
  // A code lock's keypad on the screen: its code typed in opens the lock -
  // or the hacker breaks it (see enterCode, hackKeypad).
  const [keypad, setKeypad] = useState<{ title: string; hack?: number; hacker?: string } | null>(null);
  // (cell: the door the lock is on, whose sound is heard - see doorSoundEvents.ts)
  const keypadRef = useRef<{ lock: ActiveLock; done: () => void; cell?: Vec2 } | null>(null);
  const closeKeypad = useCallback(() => {
    keypadRef.current = null;
    setKeypad(null);
  }, []);
  const enterCode = useCallback(
    (code: string): boolean => {
      const open = keypadRef.current;
      if (!open) return false;
      if (code !== open.lock.pin) {
        pushLog(`Keypad: ${code || "----"} - ACCESS DENIED.`, "warn");
        raiseAlert(ALERT_NOISE.wrongCode);
        if (open.cell) emitDoorSound(open.cell, "locked");
        return false;
      }
      closeKeypad();
      pushLog("Keypad: ACCESS GRANTED. The lock clicks open.", "success");
      open.done();
      return true;
    },
    [pushLog, closeKeypad],
  );
  const hackKeypad = useCallback(() => {
    const open = keypadRef.current;
    if (!open) return;
    closeKeypad();
    hackLock(open.lock, open.done);
  }, [closeKeypad, hackLock]);
  // A lock tried: opened at once with its key, else its keypad or the hacker (see hackLock); `done` once it is open.
  const tryLock = useCallback(
    (lock: ActiveLock, hack: boolean, done: () => void, cell?: Vec2): boolean => {
      const held = !!cell && !!lock.keyItem && countOf(getInventory(), lock.keyItem) > 0;
      if (held || (lock.key && hasFlag(lock.key))) {
        // the item that opened it, by the name the map gives it (a flag key: the item that raises the flag)
        const item = held ? lock.keyItem! : keyItemOf(lock.key!, mapRef.current);
        const keyName = item && (mapRef.current.items?.find((i) => i.item === item && i.name)?.name ?? ITEM_TYPES[item]?.name);
        pushLog(keyName ? t("operable.doorKeyUsed", { key: keyName }) : "You have what it takes: the lock clicks open.", "success");
        done();
        return true;
      }
      // (a keypad: the code, or the hacker from there)
      if (lock.pin && !powerRef.current) {
        pushLog("The keypad is dark - no power.", "warn");
        if (!hack) return false;
        return hackLock(lock, done);
      }
      if (lock.pin) {
        keypadRef.current = { lock, done, cell };
        const h = lock.hack ? hacker() : undefined;
        setKeypad({ title: lock.label ?? "Keypad", hack: lock.hack, hacker: h?.name });
        return false;
      }
      if (!hack) {
        pushLog(lockedText(lock), "warn");
        return false;
      }
      return hackLock(lock, done);
    },
    [hasFlag, pushLog, hackLock],
  );
  // The same for a door's lock (`cell`): the door is heard from its cell while it stays shut, and when its lock gives -
  // at once, or later from the keypad or the hacker (see doorSoundEvents.ts)
  const openLock = useCallback(
    (lock: ActiveLock, hack: boolean, done: () => void, cell?: Vec2): boolean => {
      const opened = tryLock(lock, hack, () => {
        if (cell) emitDoorSound(cell, "unlock");
        done();
      }, cell);
      if (!opened && cell) emitDoorSound(cell, "locked");
      return opened;
    },
    [tryLock],
  );
  // A locked door walked into: open at once with its key (true: go on
  // through), else its keypad or a word on why not - opened later, if the
  // code is typed in or it's hacked from there
  const unlockDoor = useCallback(
    (lock: ActiveLock, cell: Vec2): boolean => {
      let now = true;
      const opened = openLock(lock, false, () => {
        raiseFlag(unlockedFlag(mapRef.current.id, cell), true);
        if (!now) { emitDoorSound(cell, "unlock"); storyRef.current.open(cell); }
      }, cell);
      now = false;
      return opened;
    },
    [openLock, raiseFlag],
  );
  // The ship's plan (see shipPlan.ts): which of its chance locks are on,
  // their codes and where they're read - for all its decks, from the seed.
  const plan = useMemo(
    () => (variation ? planShip(fullMapRef.current, variation.seed, variation.mood) : null),
    // (the same ship whichever deck it's planned from)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [variation],
  );
  const planRef = useRef(plan);
  planRef.current = plan;
  // the ship's power (see ShipPlan.powerOff): down on some ships until its
  // breaker is thrown
  const [powerOn, setPowerOn] = useState(saved?.powerOn ?? true);
  const powerRef = useRef(powerOn);
  powerRef.current = powerOn;
  useEffect(() => {
    if (starting.current) return;
    setPowerOn(!plan?.powerOff);
    powerRef.current = !plan?.powerOff;
    setLightsUp(false);
    if (plan?.powerOff) pushLog("The ship is dead dark - its power is down. Somewhere aboard there's a breaker.", "warn");
  }, [plan, pushLog]);
  const setPower = useCallback(
    (on: boolean) => {
      if (powerRef.current === on) return false;
      powerRef.current = on;
      setPowerOn(on);
      if (on) setLightsUp(true);
      pushLog(on ? "Power hums back through the ship: lights, doors, lifts." : "The power dies. Doors, lifts and keypads go dark.", on ? "success" : "warn");
      return true;
    },
    [pushLog],
  );
  // a door without power, pried open by hand: some time, some noise
  const forceDoor = useCallback(
    (cell: Vec2) => {
      const who = crewRef.current.find((c) => c.hp > 0);
      if (!who) return;
      busyUntilRef.current = performance.now() + FORCE_DOOR_MS;
      raiseAlert(ALERT_NOISE.force);
      pushLog(`${who.name} braces against the dead door and forces it open...`);
      afterLevelDelay(() => storyRef.current.open(cell), FORCE_DOOR_MS);
    },
    [afterLevelDelay, pushLog, raiseAlert],
  );
  // the lock still on a door, if any: as the ship's plan has it (off in
  // this ship, or on - with its code), until the party's opened it
  const doorLock = useCallback(
    (cell: Vec2): ActiveLock | null => {
      const m = mapRef.current;
      if (cellAt(m, cell.x, cell.y) !== "door") return null;
      const door = doorAt(m, cell.x, cell.y);
      if (!door.lock || hasFlag(unlockedFlag(m.id, cell))) return null;
      const planned = planRef.current?.locks.get(m.id)?.get(`${cell.x},${cell.y}`);
      if (planRef.current && !planned) return null;
      return { ...door.lock, pin: planned?.code, label: door.label?.replace(/\n/g, "") || undefined };
    },
    [hasFlag],
  );
  const mechanismWarning = useRef({ key: "", at: 0 });
  const canOpenDoorByHand = useCallback((cell: Vec2) => {
    const m = mapRef.current;
    if (!doorAt(m, cell.x, cell.y).mechanismOnly) return true;
    const key = `${m.id}:${doorCellKey(cell)}`;
    const now = performance.now();
    const previous = mechanismWarning.current;
    if (previous.key !== key || now - previous.at >= 750) {
      mechanismWarning.current = { key, at: now };
      pushLog(t("operable.doorMechanismOnly"), "warn");
    }
    return false;
  }, [pushLog]);
  const useDoorLock = useCallback((cell: Vec2, lock: ActiveLock) => {
    if (lock.keyItem && performance.now() < busyUntilRef.current) return;
    openLock(lock, true, () => {
      raiseFlag(unlockedFlag(mapRef.current.id, cell), true);
      if (powerRef.current) storyRef.current.open(cell);
      else pushLog("Unlocked - but without power it has to be forced (Use).", "warn");
    }, cell);
  }, [openLock, pushLog, raiseFlag]);
  // (set below, once the doors and terminals can be opened)
  const storyRef = useRef<{ open: (cell: Vec2) => void; show: (id: string, forced: boolean) => void }>({
    open: () => {},
    show: () => {},
  });
  const runActions = useCallback(
    (actions: string[] | undefined) => {
      for (const action of actions ?? []) {
        const step = parseAction(action);
        if (!step) {
          console.warn(`Story: "${action}" isn't an action (see story.ts)`);
          continue;
        }
        if (step.kind === "set" || step.kind === "clear") raiseFlag(step.value, step.kind === "set");
        else if (step.kind === "log") pushLog(step.value);
        else if (step.kind === "show") storyRef.current.show(step.value, true);
        else if (step.kind === "alert") raiseAlert(step.amount);
        else if (step.kind === "power") setPowerRef.current(step.on);
        else if (step.kind === "stance") setStanceRef.current(step.stance);
        else if (step.kind === "crack-glass" || step.kind === "break-glass" || step.kind === "seal-breach") changeAir(step.kind, step.cell, step.side);
        else if (step.kind === "turrets") setFixturesRef.current("turrets", step.mode);
        else if (step.kind === "cameras") setFixturesRef.current("cameras", step.on ? "hostile" : "off");
        else if (step.kind === "unlock" || step.kind === "open") {
          raiseFlag(unlockedFlag(mapRef.current.id, step.cell), true);
          if (step.kind === "open") storyRef.current.open(step.cell);
        }
      }
    },
    [raiseFlag, pushLog, changeAir],
  );
  // something happened: the deck's triggers waiting for it go off (not
  // while editing - no variation is played then)
  const fireEvent = useCallback(
    (event: StoryEvent) => {
      if (variationRef.current === null) return;
      const m = mapRef.current;
      (m.triggers ?? []).forEach((trigger, i) => {
        const key = `${m.id}|${i}`;
        if (!trigger.repeat && firedRef.current.has(key)) return;
        if (!triggerMatches(trigger, event) || !conditionsMet(trigger.if, hasFlag)) return;
        firedRef.current.add(key);
        runActions(trigger.do);
      });
    },
    [hasFlag, runActions],
  );

  const startOpening = useCallback(
    (cell: Vec2) => {
      const m = mapRef.current;
      pushLog(doorAt(m, cell.x, cell.y).kind === "lift" ? "The lift door slides open." : "The door slides open.");
      setOpeningDoor(cell);
      setOpenDoors((prev) => new Set(prev).add(doorCellKey(cell)));
      fireEvent({ on: "open", cell });
    },
    [pushLog, fireEvent],
  );

  // A terminal on the screen: its lock opened first (unless `forced` - a
  // trigger shows it); read the first time, its own actions and the
  // triggers waiting for it go off.
  const showTerminal = useCallback(
    (id: string, forced: boolean) => {
      const m = mapRef.current;
      const t = m.terminals?.[id];
      if (!t) {
        pushLog("The screen stays dark.", "warn");
        return;
      }
      const unlocked = `unlocked:${m.id}:terminal ${id}`;
      const show = () => {
        // (a code-holding one: the ship's codes it shows, in its text)
        const lines = planRef.current?.codes.get(`${m.id}|${id}`) ?? [];
        const listed = lines.join("\n");
        const text = t.text.includes("{codes}")
          ? t.text.replace("{codes}", listed || "(no entries)")
          : listed
            ? `${t.text}\n\n${listed}`
            : t.text;
        setTerminal({ id, title: t.title, text });
        storyEvent("terminal_used", id);
        const read = `read:${m.id}:${id}`;
        if (hasFlag(read)) return;
        raiseFlag(read, true);
        runActions(t.do);
        fireEvent({ on: "read", terminal: id });
      };
      if (!forced && t.lock && !hasFlag(unlocked)) {
        openLock(t.lock, true, () => {
          raiseFlag(unlocked, true);
          show();
        });
        return;
      }
      show();
    },
    [hasFlag, raiseFlag, runActions, fireEvent, openLock, pushLog],
  );
  const closeTerminal = useCallback(() => setTerminal(null), []);
  storyRef.current = {
    show: showTerminal,
    open: (cell) => {
      if (cellAt(mapRef.current, cell.x, cell.y) !== "door" || openDoorsRef.current.has(doorCellKey(cell))) return;
      startOpening(cell);
      afterLevelDelay(() => setOpeningDoor(null), DOOR_ANIM_MS);
    },
  };
  // the deck arrived on, then each cell stepped into; the named zone it entered
  const storyLocation = useRef<ReturnType<typeof storyLocationEvents>["location"] | undefined>(saved ? storyLocationEvents(undefined, map, pos).location : undefined);
  const lastExternalEntry = useRef<string | undefined>(saved ? `${map.id}:${pos.x},${pos.y}` : undefined);
  // (not while editing: the story waits for a variation to be played)
  useEffect(() => {
    if (variation === null) {
      if (storyLocation.current && storyLocation.current.map !== map.id) {
        storyLocation.current = undefined;
        resetStageSun();
      }
      return;
    }
    // The mode can correct its position in a layout effect after an editor edit.
    // Wait for that cell to render before dispatching its entry events.
    if (externalControls && pos !== posRef.current) return;
    // (a saved game goes on where the party stood: it has not just come there)
    if (starting.current && storyLocation.current) return;
    const entry = storyLocationEvents(storyLocation.current, map, pos);
    storyLocation.current = entry.location;
    if (entry.mapEntered) {
      resetStageSun();
      fireEvent({ on: "start" });
      if (mapArrived(entry.mapEntered, playActive())) storyEvent("map_entered", entry.mapEntered);
    }
    if (entry.areaEntered) storyEvent("area_entered", entry.areaEntered);
    if (entry.cellEntered) storyEvent("cell_entered", entry.cellEntered);
    if (entry.stepsTaken) storyEvent("steps_taken", String(entry.stepsTaken));
    const cellKey = `${map.id}:${pos.x},${pos.y}`;
    if (!externalControls || entry.mapEntered || cellKey !== lastExternalEntry.current) fireEvent({ on: "enter", cell: pos });
    lastExternalEntry.current = cellKey;
  }, [pos, map.id, map.acoustics, variation, fireEvent, externalControls]);
  // (a map opened by name: its arrival scene waited for Play)
  useEffect(() => {
    if (playing && takeHeldArrival(map.id)) storyEvent("map_entered", map.id);
  }, [playing, map.id]);
  // doors that just opened reach the story once (door_opened: the door's id, else its cell; and `map:x,y`), when they
  // have come to rest - not if they have shut again by then (a pressure plate stepped off)
  const prevOpenDoorsRef = useRef<ReadonlySet<string> | null>(null);
  const doorMapRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevOpenDoorsRef.current;
    const sameMap = doorMapRef.current === map.id;
    prevOpenDoorsRef.current = openDoors;
    doorMapRef.current = map.id;
    if (!sameMap || !prev || variation === null) return;
    for (const key of openDoors) {
      if (prev.has(key)) continue;
      const [x, y] = key.split(",").map(Number);
      const door = doorAt(mapRef.current, x, y);
      afterLevelDelay(() => {
        if (!openDoorsRef.current.has(key)) return;
        storyEvent("door_opened", `${map.id}:${key}`);
        storyEvent("door_opened", door.id ?? key);
      }, DOOR_SEEN_MS);
    }
  }, [openDoors, map.id, variation]);

  // Levers, buttons, pressure plates, trap cells and wall traps (see operables.ts): what they work goes through the
  // game's own doors, flags and crew
  const operables = useOperables({
    saved: () => starting.current && restoredOperables(starting.current, map),
    active: variation !== null,
    mapRef,
    mapId: map.id,
    levelRevision,
    pos,
    elevation,
    openDoorsRef,
    changeAir,
    // (a pressure plate is held down by what the party dropped on it)
    itemsOn: (cell) => itemsOnCell(liveDropSpecs, cell),
    itemsKey: platesKey(liveDropSpecs),
    openDoor: (cell, animated) =>
      animated ? storyRef.current.open(cell) : setOpenDoors((prev) => new Set(prev).add(doorCellKey(cell))),
    closeDoor: (cell) =>
      setOpenDoors((prev) => {
        const next = new Set(prev);
        next.delete(doorCellKey(cell));
        return next;
      }),
    isLocked: (cell) => doorLock(cell) !== null,
    unlock: (cell) => raiseFlag(unlockedFlag(mapRef.current.id, cell), true),
    // a trap's hit lands on a random crewmate still standing, like the fire's
    hurt: (damage, describe) => {
      const victim = pickVictim(crewRef.current, Math.random());
      if (!victim || wipedRef.current !== null) return;
      const hp = Math.max(immortalRef.current ? Math.min(1, victim.hp) : 0, victim.hp - afterArmor(damage, armorOf(getInventory(), victim.id, shieldOf(victim.id, gameClock.now()))));
      crewRef.current = crewRef.current.map((c) => (c.id === victim.id ? { ...c, hp } : c));
      setCrew(crewRef.current);
      setHurtAt(performance.now());
      pushLog(describe(victim.name) + (hp === 0 ? ` ${victim.name} goes down!` : ""), hp === 0 ? "danger" : "damage");
      wipeIfDownRef.current();
    },
    hasFlag,
    raiseFlag,
    pushLog,
    // the fire / poison / spawn targets (see operables.ts): dormant NPCs and items come in, a reward is paid
    spawnActors: (indices) => {
      const m = mapRef.current;
      const now = gameClock.now();
      const here = new Set(actorsRef.current.map((a) => a.id));
      const fresh = spawnFromSpecs(m, indices.filter((i) => !here.has(i)), now, alertLevelRef.current).map((a) =>
        killedRef.current.has(actorKey(m, a.id)) ? { ...a, hp: 0, diedAt: now - 1e6 } : a,
      );
      if (fresh.length) updateActorsRef.current([...actorsRef.current, ...fresh]);
      return fresh.filter((a) => a.diedAt === null).map((a) => ACTOR_TYPES[a.type].name);
    },
    // (a dormant item is hidden through the looted set, see below; it stays revealed for the run)
    revealItems: (indices) => {
      const keys = indices.flatMap((i) => {
        const it = mapRef.current.items?.[i];
        return it ? [itemKey(it)] : [];
      });
      for (const key of keys) revealedItemsRef.current.add(key);
      setLooted((prev) => new Set([...prev].filter((k) => !keys.includes(k))));
    },
    giveReward: (credits, items) => {
      if (credits > 0) setCredits(getMeta().credits + credits);
      addToHaul(items.filter((i) => Object.hasOwn(ITEM_TYPES, i.item) || isSharedPickupId(i.item)));
    },
  });
  // The locks on chests, levers and buttons (see propLocks.ts); the lever's own touch goes through the gate
  const locks = useLocks({ active: variation !== null, mapRef, fullMapRef, hasFlag, raiseFlag, pushLog });
  const lockGate = locks.gate;
  const touchOperable = operables.touch;
  const operateGated = useCallback(
    (from: "prop" | "decal", index: number) => (locks.gateOperable(from, index) ? touchOperable(from, index) : true),
    [locks.gateOperable, touchOperable],
  );

  // Takes the lift the party stands in to its other deck: shuts the door,
  // rides (the next map is swapped in mid-ride, behind the closed door),
  // turns to the door there and opens it.
  const startLift = useCallback(() => {
    const from = mapRef.current;
    const cabin = posRef.current;
    const lift = liftAt(from, cabin);
    if (!lift || busy() || openingDoor) return;
    if (!powerRef.current) {
      pushLog("The lift panel is dark - no power.", "warn");
      return;
    }
    const to = MAPS[lift.to];
    const arrival = to?.lifts?.find((l) => l.to === from.id) ?? to?.lifts?.[0];
    if (!to || !arrival) {
      pushLog("The lift panel stays dark.", "warn");
      return;
    }
    const up = to.deck < from.deck;
    busyUntilRef.current = performance.now() + LIFT_CLOSE_MS + LIFT_RIDE_MS + DOOR_ANIM_MS;
    setInLift(true);
    pushLog(`You call the lift ${up ? "up" : "down"} to ${to.name}.`);

    const door = liftDoorOf(from, cabin);
    if (door && openDoorsRef.current.has(doorCellKey(door.cell))) {
      setOpenDoors((prev) => {
        const next = new Set(prev);
        next.delete(doorCellKey(door.cell));
        return next;
      });
    }

    setTimeout(() => {
      setRide({ start: performance.now(), duration: LIFT_RIDE_MS, swapAt: LIFT_SWAP_AT, up });
    }, LIFT_CLOSE_MS);

    setTimeout(() => {
      // the old deck's lift door timers mean nothing on the new one
      closeTimers.current.forEach((t) => clearTimeout(t));
      closeTimers.current.clear();
      prevPosRef.current = arrival.cell;
      readyMapRef.current = null;
      loadMap(to);
      setPos(arrival.cell);
      setElevation(floorHeight(to, arrival.cell.x, arrival.cell.y));
      setOpenDoors(new Set());
    }, LIFT_CLOSE_MS + LIFT_SWAP_AT);

    // arrive when the ride is over and the deck has loaded (its loading
    // screen gone for a moment)
    // (the door stays shut until the party opens it)
    const arrive = () => {
      setRide(null);
      setInLift(false);
      busyUntilRef.current = 0;
      pushLog(`The lift arrives at ${to.name}.`);
      const arrivalDoor = liftDoorOf(to, arrival.cell);
      const facing = arrivalDoor && directionTo(arrival.cell, arrivalDoor.cell);
      if (facing) setDir(facing);
    };
    setTimeout(() => {
      if (readyMapRef.current === to.id) arrive();
      else pendingArrivalRef.current = { mapId: to.id, arrive: () => setTimeout(arrive, LIFT_SETTLE_MS) };
    }, LIFT_CLOSE_MS + LIFT_RIDE_MS);
  }, [openingDoor, pushLog, loadMap]);

  // Takes the party through a link (a gate, stairs) to another map: the screen
  // fades out - for stairs, while the view walks onto them and climbs or sinks
  // (see GameViewport) - the next map is swapped in behind it, the party arrives
  // where the link says (see resolveArrival) and it fades back in once the map
  // has loaded. Like a lift ride, it holds still the party until then.
  const startTransit = useCallback((link: Pick<MapLink, "kind" | "cell" | "to" | "direction" | "style">, given?: { cell: Vec2; facing: Direction }) => {
    const from = mapRef.current;
    if ((!given && !variationRef.current) || busy() || openingDoor) return;
    // (a link that can't be taken asks nothing more of the party until it steps off)
    const quiet = () => setQuietLink(`${from.id}:${link.cell.x},${link.cell.y}`);
    const to = MAPS[link.to.map];
    if (!to) {
      pushLog(t("link.missing", { map: link.to.map }), "warn");
      quiet();
      return;
    }
    if (to.id === from.id) {
      pushLog(t("link.self"), "warn");
      quiet();
      return;
    }
    const arrival = given ?? resolveArrival(from, link as MapLink, to);
    const stairs = link.kind === "stairs";
    const up = link.direction !== "down";
    const started: MapTransit = {
      kind: link.kind,
      start: performance.now(),
      duration: stairs ? STAIRS_MS : GATE_FADE_MS,
      fadeFrom: stairs ? STAIRS_FADE_FROM : 0,
      image: loadingImageFor(link, to),
      ...(stairs ? { up, spiral: link.style === "spiral" } : {}),
    };
    transitBusyRef.current = true;
    setTransit(started);
    storyEvent("level_exit", from.id);
    pushLog(t(stairs ? (up ? "link.goUp" : "link.goDown") : "link.go", { name: to.name }));

    const arrive = () => {
      transitBusyRef.current = false;
      setTransit(null);
      pushLog(t("link.arrive", { name: to.name }));
    };
    setTimeout(() => {
      closeTimers.current.forEach((timer) => clearTimeout(timer));
      closeTimers.current.clear();
      prevPosRef.current = arrival.cell;
      readyMapRef.current = null;
      pendingArrivalRef.current = { mapId: to.id, arrive: () => setTimeout(arrive, TRANSIT_SETTLE_MS) };
      loadMap(to);
      setPos(arrival.cell);
      setDir(arrival.facing);
      setElevation(floorHeight(to, arrival.cell.x, arrival.cell.y));
      setOpenDoors(new Set());
      // (arriving on a gate doesn't ask to leave again)
      setQuietLink(`${to.id}:${arrival.cell.x},${arrival.cell.y}`);
    }, started.duration);
  }, [openingDoor, pushLog, loadMap]);

  // the story's `@map`: a gate's fade to that map's start, from wherever the party
  // is. A travel already under way (or a lift, or a door) is waited out.
  const startTransitRef = useRef(startTransit);
  startTransitRef.current = startTransit;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const storyTravel = useCallback((id: string) => {
    const world = mapRef.current.world;
    const go = () => {
      const to = MAPS[id];
      if (!to || to.world !== world) { pushLog(t("link.missing", { map: id }), "warn"); return; }
      if (mapRef.current.world !== world || to.id === mapRef.current.id) return;
      if (busyRef.current()) { setTimeout(go, 300); return; }
      startTransitRef.current({ kind: "gate", cell: mapRef.current.start.cell, to: { map: to.id } }, to.start);
    };
    go();
  }, [pushLog]);

  // steps one cell in `moveDir` while keeping the current facing
  const step = useCallback((moveDir: Direction) => {
    if (openingDoor || busy()) return;

    const next = stepForward(pos, moveDir);
    const target = cellAt(map, next.x, next.y);

    if (noclipRef.current) {
      if (next.x < 0 || next.y < 0 || next.x >= map.width || next.y >= map.height) return;
      setPos(next);
      if (target !== "wall") setElevation(floorHeight(map, next.x, next.y));
      return;
    }

    // pressing against a lift's button wall pushes the button
    if (target === "wall" && moveDir === dir && liftAt(map, pos)?.button === moveDir) {
      startLift();
      return;
    }

    const way = passage(map, pos, elevation, next, moveDir);
    if (way.kind === "blocked") {
      pushLog(BLOCKED_MESSAGES[way.reason], "warn");
      return;
    }
    // (one on the floor under a bridge isn't in the way on its deck)
    const blocker = actorAt(
      actorsRef.current.filter((a) => !ACTOR_TYPES[a.type].passive),
      next,
      gameClock.now(),
      way.y,
    );
    if (blocker) {
      pushLog(`${ACTOR_TYPES[blocker.type].name} blocks the way.`, "warn");
      return;
    }
    if (way.kind === "drop") pushLog(way.height > 0.5 ? "You jump down." : "You hop down.");
    if (way.kind === "climb") {
      // up only facing the ladder; down either way (backing down it faces
      // the ladder, like climbing down a real one)
      if (way.up && moveDir !== dir) {
        pushLog("Face the ladder to climb it.", "warn");
        return;
      }
      pushLog(way.up ? "You climb up the ladder." : "You climb down the ladder.");
      busyUntilRef.current = performance.now() + CLIMB_MS_PER_HEIGHT * way.height + CLIMB_WALK_MS;
    }

    // a shut door on the way (in the next cell, or this one's far side)
    const door = doorCrossed(map, pos, next);
    if (door && !openDoors.has(doorCellKey(door))) {
      if (!canOpenDoorByHand(door)) return;
      // locked: open only with its key (hacking takes Use)
      const lock = doorLock(door);
      if (lock && !unlockDoor(lock, door)) return;
      if (!powerRef.current) {
        pushLog("No power to the door. Use to force it open.", "warn");
        return;
      }
      startOpening(door);
      afterLevelDelay(() => {
        setPos(next);
        setElevation(way.y);
        setOpeningDoor(null);
      }, DOOR_ANIM_MS);
      return;
    }

    setPos(next);
    setElevation(way.y);
  }, [pos, dir, elevation, map, pushLog, openingDoor, openDoors, startOpening, startLift, canOpenDoorByHand, doorLock, unlockDoor, afterLevelDelay]);

  const moveForward = useCallback(() => step(dir), [step, dir]);
  const moveBackward = useCallback(() => step(behindOf(dir)), [step, dir]);
  // sideways, without turning
  const strafeLeft = useCallback(() => step(leftOf(dir)), [step, dir]);
  const strafeRight = useCallback(() => step(rightOf(dir)), [step, dir]);

  // The run's haul: how many of each item the party has taken (see
  // items.ts) - it is carried in the backpack (see inventoryStore.ts), this is
  // its tally; the containers emptied and the loose items picked up (by
  // variation, deck and index in the deck's full map - a variation leaves
  // some out); and the spills the view shows
  const inventory = useInventory();
  const haul = useMemo(() => haulOf(inventory), [inventory]);
  const [scopedSpills, setSpills] = useState<(LootSpill & { scope: string })[]>([]);
  const spills = useMemo(() => scopedSpills.filter(spill => spill.scope === dropScope), [scopedSpills, dropScope]);
  const spillIdRef = useRef(0);
  const lootKey = useCallback(
    (kind: "prop" | "item", spec: { uid?: string }) => `${dropScope}|${kind === "item" ? "item " : ""}${spec.uid ?? "-"}`,
    [dropScope],
  );
  // what marks a loose item taken: its place in the deck's full map - or, for one the party dropped, its drop
  const itemKey = useCallback(
    (it: MapItem) => (it.dropped !== undefined ? dropLootKey(dropScope, it.dropped) : lootKey("item", it)),
    [dropScope, lootKey],
  );
  // Dormant items (MapItem.dormant: "appears when triggered") are kept out of the world by counting them as looted until an
  // operable `item` target reveals them (the keys of the revealed ones are kept for the run). The map editor shows them all.
  const revealedItemsRef = useRef(new Set<string>(saved?.revealed));
  useLayoutEffect(() => {
    if (variation === null) return;
    const hide = (map.items ?? []).flatMap((it) => (it.dormant ? [itemKey(it)] : [])).filter((k) => !revealedItemsRef.current.has(k));
    if (hide.length) setLooted((prev) => (hide.every((k) => prev.has(k)) ? prev : new Set([...prev, ...hide])));
  }, [map, variation, itemKey, looted]);
  // (into the backpack; what doesn't fit is carried loose, and said so)
  const addToHaul = useCallback((stacks: ItemStack[]) => {
    if (!stacks.length) return;
    const overflowed = addToInventory(stacks);
    for (const s of stacks) storyEvent("item_picked", s.item);
    if (overflowed.length) pushLog(t("inventory.packFull", { items: stacksText(overflowed) }), "warn");
  }, [pushLog]);
  const { attachmentPresenceRef, pickUpAttachment, clearAttachments, saveAttachments } = useAttachments({
    saved: saved?.attachments,
    active: variation !== null, scope: dropScope, loadRevision, levelRevision, mapRef, fullMapRef, posRef, elevationRef,
    readFlags: () => new Set([...flagsRef.current, ...getMeta().story]),
    busy, pushLog,
    onPickup: (item, count) => {
      addToHaul([{ item, count }]);
      fireEvent({ on: "pickup", item });
    },
  });
  // a container's contents: put in by hand, or rolled from its table
  // (behind a lock that's on in this ship: the vault's on top)
  const behindLock = useMemo(() => lockedAway(map, plan), [map, plan]);
  const lootOf = useCallback(
    (spec: PropSpec) => {
      const key = lootKey("prop", spec);
      if (looted.has(key)) return { key, items: [] as ItemStack[], vault: false };
      const table = PROP_TYPES[spec.prop]?.container;
      const vault = !spec.loot && !!table && behindLock.has(`${spec.cell.x},${spec.cell.y}`);
      const own = spec.loot ?? (table ? rollLoot(table, key) : []);
      if (!vault) return { key, items: own, vault };
      const items = new Map(own.map((s) => [s.item, s.count]));
      for (const s of rollLoot("vault", `${key}|vault`)) items.set(s.item, (items.get(s.item) ?? 0) + s.count);
      return { key, items: [...items].map(([item, count]) => ({ item, count })), vault };
    },
    [lootKey, looted, behindLock],
  );
  // the indices (in the played map) of the containers emptied and the loose
  // items taken, for the view
  const lootedProps = useMemo(
    () => new Set((map.props ?? []).flatMap((p, i) => (looted.has(lootKey("prop", p)) ? [i] : []))),
    [map, looted, lootKey],
  );
  const takenItems = useMemo(
    () => new Set((map.items ?? []).flatMap((it, i) => (looted.has(itemKey(it)) ? [i] : []))),
    [map, looted, itemKey],
  );
  // within reach: in the party's cell (and with `ahead`, the one it faces),
  // on the surface it stands on
  const inReach = useCallback(
    (cell: Vec2, ahead: boolean) => {
      const front = { x: pos.x + DIR_VECTOR[dir].x, y: pos.y + DIR_VECTOR[dir].y };
      return (
        ((cell.x === pos.x && cell.y === pos.y) || (ahead && cell.x === front.x && cell.y === front.y)) &&
        Math.abs(floorHeight(map, cell.x, cell.y) - elevation) <= 0.25 + 1e-6
      );
    },
    [map, pos, dir, elevation],
  );
  // A will-o'-the-wisp caught (by a click or Use, within reach): with an empty bottle in the backpack it
  // becomes a bottled wisp, else it leaves a wisp spark in the pouch (see wisp.ts). It stays caught for
  // the run and returns on a level restart or a new run.
  const catchWispActor = useCallback(
    (id: number, click: boolean) => {
      const actor = actorsRef.current.find((a) => a.id === id && ACTOR_TYPES[a.type]?.wisp && a.diedAt === null);
      if (!actor) return false;
      const m = mapRef.current;
      const reach = click
        ? inPickupReach(posRef.current, elevationRef.current, actor.cell, floorHeight(m, actor.cell.x, actor.cell.y))
        : inReach(actor.cell, true);
      if (!reach) {
        pushLog(t("wisp.tooFar"), "warn");
        return false;
      }
      if (busy()) return false;
      const caught = catchWispRule(getInventory());
      if (!caught.ok) {
        pushLog(t("wisp.pouchFull"), "warn");
        return false;
      }
      if (!changeInventory(() => caught.inv)) return false;
      caughtWispsRef.current.add(actorKey(m, actor.id));
      updateActors(actorsRef.current.filter((a) => a.id !== actor.id));
      pushLog(t(caught.got === "bottle" ? "wisp.caughtBottle" : "wisp.caughtSpark"), "success");
      return true;
    },
    [actorKey, inReach, pushLog, updateActors],
  );
  // An albino salamander caught (by a click or Use, within reach): it drops its tail into the backpack
  // and is gone (see salamander.ts). It stays caught for the run and returns on a level restart or a new run.
  const catchSalamanderActor = useCallback(
    (id: number, click: boolean) => {
      const actor = actorsRef.current.find((a) => a.id === id && ACTOR_TYPES[a.type]?.salamander && a.diedAt === null);
      if (!actor) return false;
      const m = mapRef.current;
      const reach = click
        ? inPickupReach(posRef.current, elevationRef.current, actor.cell, floorHeight(m, actor.cell.x, actor.cell.y))
        : inReach(actor.cell, true);
      if (!reach) {
        pushLog(t("salamander.tooFar"), "warn");
        return false;
      }
      if (busy()) return false;
      const caught = catchSalamanderRule(getInventory());
      if (!caught.ok) {
        pushLog(t("salamander.packFull"), "warn");
        return false;
      }
      if (!changeInventory(() => caught.inv)) return false;
      caughtSalamandersRef.current.add(actorKey(m, actor.id));
      updateActors(actorsRef.current.filter((a) => a.id !== actor.id));
      pushLog(t("salamander.caught"), "success");
      return true;
    },
    [actorKey, inReach, pushLog, updateActors],
  );
  // takes the loose items within reach (not yet taken): the haul gets them,
  // the view draws them in; false if there were none. `auto`: by stepping (not Use): what the party dropped
  // where it stands stays until it has left the cell once (see dropItem.ts)
  const pickUpItems = useCallback(
    (ahead: boolean, auto = false) => {
      const found = (map.items ?? []).filter(
        (it) => (!isSharedPickupId(it.item) || Object.hasOwn(ITEM_TYPES, it.item)) &&
          inReach(it.cell, ahead) && !looted.has(itemKey(it)) &&
          !(auto && it.dropped !== undefined && autoExempt(dropsRef.current.find((d) => d.id === it.dropped), posRef.current)),
      );
      if (!found.length) return false;
      const stacks = found.map((it) => ({ item: it.item, count: it.count ?? 1, ...(it.fuel !== undefined ? { fuel: it.fuel } : {}) }));
      // (a story item says what it is)
      const named = found.filter((it) => it.name);
      const plain = stacks.filter((_, i) => !found[i].name);
      if (plain.length) pushLog(`You pick up ${stacksText(plain)}.`, "success");
      for (const it of named) pushLog(`You pick up the ${it.name}.`, "success");
      addToHaul(stacks);
      setLooted((prev) => new Set([...prev, ...found.map((it) => itemKey(it))]));
      for (const it of found) {
        if (it.sets) raiseFlag(it.sets, true);
        fireEvent({ on: "pickup", item: it.item });
      }
      return true;
    },
    [map, inReach, looted, itemKey, pushLog, addToHaul, raiseFlag, fireEvent],
  );
  // stepping into a cell picks up what lies there - in "auto" pickup mode (see pickupMode.ts); in
  // "click" mode what lies there stays until it is clicked or Used
  const pickUpRef = useRef(pickUpItems);
  pickUpRef.current = pickUpItems;
  useEffect(() => {
    // (not while the map is being edited - no variation is played then:
    // the editor walks over what lies about)
    if (externalControls || variationRef.current === null) return;
    if (!stepCollects(resolvePickupMode(mapRef.current, storedPickupMode()))) return;
    pickUpRef.current(false, true);
  }, [pos, elevation, map.id, externalControls]);
  // the party has left the cell it dropped something in: stepping back takes it (auto mode)
  useEffect(() => {
    setDrops((prev) => armDrops(prev, dropScope, pos) as DroppedItem[]);
  }, [pos, dropScope]);
  // A click on a loose item in the view (the "pickup:<index>" touch, the index in the played map's
  // items): taken if it is within a short reach; else it says so.
  const pickUpClicked = useCallback(
    (index: number, modeReach?: boolean) => {
      const it = map.items?.[index];
      if (!it || variationRef.current === null || (isSharedPickupId(it.item) && !Object.hasOwn(ITEM_TYPES, it.item))) return false;
      const outcome = clickPickup({
        taken: looted.has(itemKey(it)),
        busy: busy(),
        reach: modeReach ?? inPickupReach(pos, elevation, it.cell, floorHeight(map, it.cell.x, it.cell.y)),
      });
      if (outcome === "far") pushLog(t("pickup.tooFar"), "warn");
      if (outcome !== "take") return false;
      const stacks = [{ item: it.item, count: it.count ?? 1, ...(it.fuel !== undefined ? { fuel: it.fuel } : {}) }];
      pushLog(it.name ? `You pick up the ${it.name}.` : `You pick up ${stacksText(stacks)}.`, "success");
      addToHaul(stacks);
      setLooted((prev) => new Set([...prev, itemKey(it)]));
      if (it.sets) raiseFlag(it.sets, true);
      fireEvent({ on: "pickup", item: it.item });
      return true;
    },
    [map, pos, elevation, looted, itemKey, pushLog, addToHaul, raiseFlag, fireEvent],
  );
  // A loose item dragged from the view and let go over a hand box (taken in that hand), a crewmate's
  // card (a consumable is used on them, else it goes into the backpack), or the inventory (button,
  // window, a cell) - see worldDrop.ts. As far as a click can reach; a full backpack leaves it lying.
  const dropWorldItem = useCallback(
    (index: number, target: DropTarget) => {
      const it = map.items?.[index];
      if (!it || variationRef.current === null || (isSharedPickupId(it.item) && !Object.hasOwn(ITEM_TYPES, it.item))) return;
      const use = ITEM_TYPES[it.item]?.use;
      const plan = planWorldDrop({
        target,
        taken: looted.has(itemKey(it)),
        busy: busy(),
        reach: inPickupReach(pos, elevation, it.cell, floorHeight(map, it.cell.x, it.cell.y)),
        usable: !!use,
      });
      if (plan === "cancel") return;
      if (plan === "far") {
        pushLog(t("pickup.tooFar"), "warn");
        return;
      }
      const stack = { item: it.item, qty: it.count ?? 1, ...(it.fuel !== undefined ? { fuel: it.fuel } : {}) };
      const result = applyWorldDrop({ plan, target, inv: getInventory(), crew: crewRef.current, stack, use, rules: itemRules, roll: rollAmount });
      if (!result.ok) {
        pushLog(t("pickup.dropFull"), "warn");
        return;
      }
      changeInventory(() => result.inv);
      const what = it.name ? `the ${it.name}` : stacksText([{ item: it.item, count: stack.qty }]);
      const who = crewRef.current.find((c) => c.id === (target.kind === "pack" ? "" : target.crew))?.name ?? "";
      if (result.how === "hand") pushLog(t("pickup.dropHand", { who, item: what }), "success");
      else if (result.how === "used" && result.crew) {
        crewRef.current = result.crew;
        setCrew(result.crew);
        const helped = result.crew.find((c) => c.id === result.target);
        const gains = [(result.hp ?? 0) > 0 ? `+${result.hp} HP` : "", (result.en ?? 0) > 0 ? `+${result.en} EN` : ""].filter(Boolean).join(", ");
        pushLog(t("pickup.dropUse", { who: helped?.name ?? who, item: (ITEM_TYPES[it.item]?.name ?? it.item).toLowerCase(), gains }), "heal");
      } else if (result.notUsed) {
        pushLog(t(result.notUsed === "down" ? "pickup.dropDown" : "pickup.dropNoNeed", { who, item: what }), "warn");
      } else {
        pushLog(it.name ? `You pick up the ${it.name}.` : `You pick up ${stacksText([{ item: it.item, count: stack.qty }])}.`, "success");
      }
      storyEvent("item_picked", it.item);
      setLooted((prev) => new Set([...prev, itemKey(it)]));
      if (it.sets) raiseFlag(it.sets, true);
      fireEvent({ on: "pickup", item: it.item });
    },
    [map, pos, elevation, looted, itemKey, pushLog, raiseFlag, fireEvent],
  );
  // a potion or food dragged from the backpack or a hand onto a crewmate (their card, portrait or sheet): used on them
  const useSlotOnCrew = useCallback((from: string, crewId: string): string | null => {
    const loc = parseLoc(from);
    const slot = loc ? slotAt(getInventory(), loc) : null;
    const type = slot ? ITEM_TYPES[slot.item] : undefined;
    const mate = crewRef.current.find((c) => c.id === crewId);
    if (!loc || !slot || !type?.use || !mate) return "nouse";
    if (aimRef.current || busy()) return "busy";
    const outcome = applyUse(crewRef.current, mate.id, { ...type.use, target: "self" }, rollAmount);
    if (!outcome.ok) {
      pushLog(outcome.reason === "down" ? `${mate.name} is down.` : type.use.oxygen ? t("air.canisterFull", { name: mate.name }) : `${mate.name} doesn't need the ${type.name.toLowerCase()} now.`, outcome.reason === "down" ? "danger" : "warn");
      return null;
    }
    changeInventory((inv) => takeSlot(inv, loc, itemRules, 1)?.inv ?? null);
    crewRef.current = outcome.crew;
    setCrew(outcome.crew);
    const gains = [outcome.hp > 0 ? `+${outcome.hp} HP` : "", outcome.en > 0 ? `+${outcome.en} EN` : ""].filter(Boolean).join(", ");
    pushLog(outcome.o2 ? t("air.canisterUsed", { name: mate.name, n: outcome.o2 }) : `${mate.name} uses the ${type.name.toLowerCase()}: ${gains}.`, "heal");
    return null;
  }, [pushLog]);
  const useSlotOnCrewRef = useRef(useSlotOnCrew);
  useSlotOnCrewRef.current = useSlotOnCrew;
  useEffect(() => {
    setSlotUseHandler((from, crewId) => useSlotOnCrewRef.current(from, crewId));
    return () => setSlotUseHandler(null);
  }, []);
  const dropWorldItemRef = useRef(dropWorldItem);
  dropWorldItemRef.current = dropWorldItem;
  useEffect(() => {
    setWorldDropHandler((index, target) => dropWorldItemRef.current(index, target));
    return () => setWorldDropHandler(null);
  }, []);
  // the drops of decks left behind that were picked up again are forgotten (the one still lying stays with its deck)
  useEffect(() => {
    setDrops((prev) => {
      const keep = prev.filter((d) => d.scope === dropScope || !looted.has(dropLootKey(d.scope, d.id)));
      return keep.length === prev.length ? prev : keep;
    });
    // (on a change of deck or variation only)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dropScope]);

  // Drops what is in a backpack cell or a hand box ("pack:3", "hand:reese:1") on the floor - all of it, or `qty` of it:
  // it lands in the cell the party faces if it could walk onto it, else in its own, as a loose item of this deck (see
  // dropItem.ts). Not while editing (the editor's map is the map file's), nor while the party can't act (a ride, a
  // terminal...; the dialogue and shop windows are refused by App). Returns why not (the inventory panel says it), or null.
  const dropInventoryItem = useCallback(
    (from: string, qty?: number): string | null => {
      if (variationRef.current === null) {
        pushLog(t("drop.editor"), "warn");
        return "editor";
      }
      if (
        inLift || transit !== null || openingDoor || wipedRef.current !== null || transitBusyRef.current || performance.now() < busyUntilRef.current ||
        readyMapRef.current !== mapRef.current.id || aimRef.current !== null || terminalRef.current !== null || keypadRef.current !== null
      ) {
        pushLog(t("drop.busy"), "warn");
        return "busy";
      }
      const planned = planInventoryDrop(getInventory(), from, qty, itemRules, { isWeapon: isWeaponItem, known: (item) => Object.hasOwn(ITEM_TYPES, item) });
      if (!planned.ok) {
        if (planned.reason === "empty") return "empty";
        const slot = parseLoc(from) ? slotAt(getInventory(), parseLoc(from)!) : null;
        pushLog(t("drop.keep", { item: slot ? itemName(slot.item) : "" }), "warn");
        return "keep";
      }
      const m = mapRef.current;
      const facing = DIR_VECTOR[dir];
      const landing = landingCell(pos, facing, elevation, {
        cellType: (c) => cellAt(m, c.x, c.y),
        floor: (c) => floorHeight(m, c.x, c.y),
        walkable: (a, b) => passage(m, a, elevation, b, dir).kind === "walk",
        doorShut: (a, b) => {
          const door = doorCrossed(m, a, b);
          return !!door && !openDoorsRef.current.has(doorCellKey(door));
        },
      });
      // what already lies in that cell (not taken): the new pile goes in a spot of its own
      const lying = (m.items ?? []).filter((it) => it.cell.x === landing.cell.x && it.cell.y === landing.cell.y && !looted.has(itemKey(it)));
      if (lying.filter((it) => it.dropped !== undefined).length >= DROP_PER_CELL) {
        pushLog(t("drop.crowded"), "warn");
        return "crowded";
      }
      const spot = pickSpot(
        spotCandidates(landing.ahead, facing),
        lying.map((it) => itemSpot(it.offset, (m.items ?? []).indexOf(it))),
      );
      changeInventory(() => planned.inv);
      const drop = makeDrop({ id: ++dropIdRef.current, scope: dropScope, item: planned.item, count: planned.count, fuel: planned.fuel, cell: landing.cell, spot, party: pos });
      setDrops((prev) => [...prev, drop]);
      pushLog(t("drop.done", { item: stacksText([{ item: planned.item, count: planned.count }]) }));
      // (no item_picked: it is not a pick-up - but a quest that counted it is not ready any more)
      storyInventoryChanged();
      return null;
    },
    [inLift, transit, openingDoor, dir, pos, elevation, looted, itemKey, dropScope, pushLog],
  );

  // Use: whatever is in front of the party - a lift's button, or the
  // containers within reach: everything in them spills out and goes into
  // the haul (and loose items there)
  const use = useCallback(() => {
    if (liftAt(map, pos)?.button === dir) {
      startLift();
      return;
    }
    // a terminal on the wall faced
    const screen = (map.decals ?? []).find(
      (d) => (d.action?.startsWith("terminal:") || d.action === "power") && d.cell.x === pos.x && d.cell.y === pos.y && d.surface === dir,
    );
    if (screen?.action === "power") {
      throwBreaker();
      return;
    }
    if (screen) {
      showTerminal(screen.action!.slice("terminal:".length), false);
      return;
    }
    // a locked door ahead
    const ahead = doorCrossed(map, pos, stepForward(pos, dir));
    if (ahead && !openDoors.has(doorCellKey(ahead))) {
      if (!canOpenDoorByHand(ahead)) return;
      const lock = doorLock(ahead);
      if (lock) {
        useDoorLock(ahead, lock);
        return;
      }
    }
    if (map.world === "scifi" && ahead && openDoors.has(doorCellKey(ahead)) &&
        (ahead.x !== pos.x || ahead.y !== pos.y) && doorAt(map, ahead.x, ahead.y).kind === "standard") {
      setOpenDoors(previous => {
        const next = new Set(previous);
        next.delete(doorCellKey(ahead));
        return next;
      });
      pushLog(t("air.doorClosed"));
      return;
    }
    // a dead door ahead: forced open
    if (ahead && !powerRef.current && !openDoors.has(doorCellKey(ahead))) {
      forceDoor(ahead);
      return;
    }
    const reachable = (map.props ?? []).filter((p) => PROP_TYPES[p.prop]?.container && inReach(p.cell, true));
    // (a locked one: told why, or unlocked with the key - see propLocks.ts)
    const containers = reachable.filter((p) => lockGate(p));
    const picked = pickUpItems(true);
    // wrecks within reach, not searched yet: their parts
    const wrecks = actorsRef.current.filter(
      (a) => a.diedAt !== null && ACTOR_TYPES[a.type].loot && inReach(a.cell, true) && !looted.has(`${actorKey(map, a.id)} wreck`),
    );
    if (wrecks.length) {
      const parts = new Map<string, number>();
      const wreckSpills: LootSpill[] = [];
      for (const a of wrecks) {
        const items = rollLoot(ACTOR_TYPES[a.type].loot!, actorKey(map, a.id));
        for (const s of items) parts.set(s.item, (parts.get(s.item) ?? 0) + s.count);
        if (items.length) wreckSpills.push({ id: ++spillIdRef.current, from: { x: a.cell.x, y: a.y + 0.2, z: a.cell.y }, floorY: a.y, items });
      }
      const stacks = [...parts].map(([item, count]) => ({ item, count }));
      pushLog(stacks.length ? `You salvage ${stacksText(stacks)} from the wreck.` : "You search the wreck: nothing worth taking.", stacks.length ? "success" : "warn");
      addToHaul(stacks);
      setSpills((prev) => [...prev.slice(-8), ...wreckSpills.map(spill => ({ ...spill, scope: dropScope }))]);
      setLooted((prev) => new Set([...prev, ...wrecks.map((a) => `${actorKey(map, a.id)} wreck`)]));
      if (!containers.length) return;
    }
    // (only locked ones within reach: nothing else to use here)
    if (!containers.length && reachable.length) return;
    if (!containers.length) {
      // a way off the ship underfoot
      const exit = (map.exits ?? []).find((e) => inReach(e.cell, false));
      // (a staircase or a gate leads on to another map; any other exit ends the run)
      const stairs = (map.stairs ?? []).find((s) => inReach(s.cell, false));
      const link = (stairs && stairsLink(stairs)) ?? (exit && gateLink(exit));
      if (link) {
        startTransit(link);
        return;
      }
      if (stairs) {
        pushLog(t("link.stairsNowhere"), "warn");
        return;
      }
      if (exit) {
        setRunEnd({ exit: exit.name ?? "the airlock", at: gameClock.now() });
        return;
      }
      const wisp = actorsRef.current.find((a) => ACTOR_TYPES[a.type]?.wisp && a.diedAt === null && inReach(a.cell, true));
      if (wisp) {
        catchWispActor(wisp.id, false);
        return;
      }
      const salamander = actorsRef.current.find((a) => ACTOR_TYPES[a.type]?.salamander && a.diedAt === null && inReach(a.cell, true));
      if (salamander) {
        catchSalamanderActor(salamander.id, false);
        return;
      }
      if (!picked) pushLog("There's nothing to use here.", "warn");
      return;
    }
    const taken = new Map<string, number>();
    const keys: string[] = [];
    const newSpills: LootSpill[] = [];
    for (const spec of containers) {
      const { key, items } = lootOf(spec);
      keys.push(key);
      for (const s of items) taken.set(s.item, (taken.get(s.item) ?? 0) + s.count);
      if (items.length) {
        const at = propPlacement(spec);
        const floor = floorHeight(map, spec.cell.x, spec.cell.y) + (spec.elevation ?? 0);
        newSpills.push({
          id: ++spillIdRef.current,
          from: { x: at.x, y: floor + propHeight(map, spec), z: at.z },
          floorY: floorHeight(map, spec.cell.x, spec.cell.y),
          items,
        });
      }
    }
    const stacks = [...taken].map(([item, count]) => ({ item, count }));
    const what = containers.length > 1 ? "the containers" : `the ${PROP_TYPES[containers[0].prop].container === "crate" ? "crate" : "container"}`;
    if (!stacks.length) {
      const emptied = keys.every((k) => looted.has(k));
      pushLog(emptied ? `You've emptied ${what} already.` : `You search ${what}: nothing.`, "warn");
    } else {
      pushLog(`You take ${stacksText(stacks)} from ${what}.`, "success");
      addToHaul(stacks);
      setSpills((prev) => [...prev.slice(-8), ...newSpills.map(spill => ({ ...spill, scope: dropScope }))]);
    }
    setLooted((prev) => new Set([...prev, ...keys]));
  }, [map, pos, dir, dropScope, startLift, startTransit, pushLog, inReach, pickUpItems, lootOf, looted, addToHaul, actorKey, showTerminal, openDoors, canOpenDoorByHand, doorLock, useDoorLock, raiseFlag, lockGate, catchWispActor, catchSalamanderActor]);

  // The breaker: the ship's power back on (if it's down)
  const throwBreaker = () => {
    if (setPower(true)) raiseAlert(ALERT_NOISE.breaker);
    else pushLog("The breaker is already on.", "warn");
  };
  throwBreakerRef.current = throwBreaker;
  setPowerRef.current = setPower;
  // every robot aboard takes the crew the new way (those on this deck at
  // once; the others when their deck is reached)
  setStanceRef.current = (stance) => {
    stanceRef.current = stance;
    updateActorsRef.current(
      actorsRef.current.map((a) => {
        if (a.diedAt !== null || a.friendly || ACTOR_TYPES[a.type].passive || ACTOR_TYPES[a.type].neutral) return a;
        if (stance === "hostile") return { ...a, dormant: false, fooled: false };
        return { ...a, dormant: stance === "dormant", fooled: stance === "fooled", hostile: false, lastSeenCell: null, volleyLeft: 0 };
      }),
    );
    pushLog(
      stance === "fooled"
        ? "Security accepts the new IDs: the robots take you for crew."
        : stance === "dormant"
          ? "Security powers the robots down."
          : "Security flags the crew as intruders.",
      stance === "hostile" ? "danger" : "success",
    );
  };

  applyFixtureModeRef.current = applyFixtureMode;
  // the ship's turrets (or cameras) set from the security room: on the
  // crew's side, powered down, or back on guard
  setFixturesRef.current = (which, mode) => {
    fixturesRef.current = { ...fixturesRef.current, [which]: mode };
    updateActorsRef.current(actorsRef.current.map((a) => applyFixtureMode(a)));
    pushLog(
      which === "cameras"
        ? mode === "off"
          ? "The security cameras go dark."
          : "The security cameras come back on."
        : mode === "ally"
          ? "The turrets swing round: they're on your side now."
          : mode === "off"
            ? "The turrets power down."
            : "The turrets are back on guard.",
      mode === "hostile" ? "danger" : "success",
    );
  };

  // What the map shows of the deck's loot (a scan of sorts): where some
  // lies - in containers not yet searched, on the floor, in wrecks not yet
  // salvaged - and whether it's a little or a lot (a lot: behind a lock, or
  // worth LOOT_BIG credits); and the doors still locked.
  const lootMarks = useMemo(() => {
    const marks: { x: number; y: number; big: boolean }[] = [];
    for (const spec of map.props ?? []) {
      if (!PROP_TYPES[spec.prop]?.container) continue;
      const { items, vault } = lootOf(spec);
      if (items.length) marks.push({ ...spec.cell, big: vault || stacksValue(items) >= LOOT_BIG });
    }
    (map.items ?? []).forEach((it, i) => {
      // (what the party dropped itself is no loot to scan for)
      if (takenItems.has(i) || it.dropped !== undefined) return;
      marks.push({ ...it.cell, big: stacksValue([{ item: it.item, count: it.count ?? 1 }]) >= LOOT_BIG });
    });
    for (const a of actors) {
      const table = ACTOR_TYPES[a.type].loot;
      if (a.diedAt === null || !table || looted.has(`${actorKey(map, a.id)} wreck`)) continue;
      const items = rollLoot(table, actorKey(map, a.id));
      if (items.length) marks.push({ ...a.cell, big: stacksValue(items) >= LOOT_BIG });
    }
    return marks;
  }, [map, lootOf, takenItems, actors, looted, actorKey]);
  const lockedDoors = useMemo(
    () =>
      (map.doors ?? []).flatMap((d) => (doorLock(d.cell) ? [`${d.cell.x},${d.cell.y}`] : [])),
    // (a door unlocked raises a flag)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, doorLock, plan, flags],
  );

  // The run: it ends when the party leaves the ship through an exit (see
  // ExitSpec); what it hauled then goes to the stash, and the next run
  // starts clean - nothing taken, nobody destroyed, the crew patched up.
  const [runEnd, setRunEnd] = useState<{ exit: string; at: number } | null>(null);
  const [runStart, setRunStart] = useState(() => saved?.runStart ?? gameClock.now());
  // play time reaches the story as `time <minutes>` (the game clock pauses with the editor/pause windows)
  useEffect(() => {
    let last = 0;
    if (variation === null) return;
    const timer = window.setInterval(() => {
      const minutes = Math.floor(Math.max(0, gameClock.now() - runStart) / 60_000);
      if (minutes > last) { last = minutes; storyEvent("time", String(minutes)); }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [runStart, variation]);
  const [stash, setStash] = useState<Readonly<Record<string, number>>>({});
  // (`lost`: the haul doesn't come home - the crew didn't)
  const nextRun = useCallback((lost = false) => {
    if (!lost) {
      setStash((s) => {
        const next = { ...s };
        for (const [item, count] of Object.entries(haul)) next[item] = (next[item] ?? 0) + count;
        return next;
      });
    }
    setWipedAt(null);
    wipedRef.current = null;
    alertRef.current = 0;
    alertLevelRef.current = 0;
    stanceRef.current = null;
    fixturesRef.current = {};
    setLightsUp(false);
    alertShownRef.current = 0;
    setAlertShown(0);
    // (a clean backpack, the loadout in hand again)
    startRun();
    clearLightSpell();
    setLooted(new Set());
    clearAttachments();
    clearActorAttachments();
    revealedItemsRef.current = new Set();
    // (a new run: what was dropped is gone with the old one)
    setDrops([]);
    setSpills([]);
    killedRef.current = new Set();
    caughtWispsRef.current = new Set();
    caughtSalamandersRef.current = new Set();
    setKills(0);
    flagsRef.current = new Set();
    setFlags(flagsRef.current);
    firedRef.current = new Set();
    storyLocation.current = undefined;
    resetStageSun();
    setTerminal(null);
    timedStatsRef.current = [];
    setCrew(freshParty());
    setRunStart(gameClock.now());
    setRunEnd(null);
  }, [haul, clearAttachments, clearActorAttachments]);
  // An open world (see worlds.ts): the fallen party wakes again - the crew
  // whole, the alarm quiet, what it carries still with it.
  const respawn = useCallback(() => {
    setWipedAt(null);
    wipedRef.current = null;
    alertRef.current = 0;
    alertLevelRef.current = 0;
    stanceRef.current = null;
    alertShownRef.current = 0;
    setAlertShown(0);
    timedStatsRef.current = [];
    setCrew(freshParty());
  }, []);
  const restartLevel = useCallback(() => {
    if (inLift || transitBusyRef.current) return;
    const current = mapRef.current;
    const scope = levelScope(seedRef.current, current.id);

    levelGeneration.current++;
    busyUntilRef.current = 0;
    closeTimers.current.forEach(timer => clearTimeout(timer));
    closeTimers.current.clear();
    endAim();
    closeKeypad();
    closeTerminal();
    setOpeningDoor(null);
    openDoorsRef.current = new Set();
    setOpenDoors(openDoorsRef.current);
    flagsRef.current = clearLevelLocks(flagsRef.current, current.id);
    setFlags(flagsRef.current);

    killedRef.current = clearLevelKeys(killedRef.current, scope);
    caughtWispsRef.current = clearLevelKeys(caughtWispsRef.current, scope);
    caughtSalamandersRef.current = clearLevelKeys(caughtSalamandersRef.current, scope);
    setKills(killedRef.current.size);
    setLooted(previous => clearLevelKeys(previous, scope));
    clearAttachments(scope);
    clearActorAttachments(scope);
    revealedItemsRef.current = clearLevelKeys(revealedItemsRef.current, scope);
    setDrops(previous => previous.filter(drop => drop.scope !== scope));
    setSpills(previous => previous.filter(spill => spill.scope !== scope));

    wipedRef.current = null;
    setWipedAt(null);
    setHurtAt(0);
    crewRef.current = restoreCrew(crewRef.current);
    setCrew(crewRef.current);
    setReadyAt({});
    alertRef.current = 0;
    alertLevelRef.current = 0;
    alertShownRef.current = 0;
    setAlertShown(0);
    stanceRef.current = null;
    lastHuntRef.current = 0;
    nextArrivalRef.current.clear();
    restartActorLayout.current = editingRef.current;
    updateActors(defaultActors(current));

    const { cell, facing } = current.start;
    const height = floorHeight(current, cell.x, cell.y);
    prevPosRef.current = cell;
    posRef.current = cell;
    elevationRef.current = height;
    setPos(cell);
    setDir(facing);
    setElevation(height);
    setQuietLink(`${current.id}:${cell.x},${cell.y}`);
    setRunStart(gameClock.now());
    setRunEnd(null);
    setLevelRevision(revision => revision + 1);
  }, [inLift, endAim, closeKeypad, closeTerminal, defaultActors, updateActors, clearAttachments, clearActorAttachments]);
  // standing on a way out says so
  const exitHere = (map.exits ?? []).find((e) => e.cell.x === pos.x && e.cell.y === pos.y);
  const exitName = exitHere && !exitHere.to ? (exitHere.name ?? "An airlock") : null;
  useEffect(() => {
    if (exitName) pushLog(`${exitName}: Use (Space) to leave the ship.`);
  }, [exitName, pushLog]);

  // Standing on a gate asks whether to go through it (Enter / Space: go, Esc:
  // stay - the question is not asked again until the party has stepped off).
  // Not while editing, nor while the party can't act (a ride, a terminal...).
  const hereKey = `${map.id}:${pos.x},${pos.y}`;
  const onFloor = variation !== null && Math.abs(floorHeight(map, pos.x, pos.y) - elevation) <= 0.25 + 1e-6;
  const gateHere = onFloor && exitHere ? gateLink(exitHere) : null;
  // (stepping off the cell the question was put on, or arrived at, brings it back)
  useEffect(() => {
    if (quietLink !== null && quietLink !== hereKey) setQuietLink(null);
  }, [quietLink, hereKey]);
  const gateTarget = gateHere ? MAPS[gateHere.to.map] : undefined;
  useEffect(() => {
    // (said once on stepping onto a gate that leads nowhere)
    if (gateHere && !gateTarget && quietLink !== hereKey) pushLog(t("link.missing", { map: gateHere.to.map }), "warn");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hereKey, !!gateHere, !!gateTarget, pushLog]);
  const linkPrompt: LinkPrompt | null =
    gateHere && gateTarget && gateTarget.id !== map.id && quietLink !== hereKey && !transit && !inLift && wipedAt === null && !terminal && !keypad && !aim
      ? { link: gateHere, from: map.name, to: gateTarget.name }
      : null;
  const confirmLink = useCallback(() => {
    const here = linkPrompt?.link;
    if (here) startTransit(here);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkPrompt?.link, startTransit]);
  const declineLink = useCallback(() => setQuietLink(hereKey), [hereKey]);

  // Stairs ask nothing: stepping onto them takes them (the party arrived on
  // some, or one that can't be taken, stays quiet until it steps off)
  const stairsHere = onFloor ? (map.stairs ?? []).find((s) => s.cell.x === pos.x && s.cell.y === pos.y) : undefined;
  const stairsPath = stairsHere ? stairsLink(stairsHere) : null;
  useEffect(() => {
    if (!stairsHere || quietLink === hereKey) return;
    if (stairsPath) startTransit(stairsPath);
    else {
      pushLog(t("link.stairsNowhere"), "warn");
      setQuietLink(hereKey);
    }
    // (a step on the stairs, not a change of what the callbacks close over)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hereKey, !!stairsHere, quietLink, startTransit]);

  // a touched (clicked, tapped) interactive decal
  const touch = useCallback(
    (action: string) => {
      if (action === "lift" && liftAt(map, pos)) startLift();
      // (a container or a wreck tapped)
      if (action === "use") use();
      // (a loose item clicked)
      if (action.startsWith("pickup:")) pickUpClicked(Number(action.slice("pickup:".length)));
      if (action.startsWith("wisp:")) catchWispActor(Number(action.slice("wisp:".length)), true);
      if (action.startsWith("salamander:")) catchSalamanderActor(Number(action.slice("salamander:".length)), true);
      if (action.startsWith("terminal:")) showTerminal(action.slice("terminal:".length), false);
      if (action === "power") throwBreakerRef.current();
    },
    [map, pos, startLift, use, showTerminal, pickUpClicked, catchWispActor, catchSalamanderActor],
  );

  // off a bridge, down onto the floor below it (null: not on one)
  const jump = useMemo(() => {
    const fall = jumpDown(map, pos, elevation);
    if (fall === null) return null;
    return () => {
      if (openingDoor || busy()) return;
      pushLog("You jump down from the bridge.");
      setElevation(floorHeight(map, pos.x, pos.y));
    };
  }, [map, pos, elevation, openingDoor, pushLog]);

  // free movement: the continuous pose drives the grid state (nearest cell,
  // facing and the surface underfoot), which the minimap and door logic read
  const syncPose = useCallback((cell: Vec2, facing: Direction, height: number) => {
    if (externalControls && (posRef.current.x !== cell.x || posRef.current.y !== cell.y)) posRef.current = cell;
    setPos((p) => (p.x === cell.x && p.y === cell.y ? p : cell));
    setDir(facing);
    setElevation(height);
  }, [externalControls]);

  // free movement: bumping into a closed door opens it
  const openDoorAt = useCallback(
    (cell: Vec2, explicit = false) => {
      if (openingDoor || openDoors.has(doorCellKey(cell)) || !canOpenDoorByHand(cell)) return;
      const lock = doorLock(cell);
      if (explicit && lock?.keyItem) {
        useDoorLock(cell, lock);
        return;
      }
      if (lock && !unlockDoor(lock, cell)) return;
      if (!powerRef.current) {
        pushLog("No power to the door. Use to force it open.", "warn");
        return;
      }
      startOpening(cell);
      afterLevelDelay(() => setOpeningDoor(null), DOOR_ANIM_MS);
    },
    [openingDoor, openDoors, startOpening, canOpenDoorByHand, doorLock, useDoorLock, unlockDoor, afterLevelDelay],
  );

  // dev-only: jump anywhere from the console, e.g. __voidcrewTeleport(6, 3, "S")
  const touchRef = useRef(touch);
  touchRef.current = touch;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    Object.assign(window, {
      // an item into the backpack, e.g. __voidcrewGive("steel_helmet"); an effect on a crewmate, e.g. __voidcrewEffect("balzaali", "poison", 8000)
      __voidcrewGive: (item: string, qty = 1) => addToInventory([{ item, count: qty }]),
      __voidcrewEffect: (id: string, kind: EffectKind, ms = 8000, power = 1) => addEffect(id, kind, gameClock.now(), ms, power),
      // `height`: stand on a bridge instead of the floor
      __voidcrewTeleport: (x: number, y: number, facing: Direction, height?: number) => {
        setPos({ x, y });
        setDir(facing);
        setElevation(height ?? floorHeight(mapRef.current, x, y));
      },
      __voidcrewAir: () => ({ air: air.airAt(posRef.current), vents: air.vents(), vacuum: air.vacuumCells(), crew: crewRef.current }),
      __voidcrewGlass: (x: number, y: number, side: Direction, action: keyof typeof WINDOW_AIR_ACTION = "break") =>
        changeAir(WINDOW_AIR_ACTION[action], { x, y }, side),
      __voidcrewPos: () => ({ ...posRef.current, map: mapRef.current.id }),
      __voidcrewActors: () => actorsRef.current,
      __voidcrewTouch: (action: string) => touchRef.current(action),
      // stops (or restarts) the actors, e.g. for comparing screenshots
      __voidcrewFreeze: (on: boolean) => (frozenRef.current = on),
      // kills an actor at once (to see it fall)
      __voidcrewKill: (id: number) =>
        updateActors(actorsRef.current.map((a) => (a.id === id && !ACTOR_TYPES[a.type]?.ambient ? { ...a, hp: 0, diedAt: gameClock.now() } : a))),
      // hits an actor for some damage (to see it react)
      __voidcrewHit: (id: number, damage = 1) =>
        updateActors(
          actorsRef.current.map((a) => {
            if (a.id !== id || a.diedAt !== null || ACTOR_TYPES[a.type]?.ambient) return a;
            const hp = Math.max(0, a.hp - damage);
            return { ...a, hp, hitAt: gameClock.now(), provokedAt: gameClock.now(), diedAt: hp ? null : gameClock.now() };
          }),
        ),
      // the ship's alert up (or down) that much, e.g. 40 (to see its levels)
      __voidcrewAlert: (amount: number) => raiseAlert(amount),
      // the whole crew down at once (to see a lost run)
      __voidcrewDownAll: () => {
        crewRef.current = crewRef.current.map((c) => ({ ...c, hp: 0 }));
        setCrew(crewRef.current);
        wipeIfDownRef.current();
      },
      // plays an edited version of the deck (e.g. from the map store)
      __voidcrewReplaceMap: (next: GameMap) => replaceMap(next),
    });
  }, []);

  // a friendly actor stops to talk: it turns to the party (see faceParty)
  const faceActor = useCallback((id: number) => {
    if (!actorsRef.current.some((a) => a.id === id && a.diedAt === null)) return;
    updateActorsRef.current(actorsRef.current.map((a) => (a.id === id ? faceParty(a, posRef.current, gameClock.now()) : a)));
  }, []);

  // the fantasy screen's crew cards: a member dismissed (benched, as @party leave), or the same members in
  // another order (dragged to another place: the first two are the front row)
  const reorderParty = useCallback((ids: string[]) => {
    const now = partyIdsRef.current;
    if (ids.length !== now.length || !ids.every((id) => now.includes(id))) return false;
    applyParty(ids);
    return true;
  }, [applyParty]);

  // The run as a saved game keeps it (see save/saveFormat.ts), or null while something is under way
  const saveRun = (): RunSave | null => {
    if (variation === null || openingDoor || inLift || transit || runEnd || underWay()) return null;
    return {
      now: gameClock.now(), seed, map: map.id, pos, dir, elevation,
      crew: crewRef.current.map(crewSave), benched: Object.values(benchedRef.current).map(crewSave),
      timedStats: timedStatsRef.current, readyAt, ...saveTimers(Object.keys(benchedRef.current).concat(partyIdsRef.current)),
      looted: [...looted], revealed: [...revealedItemsRef.current], drops: [...drops], killed: [...killedRef.current],
      wisps: [...caughtWispsRef.current], salamanders: [...caughtSalamandersRef.current],
      flags: [...flagsRef.current], fired: [...firedRef.current], attachments: saveAttachments(), carried: saveActorAttachments(),
      openDoors: [...openDoors], operables: operables.save(),
      actorsKey: actorsKeyOf(map), uids: { actors: (map.actors ?? []).map(({ uid }) => uid), items: (playedMap.items ?? []).map(({ uid }) => uid) }, actors: actorsRef.current, arrivals: [...nextArrivalRef.current], nextSpawn: spawnIdRef.current,
      ...(map.world === "scifi" ? { air: air.save() } : {}),
      alert: alertRef.current, alertLevel: alertLevelRef.current, stance: stanceRef.current, fixtures: fixturesRef.current,
      powerOn, lightsUp, runStart,
    };
  };

  return {
    saveRun,
    map,
    air,
    vacuumCells,
    loadRevision,
    pickUpClicked,
    haul,
    faceActor,
    leaveMember,
    reorderParty,
    lootedProps,
    takenItems,
    attachmentPresenceRef,
    actorAttachmentPresenceRef,
    pickUpAttachment,
    lootMarks,
    lockedDoors,
    spills,
    kills,
    runEnd,
    runStart,
    stash,
    nextRun,
    pos,
    dir,
    actors,
    storyWalking,
    readyAt,
    aim,
    hurtAt,
    partyCoverRef,
    enemyWindowRayRef,
    partyStrikesRef,
    fireWeapon,
    activateHand,
    activateQuick,
    castSpell,
    rest,
    cancelAim,
    resolveShot,
    setImmortalCrew,
    setNoclip,
    setEditing,
    setWorldFrozen,
    replaceMap,
    enterMap,
    storyTravel,
    shiftParty,
    elevation,
    jumpDown: jump,
    use,
    // an item out of the backpack or a hand, onto the floor (see dropItem.ts)
    dropInventoryItem,
    // a lever or button touched (see operables.ts)
    operate: operateGated,
    touch,
    // (a lift ride, or a gate's change of map: nothing else can be done meanwhile)
    inLift: inLift || transit !== null,
    ride,
    transit,
    linkPrompt,
    confirmLink,
    declineLink,
    crew,
    log,
    moveForward,
    respawn,
    restartLevel,
    levelRevision,
    moveBackward,
    strafeLeft,
    strafeRight,
    turnL,
    turnR,
    pushLog,
    openingDoor,
    openDoors,
    sceneReady,
    syncPose,
    openDoorAt,
    flags,
    terminal,
    closeTerminal,
    wipedAt,
    keypad,
    enterCode,
    hackKeypad,
    closeKeypad,
    plan,
    alert: alertShown,
    powerOn,
  };
}
