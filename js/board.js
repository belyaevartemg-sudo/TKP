// Отрисовка табло 5400×2500 из объекта смены. Геометрия зон и шрифты – из макета Figma (вариант В / Г).
import { POLYS, POLY_FULL, plural, delayLvl } from "./data.js";
import { layoutLabels, LABEL } from "./labels.js";
import { placeStation } from "./geo.js";

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmtDelay = m => `+${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const nm = t => t.id + (t.speed ? "(ск)" : "");
// nsl – список показываемых НС (пустой в штатном режиме)
const isNs = (t, nsl) => nsl.some(n => n.train === t.id);
const lvOf = (t, nsl = []) => delayLvl(t, isNs(t, nsl));
const LV_TXT = { g: "sec", a: "amb", r: "red" }, LV_RANK = { r: 2, a: 1, g: 0 };

const mk = {
  a: (s, cls = "", st = "") => `<svg class="mk${cls}" width="${s}" height="${s}" viewBox="0 0 60 60" aria-hidden="true"${st}><path class="b-a" d="M30 8L55.98 53H4.02Z"/><rect class="g-a" x="27" y="23" width="6" height="15" rx="3"/><circle class="g-a" cx="30" cy="45" r="3"/></svg>`,
  g: s => `<svg class="mk" width="${s}" height="${s}" viewBox="0 0 60 60" aria-hidden="true"><rect class="b-g" width="60" height="60" rx="30"/><path class="g-g" d="M16.2 31.2L26.4 40.8L44.4 20.4" fill="none" stroke-width="6.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  o: s => `<svg class="mk" width="${s}" height="${s}" viewBox="0 0 60 60" aria-hidden="true"><path class="b-o" d="M30 0L60 30L30 60L0 30Z"/></svg>`,
  // «!» фигурами, ровно по центру квадрата
  r: (s, cls = "", st = "") => `<svg class="mk mk-sq${cls}" width="${s}" height="${s}" viewBox="0 0 100 100" aria-hidden="true"${st}><rect class="b-r" width="100" height="100" rx="14"/><rect class="g-r" x="43.5" y="19" width="13" height="40" rx="6.5"/><circle class="g-r" cx="50" cy="74" r="7"/></svg>`,
  // отказ инфраструктуры: жёлтый квадрат «!» (треугольник – окна и предупреждения)
  q: s => `<svg class="mk mk-sq" width="${s}" height="${s}" viewBox="0 0 100 100" aria-hidden="true"><rect class="b-q" width="100" height="100" rx="14"/><rect class="g-q" x="43.5" y="19" width="13" height="40" rx="6.5"/><circle class="g-q" cx="50" cy="74" r="7"/></svg>`,
  // норма (опоздание в пределах шкалы): серая точка
  n: (s, cls = "", st = "", r = 12) => `<svg class="mk mk-n${cls}" width="${s}" height="${s}" viewBox="0 0 60 60" aria-hidden="true"${st}><circle cx="30" cy="30" r="${r}"/></svg>`,
};

function z1(d) {
  return `<section class="z z1" aria-label="Время и свежесть данных">
    <div class="z1-in">
      <p class="z1-time">${esc(d.time)}</p>
      <div class="z1-date"><p>${esc(d.date)}</p><p>${esc(d.shift)}</p></div>
      <div class="z1-fresh">
        <p class="row">${mk.g(60)}<span>Обновлено ${esc(d.updated)}</span></p>
        ${d.stale ? `<p class="row stale">${mk.o(60)}<span>${esc(d.stale.train)}: данные ${esc(d.stale.time)}</span></p>` : ""}
      </div>
    </div></section>`;
}

function z2(d, nsl, stOf) {
  if (!nsl.length) return `<section class="z z2" aria-label="Статус"><p class="row z2-ok">${mk.g(64)}<span>Нештатных ситуаций нет</span></p></section>`;
  if (nsl.length === 1) {
    const ns = nsl[0];
    return `<section class="z z2 z2-ns" aria-label="Нештатная ситуация">
    ${mk.r(160)}
    <p class="ns-title">НС · ${esc(ns.train)} · ${esc(stOf(ns.train).short)}</p>
    <p class="ns-sub">${esc(ns.kind)} · с ${esc(ns.since)}</p>
    <p class="ns-min">${ns.mins} мин</p><p class="ns-min-sub">с начала</p>
  </section>`;
  }
  // несколько НС: строка на каждую (до трёх), дольше всех – первой
  const rows = nsl.length > 3 ? nsl.slice(0, 2) : nsl;
  const more = nsl.length - rows.length;
  return `<section class="z z2 z2-ns z2-multi" aria-label="Нештатные ситуации: ${nsl.length}">
    ${rows.map(n => `<div class="ns-row">${mk.r(72)}<p class="ns-txt"><b>НС · ${esc(n.train)} · ${esc(stOf(n.train).short)}</b> · ${esc(n.kind)}</p><p class="ns-t">${n.mins} мин</p></div>`).join("")}
    ${more ? `<div class="ns-row">${mk.r(72)}<p class="ns-txt"><b>ещё ${more} НС:</b> ${nsl.slice(2).map(n => esc(n.train)).join(", ")}</p></div>` : ""}
  </section>`;
}

function z3(trains, nsl) {
  const n = (lv, sp) => trains.filter(t => !!t.speed === sp && lvOf(t, nsl) === lv).length;
  const num = (k, cls) => `<b class="${k ? cls : "mut"}">${k}</b>`;
  const row = (m, label, lv) => `<div class="z3-row"><p class="row">${m}<span>${label}</span></p><p class="z3-num">${num(n(lv, false), LV_TXT[lv])}<span class="sep"> / </span>${num(n(lv, true), LV_TXT[lv])}</p></div>`;
  return `<section class="z z3" aria-label="Опоздания">
    <div class="z3-row z3-head"><p>Опоздания</p><p>обычн. / скоростн.</p></div>
    ${row(mk.n(60), "до 30 / до 15 мин", "g")}
    ${row(mk.a(60), "30–60 / 15–30 мин", "a")}
    ${row(mk.r(60), "более 1 ч / 30 мин", "r")}
  </section>`;
}

function z5(d, nsl, stOf) {
  if (nsl.length) {
    const ns = nsl[0];
    const fact = f => f.length === 1 ? `<p>${esc(f[0])}</p>` :
      `<p>${esc(f[0])}<span class="${f[2] === "amber" ? "amb sb" : "sb"}">${esc(f[1])}</span></p>`;
    const head = nsl.length > 1 ? `<div class="ns-head"><p>${esc(ns.train)} · ${esc(stOf(ns.train).short)}</p><p class="sec">1 из ${nsl.length}</p></div>` : "";
    return `<section class="z z5 z5-ns${nsl.length > 1 ? " z5-multi" : ""}" aria-label="Карточка НС">
      ${head}${ns.facts.map(fact).join("")}
      <hr>
      ${ns.log.map(l => `<p class="log${l[2] ? " next" : ""}"><span class="t">${esc(l[0])}</span><span>${esc(l[1])}</span></p>`).join("")}
    </section>`;
  }
  const s = d.summary, tr = POLYS.reduce((a, p) => a + d.transit[p], 0);
  const pct = s.plan ? Math.round(s.sent / s.plan * 100) : 0;
  return `<section class="z z5" aria-label="Сводка смены">
    <div class="kv"><p>Отправлено</p><p><b>${s.sent}</b> из ${s.plan} · ${pct} %</p></div><hr>
    <div class="kv"><p class="row">${s.delayedDep ? mk.a(64) : ""}<span>Задержано отправление</span></p><p><b class="${s.delayedDep ? "amb" : ""}">${s.delayedDep}</b></p></div><hr>
    <div class="kv"><p>На контроле</p><p><b>${s.control[0] + s.control[1]}</b></p></div>
    <p class="sub">постоянный ${s.control[0]} · оперативный ${s.control[1]}</p><hr>
    <div class="kv"><p>Поездов с детьми</p><p><b>${s.kids[0]}</b></p></div>
    <p class="sub">детей ${s.kids[1].toLocaleString("ru-RU")} · групп ${s.kids[2]}</p><hr>
    <div class="kv"><p>В пути<span class="sec"> · ${esc(s.transitDelta)} к вчера</span></p><p><b>${tr}</b></p></div>
    <p class="sub">межгос. сообщения ${s.intl}</p><p class="sub">зарубежного формирования ${s.foreign}</p>
  </section>`;
}

const ROWS_MAX = 9;
function z6(d, nsl, byPoly, stOf) {
  return POLYS.map((p, i) => {
    const list = byPoly[p].sort((a, b) => isNs(b, nsl) - isNs(a, nsl) || LV_RANK[lvOf(b, nsl)] - LV_RANK[lvOf(a, nsl)] || b.delay - a.delay);
    const n = list.length;
    // в счётчике – только жёлтые и красные; серые (в пределах шкалы) – в списке ниже
    const att = list.filter(t => lvOf(t, nsl) !== "g"), worst = att.some(t => lvOf(t, nsl) === "r") ? "r" : att.length ? "a" : "g";
    const status = !n ? `<p class="row st">${mk.g(56)}<span>по графику</span></p>`
      : !att.length ? `<p class="row st">${mk.n(56)}<span class="sec">в норме</span></p>`
      : `<p class="row st">${worst === "r" ? mk.r(56) : mk.a(56)}<span>${plural(att.length, "опаздывает", "опаздывают", "опаздывают")} <b class="${LV_TXT[worst]}">${att.length}</b></span></p>`;
    const shown = n > ROWS_MAX ? list.slice(0, ROWS_MAX - 1) : list;
    const rows = !n ? `<p class="t-row mut">отклонений нет</p>` : shown.map(t => {
      const ns = isNs(t, nsl);
      return `<p class="t-row"><b>${esc(nm(t))}</b><b class="${LV_TXT[lvOf(t, nsl)]}">${ns ? "НС" : fmtDelay(t.delay)}</b><span class="${ns ? "" : "sec"}">${esc(stOf(t).short)}</span></p>`;
    }).join("") + (n > ROWS_MAX ? `<p class="t-row sec">+${n - shown.length} ${plural(n - shown.length, "поезд", "поезда", "поездов")}</p>` : "");
    const tr = d.transit[p];
    return `<section class="z z6" style="left:${850 + i * 742}px" aria-label="Полигон ${POLY_FULL[p]}">
      <p class="z6-name">${p}</p>${status}
      <p class="z6-tr">${tr} ${plural(tr, "поезд", "поезда", "поездов")} в пути</p>
      <hr>${rows}</section>`;
  }).join("");
}

function side(d, nsl, polys, cls) {
  return `<section class="z ${cls}" aria-label="Полигоны">${polys.map(p => {
    const s = d.side[p] || { events: [], weather: [] };
    // отказ – жёлтый квадрат; отказ, остановивший поезд из показанных НС, – красный «НС · отказ …» (правило «отказ → НС»)
    const evs = [...s.events].sort((a, b) => (b.type === "fail") - (a.type === "fail"));
    const ev = evs.map(e => {
      if (e.type !== "fail") return `<div class="ev">${mk.a(60)}<p>${esc(e.head[0])}<br><span class="ev2">${esc(e.head[1])}</span></p></div><p>${esc(e.where)}</p>`;
      const ns = e.train && nsl.some(n => n.train === e.train);
      return `<div class="ev${ns ? " red" : ""}">${ns ? mk.r(60) : mk.q(60)}<p>${ns ? "НС · " + esc(e.head[0].replace(/^Отказ/, "отказ")) : esc(e.head[0])}<br><span class="ev2">${esc(e.head[1])}</span></p></div><p>${esc(e.where)}</p>`;
    }).join("");
    const empty = !s.events.length && !s.weather.length ? `<p class="sec">без окон и предупреждений</p>` : "";
    const w = s.weather.map(x => `<div class="wx"><p>${esc(x.city)} ${x.t < 0 ? "−" : x.t > 0 ? "+" : ""}${Math.abs(x.t)} °C</p><p class="sec">${esc(x.sky)} · ${esc(x.local)} местн.</p></div>`).join("");
    return `<div class="card"><p class="name">${POLY_FULL[p]}</p>${ev}${empty}${w}</div>`;
  }).join("")}</section>`;
}

// --- карта ---
export function mapLayers(d, nsl, stOf, opts) {
  const fixed = [];
  let nsSvg = "", nsHtml = "";
  // ореолы: у главной НС полный (165/115), у остальных меньше; сначала все ореолы, потом подписи НС
  const halos = nsl.map((n, i) => { const { x, y } = stOf(n.train); return { n, x, y, R: i ? 125 : 165, r: i ? 85 : 115, s: i ? 0.8 : 1 }; });
  for (const h of halos) fixed.push([h.x - h.R, h.y - h.R, h.x + h.R, h.y + h.R]);
  const inMap = b => b[0] >= 8 && b[1] >= (nsl.length ? 175 : 12) && b[2] <= LABEL.W_MAP - 8 && b[3] <= LABEL.H_MAP - 8;
  halos.forEach((h, i) => {
    const t = d.trains.find(x => x.id === h.n.train);
    const W = 390, H = 100, g = 30;
    // подпись НС: под ореолом, над ним, справа или слева, вплотную или чуть дальше;
    // берётся место, где подпись меньше всего заходит на чужие ореолы и подписи НС и не выходит за карту
    const opts4 = [];
    for (const gg of [g, g + 110]) opts4.push(
      [h.x - W / 2, h.y + h.R + gg, h.x, h.y + h.R, h.x, h.y + h.R + gg],
      [h.x - W / 2, h.y - h.R - gg - H, h.x, h.y - h.R, h.x, h.y - h.R - gg],
      [h.x + h.R + gg, h.y - H / 2, h.x + h.R, h.y, h.x + h.R + gg, h.y],
      [h.x - h.R - gg - W, h.y - H / 2, h.x - h.R, h.y, h.x - h.R - gg, h.y]);
    const area = (b, f) => Math.max(0, Math.min(b[2], f[2] + 8) - Math.max(b[0], f[0] - 8)) * Math.max(0, Math.min(b[3], f[3] + 8) - Math.max(b[1], f[1] - 8));
    const score = o => { const b = [o[0], o[1], o[0] + W, o[1] + H];
      return (inMap(b) ? 0 : 1e9) + fixed.reduce((a, f, k) => a + (k === i ? 0 : area(b, f)), 0) + (o[1] > h.y + h.R + g ? 50 : 0); };
    const pick = opts4.reduce((a, o) => score(o) < score(a) ? o : a);
    const ly = pick[1], lx = Math.min(Math.max(pick[0], 8), LABEL.W_MAP - W - 8);
    fixed.push([lx, ly, lx + W, ly + H]);
    nsSvg += `<circle cx="${h.x}" cy="${h.y}" r="${h.R}" fill="none" style="stroke:var(--red-mk)" stroke-opacity=".45" stroke-width="6"/>
      <circle cx="${h.x}" cy="${h.y}" r="${h.r}" style="fill:var(--red-mk);stroke:var(--red-mk)" fill-opacity=".22" stroke-opacity=".85" stroke-width="${i ? 8 : 10}"/>
      <line x1="${pick[2]}" y1="${pick[3]}" x2="${pick[4]}" y2="${pick[5]}" style="stroke:var(--red-mk)" stroke-width="6"/>`;
    const m = 102 * h.s;
    nsHtml += `<div class="lbl lbl-ns" style="left:${lx}px;top:${ly}px"><span>${esc(nm(t))}</span><span class="red">НС</span></div>
      ${mk.r(m, " map-mk", ` style="left:${h.x - m / 2}px;top:${h.y - m / 2}px"`)}`;
  });
  // Группы: поезда ближе 70 px (значки 73 px налезали бы друг на друга) к самому важному поезду группы сливаются в один значок;
  // потом сливаются и группы, чьи значки налезают друг на друга (ниже).
  // Значок группы – плашка с числом: все поезда группы по цветам, красные + жёлтые + серые («1+2+3»), или одно число одного цвета.
  // Подпись группы – по самому долгому опозданию: «Т-128 и ещё 2» над «+1:32».
  const pr = t => LV_RANK[lvOf(t)] * 1e6 + t.delay;
  const groups = [];
  for (const t of d.trains.filter(t => !isNs(t, nsl)).sort((a, b) => pr(b) - pr(a))) {
    const p = stOf(t), g = groups.find(g => Math.hypot(g.x - p.x, g.y - p.y) < 70);
    if (g) g.list.push(t); else groups.push({ id: t.id, x: p.x, y: p.y, list: [t] });
  }
  const fill = g => {
    g.list.sort((a, b) => pr(b) - pr(a));
    g.lead = g.list[0]; g.lv = lvOf(g.lead); g.red = g.list.filter(t => lvOf(t) === "r").length; g.amb = g.list.filter(t => lvOf(t) === "a").length;
    g.text = g.list.length > 1 ? `${nm(g.lead)} и ещё ${g.list.length - 1}` : nm(g.lead);
    g.gr = g.list.length - g.red - g.amb;
    g.parts = [[g.red, "red"], [g.amb, "amb"], [g.gr, "sec"]].filter(p => p[0]);
    const digits = g.list.length === 1 ? 0 : g.parts.map(p => p[0]).join("+").length;
    g.w = digits ? 40 + digits * 32 : 72.8;
  };
  groups.forEach(g => { fill(g); g.sx = g.x; g.sy = g.y; });
  // плашка с числом шире значка: если значки соседних групп налезают друг на друга (зазор меньше 8 px),
  // сначала значки раздвигаются (каждый не дальше MOVE px от своей станции и в пределах карты);
  // только если раздвинуть не вышло, группы сливаются в одну – у более важной; повторять, пока наложений нет
  const GAP = 8, MOVE = 48, HH = 36.4;
  const box = g => [g.x - g.w / 2, g.y - HH, g.x + g.w / 2, g.y + HH];
  const clash = (a, b) => { const p = box(a), q = box(b); return p[0] < q[2] + GAP && q[0] < p[2] + GAP && p[1] < q[3] + GAP && q[1] < p[3] + GAP; };
  const clamp = g => {
    const dx = g.x - g.sx, dy = g.y - g.sy, k = Math.hypot(dx, dy) > MOVE ? MOVE / Math.hypot(dx, dy) : 1;
    g.x = Math.min(Math.max(g.sx + dx * k, g.w / 2 + 4), 2360 - g.w / 2 - 4);
    g.y = Math.min(Math.max(g.sy + dy * k, HH + 4), 1410 - HH - 4);
  };
  const relax = () => {
    for (let it = 0; it < 80; it++) {
      let moved = false;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i], b = groups[j];
        if (!clash(a, b)) continue;
        const p = box(a), q = box(b);
        const ox = Math.min(p[2], q[2]) + GAP - Math.max(p[0], q[0]), oy = Math.min(p[3], q[3]) + GAP - Math.max(p[1], q[1]);
        // толкаем по оси меньшего перекрытия, поровну; совпавшие точки – по горизонтали
        if (ox <= oy) { const s = (a.x <= b.x ? -1 : 1) * (ox / 2 + 0.5); a.x += s; b.x -= s; }
        else { const s = (a.y <= b.y ? -1 : 1) * (oy / 2 + 0.5); a.y += s; b.y -= s; }
        clamp(a); clamp(b); moved = true;
      }
      if (!moved) return;
    }
  };
  for (let guard = 0; guard < 200; guard++) {
    relax();
    let pair = null;
    for (let i = 0; i < groups.length && !pair; i++) for (let j = i + 1; j < groups.length && !pair; j++) if (clash(groups[i], groups[j])) pair = [groups[i], groups[j]];
    if (!pair) break;
    const [keep, drop] = pr(pair[0].list[0]) >= pr(pair[1].list[0]) ? pair : [pair[1], pair[0]];
    keep.list.push(...drop.list); groups.splice(groups.indexOf(drop), 1); fill(keep);
    // после слияния все значки снова начинают со своих станций
    groups.forEach(g => { g.x = g.sx; g.y = g.sy; });
  }
  const dots = groups.map(g => ({ id: g.id, x: g.x, y: g.y, hw: g.w / 2 }));
  // в режиме НС подписаны только красные (жёлтые – только значки), иначе все
  const toLabel = groups.filter(g => !nsl.length || g.red);
  const want = toLabel.map(g => ({ id: g.id, w: opts.labelWidth({ id: g.text, speed: false, delay: g.lead.delay }), prio: pr(g.lead), loose: g.lv === "r" }));
  const res = layoutLabels({ dots, want, fixed, softFixed: halos.length, topLimit: nsl.length ? 175 : 12, seed: opts.seed || 1, budgetMs: opts.budgetMs || (want.length > 24 ? 2500 : 1500) });
  let lines = "", labels = "", marks = "";
  for (const g of groups) {
    const { x, y } = g, lv = g.lv, t = g.lead;
    // значок сдвинут от станции: тонкая ножка с точкой показывает, где поезд на самом деле
    if (Math.hypot(x - g.sx, y - g.sy) > 6) lines += `<line x1="${g.sx}" y1="${g.sy}" x2="${x}" y2="${y}" style="stroke:var(--sec)" stroke-width="3"/><circle cx="${g.sx}" cy="${g.sy}" r="6" style="fill:var(--sec)"/>`;
    // значок по шкале: красный квадрат, жёлтый треугольник, серая точка (опоздание в пределах нормы)
    if (g.list.length > 1) {
      const num = g.parts.map(p => `<b class="${p[1]}">${p[0]}</b>`).join("<i>+</i>");
      marks += `<span data-g="${esc(g.id)}" class="map-mk grp grp-${lv}" style="left:${x - g.w / 2}px;top:${y - 36.4}px;width:${g.w}px">${num}</span>`;
    } else marks += lv === "r" ? mk.r(72.8, " map-mk", ` data-g="${esc(g.id)}" style="left:${x - 36.4}px;top:${y - 36.4}px"`)
                 : lv === "a" ? mk.a(72.8, " map-mk", ` data-g="${esc(g.id)}" style="left:${x - 36.4}px;top:${y - 36.6}px"`)
                 : mk.n(72.8, " map-mk", ` data-g="${esc(g.id)}" style="left:${x - 36.4}px;top:${y - 36.4}px"`, 17);
    const p = res.placed[g.id];
    if (!p) continue;
    const c = lv === "r" ? "var(--red-mk)" : lv === "a" ? "var(--amb-mk)" : "var(--sec)";
    // выноска доходит до центра значка (значок рисуется поверх линии)
    const ex = x, ey = y;
    lines += `<line x1="${ex}" y1="${ey}" x2="${p.l[2]}" y2="${p.l[3]}" style="stroke:${c}" stroke-width="${lv === "r" ? 6 : 4}"/>`;
    labels += `<div class="lbl" style="left:${p.r[0]}px;top:${p.r[1]}px;width:${p.r[2] - p.r[0]}px"><span>${esc(g.text)}</span><span class="${LV_TXT[lv]}">${fmtDelay(t.delay)}</span></div>`;
  }
  return { html: `<img class="map-base" src="assets/${document.documentElement.dataset.theme === "light" ? "base_map_light" : "base_map"}.svg" width="2360" height="1410" alt="Карта сети: регионы закрашены по полигонам, линии – железные дороги">
    <svg class="map-svg" viewBox="0 0 2360 1410" aria-hidden="true">${nsSvg}${lines}</svg>${marks}${nsHtml}${labels}`,
    stats: { groupOf: Object.fromEntries(groups.flatMap(g => g.list.map(t => [t.id, g.id]))), groupSize: Object.fromEntries(groups.map(g => [g.id, g.list.length])),
      placedIds: Object.keys(res.placed), labeled: Object.keys(res.placed).length, marks: groups.length, grouped: groups.filter(g => g.list.length > 1).length, dropped: res.dropped, empty: res.empty, unfair: res.unfair || [], ms: Math.round(res.ms), total: d.trains.length } };
}

// Подгонка под размер зон при любых данных: длинный день недели сокращается,
// в боковых колонках лишняя погода снимается с конца (окна и предупреждения остаются).
const WD_SHORT = { "понедельник": "пн", "вторник": "вт", "среда": "ср", "четверг": "чт", "пятница": "пт", "суббота": "сб", "воскресенье": "вс" };
function fitZones(el) {
  const z1 = el.querySelector(".z1-in");
  if (z1 && z1.scrollWidth > 2166 - 88 - 28) {
    const p = el.querySelector(".z1-date p");
    p.textContent = p.textContent.replace(/[а-я]+$/, w => WD_SHORT[w] || w);
  }
  for (const col of el.querySelectorAll(".z7,.z8")) {
    let guard = 20;
    while (col.scrollHeight > col.clientHeight + 1 && guard--) {
      const w = [...col.querySelectorAll(".wx")].pop();
      if (!w) break;
      w.remove();
    }
    col.querySelectorAll(".card").forEach(c => { if (c.children.length === 1) c.insertAdjacentHTML("beforeend", '<p class="sec">без окон и предупреждений</p>'); });
  }
}

// mode: "norm" – штатный, "ns" – одна (главная) НС, "multi" – все НС из данных
export function nsList(d, mode) {
  const all = (Array.isArray(d.ns) ? d.ns : d.ns ? [d.ns] : []).filter(n => d.trains.some(t => t.id === n.train));
  return mode === "multi" ? all : mode === "ns" ? all.slice(0, 1) : [];
}

export function renderBoard(el, d, { mode, stations, labelWidth, seed }) {
  const byName = Object.fromEntries(stations.map(s => [s.name, s]));
  // станция – из каталога по имени или по координатам самого поезда (lat, lon) – так подходит любая база
  const own = new Map();
  const stOf0 = t => {
    if (t.lat != null && t.lon != null) {
      const k = t.id + "|" + t.lat + "|" + t.lon;
      if (!own.has(k)) {
        const st = placeStation({ name: t.station || t.id, short: String(t.station || "").slice(0, 11), lat: +t.lat, lon: +t.lon, poly: t.poly });
        // точка вне пяти полигонов (например, Якутия) – полигон ближайшей станции каталога
        if (!POLYS.includes(st.poly)) st.poly = stations.reduce((a, b) => Math.hypot(b.x - st.x, b.y - st.y) < Math.hypot(a.x - st.x, a.y - st.y) ? b : a).poly;
        own.set(k, st);
      }
      return own.get(k);
    }
    return byName[t.station] || { x: -100, y: -100, short: t.station, poly: "Окт" };
  };
  const stOf = t => stOf0(typeof t === "string" ? d.trains.find(x => x.id === t) || { station: "" } : t);
  const nsl = nsList(d, mode);
  const byPoly = Object.fromEntries(POLYS.map(p => [p, []]));
  for (const t of d.trains) byPoly[stOf(t).poly].push(t);
  const map = mapLayers(d, nsl, stOf, { labelWidth, seed });
  el.innerHTML = `${z1(d)}${z2(d, nsl, stOf)}${z3(d.trains, nsl)}
    <section class="z z4" aria-label="Карта опозданий"><div class="z4-in">${map.html}</div></section>
    ${z5(d, nsl, stOf)}${z6(d, nsl, byPoly, stOf)}
    ${side(d, nsl, ["Окт", "Моск", "Ю-З"], "z7")}${side(d, nsl, ["С-З", "Вост"], "z8")}`;
  el.classList.toggle("is-ns", nsl.length > 0);
  fitZones(el);
  return { ...map.stats, ns: nsl.length };
}
