// Playable toy layer of the mockup: items with drag and drop, attacks, spells and the ogre.
// Loaded after mockup.js; numbers are for the look and feel, not game rules.
const item = (icon, name, type, extra = {}) => ({ icon, name, type, ...extra });
const weapon = (icon, name, style) => {
  const row = WEAPONS[name], [lo, hi] = row[2].split("–").map(Number), info = weaponItem(icon, name);
  return item(icon, name, "weapon", { cat: 1, two: row[4] === "Kétkezes", dmg: [lo, hi], cd: 1 + row[0] * .4, style, effect: row[7] ? "BLEEDING" : null, chance: .15, kind: info[4], stats: info[5], text: "" });
};
const armour = (icon, name, slot, def, text) => item(icon, name, "armour", { cat: 2, slot, def, kind: `Felszerelés · ${slot.toLowerCase()}`, stats: [["Védelem", `+${def}`]], text });
const use = (icon, name, text, stats, extra) => item(icon, name, "use", { cat: 3, kind: "Fogyó", stats, text, ...extra });
const DEFS = {
  sword: weapon("item-rovidkard", "Rövidkard", "slash"),
  bow: weapon("item-rovidij", "Rövid íj", "arrow"),
  dagger: weapon("item-tor", "Tőr", "slash"),
  halberd: weapon("item-alabard", "Alabárd", "slash"),
  shield: item("item-csillagpajzs", "Csillagpajzs", "shield", { cat: 2, dmg: [1, 3], cd: 2.5, style: "bash", effect: "STUNNED", chance: .25, kind: "Pajzs · bal kéz", stats: [["Védelem", "+3"]], text: "A csillag fénye már megfakult." }),
  grimoire: item("item-grimoar", "Grimoár", "quest", { cat: 4, kind: "Balzaali könyve", stats: [], text: "Az emlékek egy része még benne van." }),
  hpot: use("item-gyogyital", "Gyógyital", "Keserű, de hat.", [["Gyógyít", "20 HP"]], { heal: 20 }),
  mpot: use("item-manaital", "Mana ital", "Hideg és enyhén szikrázik.", [["Visszaad", "25 mana"]], { mana: 25 }),
  shroom: use("item-galoca", "Galóca", "Nem ajánlott nyersen.", [["Sebez", "5 HP"]], { heal: -5 }),
  berry: use("item-arkgyumolcs", "Ark gyümölcs", "Savanykás erdei bogyó.", [["Gyógyít", "4 HP"]], { heal: 4 }),
  scroll: use("item-tuzgolyotekercs", "Tűzgolyó tekercs", "Egyszer olvasható fel.", [["Sebzés", "14–22"]], { cast: "Tűzgolyó" }),
  skull: item("item-rituliskoponya", "Rituális koponya", "quest", { cat: 4, kind: "Küldetéstárgy", stats: [], text: "Nem dobható el." }),
  mail: armour("item-sodronying", "Sodronying", "Test", 4, "Foltozott, de tart."),
  helm: armour("item-vassisak", "Vassisak", "Fej", 2, "Horpadt vassisak."),
  amulet: armour("item-csontamulett", "Csontamulett", "Nyak", 1, "Hideg a tapintása."),
  boots: armour("item-borcsizma", "Bőrcsizma", "Láb", 1, "Puha talp, halk lépés. (A kép helykitöltő.)"),
  ring: armour("item-pecsetgyuru", "Pecsétgyűrű", "Gyűrű", 1, "Kopott címer. (A kép helykitöltő.)"),
};
let uid = 0;
const make = (key, count = 1) => ({ ...DEFS[key], id: ++uid, count });
const allSpells = () => SPELLS.flat();
const spellByName = (name) => allSpells().find((s) => s.name === name);
const spellItem = (name) => { const s = spellByName(name); return item(s.icon, s.name, "spell", { id: ++uid, count: 1, kind: "Varázslat kézben", stats: [["Mana", s.mana], ...(s.info || [])], text: s.text }); };

const bag = Array(24).fill(null);
let floor = [];
const KITS = {
  Balzaali: () => ({ hands: [spellItem("Mágikus lövedék"), make("grimoire")], quick: [make("hpot"), make("mpot")], gear: { Nyak: make("amulet") } }),
  Bolondos: () => ({ hands: [make("sword"), make("shield")], quick: [make("hpot"), null], gear: { Fej: make("helm"), Test: make("mail") } }),
  Simon: () => ({ hands: [make("halberd"), null], quick: [make("hpot"), make("shroom")], gear: { Test: make("mail") } }),
  Ilona: () => ({ hands: [make("bow"), null], quick: [null, null], gear: {} }),
};
const START = { Balzaali: [92, 110], Bolondos: [84, 20], Simon: [40, 30], Ilona: [98, 40] };
let recruits = []; // who can be recruited next, in order
const recruitHint = () => CREW.length >= 4 ? "nincs hely" : recruits[0] || "nincs jelölt";
function equip(c) { // default equipment and starting values
  Object.assign(c, KITS[c.name]());
  [c.hp[0], c.mana[0]] = START[c.name];
  c.status = [];
}
function reset() {
  bag.fill(null);
  [make("sword"), make("bow"), make("shield"), make("hpot", 4), make("mpot", 2), make("dagger"), make("scroll"), make("berry", 7), make("skull"), make("ring")].forEach((v, i) => { bag[i] = v; });
  CREW.length = 0;
  ["Balzaali", "Bolondos", "Simon"].forEach((name, pos) => { const c = ROSTER.find((r) => r.name === name); c.pos = pos; equip(c); CREW.push(c); });
  recruits = ["Ilona"];
  CREW[2].status = [["☠", "Mérgezés", Date.now() + 12000, 2]];
  state.char = null; state.hit = {}; state.kickAsk = null;
  floor = [{ it: make("mpot"), u: 590, v: 622 }, { it: make("boots"), u: 665, v: 590 }, { it: make("halberd"), u: 870, v: 610 }];
  Object.assign(ogre, { hp: ogre.max, status: [] });
}
const ogre = { hp: 160, max: 160, status: [] };

/* ---------- slots ---------- */
// path: bag:i | hand:char:i | quick:char:i | gear:char:name | floor:itemId | book:spell
function getItem(path) {
  const [kind, a, b] = path.split(":");
  if (kind === "bag") return bag[a];
  if (kind === "floor") return floor.find((f) => f.it.id === Number(a))?.it;
  if (kind === "book") return spellItem(a);
  const c = CREW[a];
  return kind === "hand" ? c.hands[b] : kind === "quick" ? c.quick[b] : c.gear[b];
}
function setItem(path, value) {
  const [kind, a, b] = path.split(":");
  if (kind === "bag") bag[a] = value;
  else if (kind === "floor") floor = value ? floor.map((f) => (f.it.id === Number(a) ? { ...f, it: value } : f)) : floor.filter((f) => f.it.id !== Number(a));
  else if (kind !== "book") {
    const c = CREW[a];
    (kind === "hand" ? c.hands : kind === "quick" ? c.quick : c.gear)[b] = value;
  }
}
function accepts(path, it) {
  const [kind, , b] = path.split(":");
  if (kind === "bag") return it.type !== "spell";
  if (kind === "hand") return it.type !== "armour" && (!it.two || b === "0");
  if (kind === "quick") return !it.two && it.type !== "armour";
  if (kind === "gear") return it.type === "armour" && it.slot === b;
  return false;
}
const freeBag = () => bag.indexOf(null);
function say(text) { LOG.push(`&gt; ${text}`); }

function move(from, to, spot) {
  const it = getItem(from);
  if (!it || from === to) return;
  const fromBook = from.startsWith("book:");
  if (to === "ground") {
    if (it.type === "quest") return say("Ezt nem dobhatod el.");
    if (fromBook) return;
    if (from.startsWith("floor:")) { floor = floor.map((f) => (f.it === it ? { it, ...(spot || scatter()) } : f)); return; }
    setItem(from, null);
    if (it.type !== "spell") floor.push({ it, ...(spot || scatter()) });
    return;
  }
  const [kind, who, index] = to.split(":");
  if (kind === "book") { if (it.type === "spell" && !fromBook) setItem(from, null); return; }
  if (!accepts(to, it)) return say(`${it.name} ide nem tehető.`);
  // a two-handed weapon needs both hands; anything put next to one pushes it out
  const spill = [];
  if (kind === "hand") {
    const other = `hand:${who}:${1 - index}`, held = getItem(other);
    if (held && other !== from && (it.two || held.two)) spill.push(other);
  }
  const old = getItem(to);
  const swap = old && !fromBook && (accepts(from, old) || (from.startsWith("floor:") && old.type !== "spell"));
  const displaced = [...spill.map(getItem), ...(old && !swap && old.type !== "spell" ? [old] : [])];
  if (displaced.length > bag.filter((v) => !v).length) return say("Nincs hely a hátizsákban.");
  spill.forEach((p) => setItem(p, null));
  if (!fromBook) setItem(from, swap ? old : null);
  setItem(to, it);
  displaced.forEach((v) => { if (v.type !== "spell") bag[freeBag()] = v; });
}

function itemTip(it, extra) {
  return tip(it.name, [it.kind, ...it.stats.map(([k, v]) => `${k}: ${v}`), extra && `<small>${extra}</small>`],
    { icon: it.icon, kind: it.kind, stats: it.stats, text: it.text, actions: ["Bezár"] });
}
function cooldown(key) {
  const c = state.cd[key];
  if (!c || c.until <= Date.now()) return "";
  const left = (c.until - Date.now()) / 1000;
  return `<i class="cd" style="animation-duration:${c.total}s;animation-delay:${(left - c.total).toFixed(2)}s"></i>`;
}
const HINTS = { hand: "Kattintás: támadás / használat", quick: "Kattintás: használat", gear: "Húzd le a levételhez", bag: "", floor: "Kattintás: felvesz" };
function slotBox(path, x, y, w, h, label, cls = "slot") {
  const it = getItem(path), kind = path.split(":")[0];
  const attrs = `data-slot="${path}" ${it ? itemTip(it, HINTS[kind]) : tip(label, ["Üres"])}`;
  const inner = it ? `<img src="${A(kind === "floor" ? it.icon : it.icon)}" alt="${it.name}">${it.count > 1 ? `<span class="count">${it.count}</span>` : ""}${kind === "hand" ? cooldown(path) : ""}` : "";
  const dim = kind === "bag" && it && state.category && state.category !== it.cat ? " dim" : "";
  const frame = it && it.cat ? ` fk-${it.cat}` : ""; // 1 weapon, 2 armour, 3 consumable, 4 quest
  return el(cls + dim + frame, x, y, w, h, inner, attrs);
}

/* ---------- floor and ogre ---------- */
// coordinates below are pixels of assets/view.webp; the picture covers the view like object-fit: cover
const IMG = { w: 1440, h: 743 };
const FLOOR = { top: 565, bottom: 650, mid: 722 }; // the strip in front of the ogre
const halfWidth = (v) => 150 + (v - FLOOR.top) * 1.05; // distance of the walls from the middle, widening towards us
const clampFloor = (u, v) => {
  const y = Math.max(FLOOR.top, Math.min(FLOOR.bottom, v)), half = halfWidth(y);
  return { u: Math.max(FLOOR.mid - half, Math.min(FLOOR.mid + half, u)), v: y };
};
const scatter = () => clampFloor(FLOOR.mid + (Math.random() - .5) * 400, FLOOR.top + Math.random() * 100);
let picture = { cx: 960, k: 1.15, top: 0 };
// a wide view zooms in: crop more from the ceiling so the floor and whatever lies on it stays inside
function pictureFit(viewW) {
  const k = Math.max((viewW - 4) / IMG.w, 852 / IMG.h);
  const spare = 852 - IMG.h * k; // negative: how much of the picture is cut off
  return { k, top: Math.max(spare, Math.min(spare / 2, 850 - (FLOOR.bottom + 40) * k)) };
}
const toStage = (u, v) => [picture.cx + (u - IMG.w / 2) * picture.k, 2 + picture.top + v * picture.k];
const toImage = ([x, y]) => clampFloor((x - picture.cx) / picture.k + IMG.w / 2, (y - 2 - picture.top) / picture.k);
function scene(viewX, viewW, shift) {
  picture = { cx: viewX + viewW / 2 + shift, ...pictureFit(viewW) };
  const [left, top] = toStage(600, 230), [right, bottom] = toStage(892, 545);
  let out = el("ogre", left, top, right - left, bottom - top, "", `data-ogre title="Kattintás: az ogre támad"`);
  out += el("ogrebar", (left + right) / 2 - 150, 14, 300, 22, `<i style="width:${(ogre.hp / ogre.max) * 100}%"></i><span>Ogre ${ogre.hp}/${ogre.max} ${ogre.status.map((s) => `· ${s[0]}`).join(" ")}</span>`);
  [...floor].sort((a, b) => a.v - b.v).forEach((f) => {
    const [x, y] = toStage(f.u, f.v), size = (46 + (f.v - FLOOR.top) * .3) * picture.k;
    out += slotBox(`floor:${f.it.id}`, x - size / 2, y - size / 2, size, size, "", "loot");
  });
  return out;
}

/* ---------- effects ---------- */
const fx = document.createElement("div");
fx.id = "fx";
function spawn(cls, x, y, inner, ms = 1100, style = "") {
  fx.insertAdjacentHTML("beforeend", `<div class="${cls}" style="left:${x}px;top:${y}px;${style}">${inner}</div>`);
  const node = fx.lastElementChild;
  setTimeout(() => node.remove(), ms);
}
const ogrePoint = () => { const o = ui.querySelector(".ogre"); return o ? [o.offsetLeft + o.offsetWidth / 2, o.offsetTop + o.offsetHeight / 2] : [960, 440]; };
function crewPoint(i) {
  const node = [...ui.querySelectorAll(`img.portrait[data-char="${i}"]`)].pop();
  if (!node) return [1700, 150];
  const r = inStage(node);
  return [r.x + r.w / 2, r.y + r.h / 2];
}
function float(point, text, color, delay = 0) {
  setTimeout(() => spawn("floattext", point[0] + (Math.random() * 60 - 30), point[1], text, 1500, `color:${color}`), delay);
}
const roll = ([lo, hi]) => lo + Math.floor(Math.random() * (hi - lo + 1));
function startCooldown(key, seconds) {
  state.cd[key] = { until: Date.now() + seconds * 1000, total: seconds };
  setTimeout(render, seconds * 1000 + 50);
}
const cooling = (key) => state.cd[key]?.until > Date.now();

function strike(range, status, chance, color = "#fff") {
  const p = ogrePoint(), r = Math.random();
  if (r < .12) return float(p, "MISS", "#cfcfcf");
  if (r < .2) return float(p, "DEFLECTED", "#9fc4ff");
  if (r < .24) return float(p, "NO EFFECT", "#b8a98a");
  const damage = roll(range);
  ogre.hp = Math.max(0, ogre.hp - damage);
  float(p, `−${damage} HP`, color);
  if (status && Math.random() < chance) {
    ogre.status = [...ogre.status.filter((s) => s[0] !== status), [status, Date.now() + 8000]];
    float([p[0], p[1] + 70], status, "#ffd24a", 250);
  }
  if (!ogre.hp) {
    say("Az ogre elesett! Hamarosan jön a következő.");
    float([p[0], p[1] - 80], "DEFEATED", "#ffb52e", 400);
    setTimeout(() => { ogre.hp = ogre.max; ogre.status = []; render(); }, 3500);
  }
}

// element colour, damage, status text, chance
const SPELL_FX = {
  "Mágikus lövedék": ["#7fb4ff", [4, 8]], "Tüzes érintés": ["#ff8a2a", [2, 8], "BURNING", .8], "Jégszilánkok": ["#aee6ff", [6, 12], "SLOWED", .8],
  "Villámcsapás": ["#cfd8ff", [10, 20], "STUNNED", .6], "Tűzgolyó": ["#ff6a1a", [14, 22], "BURNING", .8], "Forgószél": ["#d7f2e4", [5, 10], "KNOCKED BACK", .9],
  "Életszívás": ["#c23cff", [8, 14], "DRAINED", 1], "Méregfelhő": ["#6fe04a", [4, 9], "POISONED", .9], "Félelem varázs": ["#8c6bd6", null, "FEARED", .7],
  "Szellemidézés": ["#9fffe0", [6, 12], "HAUNTED", .5], "Holtak támasztása": ["#b9d6a0", [5, 11], "SHATTERED", .4], "Illúzió": ["#ff9be0", null, "CONFUSED", .8],
  "Rituális kör": ["#ff3b3b", [25, 40], "SHATTERED", 1], "Sötétség": ["#443366", null, "BLINDED", .8], "Fény": ["#fff3b0", null, "LIT", 1],
};
function cast(name, caster = 0, target = null, free = false) {
  const s = spellByName(name), c = CREW[caster];
  if (!s) return;
  if (!c.hp[0]) return say(`${c.name} eszméletlen.`);
  if (!free) {
    if (s.cls === "missing") return say(`${name}: nincs meg a hozzávaló.`);
    if (cooling(name)) return say(`${name} még töltődik.`);
    if (c.mana[0] < s.mana) return say(`${c.name}: nincs elég mana.`);
    c.mana[0] -= s.mana;
    startCooldown(name, 2 + s.mana / 6);
  }
  if (target !== null) {
    const t = CREW[target], p = crewPoint(target);
    spawn("burst", p[0], p[1], "", 800, `--c:${name === "Páncélvarázs" ? "#ffd24a" : "#6dff8a"}`);
    if (name === "Holtak támasztása") { t.hp[0] = Math.round(t.hp[1] * .3); t.status = []; float(p, "REVIVED", "#b9ffa0"); }
    else if (name === "Gyógyítás") { const n = Math.min(18, t.hp[1] - t.hp[0]); t.hp[0] += n; float(p, `+${n} HP`, "#6dff8a"); }
    else { t.status = [...t.status.filter((v) => v[1] !== "Páncélvarázs"), ["🛡", "Páncélvarázs", Date.now() + 20000, 0]]; float(p, "+3 DEFENSE", "#ffd24a"); }
    return say(`${c.name}: ${name} → ${t.name}.`);
  }
  const [color, range, status, chance] = SPELL_FX[name] || ["#fff", [3, 6]];
  const p = ogrePoint();
  spawn("bolt", p[0], p[1], "", 450, `--c:${color}`);
  setTimeout(() => {
    spawn("burst big", p[0], p[1], "", 800, `--c:${color}`);
    if (range) strike(range, status, chance, color);
    else if (Math.random() < chance) { ogre.status = [...ogre.status.filter((v) => v[0] !== status), [status, Date.now() + 8000]]; float(p, status, color); }
    else float(p, "NO EFFECT", "#b8a98a");
    if (name === "Életszívás") { c.hp[0] = Math.min(c.hp[1], c.hp[0] + 6); float(crewPoint(caster), "+6 HP", "#6dff8a"); }
    render();
  }, 380);
  say(`${c.name} elsüti: ${name}.`);
}
function chooseSpell(name, caster = 0) {
  const s = spellByName(name);
  const revive = name === "Holtak támasztása" && CREW.some((c) => !c.hp[0]);
  if (!s.aimed && !revive) return cast(name, caster);
  if (s.cls === "missing") return say(`${name}: nincs meg a hozzávaló.`);
  if (cooling(name)) return say(`${name} még töltődik.`);
  aim(name, caster, revive);
}

function useSlot(path) {
  const it = getItem(path), [kind, who] = path.split(":"), c = CREW[who];
  if (!it) return;
  if (!c.hp[0]) return say(`${c.name} eszméletlen.`);
  if (it.type === "spell") return chooseSpell(it.name, Number(who));
  if (it.type === "use") {
    const p = crewPoint(who);
    if (it.cast) cast(it.cast, Number(who), null, true);
    if (it.heal) { c.hp[0] = Math.max(0, Math.min(c.hp[1], c.hp[0] + it.heal)); float(p, `${it.heal > 0 ? "+" : "−"}${Math.abs(it.heal)} HP`, it.heal > 0 ? "#6dff8a" : "#ff5a4a"); }
    if (it.mana) { c.mana[0] = Math.min(c.mana[1], c.mana[0] + it.mana); float(p, `+${it.mana} MANA`, "#7fa4ff"); }
    say(`${c.name}: ${it.name}.`);
    if (it.count > 1) it.count--; else setItem(path, null);
    return;
  }
  if (!it.dmg) return say(`${it.name}: ezzel nem lehet támadni.`);
  if (cooling(path)) return say(`${it.name} még nem töltődött vissza.`);
  if (kind === "hand") startCooldown(path, it.cd);
  const p = ogrePoint();
  spawn(it.style, p[0], p[1], "", 550);
  setTimeout(() => { strike(it.dmg, it.effect, it.chance); render(); }, 220);
  say(`${c.name} támad: ${it.name}.`);
}

const OGRE_EFFECTS = [["☠", "POISONED", "Mérgezés", 2], ["💫", "STUNNED", "Kábulat", 0], ["🩸", "BLEEDING", "Vérzés", 1]];
function ogreHit(i, range) {
  const c = CREW[i], p = crewPoint(i);
  if (Math.random() < .2) { float(p, "MISSED", "#cfcfcf"); return say(`Az ogre elvétette: ${c.name}.`); }
  const defence = Object.values(c.gear).reduce((n, g) => n + (g?.def || 0), 0) + (c.status.some((s) => s[1] === "Páncélvarázs") ? 3 : 0);
  const damage = Math.max(1, roll(range) - defence);
  c.hp[0] = Math.max(0, c.hp[0] - damage);
  state.hit[i] = Date.now();
  float(p, `−${damage} HP`, "#ff4a3a");
  say(`Az ogre lecsap: ${c.name}, ${damage} sebzés.`);
  if (c.hp[0] && Math.random() < .3) {
    const [sign, word, label, dot] = OGRE_EFFECTS[Math.floor(Math.random() * OGRE_EFFECTS.length)];
    c.status = [...c.status.filter((s) => s[1] !== label), [sign, label, Date.now() + 10000, dot]].slice(-3);
    float([p[0], p[1] + 46], word, "#9dff5a", 250);
  }
  if (!c.hp[0]) { c.status = []; say(`${c.name} elesett!`); float([p[0], p[1] + 46], "DOWN", "#bbb", 300); }
  setTimeout(render, 650);
}
// melee reaches only the front row (the back row once the front is down); the ground slam hits everyone
function ogreAttack() {
  const alive = CREW.map((c, i) => i).filter((i) => CREW[i].hp[0]);
  if (!alive.length || !ogre.hp) return;
  if (ogre.status.some((s) => s[0] === "STUNNED")) return float(ogrePoint(), "STUNNED", "#ffd24a");
  spawn("lunge", ...ogrePoint(), "", 400);
  if (Math.random() < .25) {
    say("Az ogre a földbe csap: mindenkit eltalál!");
    return alive.forEach((i) => ogreHit(i, [4, 16]));
  }
  const front = alive.filter((i) => CREW[i].pos < 2), pool = front.length ? front : alive;
  ogreHit(pool[Math.floor(Math.random() * pool.length)], [6, 28]);
}
const heroClass = (i) => `${CREW[i].hp[0] ? "" : " dead"}${Date.now() - state.hit[i] < 600 ? " hit" : ""}`;

setInterval(() => {
  const now = Date.now();
  let changed = false;
  CREW.forEach((c) => {
    const keep = c.status.filter((s) => !s[2] || s[2] > now);
    if (keep.length !== c.status.length) { c.status = keep; changed = true; }
    keep.forEach((s) => { if (s[3] && c.hp[0] > 1) { c.hp[0] = Math.max(1, c.hp[0] - s[3]); changed = true; } });
  });
  const keep = ogre.status.filter((s) => s[1] > now);
  if (keep.length !== ogre.status.length) { ogre.status = keep; changed = true; }
  if (changed && !state.overlay && !drag?.on) render();
}, 2000);

/* ---------- aiming and temporary panels ---------- */
const snapshot = () => ({ left: state.left, right: state.right, side: state.side, mode: state.mode, char: state.char });
function aim(name, caster, revive) {
  state.restore = snapshot();
  state.target = { name, caster, revive };
  if (state.layout !== "full") state.right = true;
  state.char = null;
}
function endAim() {
  state.target = null;
  if (state.restore) Object.assign(state, state.restore);
  state.restore = null;
}
function aimAt(i) {
  const { name, caster, revive } = state.target;
  if (revive ? CREW[i].hp[0] : !CREW[i].hp[0]) return say(revive ? "Csak elesett társra mondható." : `${CREW[i].name} elesett, előbb fel kell éleszteni.`);
  endAim();
  render();
  cast(name, caster, i);
}

/* ---------- drag and drop (mouse and touch) ---------- */
let drag = null, swallowClick = false;
document.addEventListener("pointerdown", (e) => {
  swallowClick = false;
  const node = e.target.closest("#stage [data-slot]");
  if (!node || e.button) return;
  const it = getItem(node.dataset.slot);
  if (!it) return;
  e.preventDefault();
  if (node.hasPointerCapture?.(e.pointerId)) node.releasePointerCapture(e.pointerId);
  drag = { from: node.dataset.slot, it, x: e.clientX, y: e.clientY, on: false };
});
const stagePoint = (e) => { const r = stage.getBoundingClientRect(), k = r.width / stage.offsetWidth; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
document.addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (!drag.on) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    drag.on = true;
    // picking something up from the room opens both panels on top of the view
    if (drag.from.startsWith("floor:")) {
      drag.restore = snapshot();
      state.left = state.right = true;
      state.mode = "bag";
    }
    state.sheet = null;
    render();
    spawn("ghost", 0, 0, `<img src="${A(drag.it.type === "spell" ? drag.it.icon : drag.it.icon)}" alt="">`, 600000);
    drag.ghost = fx.lastElementChild;
  }
  const [x, y] = stagePoint(e);
  Object.assign(drag.ghost.style, { left: `${x}px`, top: `${y}px` });
  hideTip();
});
function drop(e, cancelled) {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (!d.on) return;
  swallowClick = true;
  d.ghost.remove();
  const under = !cancelled && document.elementFromPoint(e.clientX, e.clientY);
  const slot = under && under.closest("[data-slot]"), who = under && under.closest("img.portrait[data-char]");
  if (slot && !slot.dataset.slot.startsWith("floor:")) {
    move(d.from, slot.dataset.slot);
  } else if (who) {
    const i = who.dataset.char, free = ["quick:0", "quick:1", "hand:0", "hand:1"].map((p) => p.replace(":", `:${i}:`)).find((p) => !getItem(p) && accepts(p, d.it));
    const worn = d.it.type === "armour" ? `gear:${i}:${d.it.slot}` : free;
    if (worn) move(d.from, worn); else say("Nincs szabad helye.");
  } else if (under && under.closest(".view, .ogre, .ogrebar, .loot")) {
    move(d.from, "ground", toImage(stagePoint(e)));
  }
  if (d.restore) Object.assign(state, d.restore);
  render();
}
document.addEventListener("pointerup", (e) => drop(e, false));
document.addEventListener("pointercancel", (e) => drop(e, true));

// runs before the mockup's own click handling
document.addEventListener("click", (e) => {
  const done = () => { e.stopImmediatePropagation(); state.sheet = null; hideTip(); render(); };
  if (swallowClick) { swallowClick = false; e.stopImmediatePropagation(); return; }
  if (e.target.closest("[data-restart]")) { reset(); state.cd = {}; return done(); }
  if (state.overlay || e.target.closest(".sheet")) return;
  if (e.target.closest("[data-kick]")) {
    if (CREW.length > 1) { if (state.kickAsk === state.char) kick(state.char); else state.kickAsk = state.char; }
    return done();
  }
  if (e.target.closest("[data-ogre]")) { e.stopImmediatePropagation(); ogreAttack(); return; }
  const spell = e.target.closest("[data-spell]");
  if (spell) { chooseSpell(spell.dataset.spell); return done(); }
  const slot = e.target.closest("[data-slot]")?.dataset.slot;
  if (!slot) return;
  if (/^(hand|quick):/.test(slot) && getItem(slot)) { useSlot(slot); return done(); }
  if (slot.startsWith("floor:")) {
    const i = freeBag();
    if (i < 0) say("Tele a hátizsák."); else { say(`Felvetted: ${getItem(slot).name}.`); move(slot, `bag:${i}`); }
    return done();
  }
}, true);
// spell details: right click or long press (a plain click casts)
document.addEventListener("contextmenu", (e) => {
  const node = e.target.closest("[data-spell]");
  if (!node) return;
  e.preventDefault();
  swallowClick = e.pointerType === "touch";
  const id = Number(node.dataset.tip);
  hideTip();
  ui.querySelector(".sheet")?.remove();
  state.sheet = id;
  tips.get(id).x = inStage(node).x;
  ui.insertAdjacentHTML("beforeend", sheet(Number(stage.dataset.viewX), Number(stage.dataset.viewW)));
});

reset();
state.sheet = null;
render();
if (params.has("sheet")) ui.querySelector(".bagcell[data-slot]")?.click();
addEventListener("load", render);

/* ---------- room actions (the context buttons) ---------- */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
function curtain(cls, inner = "") {
  fx.insertAdjacentHTML("beforeend", `<div class="curtain ${cls}">${inner}</div>`);
  return fx.lastElementChild;
}
let busy = false;
async function travel() {
  busy = true;
  const black = curtain("black");
  await wait(450);
  const screen = curtain("loading", `<img src="${A("loading-forest")}" alt=""><span>Kattints vagy koppints a folytatáshoz</span>`);
  const leaving = state.place === "dungeon";
  state.place = leaving ? "forest" : "dungeon";
  say(leaving ? "Elhagytad a kazamatát." : "Visszatértél a kazamatába.");
  render();
  black.remove();
  await new Promise((done) => screen.addEventListener("click", done, { once: true }));
  screen.classList.add("gone");
  await wait(500);
  screen.remove();
  busy = false;
}
async function jump() {
  busy = true;
  say("Leugrottál a hídról.");
  render();
  const veil = curtain("death", "<b>MEGHALTÁL</b><span>Kattints vagy koppints az újraéledéshez</span>");
  await wait(2800);
  await new Promise((done) => veil.addEventListener("click", done, { once: true }));
  veil.remove();
  reset();
  state.cd = {};
  say("Újraéledtél.");
  busy = false;
  render();
}
function pickUpAll() {
  const middle = (node) => { const r = inStage(node); return [r.x + r.w / 2, r.y + r.h / 2]; };
  const moved = [];
  for (const f of [...floor]) {
    const i = freeBag(), node = ui.querySelector(`[data-slot="floor:${f.it.id}"]`);
    if (i < 0) break;
    moved.push({ it: f.it, from: node ? middle(node) : ogrePoint(), i });
    move(`floor:${f.it.id}`, `bag:${i}`);
  }
  say(moved.length ? `Felvetted: ${moved.map((m) => m.it.name).join(", ")}.` : floor.length ? "Tele a hátizsák." : "Nincs itt mit felvenni.");
  render();
  moved.forEach((m, n) => {
    // fly into the slot when the backpack is open, otherwise into its button
    const target = ui.querySelector(`[data-slot="bag:${m.i}"]`) || ui.querySelector('[data-mode="bag"]') || ui.querySelector("img.portrait");
    const [x, y] = middle(target);
    spawn("ghost", ...m.from, `<img src="${A(m.it.icon)}" alt="">`, 750 + n * 120);
    fx.lastElementChild.animate(
      [{ left: `${m.from[0]}px`, top: `${m.from[1]}px`, scale: 1 }, { left: `${(m.from[0] + x) / 2}px`, top: `${Math.min(m.from[1], y) - 140}px`, scale: 1.3, offset: .45 }, { left: `${x}px`, top: `${y}px`, scale: .5 }],
      { duration: 750, delay: n * 120, easing: "ease-in-out", fill: "both" });
  });
}
function rest() {
  CREW.forEach((c) => { c.hp[0] = c.hp[1]; c.mana[0] = c.mana[1]; c.status = []; });
  state.cd = {};
  say("A csapat kipihente magát.");
  render();
  CREW.forEach((c, i) => float(crewPoint(i), "RESTED", "#6dff8a", i * 90));
}
function recruit() {
  if (CREW.length >= 4) return say("Nincs hely a csapatban."), render();
  const name = recruits.shift();
  if (!name) return say("Nincs senki, akit felvehetnél."), render();
  const c = ROSTER.find((r) => r.name === name), pos = [0, 1, 2, 3].find((p) => !CREW.some((m) => m.pos === p));
  c.pos = pos; equip(c); CREW.push(c);
  say(`${c.name} csatlakozott a csapathoz.`);
  render();
  float(crewPoint(CREW.length - 1), "JOINED", "#6dff8a");
}
function kick(i) {
  const c = CREW[i];
  [...c.hands, ...c.quick, ...Object.values(c.gear)].filter((v) => v && v.type !== "spell").forEach((it) => {
    const free = freeBag();
    if (free >= 0) bag[free] = it; else floor.push({ it, ...scatter() });
  });
  CREW.splice(i, 1);
  recruits.push(c.name);
  for (const k of Object.keys(state.cd)) if (/^(hand|quick):/.test(k)) delete state.cd[k];
  state.char = null; state.hit = {}; state.kickAsk = null;
  say(`${c.name} elhagyta a csapatot, a felszerelése a hátizsákba került.`);
}
const ACTIONS = { open: travel, recruit, take: pickUpAll, rest, jump };
document.addEventListener("click", (e) => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (action && !busy) ACTIONS[action]();
});

/* ---------- dragging party members and workshop ingredients ---------- */
const startGhost = (icon, size) => { spawn("ghost", 0, 0, `<img src="${A(icon)}" alt="">`, 600000); const g = fx.lastElementChild; if (size) Object.assign(g.style, { width: `${size}px`, height: `${size}px` }); return g; };
const inside = (r, [x, y]) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
function dragger(pick, finish) { // pick(e) -> {icon, node, size} or null; finish(e, started)
  let d = null;
  document.addEventListener("pointerdown", (e) => {
    if (e.button || drag) return;
    const got = pick(e);
    if (!got) return;
    e.preventDefault();
    d = { ...got, x: e.clientX, y: e.clientY, on: false };
  });
  document.addEventListener("pointermove", (e) => {
    if (!d) return;
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      d.on = true; state.sheet = null; hideTip();
      d.node.style.opacity = .35;
      d.ghost = startGhost(d.icon, d.size);
    }
    const [x, y] = stagePoint(e);
    Object.assign(d.ghost.style, { left: `${x}px`, top: `${y}px` });
    hideTip();
  });
  const end = (e, cancelled) => {
    if (!d) return;
    const done = d; d = null;
    if (!done.on) return;
    swallowClick = true;
    done.ghost.remove();
    if (!cancelled) finish(e, done);
    render();
  };
  document.addEventListener("pointerup", (e) => end(e, false));
  document.addEventListener("pointercancel", (e) => end(e, true));
}
// party members: drop on another place to move there, or on a member to swap
dragger((e) => {
  const node = e.target.closest("#stage img[data-member]");
  return node && { i: Number(node.dataset.char), icon: CREW[node.dataset.char].face, node, size: 100 };
}, (e, d) => {
  const cell = cells.find((c) => inside(c, stagePoint(e))), me = CREW[d.i];
  if (!cell || cell.pos === me.pos) return;
  const other = CREW.find((c) => c.pos === cell.pos), old = me.pos;
  me.pos = cell.pos;
  if (other) { other.pos = old; say(`${me.name} és ${other.name} helyet cserélt.`); }
  else say(`${me.name} átállt: ${rowName(cell.pos).toLowerCase()}.`);
});
// workshop: pouch -> pouch (move, swap, merge), pouch -> mortar, mortar -> pouch
dragger((e) => {
  const node = e.target.closest("#stage [data-pslot], #stage [data-mslot]");
  if (!node) return null;
  if (node.dataset.pslot !== undefined) { const i = Number(node.dataset.pslot); return pouch[i] && { from: "p", i, icon: pouch[i][0], node, size: 70 }; }
  const [k, i] = node.dataset.mslot.split(":").map(Number), l = LOADS[k][i];
  return l && { from: "m", k, i, icon: byName(l[0], l[1])[0], node, size: 70 };
}, (e, d) => {
  const slot = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-pslot]"), zone = dropRects.find((r) => inside(r, stagePoint(e)));
  if (d.from === "p") {
    if (slot) movePouch(d.i, Number(slot.dataset.pslot));
    else if (zone) {
      const entry = pouch[d.i];
      if (state.variant === "a" && zone.key !== entry[3]) say(`${entry[1]}: ez a másik mozsárba való.`);
      else toMortar(d.i, true);
    }
  } else if (slot) fromMortarTo(d.k, d.i, Number(slot.dataset.pslot));
  state.pick = null;
});
