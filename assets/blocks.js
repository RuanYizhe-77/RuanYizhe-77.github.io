/* 系统区后半的三个模块：驾驶舱实拍（两张，页签切换），与「产出」那一块的两张图。
   两张图都只用 data.js 里的作业记录（哪个课题、几点开始、几点结束、在哪台机器、是探针还是正式实验），不读任何作业的读数：
   · 作业在五台机器间流转：挑 38 天里开工作业最多的一天，照真实的起止时间放一遍；
   · 三个课题的实验累计：跑完的正式实验按结束时间累加，只画走势，不标数值。
   追问 10 之前这里还有作息图与增长曲线；那两张图连同页面收在 archive-v9/。 */
(function () {
'use strict';
const S0 = window.Site, $ = S0.$, $$ = S0.$$, COL = S0.COL, p2 = S0.p2, clamp = S0.clamp, MONO = S0.MONO, SANS = S0.SANS, t = S0.t;

/* ── 驾驶舱实拍：两张，都是深色的那一份 ── */
S0.module('#cockpit', (host) => {
  const SHOTS = {
    swimlane: { h: 1440, zh: '一小时的作业', en: 'An hour of jobs', alt: '驾驶舱的 run 泳道时间线：最近一小时里的每条作业一条横杠，蓝色在跑，绿色跑完。作业号、课题与机器名已换成通用标签。 The cockpit\'s run timeline: one bar per job in the last hour, blue while running, green when done. Job ids, project and machine names are replaced with generic labels.' },
    sessions: { h: 1288, zh: '谁醒着', en: 'Who is awake', alt: '驾驶舱「会话」页：在线、睡着、丢失、今日醒来四个计数，下面是一排会话卡。桌位与课题名已换成通用标签，派工内容与模型名已隐去。 The cockpit\'s sessions page: counters for online, asleep, lost and woken today, above a row of session cards. Desk and project names are replaced with generic labels; task contents and model names are hidden.' } };
  const im = $('#realImg'), keys = Object.keys(SHOTS); let key = keys[0];
  function set(k, quiet) { key = k; const sh = SHOTS[k]; im.dataset.asset = 'real/cockpit-' + k; im.setAttribute('height', sh.h); im.alt = sh.alt; S0.applyAssets(host);
    if (!quiet && !S0.REDUCED) { im.classList.remove('swap'); void im.offsetWidth; im.classList.add('swap'); }
    $('#realView').setAttribute('aria-labelledby', 'tab-' + k);
    /* 手机上这张图比屏宽、要横着滑：「一小时的作业」的色条都在右边，默认停在右端；「谁醒着」从左端看起 */
    { const v = $('#realView'), park = () => { if (v.scrollWidth > v.clientWidth + 4) v.scrollLeft = k === 'swimlane' ? v.scrollWidth : 0; }; park(); if (!im.complete) im.addEventListener('load', park, { once: true }); }
    $$('[role="tab"]', host).forEach((b) => { const on = b.dataset.k === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }); }
  host.addEventListener('click', (e) => { const b = e.target.closest('[role="tab"]'); if (b) set(b.dataset.k); });
  host.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const i = (keys.indexOf(key) + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length; set(keys[i]); $('#tab-' + keys[i]).focus(); e.preventDefault(); });
  set(key, true); window.__cockpit = { set, get key() { return key; }, keys };
});

const label = (c, s, x, y, font, col, align) => { c.font = font; c.fillStyle = col; c.textAlign = align || 'left'; c.fillText(s, x, y); };

/* ── 作业在五台机器间流转 ──
   一行一台机器，一条横杠一条作业：左端是开始，右端是结束，颜色是课题；细的是探针，粗的是正式实验。
   同一台机器上同时在跑的作业上下错开排（先到的占上面的空位）。「此刻」那根线从零点走到二十四点，线走过的才画出来。 */
S0.module('#flow', (host) => {
  const L = S0.L, R = L.runs, cv = $('canvas', host), clock = $('#flowClock'), TZ = L.tz_offset_h * 60, NN = L.nodes.length;
  /* 挑哪一天：按站点时间分天，开工的作业最多的那一个整天 */
  const lastMin = S0.END, days = Math.floor((lastMin + TZ) / 1440), perDay = new Array(days + 1).fill(0);
  for (const r of R) { const d = Math.floor((r[2] + TZ) / 1440); if (d >= 0 && d <= days) perDay[d]++; }
  let day = 1; for (let d = 1; d < days; d++) if (perDay[d] > perDay[day]) day = d;
  const W0 = day * 1440 - TZ, W1 = W0 + 1440;
  /* 这一天里跑过的作业，按机器分行，再排空位 */
  const rows = Array.from({ length: NN }, () => ({ jobs: [], slots: 0 }));
  R.filter((r) => r[2] < W1 && r[3] > W0 && r[6] >= 0 && r[6] < NN).sort((a, b) => a[2] - b[2]).forEach((r) => { const row = rows[r[6]], ends = row.ends || (row.ends = []); let k = ends.findIndex((e) => e <= r[2]); if (k < 0) k = ends.length; ends[k] = Math.max(r[3], r[2] + 1); row.jobs.push({ p: r[0], a: r[2], b: Math.max(r[3], r[2] + 0.5), formal: r[5] === 1, k }); row.slots = Math.max(row.slots, ends.length); });
  const total = rows.reduce((n, r) => n + r.jobs.length, 0);
  const LOOP = 20, HOLD = 2;   /* 一天放 20 秒，停 2 秒，再来 */
  let now = S0.REDUCED ? W1 : W0, frozen = S0.REDUCED, visible = false, lastTs = 0, clockKey = '';
  function draw() { const g = S0.fit(cv), c = g.ctx, w = g.w, h = g.h, narrow = w < 560, L0 = narrow ? 34 : 46, R0 = w - (narrow ? 10 : 16), top = 14, bot = h - 30, rowH = (bot - top) / NN, X = (m) => L0 + (clamp(m, W0, W1) - W0) / 1440 * (R0 - L0);
    c.clearRect(0, 0, w, h);
    /* 夜里（22 点到 6 点）垫一层底色；每六小时一根竖线 */
    c.fillStyle = COL.band; c.fillRect(X(W0), top, X(W0 + 360) - X(W0), bot - top); c.fillRect(X(W0 + 1320), top, X(W1) - X(W0 + 1320), bot - top);
    for (let hh = 0; hh <= 24; hh += 6) { const x = Math.round(X(W0 + hh * 60)) + 0.5; c.strokeStyle = COL.line; c.lineWidth = 1; c.beginPath(); c.moveTo(x, top); c.lineTo(x, bot); c.stroke();
      label(c, p2(hh % 24) + ':00', hh === 24 ? R0 : x, h - 10, '500 11px ' + MONO, COL.ink3, hh === 0 ? 'left' : hh === 24 ? 'right' : 'center'); }
    rows.forEach((row, n) => { const y0 = top + n * rowH; c.fillStyle = COL.line2; c.fillRect(L0, Math.round(y0 + rowH) - 0.5, R0 - L0, 1);
      label(c, 'N' + (n + 1), L0 - 10, y0 + rowH / 2 + 4, '600 11.5px ' + MONO, COL.ink2, 'right');
      const sh = Math.max(1.5, Math.min(7, (rowH - 10) / Math.max(1, row.slots)));
      for (const j of row.jobs) { if (j.a > now) continue; const x0 = X(j.a), x1 = X(Math.min(j.b, now)), live = j.b > now && now < W1, y = y0 + 5 + j.k * sh, bh = j.formal ? Math.max(1.5, sh - 1.5) : Math.max(1, sh * 0.42);
        c.globalAlpha = j.formal ? (live ? 1 : 0.86) : (live ? 0.9 : 0.5); c.fillStyle = COL.p[j.p]; c.fillRect(x0, y + (sh - 1.5 - bh) / 2, Math.max(1.2, x1 - x0), bh);
        if (live) { c.globalAlpha = 1; c.fillStyle = COL.ink; c.fillRect(x1 - 1, y + (sh - 1.5 - bh) / 2 - 0.5, 2, bh + 1); } } c.globalAlpha = 1; });
    if (now < W1) { const x = Math.round(X(now)) + 0.5; c.strokeStyle = COL.ink; c.lineWidth = 1; c.beginPath(); c.moveTo(x, top - 6); c.lineTo(x, bot); c.stroke(); c.fillStyle = COL.ink; c.beginPath(); c.arc(x, top - 6, 2.6, 0, 6.3); c.fill(); }
    if (clock) { const s = S0.site(Math.min(now, W1 - 1)), key = S0.fmtMD(s) + ' ' + S0.fmtHM(s); if (key !== clockKey) { clockKey = key; clock.textContent = key; } } }
  function loop(ts) { const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0); lastTs = ts;
    if (visible && !frozen) { now += dt * 1440 / LOOP; if (now > W1 + 1440 * HOLD / LOOP) now = W0; draw(); }
    requestAnimationFrame(loop); }
  S0.visible(host, (v) => { visible = v; if (v) draw(); });
  S0.onResize(draw); S0.onFonts(draw); S0.onLang(draw); draw(); if (!S0.REDUCED) requestAnimationFrame(loop);
  window.__flow = { day: S0.fmtMD(S0.site(W0 + 720)), jobs: total, rows: rows.map((r) => r.jobs.length), slots: rows.map((r) => r.slots),
    at(frac) { frozen = true; now = W0 + clamp(frac, 0, 1) * 1440; draw(); }, resume() { frozen = false; }, get frac() { return (clamp(now, W0, W1) - W0) / 1440; }, clock: () => clock ? clock.textContent : '' };
});

/* ── 三个课题的实验累计：只看走势，不带数值 ──
   横轴是这 38 天，纵轴是跑完的正式实验的累计条数，三条线共用一个刻度，所以谁多谁少看得出来；轴上不标数，线上也不标数。 */
S0.module('#trend', (host) => {
  const L = S0.L, R = L.runs, cv = $('canvas', host), END = S0.END, NB = 228, step = END / NB;   /* 四小时一格 */
  const cum = [0, 1, 2].map(() => new Float32Array(NB + 1));
  for (const r of R) { if (r[5] !== 1 || r[4] !== 0) continue; const b = clamp(Math.ceil(r[3] / step), 0, NB); cum[r[0]][b]++; }
  for (let p = 0; p < 3; p++) for (let b = 1; b <= NB; b++) cum[p][b] += cum[p][b - 1];
  const top = Math.max(cum[0][NB], cum[1][NB], cum[2][NB]) || 1, first = cum.map((a) => { let b = 0; while (b < NB && a[b] === 0) b++; return b; });
  let prog = S0.REDUCED ? 1 : 0, started = false, t0 = 0;
  function draw() { const g = S0.fit(cv), c = g.ctx, w = g.w, h = g.h, L0 = 16, R0 = w - 34, y0 = 20, y1 = h - 30, X = (b) => L0 + b / NB * (R0 - L0), Y = (v) => y1 - v / top * (y1 - y0);
    c.clearRect(0, 0, w, h); c.fillStyle = COL.line2; c.fillRect(L0, y1, R0 - L0, 1);
    for (let k = 1; k <= 3; k++) { c.fillStyle = COL.line; c.fillRect(L0, Math.round(y1 - (y1 - y0) * k / 3), R0 - L0, 1); }
    const nb = Math.round(NB * prog);
    for (let p = 0; p < 3; p++) { if (nb <= first[p]) continue; const a = cum[p];
      c.beginPath(); c.moveTo(X(first[p]), Y(0)); for (let b = first[p]; b <= nb; b++) c.lineTo(X(b), Y(a[b])); c.lineTo(X(nb), Y(0)); c.closePath(); c.fillStyle = S0.rgba(COL.p[p], 0.09); c.fill();
      c.beginPath(); for (let b = first[p]; b <= nb; b++) { if (b === first[p]) c.moveTo(X(b), Y(a[b])); else c.lineTo(X(b), Y(a[b])); } c.strokeStyle = COL.p[p]; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();
      c.fillStyle = COL.p[p]; c.beginPath(); c.arc(X(nb), Y(a[nb]), 3, 0, 6.3); c.fill();
      if (prog >= 1) label(c, 'ABC'[p], R0 + 10, Y(a[NB]) + 4, '600 12px ' + MONO, COL.p[p]); }
    /* 两头的日期照数据自己的写法（UTC），与上面色带那一行「10-21 → 11-28」是同一种 */
    label(c, L.t0.slice(5, 10), L0, h - 10, '500 11px ' + MONO, COL.ink3); label(c, L.as_of.slice(5, 10), R0, h - 10, '500 11px ' + MONO, COL.ink3, 'right'); }
  function tick(ts) { if (!t0) t0 = ts; prog = Math.min(1, (ts - t0) / 2600); prog = 1 - Math.pow(1 - prog, 3); draw(); if (prog < 1) requestAnimationFrame(tick); else prog = 1; }
  S0.visible(host, (v) => { if (v && !started && !S0.REDUCED) { started = true; requestAnimationFrame(tick); } });
  S0.onResize(draw); S0.onFonts(draw); draw();
  window.__trend = { finish() { started = true; prog = 1; draw(); }, get prog() { return prog; }, order: () => [0, 1, 2].map((p) => first[p]), shape: () => cum.map((a) => [a[Math.round(NB / 2)] / top, a[NB] / top].map((v) => Math.round(v * 1000) / 1000)) };
});
})();
