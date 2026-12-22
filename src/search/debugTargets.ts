import type { Key } from "../i18n";
import type { SearchTarget } from "./targets";

const d = (id: string, titleKey: Key, synonyms: readonly string[], keywords: readonly string[] = []): SearchTarget =>
  ({ id, kind: "debug", titleKey, synonyms, keywords });

export const DEBUG_TARGETS: readonly SearchTarget[] = [
  d("debug.language", "common.language", ["nyelv", "language", "lang"], ["magyar", "english", "hungarian"]),
  d("debug.releaseNotes", "app.releaseArchive", ["kiadási jegyzetek", "release notes", "changelog"]),
  d("debug.world", "debug.world", ["világ", "world", "sci-fi", "fantasy"]),
  d("debug.editMap", "debug.editMapTab", ["pálya szerkesztése", "edit map", "map editor"]),
  d("debug.downloadMap", "debug.downloadMapJson", ["pálya letöltése", "download map", "export json"]),

  { ...d("debug.lights.doorDetail", "debug.doorDetail", ["ajtó részletesség", "door detail"]), oldIds: ["debug.graphics.doorDetail"] },
  d("debug.lights.baked", "debug.bakedLightingOffEveryMapLightReal", ["sütött fény", "baked lighting", "baked light"]),
  d("debug.lights.quickDensity", "debug.quickBakeSamplesPerCell", ["gyors sütés", "quick bake", "samples"]),
  d("debug.lights.reflectionTestCubemap", "debug.reflectionTestCubemap", ["cubemap", "32x32 cubemap", "tesztgömb", "test sphere", "szoba tükröződése", "room reflection"]),
  d("debug.lights.roomMaterialReflections", "debug.roomMaterialReflections", ["szobatükröződés", "fém tükröződés", "ablak tükröződés", "wall reflection", "prop reflection", "metal reflections", "window reflection"]),
  d("debug.lights.showRoomReflectionCube", "debug.showRoomReflectionCube", ["felvételi kocka", "szoba kockája", "cubemap debug", "reflection debug", "room capture cube"]),
  d("debug.lights.shipLivery", "debug.shipLivery", ["hajó színe", "ship livery", "livery"]),
  d("debug.lights.accentMinSat", "debug.accentMinSaturation", ["kiemelő telítettség", "accent saturation", "accent"]),

  d("debug.post.enabled", "debug.postDarkOn", ["sötét hangulat", "post dark", "dark look"]),
  d("debug.post.copy", "debug.postCopy", ["beállítás másolása", "copy settings"]),
  d("debug.post.paste", "debug.postPaste", ["beállítás beillesztése", "paste settings"]),
  d("debug.post.darkness", "debug.postDarkness", ["sötétség", "darkness", "post"]),
  d("debug.post.warm", "debug.postWarm", ["meleg tónus", "warm tone"]),
  d("debug.post.cold", "debug.postCold", ["hideg tónus", "cold tone"]),
  d("debug.post.saturation", "debug.postSaturation", ["telítettség", "saturation"]),
  d("debug.post.palette", "debug.postPalette", ["paletta", "palette"]),
  d("debug.post.vignette", "debug.postVignette", ["vignetta", "vignette"]),
  d("debug.post.mask", "debug.postMask", ["maszk", "mask"]),
  d("debug.post.ruleOn", "debug.postRule", ["szabály be", "rule on"]),
  d("debug.post.ruleHue", "debug.postRuleSource", ["szabály szín", "rule hue"]),
  d("debug.post.ruleWidth", "debug.postRuleWidth", ["szabály szélesség", "rule width"]),
  d("debug.post.ruleMinSat", "debug.postRuleMinSat", ["szabály telítettség", "rule min saturation"]),
  d("debug.post.ruleMode", "debug.postRuleMode", ["szabály mód", "rule mode"]),
  d("debug.post.ruleTarget", "debug.postRuleTarget", ["szabály cél", "rule target"]),
  d("debug.post.ruleSaturation", "debug.postRuleSaturation", ["szabály telítettség", "rule saturation"]),
  d("debug.post.ruleValue", "debug.postRuleValue", ["szabály fényerő", "rule value"]),
  d("debug.post.othersMode", "debug.postOthersMode", ["többi mód", "others mode"]),
  d("debug.post.othersFade", "debug.postOthersFadeAmount", ["többi halványítás", "others fade"]),
  d("debug.post.reset", "debug.postReset", ["visszaállítás", "reset post", "reset look"]),

  d("debug.play.autoShared", "debug.autoLoadShared", ["megosztott tartalom", "auto load shared"]),
  d("debug.play.gridMovement", "debug.gridMovementOffFreeJoysticks", ["rácsos mozgás", "grid movement"]),
  d("debug.play.aimMiniGame", "debug.aimingMiniGameOffChanceRoll", ["célzás", "aiming minigame"]),
  d("debug.play.immortalCrew", "debug.immortalCrewHPStopsAt1", ["halhatatlan", "immortal crew"]),
  d("debug.play.noclip", "debug.noclipWalkThroughWalls", ["faljárás", "noclip", "walk through walls"]),
  d("debug.play.wallBacking", "debug.blackWallPillarBacking", ["fal hátlap", "wall backing"]),
  d("debug.play.backingInspect", "debug.inspectBackingTranslucentWallsColouredPanels", ["hátlap vizsgálat", "inspect backing"]),
  d("debug.play.showRefreshes", "debug.showRefreshes", ["frissülések", "újraépülés", "refresh", "rebuild", "scene refresh"]),
  d("debug.play.enemyScanner", "debug.scannerEnemyOutlinesCrewGear", ["szkenn", "scanner", "enemy outlines"]),
  d("debug.play.restartLevel", "debug.restartLevel", ["pálya újraindítása", "restart level", "reset map"]),
  d("debug.play.resetEditorActors", "debug.resetEditorActors", ["NPC kezdőhely", "reset editor NPCs"]),
  d("debug.play.enemiesInactive", "debug.enemiesInactive", ["ellenségek ki", "enemies off"]),
  d("debug.play.debugMortars", "fantasyUi.debugMortars", ["mozsár", "mortar", "műhely", "workshop"]),

  d("debug.sound.volume", "sound.effectsMultiplier", ["hangerő", "volume", "master volume", "effects volume", "effekthangerő"]),
  d("debug.sound.musicVolume", "sound.musicMultiplier", ["zene hangereje", "zenehangerő", "music volume"]),
  d("debug.sound.mute", "sound.mute", ["némítás", "mute"]),
  d("debug.sound.rear", "sound.rear", ["hátsó hangerő", "rear strength", "dulling behind"]),
  d("debug.sound.reverb", "acoustics.reverb", ["visszhang", "reverb", "echo"]),
  d("debug.sound.reverbOn", "acoustics.reverbOn", ["szoba visszhang", "room echo"]),

  d("debug.audio.hrtf", "debug.audioHrtf", ["hrtf", "3d hang", "binaural"]),

  d("debug.sw.enabled", "debug.swEnabled", ["service worker", "gyorsítótár", "shared cache"]),
  d("debug.sw.clear", "debug.swClear", ["gyorsítótár törlése", "clear cache"]),
  d("debug.sw.refresh", "debug.swRefresh", ["frissítés", "refresh cache"]),

  d("debug.story.jump", "debug.storyJump", ["fejezet ugrás", "jump chapter"]),
  d("debug.story.restart", "debug.storyRestart", ["történet újra", "restart story"]),

  d("debug.mood.reroll", "debug.reroll", ["újradobás", "reroll", "variation"]),
  d("debug.stats.fps", "debug.fpsCounter", ["fps", "fps számláló", "fps counter"]),
  d("debug.stats.copy", "debug.copyStats", ["statisztika másolása", "copy stats"]),
];
