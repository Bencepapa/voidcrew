// Static design mockup of the fantasy UI: all sizes are in 1920x1080 stage pixels.
const A = (n) => `assets/${n}.webp`;
const params = new URLSearchParams(location.search);
const state = {
  mode: params.get("mode") || "spells",
  arrows: params.get("arrows") === "on",
  place: "dungeon",
  floatArrows: true,
  ratio: params.get("ratio") || "auto",
  // compact: panels slide over a full-width view; dock: one panel is always open beside a narrower view
  layout: ["compact", "dock"].includes(params.get("layout")) ? params.get("layout") : "full",
  side: params.get("panel") === "left" ? "left" : "right", // docked panel
  left: ["left", "both"].includes(params.get("panel")),
  right: ["right", "both"].includes(params.get("panel")) || (params.get("layout") === "dock" && params.get("panel") !== "left"),
  target: null, // spell waiting for a character
  restore: null,
  cd: {},
  hit: {},
  mobile: params.get("mobile") === "on",
  level: 2,
  // workshop: variant "a" = three mortars, "b" = one mortar; mortar 0 = at an alchemist (shop), 1-3 = the carried bronze / silver / gold mortar
  variant: params.get("variant") === "b" ? "b" : "a",
  mortar: Math.max(0, Math.min(3, Number(params.get("mortar")) || 0)),
  frame: ["colour", "corner", "mixed"].includes(params.get("frame")) ? params.get("frame") : "off", // item frame: one frame, the type shown by colour and / or corner ornaments
  gold: 120,
  pick: null, // selected pouch slot in the workshop
  shopPick: null, // selected ware at the alchemist
  sortMode: 0,
  category: 0,
  journal: 0,
  entry: null,
  overlay: params.get("open") || null, // map | log | settings
  tab: 0,
  char: params.has("char") ? Number(params.get("char")) : null,
  sheet: null,
  dummy: {},
};

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];
const MARKS = ["s5-00", "s5-01", "s5-03", "s5-05", "s5-07", "s5-09"];
const RARITY = ["", "közönséges", "nem gyakori", "ritka"];
const POUCH = ["", "item-zsak1", "item-zsak2", "item-zsak3"];
// [icon, name, mana, component tier 0-3, text, state, extra ingredient]
const sp = (icon, name, mana, tier, text, cls = "", extra = null) => ({ icon, name, mana, tier, text, cls, extra });
// element, range, target, damage, duration, save and effect come from the "Táblázatok" sheet (Varázslatok)
const rules = (element, range, target, damage, duration, save, effect) => ({ element, info: [["Hatótáv", range], ["Célpont", target], ["Sebzés", damage], ["Hatás", effect], ["Időtartam", duration], ["Mentődobás", save]].filter((r) => r[1]) });
const MISSILE = { ...sp("s9-00", "Mágikus lövedék", 10, 0, "Tiszta energia, mindig talál."), ...rules("Energia", "távolsági", "1 ellenfél", "1–4 + szint", "azonnali", "nincs") };
const SHIELD = { ...sp("s9-05", "Páncélvarázs", 12, 1, "Egy társ köré védőburkot von.", "", [null, "1 arany"]), aimed: true, ...rules("Energia", "közeli", "1 szövetséges", "", "5 kör", "nincs", "+3 Védelem") };
const TOUCH = { ...sp("s9-02", "Tüzes érintés", 8, 1, "Az izzó tenyér felgyújthatja az ellenfelet.", "", ["item-szen", "Szén"]), ...rules("Tűz", "közeli", "1 ellenfél", "2–8", "azonnali", "felező", "80% Égés") };
const FEAR = { ...sp("s9-12", "Félelem varázs", 12, 1, "Az ellenfél megrémül."), ...rules("Illúzió", "távolsági", "1 ellenfél", "", "3 kör", "van") };
const ICE = sp("s9-03", "Jégszilánkok", 14, 1, "Lassítja az ellenfelet.");
const HEAL = { ...sp("s9-06", "Gyógyítás", 14, 1, "Egy társ életerejét tölti vissza."), aimed: true };
const BOLT = sp("s9-01", "Villámcsapás", 20, 2, "Egy ellenfelet sújt, és elkábítja.");
const FIRE = sp("s9-02", "Tűzgolyó", 24, 2, "Robbanás: a szomszédos ellenfelek is sérülnek.", "cooling", ["item-szen", "Szén"]);
const SPELLS = [
  [MISSILE, SHIELD, TOUCH, sp("s9-13", "Fény", 6, 1, "Fénygömb világítja be a folyosót.")],
  [ICE, HEAL, FEAR],
  [BOLT, FIRE, sp("s9-04", "Forgószél", 20, 2, "Hátralöki az ellenfeleket.")],
  [
    sp("s9-07", "Szellemidézés", 26, 2, "Egy kóbor szellem harcol melletted."),
    sp("s9-08", "Holtak támasztása", 30, 2, "Csontváz harcost emel a földből."),
    sp("s9-09", "Életszívás", 22, 2, "A sebzés egy részét visszakapod."),
    sp("s9-10", "Méregfelhő", 24, 2, "Mérgező köd egy mezőn."),
    sp("s9-14", "Illúzió", 18, 2, "Megtéveszti az őrt.", "missing", ["item-szemgolyo", "Szemgolyó"]),
    sp("s9-11", "Rituális kör", 40, 3, "Ritka rituálé.", "missing"),
  ],
  [],
  [],
];
// weapon rows of the same sheet (Fegyverek): weight, size, damage, damage type, hands, ability, minimum, effect
const WEAPONS = {
  "Rövidkard": [5, "Közepes", "1–6", "vágó", "Egykezes", "Erő", 8],
  "Rövid íj": [5, "Közepes", "1–5", "szúró", "Kétkezes", "Ügyesség", 10],
  "Tőr": [3, "Kicsi", "1–4", "vágó", "Egykezes", "Ügyesség", 6, "15% Vérzés"],
  "Alabárd": [11, "Nagy", "2–12", "vágó", "Kétkezes", "Erő", 15],
};
function weaponItem(icon, name) {
  const [weight, size, damage, type, hands, ability, min, effect] = WEAPONS[name];
  const stats = [["Sebzés", `${damage} ${type}`], ["Súly / méret", `${weight} · ${size.toLowerCase()}`], ["Követelmény", `${ability} ${min}`], ...(effect ? [["Hatás", effect]] : [])];
  return [icon, name, 1, 1, `Fegyver · ${hands.toLowerCase()}`, stats, ""];
}
// icon, name, category (1 weapon, 2 armour, 3 consumable, 4 quest), count, type line, stats, text
const ITEMS = [
  weaponItem("item-rovidkard", "Rövidkard"),
  weaponItem("item-rovidij", "Rövid íj"),
  ["item-csillagpajzs", "Csillagpajzs", 2, 1, "Pajzs · bal kéz", [["Védelem", "+3"], ["Érték", "55 arany"]], "A csillag fénye már megfakult."],
  ["item-gyogyital", "Gyógyital", 3, 4, "Fogyó", [["Gyógyít", "20 HP"], ["Érték", "12 arany"]], "Keserű, de hat."],
  ["item-manaital", "Mana ital", 3, 2, "Fogyó", [["Visszaad", "25 mana"], ["Érték", "18 arany"]], "Hideg és enyhén szikrázik."],
  weaponItem("item-tor", "Tőr"),
  ["item-tuzgolyotekercs", "Tűzgolyó tekercs", 3, 1, "Tekercs · mana nélkül", [["Sebzés", "14–22"]], "Egyszer olvasható fel."],
  ["item-arkgyumolcs", "Ark gyümölcs", 3, 7, "Összetevő", [["Egység", "2 db = 1"]], "Savanykás erdei bogyó."],
  ["item-rituliskoponya", "Rituális koponya", 4, 1, "Küldetéstárgy", [], "Nem dobható el."],
];
// [icon, name, collected, rarity, pieces that make 1 unit, most that can be collected]
const INGREDIENTS = [
  ["item-denevszarny", "Denevérszárny", 7, 1, 1, 10], ["item-goblinful", "Goblinfül", 10, 1, 1, 10], ["item-mocsarszirom", "Mocsárszirom", 18, 1, 3, 20], ["item-tozeggomba", "Tőzeggomba", 4, 1, 1, 20],
  ["item-arkgyumolcs", "Ark gyümölcs", 12, 1, 2, 20], ["item-mezharmat", "Mézharmat", 3, 2, 1, 20], ["item-szen", "Szén", 5, 1, 1, 20], ["item-szemgolyo", "Szemgolyó", 2, 2, 1, 20],
  ["item-galoca", "Galóca", 6, 2, 1, 20], ["item-taplogomba", "Taplógomba", 1, 3, 1, 20],
];
const byName = (name, count) => { const e = [...INGREDIENTS.find((i) => i[1] === name)]; e[2] = count; return e; };
// finished components by type (index = type 1-3) and the units of ingredient one portion takes
const COMPONENTS = [0, 12, 3, 0];
const NEED = [0, 3, 5, 10];
const MORTARS = ["", "Bronz mozsár", "Ezüst mozsár", "Arany mozsár"];
const unitsOf = (entry) => Math.floor(entry[2] / entry[4]);
// the pouch: 24 slots holding copies of the ingredients (the list above is the catalogue the alchemist sells from)
const pouch = Array.from({ length: 24 }, (_, i) => INGREDIENTS[i] ? [...INGREDIENTS[i]] : null);
const pouchCount = () => pouch.filter(Boolean).length;
const PRICE = 5; // gold per piece, buying and selling alike (for now)
const SORTS = [["ritkaság szerint", (a, b) => a[3] - b[3] || a[1].localeCompare(b[1], "hu")], ["név szerint", (a, b) => a[1].localeCompare(b[1], "hu")], ["darabszám szerint", (a, b) => b[2] - a[2] || a[1].localeCompare(b[1], "hu")]];
const CREW = [
  { name: "Balzaali", role: "Nekromanta · 4. szint", face: "portrait-balzaali", icon: "s7-02", hp: [92, 92], mana: [110, 150], hands: ["s9-00", "s7-02"], quick: ["s10-13", "s10-14"], status: [["🛡", "Pajzs: 24 mp"]], stats: [8, 11, 18, 3], gear: { Nyak: "s7-04", Test: "s7-06" }, bio: "Egykor nagy hatalmú mágus. A rituáléra ráment minden pénze, a varázslatait pedig újra kell tanulnia." },
  { name: "Bolondos", role: "Élőholt harcos · 3. szint", face: "portrait-bolondos", icon: "s7-00", hp: [84, 118], mana: [20, 60], hands: ["s7-00", "s7-06"], held: ["Rövidkard"], quick: ["s10-13"], status: [], stats: [16, 9, 4, 8], gear: { Fej: "s7-06", Test: "s7-06" }, bio: "Vidám csontváz, aki nem emlékszik, miért ilyen vidám." },
  { name: "Simon", role: "Élőholt őr · 3. szint", face: "portrait-simon", icon: "s7-01", hp: [40, 134], mana: [30, 30], hands: ["s7-01"], held: ["Alabárd"], quick: ["s10-13", "s10-08"], status: [["☠", "Mérgezés: −2 HP / 5 mp"], ["🔥", "Ég: 6 mp"]], stats: [17, 7, 6, 9], gear: { Test: "s7-06" }, bio: "Hallgatag alabárdos. A csuklya alól zöld fény pislog." },
  { name: "Ilona", role: "Íjász · 4. szint", face: "portrait-elara", icon: "s7-03", hp: [98, 98], mana: [40, 40], hands: ["s7-03", "s7-07"], held: ["Rövid íj", "Tőr"], quick: [], status: [], stats: [11, 18, 10, 4], gear: {}, bio: "Erdei nyomkereső, aki jobban bízik az íjában, mint a mágusban." },
];
const ROSTER = [...CREW]; // everyone who can ever join; CREW (mutated in play.js) is the active party, c.pos 0-3: 0,1 front row, 2,3 back row
let cells = [], dropRects = []; // hit areas recorded while rendering (party cells, mortars)
const rowName = (pos) => pos < 2 ? "Első sor" : "Hátsó sor";
const LOG = [
  "Balzaali felébredt a rituálé után.", "A csapat elindult a kazamata felé.", "Simon csapdát vett észre a folyosón.", "Találtál: 6 mocsárszirom.",
  "Bolondos betörte a rozsdás rácsot.", "Találtál: 1 gyógyital.", "A fáklya sercegve kialudt.", "Simon valami mozgást hallott észak felől.",
  "Beléptél a kazamatába – 1. szint.", "Előtted egy ogre bukkant fel!", "Balzaali Mágikus lövedéket lőtt: 8 sebzés.", "Simon megmérgeződött.",
  "Bolondos kardja még nem töltődött vissza.", "Találtál: 2 goblinfül.", "Az ajtó zárva van.", "Bolondos kardja célba ért: 11 sebzés.",
].map((l) => `&gt; ${l}`);
const JOURNAL = [
  ["Tudás", [["Hogyan működnek a varázslatok?", "A varázslathoz mana kell, és legtöbbször komponens. Az energiamágiának a mana is elég. Használat után a varázslat visszatöltődik."], ["Komponensek készítése", "3 egység alapanyagból közönséges, 5-ből nem gyakori, 10-ből ritka komponens készül. Műhely kell hozzá."]]],
  ["Küldetés", [["A rituálé ára", "Minden pénzed ráment a rituáléra. Szerezz aranyat, és tanuld újra a varázslataidat."], ["A zárt ajtó", "A kazamata mélyén egy ajtó nem enged. Valahol lennie kell a kulcsnak."]]],
  ["Lények", [["Ogre", "Lassú, de egyetlen csapása is súlyos. Tartsd a távolságot, és kábítsd el."], ["Goblin", "Gyáva egyedül, veszélyes csapatban. A füle jó alapanyag."]]],
  ["Helyek", [["Balzaali háza", "Itt a műhely. Hazatérve komponenseket készíthetsz."], ["A kazamata", "Nedves kőfolyosók, fáklyák, és valami, ami régóta vár."]]],
];

const stage = document.getElementById("stage");
const ui = document.createElement("div");
ui.id = "ui";
stage.append(ui);
const tips = new Map();
let tipId = 0;

const at = (x, y, w, h) => `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
const el = (cls, x, y, w, h, inner = "", attrs = "") => `<div class="abs ${cls}" style="${at(x, y, w, h)}" ${attrs}>${inner}</div>`;
const img = (n, x, y, w, h, extra = "") => `<img class="abs" src="${A(n)}" alt="" style="${at(x, y, w, h)};object-fit:contain;${extra}">`;
const btn = (cls, x, y, w, h, inner, attrs = "") => `<button class="abs btn ${cls}" style="${at(x, y, w, h)}" ${attrs}>${inner}</button>`;
function tip(title, lines, detail) {
  tips.set(++tipId, { title, lines, detail });
  return `data-tip="${tipId}"`;
}

/* ---------- map, log ---------- */
function mapSvg(x, y, w, h) {
  // explored rooms; the faded cells mark where unexplored space goes on
  const cells = [[5,1],[5,2],[5,3],[2,3],[3,3],[4,3],[6,3],[7,3],[8,3],[8,2],[9,2],[9,3],[9,1],[8,1],[5,4],[5,5],[4,5],[3,5],[3,6],[2,6]];
  const faded = [[10,1,.55],[10,2,.55],[11,1,.2],[1,6,.45],[1,3,.45],[5,0,.45],[0,3,.15]];
  const S = 24;
  const open = new Set(faded.map(([a, b]) => `${a},${b}`));
  const known = new Set(cells.map(([a, b]) => `${a},${b}`));
  let svg = "";
  for (const [cx, cy, o] of [...cells.map((c) => [...c, 1]), ...faded])
    svg += `<rect x="${cx * S}" y="${cy * S}" width="${S}" height="${S}" fill="#f6dfa4" fill-opacity="${o}" stroke="#7a5527" stroke-opacity="${o * .45}"/>`;
  for (const [cx, cy] of cells)
    for (const [dx, dy, x1, y1, x2, y2] of [[0,-1,0,0,1,0],[0,1,0,1,1,1],[-1,0,0,0,0,1],[1,0,1,0,1,1]]) {
      const k = `${cx + dx},${cy + dy}`;
      if (!known.has(k) && !open.has(k)) svg += `<path d="M${(cx + x1) * S} ${(cy + y1) * S}L${(cx + x2) * S} ${(cy + y2) * S}" stroke="#3a2410" stroke-width="4" stroke-linecap="square"/>`;
    }
  svg += `<path d="M132 75l9 18h-18z" fill="#b3201a"/><rect x="171" y="70" width="6" height="28" fill="#6b3d17"/><circle cx="228" cy="36" r="6" fill="none" stroke="#3a2410" stroke-width="3"/>`;
  return `<svg class="abs map" style="${at(x, y, w, h)}" viewBox="0 0 288 168">${svg}</svg>`;
}
const mapPanel = (x, y, w, h, pad) => el("clickable", x, y, w, h,
  img("s6-00", 0, 0, w, h, "object-fit:fill") + mapSvg(pad, pad, w - 2 * pad, h - 2 * pad), `data-open="map" title="Nagy térkép"`);

const logBox = (x, y, w, h) => {
  const lines = Math.max(2, Math.floor((h - 44) / (state.mobile ? 38 : 30)));
  return el("logbox log clickable", x, y, w, h, LOG.slice(-lines).join("<br>"), `data-open="log" title="Korábbi üzenetek"`);
};

/* ---------- book ---------- */
function marks(labels, selected, key, small = false, titles = []) {
  const m = state.mobile;
  return labels.map((label, i) =>
    `<div class="mark ${small ? "small" : ""} ${i === selected ? "on" : ""}" data-${key}="${i}" ${titles[i] ? `title="${titles[i]}"` : ""} style="left:376px;top:${400 + i * (m ? 80 : 70)}px;background-image:url(${A(i === selected ? "s5-06" : MARKS[i])})">${label}</div>`).join("");
}
const tile = (icon, x, y, s, attrs, cls = "", extra = "") =>
  `<div class="tile ${cls}" style="${at(x, y, s, s)}" ${attrs}><img class="art" src="${A(icon)}" alt="">${extra}</div>`;
const stripes = (n) => `<span class="stripes">${"<i></i>".repeat(n)}</span>`;
const heading = (text) => el("ink heading", 70, 408, 290, 40, text);
const book = (kind = "journal") => el(`book ${kind}`, 2, 364, 398, 574);

// the tag hanging off a spell: component pouch (1-3 stripes) and any extra ingredient
function badges(s) {
  if (!s.tier && !s.extra) return "";
  const one = (icon, n) => `<span class="badge t${n}">${icon ? `<img src="${A(icon)}" alt="">` : `<i class="coin"></i>`}${n ? `<b>${"I".repeat(n)}</b>` : ""}</span>`;
  return `<span class="badges">${s.tier ? one(POUCH[s.tier], s.tier) : ""}${s.extra ? one(s.extra[0], 0) : ""}</span>`;
}
function spellTile(s, x, y, size, level) {
  const need = s.tier ? `1 ${RARITY[s.tier]} komponens` : "csak mana";
  const all = s.extra ? `${need} + ${s.extra[1]}` : need;
  const why = s.cls === "missing" ? "Nincs meg a hozzávaló!" : s.cls === "cooling" ? "Töltődik…" : s.tier ? (COMPONENTS[s.tier] ? `Még ${COMPONENTS[s.tier]} elsütésre elég.` : "Nincs ilyen komponensed.") : "Korlátlan, amíg van mana.";
  return tile(s.icon, x, y, size,
    tip(s.name, [`${s.mana} mana · ${all}`, (s.info || []).filter((r) => ["Sebzés", "Hatás", "Célpont"].includes(r[0])).map((r) => r[1]).join(" · "), why], { icon: s.icon, kind: `${ROMAN[level]}. szintű varázslat${s.element ? ` · ${s.element}` : ""}`, stats: [["Mana", s.mana], ["Hozzávaló", all], ...(s.info || [])], text: s.text, actions: ["Bezár"] }),
    s.cls === "missing" ? "missing" : "", badges(s) + cooldown(s.name)).replace('class="tile', `data-spell="${s.name}" data-slot="book:${s.name}" class="tile`);
}
function spellPage() {
  let out = book("grimoire") + heading(`${ROMAN[state.level]}. szintű varázslatok`);
  SPELLS[state.level].forEach((s, i) => { out += spellTile(s, 78 + (i % 3) * 95, 462 + Math.floor(i / 3) * 122, 84, state.level); });
  if (!SPELLS[state.level].length) out += el("ink note", 90, 560, 250, 200, `<i>Nem emlékszem egy ${ROMAN[state.level]}. szintű varázslatra sem</i>`);
  // the pages' foot: how many components of the type these levels use are in the pouch (I-II common, III-IV uncommon, V-VI rare)
  const type = Math.floor(state.level / 2) + 1;
  if (SPELLS[state.level].length)
    out += img(POUCH[type], 78, 770, 44, 44) + el("ink foot", 126, 772, 230, 40, `${RARITY[type][0].toUpperCase() + RARITY[type].slice(1)} komponens: <b>${COMPONENTS[type]}</b>`);
  return out + marks(ROMAN, state.level, "level");
}
// the backpack is a plain inventory panel (no book); the map stays above it
function bagPage() {
  const cats = ["Mind", "Fegyver", "Páncél", "Fogyó", "Küldetés", "Tarisznya"];
  const inPouch = state.category === 5;
  let out = el("panel", 2, 364, 396, 574) + el("label", 12, 372, 340, 30, `${inPouch ? pouchCount() : bag.filter(Boolean).length} / 24`);
  for (let i = 0; i < 24; i++) {
    const x = 46 + (i % 4) * 72, y = 408 + Math.floor(i / 4) * 72;
    if (!inPouch) out += slotBox(`bag:${i}`, x, y, 70, 70, "Üres hely", "slot bagcell");
    else out += el(`slot${pouch[i] ? " fk-5" : ""}`, x, y, 70, 70) + (pouch[i] ? ingredient(pouch[i], x, y, 70) : "");
  }
  out += btn("small", 106, 852, 180, 58, "Rendez", `data-act="bagsort"`);
  return out + marks(cats, state.category, "category", true);
}
// opts: attrs = extra data attributes, cls = extra class, note = replaces the "collected" line (for what lies in a mortar)
function ingredient([icon, name, count, rarity, per, max], x, y, s, opts = {}) {
  const word = RARITY[rarity];
  return tile(icon, x + 4, y + 4, s - 8, `${tip(name, [`${word} összetevő`, opts.note || `Begyűjtve ${count}/${max}`], { icon, kind: `${word} összetevő`, stats: [["Begyűjtve", count], ["Max.", max], ["Egység", per > 1 ? `${per} db = 1` : "1 db = 1"]], text: "Komponens készíthető belőle a mozsárban.", actions: ["Bezár"] })} ${opts.attrs || ""}`,
    opts.cls || "", stripes(rarity) + `<span class="count">${count}</span>`);
}
function journalPage() {
  const [category, entries] = JOURNAL[state.journal];
  let out = book();
  if (state.entry === null) {
    out += heading(`Emlékezet · ${category}`);
    entries.forEach(([name], i) => { out += el("ink entry clickable", 80, 470 + i * 96, 270, 86, `• ${name}`, `data-entry="${i}"`); });
  } else {
    const [name, text] = entries[state.entry];
    out += el("ink entrytitle", 78, 408, 275, 70, name) + el("ink body", 80, 490, 270, 330, text) +
      btn("", 130, 820, 180, 56, "‹ Vissza", `data-entry="back"`);
  }
  return out + marks(JOURNAL.map((j) => j[0]), state.journal, "journal", true);
}
/* ---------- workshop ---------- */
// What lies in the mortars right now (a demo): [ingredient, pieces]
// key 1-3: the three mortars of variant a (each takes its own rarity); key 0: the single mortar of variant b
const LOADS = { 0: [], 1: [["Mocsárszirom", 6], ["Goblinfül", 1]], 2: [["Mézharmat", 2], ["Szemgolyó", 1]], 3: [["Taplógomba", 1]] };
const SLOTS = { a: 4, b: 6 };
const totalUnits = (load) => load.reduce((sum, [name, count]) => sum + unitsOf(byName(name, count)), 0);
const missing = (have, need) => have >= need ? "elkészíthető" : `még ${need - have} hiányzik`;
const COLS = [0, 1, 2].map((i) => 12 + i * 122);
const finished = (type, x) => el("label", x - 2, 74, 120, 24, ["Közönséges", "Nem gyakori", "Ritka"][type - 1]) +
  el("slot", x + 14, 100, 90, 90) + tile(POUCH[type], x + 21, 107, 76, tip(`${RARITY[type][0].toUpperCase() + RARITY[type].slice(1)} komponens`, [`${NEED[type]} egység alapanyagból`, `Kész: ${COMPONENTS[type]}`]), "", `<span class="count">${COMPONENTS[type]}</span>`);
const zone = (x, y, w, h, key) => { dropRects.push({ x, y, w, h, key }); return ""; };
const loadSlots = (load, x, y, size, step, perRow, count, dim, key) => {
  let out = "";
  for (let i = 0; i < count; i++) {
    const sx = x + (i % perRow) * step, sy = y + Math.floor(i / perRow) * step;
    out += el(`slot${dim ? " dim" : ""}`, sx, sy, size, size) +
      (load[i] ? ingredient(byName(...load[i]), sx, sy, size, { attrs: `data-mslot="${key}:${i}"`, note: `A mozsárban: ${load[i][1]} db · kattintás: kivesz` }) : "");
  }
  return out;
};
const WARES = ["Szén", "Szemgolyó", "Denevérszárny", "Tőzeggomba", "Mézharmat", "Taplógomba"];
const selected = () => state.pick !== null ? pouch[state.pick] : null;
// the pouch under the mortar(s), and the shop only at an alchemist
function workshopFoot(y, shop) {
  let out = el("label", 12, y, 360, 26, `Tarisznya ${pouchCount()} / 24 · ${state.gold} arany`);
  for (let i = 0; i < 24; i++) {
    const x = 14 + (i % 6) * 60, yy = y + 28 + Math.floor(i / 6) * 60;
    out += el(`slot clickable${pouch[i] ? " fk-5" : ""}`, x, yy, 58, 58, "", `data-pslot="${i}"`) + (pouch[i] ? ingredient(pouch[i], x, yy, 58, { attrs: `data-pslot="${i}"`, cls: state.pick === i ? "sel" : "" }) : "");
  }
  const by = y + 28 + 4 * 60 + 6, can = selected() || (shop && state.shopPick);
  out += btn(`small ${selected() ? "on" : "off"}`, 14, by, 116, 44, "Mozsárba", selected() ? `data-act="load"` : "") + btn("small", 134, by, 116, 44, "Mindent", `data-act="loadAll"`) + btn("small", 254, by, 118, 44, "Rendez", `data-act="sort"`);
  if (!shop) return out + el("label", 12, by + 54, 360, 52, "Úton nincs bolt:<br><small>csak a nálad lévő mozsár dolgozik</small>");
  const ware = selected() ? selected()[1] : state.shopPick, owned = pouch.find((e) => e && e[1] === ware);
  out += btn(`small ${selected() ? "on" : "off"}`, 14, by + 48, 176, 44, `Elad +${PRICE}`, selected() ? `data-act="sell"` : "") +
    btn(`small ${can && state.gold >= PRICE ? "on" : "off"}`, 196, by + 48, 176, 44, `Vesz −${PRICE}`, can ? `data-act="buy"` : "") +
    el("label", 12, by + 98, 360, 26, `Az alkimista kínálata · ${PRICE} arany / db`);
  WARES.forEach((name, i) => {
    const e = byName(name, 0);
    out += el("slot clickable", 14 + i * 60, by + 126, 58, 58, "", `data-ware="${name}"`) + tile(e[0], 18 + i * 60, by + 130, 50, `${tip(name, [`${PRICE} arany / db`])} data-ware="${name}"`, state.shopPick === name && state.pick === null ? "sel" : "");
  });
  return out;
}
/* workshop mechanics */
const stackMax = (name) => byName(name, 0)[5];
function addToPouch(name, n, cap = true) {
  const have = pouch.find((e) => e && e[1] === name);
  if (have) { if (cap && have[2] >= have[5]) return false; have[2] = cap ? Math.min(have[5], have[2] + n) : have[2] + n; return true; }
  const free = pouch.indexOf(null);
  if (free < 0) return false;
  pouch[free] = byName(name, n);
  return true;
}
const loadKey = (e) => state.variant === "a" ? e[3] : 0;
const tierNow = () => state.mortar || 3;
function toMortar(i, whole) {
  const e = pouch[i];
  if (!e) return false;
  const key = loadKey(e), load = LOADS[key];
  if (state.variant === "a" && key > tierNow()) { say(`${e[1]}: ehhez nincs mozsarad.`); return false; }
  const n = whole ? e[2] : Math.min(e[4], e[2]), stack = load.find((l) => l[0] === e[1]);
  if (stack) stack[1] += n;
  else if (load.length < SLOTS[state.variant]) load.push([e[1], n]);
  else { say("Tele a mozsár."); return false; }
  e[2] -= n;
  if (!e[2]) { pouch[i] = null; if (state.pick === i) state.pick = null; }
  return true;
}
function fromMortar(key, i) {
  const load = LOADS[key], [name, n] = load[i];
  if (!addToPouch(name, n, false)) { say("Tele a tarisznya."); return; }
  load.splice(i, 1);
}
function craft(type) {
  const key = state.variant === "a" ? type : 0, load = LOADS[key];
  if (totalUnits(load) < NEED[type]) return;
  let need = NEED[type];
  for (const l of load) {
    const per = byName(l[0], 0)[4], t = Math.min(Math.floor(l[1] / per), need);
    l[1] -= t * per; need -= t;
  }
  LOADS[key] = load.filter((l) => l[1] > 0);
  COMPONENTS[type]++;
  say(`Elkészült: 1 ${RARITY[type]} komponens (${NEED[type]} egység).`);
}
function workshopAct(act) {
  if (act === "load") toMortar(state.pick, false);
  else if (act === "loadAll") { for (let i = 0; i < 24; i++) if (pouch[i]) toMortar(i, true); state.pick = null; }
  else if (act === "bagsort" && state.category !== 5) {
    const items = bag.filter(Boolean).sort((a, b) => a.cat - b.cat || a.name.localeCompare(b.name, "hu"));
    bag.fill(null); items.forEach((v, k) => { bag[k] = v; });
    say("A hátizsák rendezve: típus és név szerint.");
  } else if (act === "sort" || act === "bagsort") {
    const items = pouch.filter(Boolean).sort(SORTS[state.sortMode][1]);
    pouch.fill(null); items.forEach((e, i) => { pouch[i] = e; });
    say(`A tarisznya rendezve: ${SORTS[state.sortMode][0]}.`);
    state.sortMode = (state.sortMode + 1) % SORTS.length;
    state.pick = null;
  } else if (act === "sell") {
    const e = selected();
    if (!e) return;
    e[2]--; state.gold += PRICE; say(`Eladtál: 1 ${e[1]} (+${PRICE} arany).`);
    if (!e[2]) { pouch[state.pick] = null; state.pick = null; }
  } else if (act === "buy") {
    const name = selected() ? selected()[1] : state.shopPick;
    if (state.gold < PRICE) { say("Nincs elég aranyad."); return; }
    if (!addToPouch(name, 1)) { say("Nem fér több ebből a tarisznyába."); return; }
    state.gold -= PRICE; say(`Vettél: 1 ${name} (−${PRICE} arany).`);
  }
}
// rearrange: same ingredient merges (up to the stack limit), anything else swaps or moves
function movePouch(i, j) {
  if (i === j || !pouch[i]) return;
  const a = pouch[i], b = pouch[j];
  if (b && b[1] === a[1]) { const n = Math.min(b[5] - b[2], a[2]); b[2] += n; a[2] -= n; if (!a[2]) pouch[i] = null; }
  else [pouch[i], pouch[j]] = [b, a];
}
function fromMortarTo(key, i, to) {
  const [name, n] = LOADS[key][i];
  if (pouch[to]) return fromMortar(key, i);
  pouch[to] = byName(name, n);
  LOADS[key].splice(i, 1);
}
function pickSlot(i) {
  state.shopPick = null;
  if (state.pick === null) { if (pouch[i]) state.pick = i; }
  else if (state.pick === i) state.pick = null;
  else { movePouch(state.pick, i); state.pick = null; }
}
// variant a: three mortars, each with its own slots; only the mortars you have work
function threeMortars(tier) {
  let out = "";
  for (let type = 1; type <= 3; type++) {
    const x = COLS[type - 1], locked = type > tier, load = LOADS[type], have = totalUnits(load);
    out += finished(type, x) + zone(x - 2, 244, 120, 170, type);
    const ok = !locked && have >= NEED[type];
    out += btn(`small ${ok ? "on" : "off"}`, x + 2, 194, 114, 46, locked ? "Zárolva" : "Készít", ok ? `data-craft="${type}"` : "");
    out += loadSlots(locked ? [] : load, x + 1, 246, 56, 58, 2, 4, locked, type);
    out += el("label", x - 2, 366, 120, 44, locked ? "Nincs ilyen<br><small>mozsarad</small>" : `${have} / ${NEED[type]} egység<br><small>${missing(have, NEED[type])}</small>`);
  }
  return out;
}
// variant b: one mortar (the alchemist's is always the gold one); a bar of units with the three portions marked on it
function oneMortar(tier) {
  const have = totalUnits(LOADS[0]), W = 358, at = (n) => 14 + W * n / NEED[3];
  let out = "";
  for (let type = 1; type <= 3; type++) {
    const x = COLS[type - 1], locked = type > tier, ok = !locked && have >= NEED[type];
    out += finished(type, x) + btn(`small ${ok ? "on" : "off"}`, x + 2, 194, 114, 46, locked ? "Zárolva" : "Készít", ok ? `data-craft="${type}"` : "");
  }
  out += zone(8, 246, 372, 166, 0) + el("label", 12, 250, 360, 24, `${MORTARS[tier]}`) + loadSlots(LOADS[0], 14, 276, 58, 60, 6, 6, false, 0);
  out += el("track", 14, 346, W, 30, `<div class="abs fill" style="width:${Math.min(have, NEED[3]) / NEED[3] * 100}%"></div>` +
    [3, 5, 10].map((n, i) => `<div class="abs tickmark ${i + 1 > tier ? "locked" : ""}" style="left:${W * n / NEED[3] - (n === 10 ? 4 : 2)}px"></div>`).join("") + `<div class="abs trackText">${have} egység</div>`);
  [3, 5, 10].forEach((n, i) => { out += el(`label tickLabel ${i + 1 > tier ? "dim" : ""}`, Math.min(at(n) - 30, 330), 380, 60, 24, `${ROMAN[i]} · ${n}`); });
  return out;
}
function workshop() {
  const tier = state.mortar || 3, shop = state.mortar === 0;
  dropRects = [];
  let out = el("panel", 2, 64, 396, 874);
  out += state.variant === "a" ? threeMortars(shop ? 3 : tier) : oneMortar(tier);
  out += workshopFoot(state.variant === "a" ? 418 : 414, shop);
  const labels = ["Bolt", "I", "II", "III"], titles = ["Alkimista műhelye: minden mozsár, bolttal", "Bronz mozsár: csak a közönséges komponens", "Ezüst mozsár: közönséges és nem gyakori", "Arany mozsár: mindhárom komponens"];
  return out + marks(labels, state.mortar, "mortar", true, titles);
}

const gear = (x, y, s = 56) => btn("gear", x, y, s, s, `<img src="${A("s3-10")}" alt="Beállítások">`, `data-open="settings" ${tip("Beállítások", [])}`);
function leftColumn() {
  const head = gear(4, 4) + el("plaque", 64, 6, 330, 54, state.mode === "workshop" ? (state.mortar ? MORTARS[state.mortar] : "Alkimista műhelye") : placeName());
  const body = state.mode === "workshop" ? workshop()
    : mapPanel(6, 64, 388, 298, 52) + ({ spells: spellPage, journal: journalPage, bag: bagPage }[state.mode] || spellPage)();
  const buttons = MODE_BUTTONS.map((b, i) => modeButton(b, 4 + i * 99, 944, 96, 132, b[1] === state.mode)).join("");
  return head + body + buttons;
}

/* ---------- characters ---------- */
const bars = (c) => [["HP", c.hp, "#c8261f"], ["MANA", c.mana, "#2f55e0"]];
const shortSheet = (c) => tip(c.name, [c.role, `${rowName(c.pos)} · HP ${c.hp[0]}/${c.hp[1]} · Mana ${c.mana[0]}/${c.mana[1]}`, `Erő ${c.stats[0]} · Ügy. ${c.stats[1]} · Ész ${c.stats[2]} · Véd. ${c.stats[3]}`, ...c.status.map((s) => `${s[0]} ${s[1]}`), "<small>Kattintás: karakterlap · húzd másik helyre</small>"]);
const statusIcons = (c, x, y) => c.status.map(([sign, text], k) => `<div class="status" style="left:${x + k * 34}px;top:${y}px" ${tip("Állapot", [text])}>${sign}</div>`).join("");
const portrait = (c, i, x, y, w, h) => `<img class="abs portrait clickable${heroClass(i)}" src="${A(c.face)}" alt="${c.name}" style="${at(x, y, w, h)}" data-char="${i}" data-member ${shortSheet(c)}>`;
function cards(x0) {
  const m = state.mobile;
  cells = [];
  const spot = (pos) => ({ x: x0 + (pos % 2) * 300, y: Math.floor(pos / 2) * 350 });
  let out = [0, 1, 2, 3].filter((p) => !CREW.some((c) => c.pos === p)).map((p) => {
    const { x, y } = spot(p);
    cells.push({ x, y, w: 296, h: 346, pos: p });
    return el("panel", x + 2, y + 2, 296, 346) + el("label", x + 2, y + 140, 296, 70, `Üres hely<br><small>${rowName(p).toLowerCase()}</small>`);
  }).join("");
  return out + CREW.map((c, i) => {
    const { x, y } = spot(c.pos);
    cells.push({ x, y, w: 296, h: 346, pos: c.pos });
    const pw = m ? 108 : 128, tx = x + 18 + pw + 8, tw = 296 - pw - 38;
    let out = el("panel", x + 2, y + 2, 296, 346) + portrait(c, i, x + 18, y + 20, pw, 164) + statusIcons(c, x + 22, y + 150);
    if (!m) out += img(c.icon, tx - 2, y + 20, 38, 38);
    out += el("name", m ? tx : tx + 40, y + (m ? 20 : 28), m ? tw : tw - 40, 34, c.name);
    if (!m) out += el("tiny", tx, y + 62, tw, 20, rowName(c.pos));
    bars(c).forEach(([label, [v, max], color], k) => {
      out += el("bar", tx, y + (m ? 62 : 84) + k * (m ? 62 : 46), tw, m ? 56 : 36, `${label} ${v}/${max}<b><i style="width:${(v / max) * 100}%;background:${color}"></i></b>`);
    });
    const wide = !!c.hands[0]?.two;
    for (let h = 0; h < (wide ? 1 : 2); h++) out += slotBox(`hand:${i}:${h}`, x + 16 + h * 106, y + 194, wide ? 210 : 104, 136, "Kéz", c.hp[0] ? "slot" : "slot off");
    for (let q = 0; q < 2; q++) out += slotBox(`quick:${i}:${q}`, x + 230, y + 194 + q * 69, 54, 67, "Gyors slot", c.hp[0] ? "slot" : "slot off");
    return out;
  }).join("");
}

function characterSheet(x) {
  const c = CREW[state.char];
  let out = el("panel opaque", x + 2, 2, 596, 1076);
  CREW.forEach((m, i) => { out += `<img class="abs portrait clickable ${i === state.char ? "chosen" : ""}${heroClass(i)}" src="${A(m.face)}" alt="${m.name}" data-char="${i}" style="${at(x + 24 + i * 84, 22, 74, 84)}">`; });
  out += btn("", x + 494, 28, 80, 72, "✕", `data-char="close" title="Bezárás"`);
  out += `<img class="abs portrait${heroClass(state.char)}" src="${A(c.face)}" alt="" data-char="${state.char}" style="${at(x + 24, 120, 220, 270)}">` + statusIcons(c, x + 30, 352);
  out += el("title", x + 262, 122, 310, 44, c.name) + el("label left", x + 262, 168, 310, 26, `${c.role} · ${rowName(c.pos).toLowerCase()}`);
  bars(c).forEach(([label, [v, max], color], k) => { out += el("bar", x + 262, 204 + k * 52, 306, 46, `${label} ${v}/${max}<b><i style="width:${(v / max) * 100}%;background:${color}"></i></b>`); });
  out += el("stats", x + 262, 310, 310, 84, ["Erő", "Ügyesség", "Értelem", "Védelem"].map((s, i) => `<span>${s} <b>${c.stats[i]}</b></span>`).join(""));
  out += el("label", x + 20, 404, 560, 26, "Felszerelés");
  [["Fej", 40, 440], ["Nyak", 40, 540], ["Test", 150, 440], ["Öv", 150, 540], ["Gyűrű", 260, 440], ["Láb", 260, 540]].forEach(([name, dx, y]) => {
    out += slotBox(`gear:${state.char}:${name}`, x + dx - 14, y, 96, 76, name) + el("tiny", x + dx - 14, y + 76, 96, 20, name);
  });
  out += slotBox(`hand:${state.char}:0`, x + 372, 440, 96, 116, "Jobb kéz") + slotBox(`hand:${state.char}:1`, x + 474, 440, 96, 116, "Bal kéz") + el("tiny", x + 372, 556, 198, 20, "Kezek");
  out += slotBox(`quick:${state.char}:0`, x + 408, 578, 60, 60, "Gyors slot") + slotBox(`quick:${state.char}:1`, x + 474, 578, 60, 60, "Gyors slot");
  out += btn("small", x + 368, 28, 118, 72, "Hátizsák", "data-openbag");
  out += el("label", x + 20, 652, 560, 26, "Hatások");
  out += el("text", x + 34, 684, 530, 100, c.status.length ? c.status.map((s) => `${s[0]} ${s[1]}`).join("<br>") : "Nincs aktív hatás.");
  out += el("label", x + 20, 794, 560, 26, "Leírás") + el("text", x + 34, 826, 530, 220, `<i>${c.bio}</i>`);
  const ask = state.kickAsk === state.char;
  out += btn(`small${CREW.length < 2 ? " off" : ""}`, x + 400, 990, 170, 62, ask ? "Biztosan?" : "Kirúgás", "data-kick");
  return out;
}

// right panel closed: small floating portraits with thin bars
function miniCrew(W, column = false) {
  cells = [];
  const spot = (pos) => ({ x: column ? W - 164 : W - 276 + (pos % 2) * 136, y: column ? 6 + pos * 186 : 10 + Math.floor(pos / 2) * 184 });
  [0, 1, 2, 3].forEach((p) => cells.push({ ...spot(p), w: 128, h: 165, pos: p }));
  return CREW.map((c, i) => {
    const { x, y } = spot(c.pos);
    return portrait(c, i, x, y, 128, 150) + statusIcons(c, x + 4, y + 114) +
      bars(c).map(([, [v, max], color], k) => el("strip", x, y + 153 + k * 11, 128, 9, `<i style="width:${(v / max) * 100}%;background:${color}"></i>`)).join("");
  }).join("");
}

/* ---------- movement ---------- */
const ARROWS = ["s3-00", "s3-01", "s3-02", "s3-03", "s3-04", "s3-05"];
const arrowGrid = (x, y, w, h, cls = "") => ARROWS.map((icon, i) =>
  btn(`arrow ${cls}`, x + (i % 3) * (w + 3), y + Math.floor(i / 3) * (h + 6), w, h, `<img src="${A(icon)}" alt="">`)).join("");
const arrowPad = (x) => img("s4-03", x + 2, 704, 54, 370) + img("s4-03", x + 544, 704, 54, 370) + arrowGrid(x + 59, 736, 158, 154);
const placeName = () => (state.place === "forest" ? "Erdő – északi rész" : "Kazamata – 1. szint");
function contextBar(x, w) {
  const list = [["Kinyit", "ajtó előtted", "open"], ["Felvesz", recruitHint(), "recruit"], ["Összeszed", `${floor.length} tárgy`, "take"], ["Pihenés", "HP, mana", "rest"], ["Leugrik", "a hídról", "jump"]];
  const bw = Math.min(200, (w - 24) / list.length), start = x + (w - bw * list.length) / 2;
  return list.map(([name, hint, action], i) => btn("context", start + i * bw + 3, 890, bw - 6, 150, `<span>${name}<br><small>${hint}</small></span>`, `data-action="${action}"`)).join("");
}

/* ---------- overlays ---------- */
const shade = (x, w, h) => el("shade", x, 0, w, h, "", "data-close-overlay");
const closer = (x, y) => btn("", x, y, 76, 68, "✕", "data-close-overlay");
function bigMap(W) {
  return shade(0, W, 1080) + el("parch", 60, 30, W - 120, 1020) + mapSvg(180, 130, W - 360, 800) +
    el("ink title", 100, 60, W - 200, 50, placeName()) +
    el("ink legend", 100, 970, W - 200, 36, "▲ csapat &nbsp;·&nbsp; ▌ ajtó &nbsp;·&nbsp; ○ érdekes hely &nbsp;·&nbsp; halvány: még felfedezetlen") + closer(W - 170, 55);
}
function bigLog(x, w) {
  return shade(x, w, 855) + el("logbox log history", x + 30, 24, w - 60, 812,
    `<div class="scroll" id="history">${LOG.join("<br>")}</div>`) + closer(x + w - 130, 46);
}
const val = (id, fallback) => state.dummy[id] ?? fallback;
const slider = (id, label, v) => `<label class="row"><span>${label}</span><input type="range" data-dummy="${id}" value="${val(id, v)}"><output>${val(id, v)}%</output></label>`;
const check = (id, label, on, wired = false) => `<label class="row"><span>${label}</span><input type="checkbox" ${wired ? `data-wire="${id}"` : `data-dummy="${id}"`} ${(wired ? on : val(id, on)) ? "checked" : ""}></label>`;
const select = (id, label, options, current, wired = false) => `<label class="row"><span>${label}</span><select ${wired ? `data-wire="${id}"` : `data-dummy="${id}"`}>${options.map(([v, t]) => `<option value="${v}" ${String(wired ? current : val(id, current)) === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
function settings(W) {
  const tabs = ["Grafika", "Audio", "Játékmenet"];
  const pages = [
    select("quality", "Részletesség", [["low", "Alacsony"], ["mid", "Közepes"], ["high", "Magas"]], "high") +
      slider("light", "Fényerő", 60) + slider("view", "Látótávolság", 75) + check("shadow", "Árnyékok", true) + check("reflect", "Tükröződések", true) +
      select("ratio", "Képarány", [["auto", "Ablak szerint"], ["1920", "16:9"], ["1728", "16:10"], ["2160", "2:1"], ["2560", "21:9"]], state.ratio, true) +
      check("fullscreen", "Teljes képernyő", !!document.fullscreenElement, true) + check("mobile", "Mobil GUI (nagy feliratok)", state.mobile, true),
    slider("master", "Fő hangerő", 80) + slider("music", "Zene", 55) + slider("fx", "Effektek", 70) + slider("voice", "Beszéd", 90) + check("mute", "Némítás háttérben", true),
    check("arrows", "Iránygombok", state.arrows, true) + check("floatArrows", "Lebegő iránygombok csukott jobb panelnél", state.floatArrows, true) +
      select("layout", "Panelek", [["full", "Mindig nyitva"], ["dock", "Egy panel mindig (mobil)"], ["compact", "Becsukható (mobil)"]], state.layout, true) +
      check("controls", "Mockup vezérlősáv elrejtése", document.getElementById("controls").hidden, true) +
      slider("speed", "Harc tempója", 50) + check("hints", "Tippek mutatása", true) + check("auto", "Automatikus tárgyfelvétel", false),
  ];
  const x = (W - 1100) / 2;
  return shade(0, W, 1080) + el("panel opaque", x, 70, 1100, 940) + el("title center", x + 200, 100, 700, 50, "Beállítások") + closer(x + 990, 96) +
    tabs.map((t, i) => btn(i === state.tab ? "on" : "", x + 60 + i * 330, 182, 320, 74, t, `data-tab="${i}"`)).join("") +
    el("form", x + 80, 280, 940, 600, pages[state.tab]) +
    btn("", x + 250, 900, 280, 76, "Alapértékek", "data-reset") + btn("on", x + 570, 900, 280, 76, "Kész", "data-close-overlay");
}

function sheet(viewX, viewW) {
  const s = state.sheet && tips.get(state.sheet);
  if (!s || !s.detail) return "";
  const d = s.detail, right = s.x > viewX + viewW;
  return `<div class="sheet" style="left:${right ? viewX + viewW - 440 : viewX + 84}px;top:100px">
    <img src="${A(d.icon)}" alt=""><h2>${s.title}</h2><p>${d.kind}</p>
    <table>${d.stats.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>
    <p><i>${d.text}</i></p>
    <div class="actions">${d.actions.map((a) => `<button class="btn small" data-close>${a}</button>`).join("")}</div></div>`;
}

/* ---------- layout ---------- */
function geometry(W) {
  if (state.layout === "compact") return { gutter: 0, viewX: 0, viewW: W };
  if (state.layout === "dock") return { gutter: 0, viewX: state.side === "left" ? 400 : 0, viewW: W - 600 };
  const gutter = W - 1920 >= 240 ? 150 : 0; // corner dragons only when there is room to spare
  return { gutter, viewX: gutter + 400, viewW: W - 2 * gutter - 1000 };
}
// the view never resizes under a sliding panel; only its picture shifts toward the free area
const view = (x, w, h, shift = 0) => el("view", x + 2, 2, w - 4, h - 4, `<img src="${A("view")}" alt="" style="transform:translateX(${shift}px);object-position:50% ${pictureFit(w).top}px"><div class="viewframe"></div>`);
const MODE_BUTTONS = [["s3-06", "spells", "Varázslatok"], ["s3-07", "journal", "Napló"], ["s3-08", "bag", "Hátizsák"], ["s3-09", "workshop", "Műhely"]];
const modeButton = ([icon, mode, label], x, y, w, h, on) => btn(on ? "on" : "", x, y, w, h, `<img src="${A(icon)}" alt="${label}">`, `data-mode="${mode}" ${tip(label, [])}`);

function render() {
  const screen = document.getElementById("screen");
  const width = state.ratio === "auto" ? Math.round(1080 * Math.max(1.5, Math.min(2.4, screen.clientWidth / screen.clientHeight))) : Number(state.ratio);
  const W = Math.max(1728, width);
  const { gutter, viewX, viewW } = geometry(W);
  const keep = state.sheet && tips.get(state.sheet)?.title;
  tips.clear();
  tipId = 0;
  const sliding = state.layout !== "full", dock = state.layout === "dock";
  // while dragging from the room the extra panel only covers the view, nothing moves
  const held = drag?.restore || state;
  const L = sliding && state.left ? 400 : 0, R = sliding && state.right ? 600 : 0;
  const freeX = sliding ? Math.max(viewX, L) : viewX, freeW = sliding ? Math.min(viewX + viewW, W - R) - freeX : viewW; // part of the view no panel covers
  const shift = state.layout === "compact" ? ((held.left ? 400 : 0) - (held.right ? 600 : 0)) / 2 : 0;
  let html = view(viewX, viewW, 856, shift) + scene(viewX, viewW, shift);
  const column = () => `<div class="abs column" style="left:${gutter}px;top:0">${leftColumn()}</div>`;

  if (sliding) {
    const float = !R && (!state.arrows || state.floatArrows);
    const logX = dock ? viewX : L, logEnd = Math.min(dock ? viewX + viewW : W - R, float ? W - 492 : W);
    html += logBox(logX + 2, 858, logEnd - logX - 4, 220);
    if (L) html += el("drawer", 0, 0, 400, 1080) + column();
    else html += mapPanel(10, 10, 300, 224, 22) + gear(320, 14, 70) + MODE_BUTTONS.map((b, i) => modeButton(b, 10, 250 + i * 126, 112, 122, false)).join("");
    if (R) html += el("drawer", W - 600, 0, 600, 1080) + cards(W - 600) + (state.arrows ? arrowPad(W - 600) : contextBar(W - 600, 600));
    else {
      html += miniCrew(W, dock);
      if (float) html += state.arrows ? el("backdrop", W - 492, 754, 492, 326) + arrowGrid(W - 486, 760, 158, 154, "float") : el("backdrop", W - 492, 874, 492, 206) + contextBar(W - 492, 492);
    }
  } else {
    const rightX = viewX + viewW;
    html += column() + cards(rightX);
    if (state.arrows) html += logBox(viewX + 2, 858, viewW - 4, 218) + arrowPad(rightX);
    else html += contextBar(viewX, viewW) + logBox(rightX + 2, 704, 596, 372);
    if (gutter) html += img("s4-02", 14, 90, 122, 600) + img("s4-02", W - 136, 90, 122, 600) + img("s4-00", 0, 850, 160, 230) + img("s4-01", W - 160, 850, 160, 230);
  }
  if (state.target) html += btn("small aim", freeX + freeW / 2 - 230, 44, 460, 60, `${state.target.revive ? "Kit élesszünk fel" : "Válassz célpontot"}: ${state.target.name} &nbsp;✕`, "data-unaim");
  if (state.char !== null && (!sliding || R)) html += characterSheet(sliding ? W - 600 : viewX + viewW);
  if (CREW.every((c) => !c.hp[0])) html += btn("on aim", freeX + freeW / 2 - 200, 400, 400, 90, "A csapat elesett – Újrakezdés", "data-restart");
  if (state.overlay === "map") html += bigMap(W);
  if (state.overlay === "log") html += bigLog(freeX, freeW);
  if (state.overlay === "settings") html += settings(W);

  ui.innerHTML = html;
  if (fx.parentNode !== stage) stage.append(fx); // re-appending would restart running effects
  stage.classList.toggle("mobile", state.mobile);
  stage.style.width = `${W}px`;
  const scale = Math.min(screen.clientWidth / W, screen.clientHeight / 1080);
  stage.style.transform = `translate(${(screen.clientWidth - W * scale) / 2}px, ${(screen.clientHeight - 1080 * scale) / 2}px) scale(${scale})`;
  if (keep) {
    const found = [...tips].find(([, t]) => t.title === keep && t.detail);
    state.sheet = found ? found[0] : null;
    if (found) found[1].x = 0;
    ui.insertAdjacentHTML("beforeend", sheet(freeX, freeW));
  }
  const history = document.getElementById("history");
  if (history) history.scrollTop = history.scrollHeight;
  stage.dataset.viewX = freeX;
  stage.dataset.viewW = freeW;
  document.querySelectorAll("#controls [data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === state.mode));
  document.getElementById("arrowsToggle").textContent = state.arrows ? "be" : "ki";
  document.getElementById("mobileToggle").textContent = state.mobile ? "be" : "ki";
  document.getElementById("ratio").value = state.ratio;
  document.getElementById("layout").value = state.layout;
  document.getElementById("variant").value = state.variant;
  document.getElementById("frame").value = state.frame;
  stage.dataset.frame = state.frame;
}

/* ---------- item frames ---------- */
// kind 1 weapon, 2 armour, 3 consumable, 4 quest item, 5 ingredient: colour of the frame and the shape in its four corners
const FRAMES = {
  1: { name: "fegyver", colour: "#a8281f", css: "grayscale(1) sepia(1) hue-rotate(-42deg) saturate(2.6) brightness(.95)", shape: '<path d="M1 1Q13 2 14 14Q9 6 1 1Z"/>' },
  2: { name: "páncél", colour: "#c3ccd6", css: "grayscale(1) brightness(1.45)", shape: '<path d="M1 1L14 5L5 14Z"/>' },
  3: { name: "fogyó", colour: "#3f9a55", css: "grayscale(1) sepia(1) hue-rotate(80deg) saturate(2.2) brightness(.9)", shape: '<circle cx="4.5" cy="8" r="2.6"/><circle cx="8" cy="4.5" r="2.6"/><circle cx="8" cy="8" r="2.2" fill="#fff6c8"/>' },
  4: { name: "küldetés", colour: "#f0c24a", css: "grayscale(1) sepia(1) saturate(3) brightness(1.35)", shape: '<circle cx="7" cy="7" r="5"/>' },
  5: { name: "összetevő", colour: "#9a62c8", css: "grayscale(1) sepia(1) hue-rotate(235deg) saturate(2.2) brightness(.95)", shape: '<path d="M1 1Q13 1 13 13Q1 13 1 1Z"/>' },
};
(function frameStyles() {
  const corner = (shape, fill, turn) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g fill="${fill}" stroke="#2a1608" stroke-width=".9" transform="${turn}">${shape}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  };
  const turns = ["", "translate(16 0) scale(-1 1)", "translate(0 16) scale(1 -1)", "translate(16 16) scale(-1 -1)"], spots = ["0 0", "100% 0", "0 100%", "100% 100%"];
  let css = `.slot[class*="fk-"]::before,.slot[class*="fk-"]::after{content:"";position:absolute;inset:-11px;pointer-events:none}
.slot[class*="fk-"]::after{border:11px solid transparent;border-image:url(assets/s1-02.webp) 45 / 11px stretch;display:none}
#stage[data-frame=colour] .slot[class*="fk-"]::after,#stage[data-frame=mixed] .slot[class*="fk-"]::after{display:block}
`;
  for (const [k, f] of Object.entries(FRAMES)) {
    for (const mode of ["corner", "mixed"]) {
      const fill = mode === "corner" ? "#fff1b8" : f.colour;
      css += `#stage[data-frame=${mode}] .slot.fk-${k}::before{background:${turns.map((t, i) => `${corner(f.shape, fill, t)} ${spots[i]}/20px 20px no-repeat`).join(",")};z-index:2}\n`;
    }
    css += `#stage[data-frame=colour] .slot.fk-${k}::after,#stage[data-frame=mixed] .slot.fk-${k}::after{filter:${f.css}}\n`;
  }
  document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);
})();

/* ---------- panels ---------- */
// one side at a time; the backpack is the exception, it works together with the characters
function openLeft(mode) {
  const closing = state.left && state.mode === mode;
  state.mode = mode;
  if (state.layout === "full") return;
  if (state.target) endAim();
  state.mode = mode;
  if (closing) {
    state.left = false;
    if (state.layout === "dock") { state.right = true; state.side = "right"; }
  } else if (mode === "bag" && state.right) {
    state.left = true; // alongside the characters
  } else {
    state.left = true;
    state.right = false;
    state.char = null;
    state.side = "left";
  }
}
function openRight() {
  if (state.layout === "full") return;
  state.right = true;
  if (!(state.left && state.mode === "bag")) { state.left = false; state.side = "right"; }
}
function closeExtra() {
  if (state.layout === "compact") { state.left = state.right = false; state.char = null; }
  else if (state.left && state.right) { state[state.side === "right" ? "left" : "right"] = false; if (!state.right) state.char = null; }
}
function pickChar(c) {
  state.kickAsk = null;
  if (c === "close") { state.char = null; return; }
  if (state.target) return aimAt(Number(c));
  const wasClosed = state.layout !== "full" && !state.right;
  openRight();
  state.char = wasClosed && !(state.left && state.mode === "bag") ? null : Number(c);
}

/* ---------- input ---------- */
const inStage = (node) => {
  const s = stage.getBoundingClientRect(), r = node.getBoundingClientRect(), k = s.width / stage.offsetWidth;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
};
const hideTip = () => ui.querySelector(".tip")?.remove();

stage.addEventListener("pointerover", (e) => {
  const node = e.target.closest("[data-tip]");
  hideTip();
  if (!node) return;
  const t = tips.get(Number(node.dataset.tip)), r = inStage(node);
  if (drag?.on) return;
  ui.insertAdjacentHTML("beforeend", `<div class="tip"><b>${t.title}</b>${t.lines.filter(Boolean).join("<br>")}</div>`);
  const box = stage.querySelector(".tip");
  const x = r.x + r.w + 10 + box.offsetWidth > stage.offsetWidth ? r.x - box.offsetWidth - 10 : r.x + r.w + 10;
  box.style.left = `${x}px`;
  box.style.top = `${Math.max(4, Math.min(r.y, 1080 - box.offsetHeight - 6))}px`;
});

document.addEventListener("click", (e) => {
  const q = (sel) => e.target.closest(sel);
  const data = (key) => q(`[data-${key}]`)?.dataset[key];
  if (q("[data-close]") || q(".sheet .actions button")) { state.sheet = null; ui.querySelector(".sheet")?.remove(); return; }
  if (q("[data-close-overlay]")) state.overlay = null;
  else if (q("[data-open]")) { state.overlay = q("[data-open]").dataset.open; state.sheet = null; }
  else if (q("[data-tab]")) state.tab = Number(data("tab"));
  else if (q("[data-reset]")) state.dummy = {};
  else if (q("[data-unaim]")) endAim();
  else if (q("[data-openbag]")) { if (!(state.left && state.mode === "bag")) openLeft("bag"); state.sheet = null; }
  else if (q("[data-char]")) { pickChar(data("char")); state.sheet = null; }
  else if (q("[data-mode]")) { openLeft(data("mode")); state.sheet = null; state.entry = null; }
  else if (q("[data-level]")) state.level = Number(data("level"));
  else if (q("[data-category]")) state.category = Number(data("category"));
  else if (q("[data-mortar]")) { state.mortar = Number(data("mortar")); state.pick = state.shopPick = null; }
  else if (q("[data-act]")) workshopAct(data("act"));
  else if (q("[data-craft]")) craft(Number(data("craft")));
  else if (q("[data-pslot]")) pickSlot(Number(data("pslot")));
  else if (q("[data-ware]")) { state.pick = null; state.shopPick = data("ware"); }
  else if (q("[data-mslot]")) { const [k, i] = data("mslot").split(":").map(Number); fromMortar(k, i); }
  else if (q("[data-journal]")) { state.journal = Number(data("journal")); state.entry = null; }
  else if (q("[data-entry]")) { const v = q("[data-entry]").dataset.entry; state.entry = v === "back" ? null : Number(v); }
  else if (state.layout !== "full" && q(".view")) { if (state.target) endAim(); closeExtra(); state.sheet = null; }
  else if (q("#arrowsToggle")) state.arrows = !state.arrows;
  else if (q("#mobileToggle")) state.mobile = !state.mobile;
  else if (q("#openSettings")) state.overlay = "settings";
  else if (q("#hideControls")) document.getElementById("controls").hidden = true;
  else if (q("[data-tip]") && tips.get(Number(q("[data-tip]").dataset.tip))?.detail) {
    const node = q("[data-tip]"), id = Number(node.dataset.tip);
    ui.querySelector(".sheet")?.remove();
    hideTip();
    state.sheet = id;
    tips.get(id).x = inStage(node).x;
    ui.insertAdjacentHTML("beforeend", sheet(Number(stage.dataset.viewX), Number(stage.dataset.viewW)));
    return;
  } else return;
  render();
});

document.addEventListener("input", (e) => {
  const d = e.target.dataset.dummy;
  if (!d) return;
  state.dummy[d] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
  if (e.target.type === "range") e.target.nextElementSibling.textContent = `${e.target.value}%`;
});
document.addEventListener("change", (e) => {
  const id = e.target.id === "ratio" || e.target.id === "layout" ? e.target.id : e.target.dataset.wire;
  if (!id) return;
  const t = e.target;
  if (id === "fullscreen") {
    const done = t.checked ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.();
    if (!done) t.checked = false; // not offered by this browser (e.g. iPhone Safari)
    return;
  }
  if (id === "controls") document.getElementById("controls").hidden = t.checked;
  else state[id] = t.type === "checkbox" ? t.checked : t.value;
  if (id === "layout") { if (state.target) endAim(); state.side = "right"; state.left = false; state.right = state.layout === "dock"; }
  render();
});
addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (state.overlay) state.overlay = null;
    else if (state.sheet) state.sheet = null;
    else if (state.target) endAim();
    else if (state.char !== null) state.char = null;
    else closeExtra();
    render();
  }
  if (e.key.toLowerCase() === "h") { const c = document.getElementById("controls"); c.hidden = !c.hidden; render(); }
});
addEventListener("resize", render);
document.addEventListener("fullscreenchange", render);
if (params.get("controls") === "off") document.getElementById("controls").hidden = true;
