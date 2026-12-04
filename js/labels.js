// Раскладка подписей поездов на карте Z4 (перенос geo/labels.py).
// Правило: подпись в два этажа стоит в общей сетке рядов карты (шаг 46 px) над или под своим поездом;
// выноска – отрезок от верха или низа значка к краю подписи. Подписи не перекрывают друг друга и значки,
// выноски не пересекаются и не идут через чужие значки, подписи и занятые зоны (ореол НС).
// Поиск с минимумом конфликтов; если за отведённое время раскладки нет, подпись самого младшего
// поезда снимается (значок остаётся) и поиск продолжается.

// ряды подписей – сетка с шагом 46 px (четверть высоты подписи с зазором): подписи выровнены по общим линиям,
// но могут встать ближе к своему поезду, чем при шаге в целую подпись
const W_MAP = 2360, H_MAP = 1410, LH = 180, GAP = 4, MARGIN = 8, MK = 37, SHIFT = 1000, STEP = 24, PER_ROW = 30, ROW_STEP = 46;

function hit(a, b, m) {
  return a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;
}
// отрезок (без концов) проходит через прямоугольник r, расширенный на 6 по x
function leadHits(l, r) {
  const x1 = l[0], y1 = l[1], dx = l[2] - x1, dy = l[3] - y1;
  let t0 = 0.02, t1 = 0.98;
  const pq = [[-dx, x1 - (r[0] - 6)], [dx, r[2] + 6 - x1], [-dy, y1 - r[1]], [dy, r[3] - y1]];
  for (const [p, q] of pq) {
    if (p === 0) { if (q <= 0) return false; }
    else {
      const v = q / p;
      if (p < 0) { if (v > t0) t0 = v; } else if (v < t1) t1 = v;
      if (t0 >= t1) return false;
    }
  }
  return true;
}
function cross(a, b) {
  const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = o(b[0], b[1], b[2], b[3], a[0], a[1]), d2 = o(b[0], b[1], b[2], b[3], a[2], a[3]);
  const d3 = o(a[0], a[1], a[2], a[3], b[0], b[1]), d4 = o(a[0], a[1], a[2], a[3], b[2], b[3]);
  return (d1 > 0) !== (d2 > 0) && (d3 > 0) !== (d4 > 0);
}
// совместимы ли два места разных поездов
function pairOk(c1, c2) {
  return !(hit(c1.r, c2.r, MARGIN) || leadHits(c1.l, c2.r) || leadHits(c2.l, c1.r) || cross(c1.l, c2.l));
}

// мулберри: воспроизводимый случайный поток
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * dots: [{id, x, y, hw?}] – все значки на карте (подписанные и нет); hw – половина ширины значка (группа шире);
 * want: [{id, w, prio}] – кого подписать, ширина подписи, приоритет (больше – важнее);
 * fixed: [[x0,y0,x1,y1]] – занятые зоны; первые softFixed из них (ореолы НС) запасная выноска (loose) может пересечь;
 * topLimit – верх первого ряда.
 * Возвращает {placed: {id: {r, l}}, dropped: [id], ms}.
 */
export function layoutLabels({ dots, want, fixed = [], softFixed = 0, topLimit = 12, seed = 1, budgetMs = 2500, rowStep = ROW_STEP, shift = SHIFT, perRow = PER_ROW }) {
  const t0 = performance.now();
  const rnd = rng(seed);
  const pos = Object.fromEntries(dots.map(d => [d.id, d]));
  const marks = dots.map(d => ({ id: d.id, r: [d.x - (d.hw || MK), d.y - MK, d.x + (d.hw || MK), d.y + MK] }));
  const grid = [];
  for (let y = topLimit; y <= H_MAP - MARGIN - LH; y += rowStep) grid.push(y);

  function okStatic(id, r, l, loose) {
    let bad = false;
    for (const m of marks) {
      if (hit(r, m.r, 6)) return false;
      if (!loose && m.id !== id && leadHits(l, [m.r[0] + 6, m.r[1], m.r[2] - 6, m.r[3]])) return false;
    }
    fixed.forEach((f, k) => { if (hit(r, f, MARGIN) || (!(loose && k < softFixed) && leadHits(l, f))) bad = true; });
    if (bad) return false;
    return true;
  }
  function domain(t, loose = false) {
    const { x, y } = pos[t.id], w = t.w, all = [];
    for (const ry of grid) {
      let sy, ay, dist;
      if (ry + LH <= y - MK - MARGIN) { sy = y - MK; ay = ry + LH; dist = sy - ay; }
      else if (ry >= y + MK + MARGIN) { sy = y + MK; ay = ry; dist = ry - sy; }
      else continue;
      const row = [];
      for (let L = x - w - shift; L < x + shift; L += STEP) {
        if (L < MARGIN || L + w > W_MAP - MARGIN) continue;
        const ax = Math.min(Math.max(x, L + 24), L + w - 24);
        const c = { cost: dist * 6 + Math.abs(ax - x) * 3 + Math.abs(L + 24 - x) * 0.2,
                    r: [L, ry, L + w, ry + LH], l: [x, sy, ax, ay] };
        if (okStatic(t.id, c.r, c.l, loose)) row.push(c);
      }
      row.sort((a, b) => a.cost - b.cost);
      all.push(...row.slice(0, perRow));
    }
    return all.sort((a, b) => a.cost - b.cost);
  }

  // если места нет совсем (значок зажат соседями сверху и снизу), выноске разрешено пройти под чужим значком:
  // лучше линия под значком, чем красный поезд без подписи
  // у подписей с флагом loose (красные) такие места есть всегда как запасные: дороже обычных, берутся, когда обычные заняты
  let items = want.map(t => {
    const D = domain(t);
    if (D.length && !t.loose) return { ...t, D };
    const key = c => c.r.join(","), have = new Set(D.map(key));
    const extra = domain(t, true).filter(c => !have.has(key(c))).map(c => ({ ...c, cost: c.cost + 3000 }));
    return { ...t, D: [...D, ...extra] };
  });
  const empty = items.filter(t => !t.D.length).map(t => t.id);
  const byId = Object.fromEntries(items.map(t => [t.id, t]));
  const dropped = items.filter(t => !t.D.length).map(t => t.id);

  // Строгий приоритет: подпись без места пробует встать на свободное место, а если его нет –
  // вытеснить до четырёх подписей с меньшим опозданием (они потом сами ищут свободное место).
  // Так поезд с большим опозданием не остаётся без подписи из-за поезда с меньшим.
  function finish(sel) {
    const pending = dropped.map(id => byId[id]).filter(t => t.D.length);
    const freeFor = c => Object.values(sel).every(o => pairOk(c, o));
    for (let guard = 0; pending.length && guard < 300 && performance.now() - t0 < budgetMs + 1000; guard++) {
      pending.sort((a, b) => b.prio - a.prio);
      const t = pending.shift();
      let c = t.D.find(freeFor);
      if (!c) for (const cand of t.D.slice(0, 200)) {
        const conf = Object.keys(sel).filter(u => !pairOk(cand, sel[u]));
        if (conf.length <= 4 && conf.every(u => byId[u].prio < t.prio)) {
          conf.forEach(u => { delete sel[u]; pending.push(byId[u]); });
          c = cand; break;
        }
      }
      // место занято одной-двумя подписями важнее: пробуем пересадить их на другие места; пересаженная может
      // вытеснить только подписи менее важные, чем t (они уходят в очередь), – берём вариант с наименьшим вытеснением
      if (!c) {
        let best = null;
        for (const cand of t.D.slice(0, 200)) {
          const all = Object.keys(sel).filter(u => !pairOk(cand, sel[u]));
          const conf = all.filter(u => byId[u].prio >= t.prio), lo = all.filter(u => byId[u].prio < t.prio);
          if (!conf.length || conf.length > 2 || lo.length > 4) continue;
          const rest = Object.keys(sel).filter(u => !all.includes(u));
          const moves = {}, bump = new Set(lo);
          for (const u of conf) {
            let pick = null, pickBump = null;
            for (const c2 of byId[u].D) {
              if (!pairOk(c2, cand) || Object.values(moves).some(o => !pairOk(c2, o))) continue;
              const b = rest.filter(x => !pairOk(c2, sel[x]));
              if (b.some(x => byId[x].prio >= t.prio)) continue;
              if (!pick || b.length < pickBump.length) { pick = c2; pickBump = b; if (!b.length) break; }
            }
            if (!pick) break;
            moves[u] = pick; pickBump.forEach(x => bump.add(x));
          }
          if (Object.keys(moves).length !== conf.length) continue;
          if (!best || bump.size < best.bump.size) best = { cand, moves, bump };
          if (!bump.size) break;
        }
        if (best) {
          best.bump.forEach(x => { delete sel[x]; pending.push(byId[x]); });
          Object.assign(sel, best.moves); c = best.cand;
        }
      }
      if (c) sel[t.id] = c;
    }
    const placed = {};
    for (const [id, c] of Object.entries(sel)) placed[id] = { r: c.r, l: c.l };
    const lost = want.map(t => t.id).filter(id => !sel[id]);
    // проверка правила: у снятой подписи нет места, где ей мешали бы только подписи с меньшим опозданием
    const unfair = lost.filter(id => byId[id].D.some(c => Object.keys(sel).every(u => pairOk(c, sel[u]) || byId[u].prio < byId[id].prio)));
    return { placed, dropped: lost, unfair, empty, ms: performance.now() - t0 };
  }
  items = items.filter(t => t.D.length);

  let start = {};   // места с прошлого круга: поиск продолжается с них, а не с нуля
  for (let round = 0; ; round++) {
    const n = items.length;
    if (!n) return finish({});
    const cur = items.map(t => start[t.id] || 0);
    const cnt = items.map(t => new Int16Array(t.D.length));
    const apply = (u, ci, s) => {
      const cu = items[u].D[ci];
      for (let t = 0; t < n; t++) {
        if (t === u) continue;
        const D = items[t].D, row = cnt[t];
        for (let i = 0; i < D.length; i++) if (!pairOk(cu, D[i])) row[i] += s;
      }
    };
    for (let u = 0; u < n; u++) apply(u, cur[u], 1);
    let best = null, firstAt = null;
    const roundBudget = round ? 250 : budgetMs / 2;
    const roundStart = performance.now();
    for (let step = 0; ; step++) {
      const now = performance.now();
      if (now - roundStart > roundBudget || (firstAt && now - firstAt > 300)) break;
      const bad = [];
      for (let t = 0; t < n; t++) if (cnt[t][cur[t]] > 0) bad.push(t);
      if (!bad.length) {
        let total = 0;
        for (let t = 0; t < n; t++) total += items[t].D[cur[t]].cost;
        if (!best || total < best.total) best = { total, cur: cur.slice() };
        if (!firstAt) firstAt = now;
        for (let t = 0; t < n; t++) bad.push(t);   // всё сошлось – пробуем удешевить
      }
      const t = bad[Math.floor(rnd() * bad.length)];
      const row = cnt[t];
      let ni;
      if (rnd() < 0.05) ni = Math.floor(rnd() * row.length);
      else {
        let m = Infinity;
        for (let i = 0; i < row.length; i++) if (row[i] < m) m = row[i];
        const opts = [];
        for (let i = 0; i < row.length; i++) if (row[i] === m) opts.push(i);
        ni = rnd() < 0.7 ? opts[0] : opts[Math.floor(rnd() * opts.length)];   // D отсортирован по цене
      }
      if (best && cnt[t][ni] > 0) continue;   // после первой раскладки конфликтов не добавляем
      if (ni !== cur[t]) { apply(t, cur[t], -1); cur[t] = ni; apply(t, ni, 1); }
    }
    if (best) {
      const sel = {};
      items.forEach((t, i) => { sel[t.id] = t.D[best.cur[i]]; });
      return finish(sel);
    }
    // не разложилось: снять подписи младших из конфликтных – треть за круг; когда время вышло,
    // снимаются все конфликтные, и оставшиеся подписи уже стоят без конфликтов
    const conflicted = items.filter((t, i) => cnt[i][cur[i]] > 0).sort((a, b) => a.prio - b.prio);
    const over = performance.now() - t0 > budgetMs;
    const victims = new Set(conflicted.slice(0, over ? conflicted.length : Math.ceil(conflicted.length / 3)).map(t => t.id));
    items.forEach((t, i) => { start[t.id] = cur[i]; });
    dropped.push(...victims);
    items = items.filter(t => !victims.has(t.id));
  }
}

export const LABEL = { LH, MK, W_MAP, H_MAP };
