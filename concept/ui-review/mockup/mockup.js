// Static design mockup of the fantasy UI: all sizes are in 1920x1080 stage pixels.
const A = (n) => `assets/${n}.webp`;
const params = new URLSearchParams(location.search);
const state = {
  mode: params.get("mode") || "spells",
  arrows: params.get("arrows") !== "off",
  ratio: params.get("ratio") || "auto",
  level: 2,
  category: 0,
  sheet: null,
};

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];
const MARKS = ["s5-00", "s5-01", "s5-03", "s5-05", "s5-07", "s5-09"];
const SPELLS = [
  ["s9-00", "Mágikus lövedék", 10, 0, "Tiszta energia, mindig talál.", ""],
  ["s9-01", "Villámcsapás", 18, 2, "Egy ellenfelet sújt, és elkábítja.", ""],
  ["s9-02", "Tűzgolyó", 24, 2, "Robbanás: a célpont melletti ellenfelek is sérülnek.", "cooling"],
  ["s9-03", "Jégszilánkok", 16, 2, "Lassítja az ellenfelet.", ""],
  ["s9-04", "Forgószél", 20, 2, "Hátralöki az ellenfeleket.", ""],
  ["s9-05", "Pajzs", 12, 2, "A csapat egy ideig kevesebb sebzést kap.", ""],
  ["s9-06", "Gyógyítás", 14, 2, "Egy társ életerejét tölti vissza.", ""],
  ["s9-14", "Illúzió", 15, 2, "Megtéveszti az őrt. Szemgolyó is kell hozzá.", "missing"],
  ["s9-11", "Pentagramma", 30, 2, "Idézőkör. Ritka rituálé.", "missing"],
];
// icon, name, category (1 weapon, 2 armour, 3 consumable, 4 quest), count, type line, stats, text
const ITEMS = [
  ["s7-00", "Rövid kard", 1, 1, "Fegyver · egykezes", [["Sebzés", "6–9 (+2)"], ["Töltődés", "1,4 mp"], ["Érték", "25 arany"]], "Kopott, de éles penge."],
  ["s7-03", "Vadászíj", 1, 1, "Fegyver · kétkezes", [["Sebzés", "5–11"], ["Hatótáv", "6 mező"], ["Érték", "40 arany"]], "Szívós kőrisfából."],
  ["s7-06", "Csillagpajzs", 2, 1, "Pajzs · bal kéz", [["Védelem", "+3"], ["Érték", "55 arany"]], "A csillag fénye már megfakult."],
  ["s10-13", "Gyógyital", 3, 4, "Fogyó", [["Gyógyít", "20 HP"], ["Érték", "12 arany"]], "Keserű, de hat."],
  ["s10-14", "Mana ital", 3, 2, "Fogyó", [["Visszaad", "25 mana"], ["Érték", "18 arany"]], "Hideg és enyhén szikrázik."],
  ["s7-07", "Tőr", 1, 1, "Fegyver · egykezes", [["Sebzés", "3–6"], ["Töltődés", "0,8 mp"]], "Gyors kézhez való."],
  ["s9-15", "Tűzgolyó tekercs", 3, 1, "Tekercs · mana nélkül", [["Sebzés", "14–22"]], "Egyszer olvasható fel."],
  ["s10-04", "Ark gyümölcs", 3, 7, "Összetevő", [["Egység", "2 db = 1"]], "Savanykás erdei bogyó."],
  ["s7-04", "Rituális koponya", 4, 1, "Küldetéstárgy", [], "Nem dobható el."],
];
const INGREDIENTS = [
  ["s10-00", "Denevérszárny", 7, 1], ["s10-01", "Goblinfül", 10, 1], ["s10-02", "Mocsárszirom", 18, 1], ["s10-03", "Tőzeggomba", 4, 1],
  ["s10-04", "Ark gyümölcs", 12, 1], ["s10-05", "Mézharmat", 3, 2], ["s10-06", "Szén", 5, 1], ["s10-07", "Szemgolyó", 2, 2],
  ["s10-08", "Galóca", 6, 2], ["s10-09", "Taplógomba", 1, 3],
];
const CREW = [
  { name: "Balzaali", face: "portrait-balzaali", icon: "s7-02", hp: [92, 92], mana: [110, 150], hands: ["s9-00", "s7-02"], quick: ["s10-13", "s10-14"], status: [["🛡", "Pajzs: 24 mp"]] },
  { name: "Bolondos", face: "portrait-bolondos", icon: "s7-00", hp: [84, 118], mana: [20, 60], hands: ["s7-00", "s7-06"], quick: ["s10-13"], status: [] },
  { name: "Simon", face: "portrait-simon", icon: "s7-01", hp: [40, 134], mana: [30, 30], hands: ["s7-01"], quick: ["s10-13", "s10-08"], status: [["☠", "Mérgezés: −2 HP / 5 mp"], ["🔥", "Ég"]] },
  { name: "Ilona", face: "portrait-elara", icon: "s7-03", hp: [98, 98], mana: [40, 40], hands: ["s7-03", "s7-07"], quick: [], status: [] },
];
const LOG = [
  "> Beléptél a kazamatába – 1. szint.",
  "> Előtted egy ogre bukkant fel!",
  "> Balzaali Mágikus lövedéket lőtt: 8 sebzés.",
  "> Simon megmérgeződött.",
  "> Bolondos kardja még nem töltődött vissza.",
  "> Találtál: 2 goblinfül.",
  "> Az ajtó zárva van.",
  "> Ilona nyila célba ért: 11 sebzés.",
];

const stage = document.getElementById("stage");
const tips = new Map();
let tipId = 0;

const at = (x, y, w, h) => `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
const el = (cls, x, y, w, h, inner = "", attrs = "") => `<div class="abs ${cls}" style="${at(x, y, w, h)}" ${attrs}>${inner}</div>`;
const img = (n, x, y, w, h, extra = "") => `<img class="abs" src="${A(n)}" alt="" style="${at(x, y, w, h)};object-fit:contain;${extra}">`;
function tip(title, lines, detail) {
  tips.set(++tipId, { title, lines, detail });
  return `data-tip="${tipId}"`;
}

function title(text) { return el("plaque", 6, 6, 388, 54, text); }

function automap() {
  // explored rooms; the faded cells mark where unexplored space goes on
  const cells = [[5,1],[5,2],[5,3],[2,3],[3,3],[4,3],[6,3],[7,3],[8,3],[8,2],[9,2],[9,3],[9,1],[8,1],[5,4],[5,5],[4,5],[3,5],[3,6],[2,6]];
  const faded = [[10,1,.55],[10,2,.55],[11,1,.2],[1,6,.45],[1,3,.45],[5,0,.45],[0,3,.15]];
  const S = 24;
  const open = new Set(faded.map(([x, y]) => `${x},${y}`));
  const known = new Set(cells.map(([x, y]) => `${x},${y}`));
  let svg = "";
  for (const [x, y, o] of [...cells.map((c) => [...c, 1]), ...faded])
    svg += `<rect x="${x * S}" y="${y * S}" width="${S}" height="${S}" fill="#f6dfa4" fill-opacity="${o}" stroke="#7a5527" stroke-opacity="${o * .45}"/>`;
  for (const [x, y] of cells)
    for (const [dx, dy, x1, y1, x2, y2] of [[0,-1,0,0,1,0],[0,1,0,1,1,1],[-1,0,0,0,0,1],[1,0,1,0,1,1]]) {
      const k = `${x + dx},${y + dy}`;
      if (!known.has(k) && !open.has(k)) svg += `<path d="M${(x + x1) * S} ${(y + y1) * S}L${(x + x2) * S} ${(y + y2) * S}" stroke="#3a2410" stroke-width="4" stroke-linecap="square"/>`;
    }
  svg += `<path d="M132 75l9 18h-18z" fill="#b3201a"/><rect x="171" y="70" width="6" height="28" fill="#6b3d17"/><circle cx="228" cy="36" r="6" fill="none" stroke="#3a2410" stroke-width="3"/>`;
  return img("s6-00", 6, 64, 388, 298, "object-fit:fill") +
    `<svg class="abs map" style="${at(56, 120, 288, 192)}" viewBox="0 0 288 168">${svg}</svg>`;
}

function marks(labels, selected, key, small = false) {
  return labels.map((label, i) =>
    `<div class="mark ${small ? "small" : ""} ${i === selected ? "on" : ""}" data-${key}="${i}" style="left:376px;top:${400 + i * 70}px;background-image:url(${A(i === selected ? "s5-06" : MARKS[i])})">${label}</div>`).join("");
}

function tile(icon, x, y, s, attrs, cls = "", extra = "") {
  return `<div class="tile ${cls}" style="${at(x, y, s, s)}" ${attrs}><img src="${A(icon)}" alt="">${extra}</div>`;
}
const stripes = (n) => `<span class="stripes">${"<i></i>".repeat(n)}</span>`;
const heading = (text, y = 410) => `<div class="abs ink" style="${at(52, y, 300, 28)};font-size:20px;text-align:center;font-weight:bold">${text}</div>`;
const book = () => el("book", 2, 364, 398, 574);

function spellPage() {
  let out = book() + heading(`${ROMAN[state.level]}. szintű varázslatok`, 410);
  SPELLS.forEach(([icon, name, mana, comp, text, cls], i) => {
    const need = ["csak mana", "", "1 nem gyakori komponens"][comp];
    const why = cls === "missing" ? "Nincs meg a hozzávaló!" : cls === "cooling" ? "Töltődik…" : "Még 3 elsütésre elég.";
    out += tile(icon, 56 + (i % 3) * 99, 456 + Math.floor(i / 3) * 112, 92,
      tip(name, [`${mana} mana · ${need}`, comp ? why : "Korlátlan, amíg van mana."], { icon, kind: `${ROMAN[state.level]}. szintű varázslat`, stats: [["Mana", mana], ["Komponens", need]], text, actions: ["Kézbe", "Rögzít"] }), cls);
  });
  return out + marks(ROMAN, state.level, "level");
}

function bagPage() {
  const cats = ["Mind", "Fegyver", "Páncél", "Fogyó", "Küldetés", "Tarisznya"];
  const pouch = state.category === 5;
  let out = book() + heading(pouch ? `Tarisznya ${INGREDIENTS.length} / 24` : `Hátizsák ${ITEMS.length} / 24`);
  for (let i = 0; i < 24; i++) {
    const x = 52 + (i % 4) * 75, y = 442 + Math.floor(i / 4) * 75;
    out += el("slot", x, y, 72, 72);
    if (pouch && INGREDIENTS[i]) out += ingredient(INGREDIENTS[i], x, y, 72);
    else if (!pouch && ITEMS[i]) {
      const [icon, name, cat, count, kind, stats, text] = ITEMS[i];
      out += tile(icon, x + 4, y + 4, 64, tip(name, [kind, stats[0] ? `${stats[0][0]}: ${stats[0][1]}` : ""], { icon, kind, stats, text, actions: ["Használ", "Eldob", "Rögzít"] }),
        state.category && state.category !== cat ? "dim" : "", count > 1 ? `<span class="count">${count}</span>` : "");
    }
  }
  return out + marks(cats, state.category, "category", true);
}

function ingredient([icon, name, count, rarity], x, y, s) {
  const word = ["", "Közönséges", "Nem gyakori", "Ritka"][rarity];
  return tile(icon, x + 4, y + 4, s - 8, tip(name, [`${word} összetevő`, `${count} db a veremben`], { icon, kind: `${word} összetevő`, stats: [["Veremben", count], ["Max.", 20]], text: "Komponens készíthető belőle a műhelyben.", actions: ["Elad", "Visszavesz"] }),
    "", stripes(rarity) + `<span class="count">${count}</span>`);
}

function journalPage() {
  const entries = ["Hogyan működnek a varázslatok?", "Komponensek készítése", "A műhely", "Küldetés: a rituálé ára", "A kazamata ogréja"];
  return book() + heading("Balzaali emlékezete", 410) +
    entries.map((e, i) => `<div class="abs ink" style="${at(62, 466 + i * 66, 280, 60)};font:italic 19px Georgia;border-bottom:1px solid #6d4b2266">• ${e}</div>`).join("") +
    marks(["Tudás", "Küldetés", "Lények", "Helyek"], 0, "noop", true);
}

function workshop() {
  let out = title("Műhely") + el("panel", 2, 64, 396, 874);
  [["Közönséges", "s10-11", 3, 12], ["Nem gyakori", "s10-11", 5, 3], ["Ritka", "s10-12", 10, 0]].forEach(([name, icon, units, have], i) => {
    const x = 16 + i * 125;
    out += `<div class="abs" style="${at(x, 76, 118, 22)};font-size:15px;text-align:center">${name}</div>`;
    out += el("slot", x + 14, 100, 90, 90) + tile(i === 0 ? "s10-10" : icon, x + 21, 107, 76, tip(`${name} komponens`, [`${units} egység alapanyagból`, `Készleten: ${have}`]), "", `<span class="count">${have}</span>`);
    out += `<button class="abs btn" style="${at(x, 194, 118, 44)};font-size:16px">−  2  +</button><button class="abs btn on" style="${at(x, 240, 118, 46)};font-size:16px">Készít</button>`;
  });
  out += `<div class="abs" style="${at(16, 292, 368, 24)};font-size:17px;text-align:center">Összetevők</div>`;
  for (let i = 0; i < 24; i++) {
    const x = 68 + (i % 4) * 66, y = 318 + Math.floor(i / 4) * 66;
    out += el("slot", x, y, 64, 64);
    if (INGREDIENTS[i]) out += ingredient(INGREDIENTS[i], x, y, 64);
  }
  out += `<button class="abs btn" style="${at(20, 718, 360, 48)};font-size:17px">Mindent a műhelybe</button>
    <button class="abs btn" style="${at(20, 768, 178, 48)};font-size:17px">Elad</button><button class="abs btn" style="${at(202, 768, 178, 48)};font-size:17px">Visszavesz</button>
    <div class="abs" style="${at(16, 822, 368, 24)};font-size:16px;text-align:center">A tulajdonos kínálata · díj 10 arany</div>`;
  ["s10-06", "s10-07", "s10-00", "s10-03", "s10-05", "s10-09"].forEach((icon, i) => {
    out += el("slot", 20 + i * 60, 852, 60, 60) + tile(icon, 24 + i * 60, 856, 52, tip("Megvehető", [`${4 + i * 2} arany`]));
  });
  return out;
}

function cards(x0) {
  return CREW.map((c, i) => {
    const x = x0 + (i % 2) * 300, y = Math.floor(i / 2) * 350;
    let out = el("panel", x + 2, y + 2, 296, 346);
    out += `<img class="abs portrait" src="${A(c.face)}" alt="" style="${at(x + 18, y + 20, 128, 164)}">`;
    c.status.forEach(([sign, text], k) => { out += `<div class="status" style="left:${x + 22 + k * 34}px;top:${y + 150}px" ${tip("Állapot", [text])}>${sign}</div>`; });
    out += img(c.icon, x + 152, y + 20, 38, 38) + `<div class="abs name" style="${at(x + 194, y + 28, 92, 28)}">${c.name}</div>`;
    [["HP", c.hp, "#c8261f"], ["MANA", c.mana, "#2f55e0"]].forEach(([label, [v, max], color], k) => {
      out += `<div class="abs bar" style="${at(x + 154, y + 84 + k * 46, 128, 36)}">${label} ${v}/${max}<b><i style="width:${(v / max) * 100}%;background:${color}"></i></b></div>`;
    });
    const wide = c.hands.length === 1;
    for (let h = 0; h < (wide ? 1 : 2); h++) {
      const hx = x + 16 + h * 106, w = wide ? 210 : 104;
      out += el("slot", hx, y + 194, w, 136, c.hands[h] ? `<img src="${A(c.hands[h])}" alt="">` : "", c.hands[h] ? tip(wide ? "Kétkezes fegyver" : "Kézben", ["Kattintás: használat"]) : "");
    }
    for (let q = 0; q < 2; q++) out += el("slot", x + 230, y + 194 + q * 69, 54, 67, c.quick[q] ? `<img src="${A(c.quick[q])}" alt="">` : "", c.quick[q] ? tip("Gyors slot", ["Kattintás: használat"]) : "");
    return out;
  }).join("");
}

function bottomButtons() {
  const current = { spells: 0, journal: 1, bag: 2, workshop: 2 }[state.mode];
  return [["s3-06", "spells", "Varázslatok"], ["s3-07", "journal", "Napló"], ["s3-08", "bag", "Hátizsák"], ["s3-10", "", "Beállítások"]].map(([icon, mode, label], i) =>
    `<button class="abs btn ${i === current ? "on" : ""}" style="${at(4 + i * 99, 944, 96, 132)}" data-mode="${mode}" ${tip(label, [])}><img src="${A(icon)}" alt="${label}"></button>`).join("");
}

function logBox(x, y, w, h, lines) {
  return el("logbox log", x, y, w, h, LOG.slice(-lines).join("<br>"));
}

function arrowPad(x0) {
  let out = img("s4-03", x0 + 2, 704, 54, 370) + img("s4-03", x0 + 544, 704, 54, 370);
  ["s3-00", "s3-01", "s3-02", "s3-03", "s3-04", "s3-05"].forEach((icon, i) => {
    out += `<button class="abs btn" style="${at(x0 + 59 + (i % 3) * 161, 736 + Math.floor(i / 3) * 160, 158, 154)};padding:16px"><img src="${A(icon)}" alt=""></button>`;
  });
  return out;
}

// without the arrows the log moves right, and context buttons take its old place
function contextBar(x, w) {
  const list = [["Kinyit", "ajtó előtted", true], ["Átkutat", "láda"], ["Felvesz", "2 tárgy"], ["Pihenés", "mana vissza"], ["Leugrik", "a hídról"]];
  const bw = Math.min(200, (w - 24) / list.length);
  const start = x + (w - bw * list.length) / 2;
  return list.map(([name, hint, on], i) =>
    `<button class="abs btn ${on ? "on" : ""}" style="${at(start + i * bw + 3, 890, bw - 6, 150)}"><span>${name}<br><small style="font-size:14px;opacity:.8">${hint}</small></span></button>`).join("");
}

function sheet(viewX, viewW) {
  const s = state.sheet && tips.get(state.sheet);
  if (!s || !s.detail) return "";
  const d = s.detail;
  const right = s.x > viewX + viewW;
  return `<div class="sheet" style="left:${right ? viewX + viewW - 440 : viewX + 84}px;top:100px">
    <img src="${A(d.icon)}" alt=""><h2>${s.title}</h2><p>${d.kind}</p>
    <table>${d.stats.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>
    <p><i>${d.text}</i></p>
    <div class="actions">${d.actions.map((a) => `<button class="btn" data-close>${a}</button>`).join("")}</div></div>`;
}

function render() {
  const screen = document.getElementById("screen");
  const width = state.ratio === "auto" ? Math.round(1080 * Math.max(1.5, Math.min(2.4, screen.clientWidth / screen.clientHeight))) : Number(state.ratio);
  const W = Math.max(1728, width);
  const gutter = W - 1920 >= 240 ? 150 : 0; // corner dragons only when there is room to spare
  const left = gutter, viewX = left + 400, viewW = W - 2 * gutter - 1000, rightX = viewX + viewW;

  const keep = state.sheet && tips.get(state.sheet)?.title;
  tips.clear();
  tipId = 0;
  const column = state.mode === "workshop" ? workshop() : title("Kazamata – 1. szint") + automap() + ({ spells: spellPage, journal: journalPage, bag: bagPage }[state.mode] || spellPage)();
  let html = `<div class="abs" style="left:${left}px;top:0;z-index:2">${column}${bottomButtons()}</div>`;
  html += el("view", viewX + 2, 2, viewW - 4, 852, `<img src="${A("view")}" alt=""><div class="viewframe"></div>`);
  html += cards(rightX);
  if (state.arrows) html += logBox(viewX + 2, 858, viewW - 4, 218, 5) + arrowPad(rightX);
  else html += contextBar(viewX, viewW) + logBox(rightX + 2, 704, 596, 372, 10);
  if (gutter) {
    html += img("s4-02", 14, 90, 122, 600) + img("s4-02", W - 136, 90, 122, 600);
    html += img("s4-00", 0, 850, 160, 230) + img("s4-01", W - 160, 850, 160, 230);
  }
  // tip positions are relative to the left column, which may be shifted by the gutter
  stage.innerHTML = html;
  stage.style.width = `${W}px`;
  const scale = Math.min(screen.clientWidth / W, screen.clientHeight / 1080);
  stage.style.transform = `translate(${(screen.clientWidth - W * scale) / 2}px, ${(screen.clientHeight - 1080 * scale) / 2}px) scale(${scale})`;
  if (keep) {
    const found = [...tips].find(([, t]) => t.title === keep && t.detail);
    state.sheet = found ? found[0] : null;
    if (found) found[1].x = 0;
    stage.insertAdjacentHTML("beforeend", sheet(viewX, viewW));
  }
  stage.dataset.viewX = viewX;
  stage.dataset.viewW = viewW;
  document.querySelectorAll("#controls [data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === state.mode));
  document.getElementById("arrowsToggle").textContent = state.arrows ? "be" : "ki";
}

const inStage = (node) => {
  const s = stage.getBoundingClientRect(), r = node.getBoundingClientRect(), k = s.width / stage.offsetWidth;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
};
const hideTip = () => stage.querySelector(".tip")?.remove();

stage.addEventListener("pointerover", (e) => {
  const node = e.target.closest("[data-tip]");
  hideTip();
  if (!node) return;
  const t = tips.get(Number(node.dataset.tip)), r = inStage(node);
  stage.insertAdjacentHTML("beforeend", `<div class="tip"><b>${t.title}</b>${t.lines.filter(Boolean).join("<br>")}</div>`);
  const box = stage.querySelector(".tip");
  const x = r.x + r.w + 10 + box.offsetWidth > stage.offsetWidth ? r.x - box.offsetWidth - 10 : r.x + r.w + 10;
  box.style.left = `${x}px`;
  box.style.top = `${Math.min(r.y, 1080 - box.offsetHeight - 6)}px`;
});

document.addEventListener("click", (e) => {
  const q = (sel) => e.target.closest(sel);
  if (q("[data-close]")) { state.sheet = null; stage.querySelector(".sheet")?.remove(); return; }
  if (q("[data-mode]")?.dataset.mode) { state.mode = q("[data-mode]").dataset.mode; state.sheet = null; }
  else if (q("[data-level]")) state.level = Number(q("[data-level]").dataset.level);
  else if (q("[data-category]")) state.category = Number(q("[data-category]").dataset.category);
  else if (q("#arrowsToggle")) state.arrows = !state.arrows;
  else if (q("#hideControls")) document.getElementById("controls").hidden = true;
  else if (q("[data-tip]") && tips.get(Number(q("[data-tip]").dataset.tip))?.detail) {
    const node = q("[data-tip]"), id = Number(node.dataset.tip);
    stage.querySelector(".sheet")?.remove();
    hideTip();
    state.sheet = id;
    tips.get(id).x = inStage(node).x;
    stage.insertAdjacentHTML("beforeend", sheet(Number(stage.dataset.viewX), Number(stage.dataset.viewW)));
    return;
  } else return;
  render();
});
document.getElementById("ratio").addEventListener("change", (e) => { state.ratio = e.target.value; render(); });
addEventListener("keydown", (e) => {
  if (e.key === "Escape") { state.sheet = null; render(); }
  if (e.key.toLowerCase() === "h") { const c = document.getElementById("controls"); c.hidden = !c.hidden; render(); }
});
addEventListener("resize", render);
document.getElementById("ratio").value = state.ratio;
if (params.get("controls") === "off") document.getElementById("controls").hidden = true;
function start() {
  render();
  if (params.has("sheet")) stage.querySelector(".tile[data-tip]")?.click();
}
start();
addEventListener("load", start);
