import type { Key } from "../i18n";
import type { SearchTarget } from "./targets";

const m = (id: string, titleKey: Key, synonyms: readonly string[], keywords: readonly string[] = []): SearchTarget =>
  ({ id, kind: "mapRender", titleKey, synonyms, keywords });

export const MAP_RENDER_TARGETS: readonly SearchTarget[] = [
  m("setting.map.weather", "effects.weather", ["időjárás", "eső", "hó", "weather", "rain", "snow"]),
  m("setting.map.lightning", "effects.lightning", ["villám", "villámlás", "mennydörgés", "lightning", "thunder"]),
  m("setting.map.music", "sound.mapMusic", ["pályazene", "zene", "háttérzene", "music", "map music", "background music"]),

  m("setting.textures.wall", "debug.wallTexture", ["fal textúra", "wall texture"]),
  m("setting.textures.accent", "debug.accentTextureSomeWalls", ["kiemelő textúra", "accent texture"]),
  m("setting.textures.accentRatio", "debug.accentShareOfWalls", ["kiemelő arány", "accent share"]),
  m("setting.textures.floor", "debug.floorTexture", ["padló textúra", "floor texture"]),
  m("setting.textures.ceiling", "debug.ceilingTexture", ["mennyezet textúra", "ceiling texture"]),
  m("setting.textures.door", "debug.door", ["ajtó textúra", "door texture"]),
  m("setting.textures.doorFrame", "debug.doorFrame", ["ajtókeret", "door frame"]),
  m("setting.textures.liftDoor", "debug.liftDoor", ["lift ajtó", "lift door"]),
  m("setting.textures.window", "debug.window", ["ablak", "window texture"]),
  m("setting.textures.sky", "debug.skyImageOpenAirMaps", ["égkép", "sky image", "skybox"]),

  m("setting.walls.profile", "debug.wallType", ["fal típus", "wall type", "wall profile"]),
  m("setting.walls.reliefMode", "debug.reliefShapePropsFollowTheWallType", ["relief forma", "relief shape", "relief mode"]),
  m("setting.walls.reliefDepth", "debug.reliefDepthUnlessTheMapSetsIt", ["relief mélység", "relief depth"]),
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
  m("setting.light.fogColor", "debug.distanceFadesToFogColourSavedWith", ["köd szín", "fog color", "fog colour"]),
  m("setting.light.fogStart", "debug.fogStart", ["köd kezdete", "fog start"]),
  m("setting.light.fogEnd", "debug.fogEnd", ["köd vége", "fog end"]),

  m("setting.sky.beams", "debug.sunBeams", ["napnyaláb", "fénynyaláb", "sun shafts", "god rays"]),
  m("setting.sky.beamStrength", "debug.sunBeamStrength", ["napnyaláb erőssége", "sun shaft strength"]),
  m("setting.sky.glow", "debug.glowStrength", ["izzás", "bloom", "glow"]),
  m("setting.sky.glowThreshold", "debug.glowThreshold", ["izzás küszöbe", "bloom threshold"]),
  m("setting.sky.godRays", "debug.godRays", ["fénysugarak", "god rays"]),
  m("setting.sky.beamSwirl", "debug.sunBeamSwirl", ["gomolygás", "swirl"]),
  m("setting.sky.dustDensity", "debug.sunDustDensity", ["csillanó por", "dust density"]),
  m("setting.sky.dustSize", "debug.sunDustSize", ["porszem méret", "dust size"]),
  m("setting.sky.dustOpacity", "debug.sunDustOpacity", ["porszem áttetszőség", "dust opacity"]),

  m("setting.gameplay.headlamp", "debug.headlampOnLSavedWithTheMap", ["fejlámpa be", "headlamp on"]),
  m("setting.gameplay.headlampColor", "debug.headlampColour", ["fejlámpa szín", "headlamp color"]),
  m("setting.gameplay.bob", "debug.idleHeadBobSavedWithTheMap", ["fej mozgás", "idle head bob"]),

  m("setting.actions.save", "debug.saveToMap", ["mentés pályára", "save to map"]),
  m("setting.actions.clear", "debug.clear", ["törlés", "clear render"]),
];
