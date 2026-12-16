import type { Key } from "../i18n";
import type { SearchTarget } from "./targets";

const hidden = (target: SearchTarget, fallbackId: string): SearchTarget => ({ ...target, fallbackId });

const m = (id: string, titleKey: Key, synonyms: readonly string[], keywords: readonly string[] = [], oldIds?: readonly string[]): SearchTarget =>
  ({ id, kind: "mapRender", titleKey, synonyms, keywords, oldIds });

export const MAP_RENDER_TARGETS: readonly SearchTarget[] = [
  m("setting.map.weather", "effects.weather", ["időjárás", "eső", "hó", "weather", "rain", "snow"]),
  m("setting.map.lightning", "effects.lightning", ["villám", "villámlás", "mennydörgés", "lightning", "thunder"]),
  m("setting.map.music", "sound.mapMusic", ["pályazene", "zene", "háttérzene", "music", "map music", "background music"]),
  hidden(m("setting.map.musicTrackVolume", "sound.musicTrackVolume", ["zeneszám hangereje", "track volume", "track gain"]), "setting.map.music"),

  m("setting.map.strike", "effects.lightningStrike", ["villám", "villámcsapás", "lightning strike", "thunder"], [], ["debug.lights.lightning"]),
  m("setting.map.timeOfDay", "inspector.timeOfDay", ["napszak", "csatolmányok napszaka", "time of day"], ["nappal", "alkony", "éjjel", "day", "dusk", "night"]),
  m("setting.map.pickup", "pickup.mode", ["tárgyfelvétel", "item pickup"]),
  m("setting.map.playMode", "inspector.playMode", ["játéknézet", "játék nézete", "pálya nézete", "play mode", "play view", "map view"]),
  m("setting.map.showTitle", "mapDialog.showTitle", ["cím mutatása", "pálya címe", "show title"]),
  m("setting.reflections.room", "editorBar.roomReflections", ["szobatükröződés", "room reflections", "cubemap"]),
  m("setting.reflections.captureHeight", "editorBar.roomCaptureHeight", ["tócsa", "szabad ég", "tükröződés magassága", "puddle", "reflection capture height", "open sky"]),
  m("setting.reflections.ssr", "editorBar.surfaceSsr", ["felületi ssr", "képernyőtéri tükröződés", "screen space reflections"]),
  m("setting.look.preset", "look.preset", ["színvilág", "színkorrekció", "color grade", "colour look"]),
  m("setting.look.strength", "look.strength", ["színvilág erőssége", "look strength"]),
  m("setting.look.advanced", "inspector.lookAdvanced", ["színvilág haladó", "hőmérséklet", "kontraszt", "expozíció", "temperature", "contrast", "exposure"]),
  m("setting.look.copy", "look.copy", ["színvilág másolása", "copy look"]),
  m("setting.look.paste", "look.paste", ["színvilág beillesztése", "paste look"]),
  m("setting.look.viewOff", "look.viewOff", ["színvilág ki", "look off"]),

  m("setting.textures.wall", "debug.wallTexture", ["fal textúra", "wall texture"]),
  m("setting.textures.accent", "debug.accentTextureSomeWalls", ["kiemelő textúra", "accent texture"]),
  m("setting.textures.accentRatio", "debug.accentShareOfWalls", ["kiemelő arány", "accent share"]),
  m("setting.textures.floor", "debug.floorTexture", ["padló textúra", "floor texture"]),
  m("setting.textures.ceiling", "debug.ceilingTexture", ["mennyezet textúra", "ceiling texture"]),
  m("setting.textures.door", "debug.door", ["ajtó textúra", "door texture"]),
  m("setting.textures.doorFrame", "debug.doorFrame", ["ajtókeret", "door frame"]),
  m("setting.textures.liftDoor", "debug.liftDoor", ["lift ajtó", "lift door"]),
  m("setting.textures.sky", "debug.skyImageOpenAirMaps", ["égkép", "sky image", "skybox"]),

  m("setting.walls.profile", "debug.wallType", ["fal típus", "wall type", "wall profile"]),
  m("setting.walls.reliefMode", "debug.reliefShapePropsFollowTheWallType", ["relief forma", "relief shape", "relief mode"]),
  m("setting.walls.reliefDepth", "editorBar.relief", ["relief mélység", "dombormű mélység", "relief depth"]),
  m("setting.walls.reliefSeam", "assetManager.reliefSeamWidth", ["varratsimítás", "varrat", "relief seam"]),
  m("setting.walls.reliefMinIsland", "debug.minFeatureSizePx1Off", ["relief sziget", "min feature size"]),
  m("setting.walls.aoIntensity", "debug.aOStrengthAmbient", ["ao erő", "ao strength", "ambient occlusion"]),
  m("setting.walls.aoDirect", "debug.aOOnDirectLight", ["ao közvetlen", "ao direct light"]),
  m("setting.walls.aoRadius", "debug.aORadiusPx", ["ao sugár", "ao radius"]),
  m("setting.walls.bevelFraction", "debug.bevelFraction", ["letörés arány", "bevel fraction"]),
  m("setting.walls.bevelAngle", "debug.bevelAngleDegFromFloor", ["letörés szög", "bevel angle"]),
  m("setting.walls.displacement", "debug.depthDisplacement", ["mélység eltolás", "depth displacement"]),
  m("setting.walls.height", "debug.wallHeight", ["fal magasság", "wall height"]),

  m("setting.floors.reliefDepth", "debug.floorReliefDepth", ["padló relief", "floor relief depth"]),
  m("setting.floors.normalStrength", "debug.floorNormalStrength", ["padló normal", "floor normal strength"]),

  m("setting.material.roughness", "debug.roughness", ["érdesség", "roughness"]),
  m("setting.material.metalness", "debug.metalness", ["fémes", "metalness"]),
  m("setting.material.normalStrength", "debug.normalMapStrength", ["normal erő", "normal map strength"]),

  m("setting.light.map", "debug.mapLights", ["pálya fények", "map lights"]),
  m("setting.light.headlamp", "debug.headlamp", ["fejlámpa", "headlamp"]),
  m("setting.light.ambient", "debug.ambientLight", ["környezeti fény", "ambient light"]),
  m("setting.light.gridDensity", "editorBar.bakedLight", ["előszámított fény", "fényminták", "baked light samples"]),
  m("setting.light.gridAmbient", "editorBar.ambient", ["ambient rács", "baked ambient"]),
  m("setting.light.bounce", "debug.lightBounce0UnlitRoomsStayDark", ["fény visszaverődés", "light bounce", "bounce"], [], ["debug.lights.bounce"]),
  m("setting.light.horizon", "debug.horizon", ["horizont", "égbolt", "horizon", "sky"]),
  m("setting.light.fogColor", "debug.distanceFadesToFogColourSavedWith", ["köd szín", "fog color", "fog colour"]),
  m("setting.light.fogStart", "debug.fogStart", ["köd kezdete", "fog start"]),
  m("setting.light.fogEnd", "debug.fogEnd", ["köd vége", "fog end"]),

  m("setting.sky.beams", "debug.sunBeams", ["napnyaláb", "fénynyaláb", "sun shafts", "god rays"]),
  hidden(m("setting.sky.beamStrength", "debug.sunBeamStrength", ["napnyaláb erőssége", "sun shaft strength"]), "setting.sky.beams"),
  hidden(m("setting.sky.glow", "debug.glowStrength", ["izzás erőssége", "bloom strength", "glow"]), "setting.light.bloom"),
  hidden(m("setting.sky.glowThreshold", "debug.glowThreshold", ["izzás küszöbe", "bloom threshold"]), "setting.light.bloom"),
  m("setting.sky.godRays", "debug.godRays", ["fénysugarak", "god rays"]),
  hidden(m("setting.sky.beamSwirl", "debug.sunBeamSwirl", ["gomolygás", "swirl"]), "setting.sky.beams"),
  hidden(m("setting.sky.dustDensity", "debug.sunDustDensity", ["csillanó por", "dust density"]), "setting.sky.beams"),
  hidden(m("setting.sky.dustSize", "debug.sunDustSize", ["porszem méret", "dust size"]), "setting.sky.beams"),
  hidden(m("setting.sky.dustOpacity", "debug.sunDustOpacity", ["porszem áttetszőség", "dust opacity"]), "setting.sky.beams"),

  m("setting.gameplay.headlamp", "debug.headlampOnLSavedWithTheMap", ["fejlámpa be", "headlamp on"]),
  m("setting.gameplay.lightNeedsSource", "debug.lightNeedsSource", ["fényforrás", "fáklya", "lámpás", "light source", "torch", "lantern"]),
  m("setting.gameplay.headlampColor", "debug.headlampColour", ["fejlámpa szín", "headlamp color"]),
  m("setting.gameplay.bob", "debug.idleHeadBobSavedWithTheMap", ["fej mozgás", "idle head bob"]),

  m("setting.light.bloom", "inspector.bloomOn", ["izzás", "bloom", "glow", "izzás kapcsoló"]),

  m("setting.reflections.probe", "debug.probeReflections", ["tükröződés", "csillogás", "környezeti tükröződés", "reflection", "probe reflection", "environment reflection"], [], ["debug.lights.probeReflections"]),
  hidden(m("setting.reflections.probeStrength", "debug.probeReflectionStrength", ["tükröződés erőssége", "csillogás erőssége", "reflection strength", "reflection intensity"], [], ["debug.lights.probeReflectionStrength"]), "setting.reflections.probe"),
  hidden(m("setting.reflections.probeDensity", "debug.probeReflectionDensity", ["tükröződés sűrűsége", "probe sűrűség", "reflection density", "reflection probe density"], [], ["debug.lights.probeReflectionDensity"]), "setting.reflections.probe"),

  m("setting.camera.fov", "debug.fov", ["pálya látószöge", "látószög", "fov", "field of view"]),
  m("setting.camera.fisheye", "debug.fisheye", ["pálya halszeme", "halszem", "fisheye", "lens distortion"]),
  m("setting.camera.eyeHeight", "debug.eyeHeight", ["szemmagasság", "eye height"], [], ["debug.camera.eyeHeight"]),
  m("setting.camera.pullback", "debug.cameraPullback", ["kamera hátra", "camera pullback"], [], ["debug.camera.pullback"]),

  m("setting.smoke.style", "debug.smokePuffs", ["füst stílus", "smoke puffs", "smoke style"], [], ["debug.smoke.style"]),
  m("setting.smoke.walls", "debug.smokeBumpsIntoWallsFloorsCeilings", ["füst fal", "smoke walls"], [], ["debug.smoke.walls"]),
  m("setting.smoke.props", "debug.smokeBumpsIntoProps", ["füst tárgy", "smoke props"], [], ["debug.smoke.props"]),
  m("setting.smoke.actors", "debug.robotsPushSmokeAside", ["füst szereplő", "füst npc", "smoke actors"], [], ["debug.smoke.actors"]),

  m("setting.audio.rear", "inspector.audioRear", ["pálya hátsó tompítás", "hátsó tompítás", "map rear muffling"]),
  m("setting.audio.reverb", "inspector.audioReverb", ["pálya visszhang", "terem visszhang", "map reverb"]),
  m("setting.audio.effectsVolume", "inspector.audioEffectsVolume", ["pálya hangerő", "effekthangerő", "map effects volume", "effects base level"]),
  m("setting.audio.musicVolume", "inspector.audioMusicVolume", ["pálya zenehangerő", "map music volume", "music base level"]),

  m("setting.actions.clear", "debug.clear", ["törlés", "clear render"]),
];
