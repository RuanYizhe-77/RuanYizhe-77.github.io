/* 系统在场图：一张照真实记录在动的组织图。首屏与数据流短片用的是这同一个文件。
   画面上会动的东西全部来自 data.js，没有一样是摆的：
   · 细光点 = 这一刻前后落盘的一封信，沿着「谁写给谁」的那条线走；带课题色的等回话，素色的是周知；
   · 线变亮 = 这条线上刚走过信，过两秒暗回去；
   · 机器上亮着的格子 = 此刻被占着的一张 GPU，颜色是课题；
   · 头像外圈在呼吸 = 这个角色最近收发过信（醒着）；不动 = 睡着。PI 是人，只有自己写了信才算醒着。
   头像本身不在这里画：网页上是驾驶舱的原样标记叠在画布上（avatars.js），短片里是同一批头像的位图。
   不由数据决定的只有版式：线的位置、圆角、间距。 */
(function (root) {
'use strict';
const W = 640, HH = 470;
const COLX = [262, 400, 538], LX = 72, RVX = 166, ROW1 = 126, ROW2 = 250, RAIL = 58, MID = 192, BUS = 330, PY = 350, PH = 86, HALF = 30, LAB = 18, X0 = 22, X1 = W - 22;
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const rgba = (h, a) => { const c = hexRgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
const mix = (a, b, k) => { const A = hexRgb(a), B = hexRgb(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ')'; };
const mixa = (a, b, k, al) => { const A = hexRgb(a), B = hexRgb(b); return 'rgba(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ',' + al + ')'; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function lower(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; }
/* 折线：拐角处倒一个小圆角，全图同一个半径 */
function poly(c, pts, r) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i++) c.arcTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r); const e = pts[pts.length - 1]; c.lineTo(e[0], e[1]); }
/* 夜里的程度：0 白天，1 深夜（只用来定 PI 那一栏的说明文字，不画太阳月亮） */
const nightK = (hr) => hr < 5 ? 1 : hr < 7.4 ? 1 - (hr - 5) / 2.4 : hr < 17.2 ? 0 : hr < 20 ? (hr - 17.2) / 2.8 : 1;
const DEF = { line: '#20242d', line2: '#2f3541', ink: '#f2f3f5', ink2: '#b9bfc9', ink3: '#8a919d', ink4: '#5b626e', surface: '#13161c', surface2: '#1a1e26', p: ['#5b9cf6', '#f0894d', '#3cc4a4'], day: false,
  ring: { gold: '#f6d578', silver: '#dceaff', brass: '#e8c787', steel: '#b1d7e5' }, quiet: '#b5c0d0' };

function create(canvas, L, opt) {
  opt = opt || {};
  const TZ = L.tz_offset_h * 60, END = Math.round((Date.parse(L.as_of) - Date.parse(L.t0)) / 60000);
  const msgs = L.msgs, msgT = msgs.map((m) => m[1]), first = L.agg.project_first_hour.map((h) => h * 60);
  /* 九个角色：PI、监理、复核各一位；三个课题各一位主任、一位研究员 */
  const NODES = {}, ORDER = [];
  const add = (id, x, y, role, p, zh, finish) => { NODES[id] = { id, x, y, role, p, zh, finish, t: [], sent: [], flash: -9 }; ORDER.push(id); };
  add('pi', LX, ROW1, 0, -1, 'PI', 'gold'); add('sup', LX, ROW2, 1, -1, '监理', 'silver'); add('rev', RVX, ROW2, 4, -1, '复核', 'steel');
  for (let p = 0; p < 3; p++) { add('dir' + 'ABC'[p], COLX[p], ROW1, 2, p, '主任', 'brass'); add('res' + 'ABC'[p], COLX[p], ROW2, 3, p, '研究员', 'steel'); }
  const nodeOf = (role, p) => role === 0 ? 'pi' : role === 1 ? 'sup' : role === 4 ? 'rev' : role === 2 ? 'dir' + 'ABC'[p] : role === 3 ? 'res' + 'ABC'[p] : null;
  /* 谁醒着：AI 角色收到信会被叫醒，所以收信也算；PI 只有自己写了信才算（夜里寄给 PI 的信只是留在桌上） */
  msgs.forEach((m) => { const a = nodeOf(m[2], m[0]), b = nodeOf(m[3], m[0]); if (a) { NODES[a].t.push(m[1]); NODES[a].sent.push(m[1]); } if (b && b !== a && m[3] !== 0) NODES[b].t.push(m[1]); });
  const WIN = [150, 90, 45, 45, 60];
  /* 作业 */
  const runs = []; L.runs.forEach((r) => { if (r[2] == null || r[6] < 0) return; runs.push({ p: r[0], st: r[2], en: r[3] == null ? (r[4] === 4 ? END : r[2]) : Math.max(r[3], r[2]), g: r[7], node: r[6], bad: r[4] === 1, live: r[4] === 4 }); });   /* live：数据截止那一刻还在跑的，终点记成 END，但在 END 那一刻它仍算在跑 */
  runs.sort((a, b) => a.st - b.st); const runT = runs.map((r) => r.st);
  const BK = 360, NB = Math.ceil((END + 1) / BK) + 1, buckets = Array.from({ length: NB }, () => []);
  runs.forEach((r) => { const a = Math.max(0, Math.floor(r.st / BK)), b = Math.min(NB - 1, Math.floor(r.en / BK)); for (let k = a; k <= b; k++) buckets[k].push(r); });
  const NN = L.nodes.length;
  const cap = L.nodes.map((_, n) => { const ev = []; runs.forEach((r) => { if (r.node === n && r.g) { ev.push([r.st, r.g]); ev.push([r.en, -r.g]); } }); ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let c = 0, m = 0; ev.forEach((e) => { c += e[1]; if (c > m) m = c; }); return m; });
  const PW = (X1 - X0 - (NN - 1) * 10) / NN, plateX = (n) => X0 + n * (PW + 10), plateCx = (n) => plateX(n) + PW / 2;
  const S = { t: 0, clk: 0, dots: [], rip: [], heat: {}, slot: cap.map((c) => new Array(Math.max(1, c)).fill(0)), slotP: cap.map((c) => new Array(Math.max(1, c)).fill(0)), occ: L.nodes.map(() => []), cpu: new Array(NN).fill(0), hover: -1 };

  /* 一封信走哪条线 */
  const top = (n) => [n.x, n.y - HALF - 4], bot = (n) => [n.x, n.y + HALF + LAB + 2];
  function route(a, b) {
    const A = NODES[a], B = NODES[b]; let pts = null, key = null;
    const up = (n) => [top(n), [n.x, RAIL]], viaRail = (from, to) => { const s = from.id === 'sup' ? [[from.x - HALF - 4, from.y], [X0, from.y], [X0, RAIL]] : up(from); return s.concat([[to.x, RAIL], top(to)]); };
    const high = (n) => n.role <= 1, col = (n) => n.role === 2 || n.role === 3;
    if (high(A) && B.role === 2) { pts = viaRail(A, B); key = 'rail' + B.p; }
    else if (A.role === 2 && high(B)) { pts = viaRail(B, A).reverse(); key = 'rail' + A.p; }
    else if (A.role === 2 && B.role === 3) { pts = [bot(A), top(B)]; key = 'col' + A.p; }
    else if (A.role === 3 && B.role === 2) { pts = [top(A), bot(B)]; key = 'col' + A.p; }
    else if (A.role === 4 && col(B)) { pts = [top(A), [A.x, MID], [B.x, MID], B.role === 2 ? bot(B) : top(B)]; key = 'mid' + B.p; }
    else if (col(A) && B.role === 4) { pts = [A.role === 2 ? bot(A) : top(A), [A.x, MID], [B.x, MID], top(B)]; key = 'mid' + A.p; }
    else if (A.role === 3 && high(B)) { const D = NODES['dir' + 'ABC'[A.p]]; pts = [top(A), bot(D)].concat(viaRail(B, D).reverse()); key = 'rail' + A.p; }
    else if (high(A) && B.role === 3) { const D = NODES['dir' + 'ABC'[B.p]]; pts = viaRail(A, D).concat([bot(D), top(B)]); key = 'rail' + B.p; }
    return pts && { pts, key };
  }
  function measure(pts) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return cum; }
  function at(d, u) { const s = clamp(u, 0, 1) * d.cum[d.cum.length - 1]; let i = 1; while (i < d.cum.length - 1 && d.cum[i] < s) i++; const k = (s - d.cum[i - 1]) / Math.max(1e-6, d.cum[i] - d.cum[i - 1]); return [d.pts[i - 1][0] + (d.pts[i][0] - d.pts[i - 1][0]) * k, d.pts[i - 1][1] + (d.pts[i][1] - d.pts[i - 1][1]) * k]; }
  function spawn(pts, key, p, ask, to, i, kind) { const cum = measure(pts), len = cum[cum.length - 1]; S.dots.push({ pts, cum, key, p, ask, to, kind, age: 0, dur: clamp(len / 300, 0.55, 1.5) + (i % 5) * 0.05 }); if (key) S.heat[key] = 1; if (S.dots.length > 16) S.dots.shift(); }
  function letter(i, quiet) { const m = msgs[i], a = nodeOf(m[2], m[0]), b = nodeOf(m[3], m[0]); if (!a || quiet) return;
    if (!b || a === b) { S.rip.push({ id: a, p: m[0], ask: m[4], age: 0, big: !b }); if (S.rip.length > 12) S.rip.shift(); return; }
    const r = route(a, b); if (r) spawn(r.pts, r.key, m[0], m[4], b, i, 'msg'); }
  function job(i, quiet) { const r = runs[i]; if (quiet) return; const A = NODES['res' + 'ABC'[r.p]], cx = plateCx(r.node); spawn([bot(A), [A.x, BUS], [cx, BUS], [cx, PY]], 'job' + r.p, r.p, 1, -1 - r.node, i, 'job'); }
  function setTime(t, jump) { t = clamp(t, 0, END); const prev = S.t; S.t = t;
    if (jump || t < prev || t - prev > 240) { S.dots.length = 0; S.rip.length = 0; S.heat = {}; const i1 = lower(msgT, t + 0.001); for (let i = Math.max(lower(msgT, t - 30), i1 - 4); i < i1; i++) { letter(i); const d = S.dots[S.dots.length - 1]; if (d) d.age = ((i1 - i) / 5) * d.dur; } return; }
    const i0 = lower(msgT, prev + 0.001), i1 = lower(msgT, t + 0.001), n = i1 - i0, stepI = Math.max(1, Math.ceil(n / 4)); for (let i = i0; i < i1; i++) letter(i, (i - i0) % stepI !== 0);
    const j0 = lower(runT, prev + 0.001), j1 = lower(runT, t + 0.001), jn = j1 - j0, stepJ = Math.max(1, Math.ceil(jn / 2)); for (let j = j0; j < j1; j++) job(j, (j - j0) % stepJ !== 0); }
  function step(dt) { S.clk += dt;
    for (const d of S.dots) { d.age += dt; if (d.age >= d.dur && !d.done) { d.done = true; if (typeof d.to === 'string') { NODES[d.to].flash = S.clk; NODES[d.to].flashP = d.ask ? d.p : -1; } } }
    S.dots = S.dots.filter((d) => d.age < d.dur + 0.35); for (const r of S.rip) r.age += dt; S.rip = S.rip.filter((r) => r.age < 0.9);
    for (const k in S.heat) { S.heat[k] *= Math.exp(-dt * 1.3); if (S.heat[k] < 0.01) delete S.heat[k]; }
    const b = buckets[clamp(Math.floor(S.t / BK), 0, NB - 1)], occ = L.nodes.map(() => []), cpu = new Array(NN).fill(0);
    for (const r of b) if (r.st <= S.t && (r.en > S.t || r.live)) { if (r.g) for (let q = 0; q < r.g; q++) occ[r.node].push(r.p); else cpu[r.node]++; }
    S.occ = occ; S.cpu = cpu;
    S.slot.forEach((arr, n) => arr.forEach((v, q) => { const on = q < occ[n].length; if (on) S.slotP[n][q] = occ[n][q]; arr[q] = v + ((on ? 1 : 0) - v) * Math.min(1, dt * 5); })); }
  /* 一个角色此刻的状态：没起跑的课题记「未知」，其余按最近有没有收发信分醒着 / 睡着 */
  function stateAt(id, t) { const n = NODES[id]; if (n.p >= 0 && t < first[n.p] - 20) return 'unknown'; const a = n.role === 0 ? n.sent : n.t; return lower(a, t + 0.001) - lower(a, t - WIN[n.role]) > 0 ? 'awake' : 'asleep'; }
  const state = (id) => stateAt(id, S.t);
  function infoAt(id, t) { const n = NODES[id], a = n.t, i = lower(a, t + 0.001); return { id, zh: n.zh, p: n.p, role: n.role, state: stateAt(id, t), last: i > 0 ? t - a[i - 1] : null, sent24: lower(n.sent, t + 0.001) - lower(n.sent, t - 1440), seen24: i - lower(a, t - 1440) }; }
  const info = (id) => infoAt(id, S.t);
  function plateInfo(n) { const by = [0, 0, 0]; (S.occ[n] || []).forEach((p) => by[p]++); return { n, name: L.nodes[n], cap: cap[n], used: (S.occ[n] || []).length, by, cpu: S.cpu[n] || 0 }; }

  function paint(c, C, ts) {
    C = C || (opt.colors ? opt.colors() : DEF); ts = ts || 1; const h = S.heat, sprite = opt.sprite, dayk = C.day ? 1 : 0;
    const F = (px, w) => (w || '500') + ' ' + (px * ts).toFixed(1) + 'px ' + (opt.mono || '"JetBrains Mono Variable","Noto Sans SC Variable",monospace');
    const FS = (px, w) => (w || '500') + ' ' + (px * ts).toFixed(1) + 'px ' + (opt.sans || '"Inter Variable","Noto Sans SC Variable",sans-serif');
    const started = (p) => S.t >= first[p] - 20;
    c.lineCap = 'round'; c.lineJoin = 'round';
    /* ── 线：平时是一根细线，走过信的那一段渐亮，过两秒暗回去 ── */
    const link = (pts, heat, p) => { const k = clamp(heat || 0, 0, 1); c.lineWidth = 1 + k * 0.6; c.strokeStyle = k > 0.02 && p >= 0 ? mix(C.line2, C.p[p], k * 0.85) : k > 0.02 ? mix(C.line2, C.ink2, k * 0.7) : C.line2; poly(c, pts, 6); c.stroke(); };
    const railH = Math.max(h.rail0 || 0, h.rail1 || 0, h.rail2 || 0), midH = Math.max(h.mid0 || 0, h.mid1 || 0, h.mid2 || 0), jobH = Math.max(h.job0 || 0, h.job1 || 0, h.job2 || 0);
    link([[LX - HALF - 4, ROW2], [X0, ROW2], [X0, RAIL], [COLX[2], RAIL]], railH * 0.5, -1);
    link([[LX, ROW1 - HALF - 4], [LX, RAIL]], railH * 0.5, -1);
    link([[RVX, ROW2 - HALF - 4], [RVX, MID], [COLX[2], MID]], midH * 0.6, -1);
    link([[X0, BUS], [X1, BUS]], jobH * 0.4, -1);
    for (let p = 0; p < 3; p++) { const on = started(p); c.globalAlpha = on ? 1 : 0.4;
      link([[COLX[p], RAIL], [COLX[p], ROW1 - HALF - 4]], h['rail' + p], p);
      link([[COLX[p], ROW1 + HALF + LAB + 2], [COLX[p], ROW2 - HALF - 4]], Math.max(h['col' + p] || 0, h['mid' + p] || 0), p);
      link([[COLX[p], ROW2 + HALF + LAB + 2], [COLX[p], BUS]], h['job' + p], p); c.globalAlpha = 1;
      /* 课题的名字与一根课题色的短线 */
      c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = F(10.5, '600'); c.fillStyle = on ? C.ink2 : C.ink4; c.fillText(L.projects[p].toUpperCase(), COLX[p], RAIL - 22);
      c.fillStyle = on ? C.p[p] : C.line2; c.fillRect(COLX[p] - 15, RAIL - 15, 30, 2); }
    for (let n = 0; n < NN; n++) link([[plateCx(n), BUS], [plateCx(n), PY]], 0, -1);
    /* 线的交点：一个小圆点，说明这里是接上的 */
    c.fillStyle = C.line2; [[LX, RAIL], [COLX[0], RAIL], [COLX[1], RAIL], [COLX[0], MID], [COLX[1], MID], [COLX[2], MID], [COLX[0], BUS], [COLX[1], BUS], [COLX[2], BUS]].forEach((q) => { c.beginPath(); c.arc(q[0], q[1], 1.7, 0, 6.3); c.fill(); });

    /* ── 机器：一块细线描边的板，上面一排 GPU 格。被占着的格子渐亮成课题色 ── */
    for (let n = 0; n < NN; n++) { const x = plateX(n), hov = S.hover === n;
      const g = c.createLinearGradient(0, PY, 0, PY + PH); g.addColorStop(0, C.surface2); g.addColorStop(1, C.surface); c.fillStyle = g; rr(c, x, PY, PW, PH, 10); c.fill();
      c.lineWidth = 1; c.strokeStyle = hov ? C.ink3 : C.line2; rr(c, x + 0.5, PY + 0.5, PW - 1, PH - 1, 10); c.stroke();
      c.fillStyle = rgba(C.ink, dayk ? 0.5 : 0.07); c.fillRect(x + 11, PY + 1, PW - 22, 1);                      /* 上沿一道很淡的高光 */
      const used = S.occ[n].length, big = ts > 1.35;
      c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.font = F(10.5, '600'); c.fillStyle = C.ink2; c.fillText(big ? 'N' + (n + 1) : L.nodes[n].toUpperCase(), x + 12, PY + 13 + 9 * ts);
      c.textAlign = 'right'; c.font = F(10, '500'); c.fillStyle = used || S.cpu[n] ? C.ink : C.ink4; c.fillText(cap[n] ? used + '/' + cap[n] : 'CPU ' + S.cpu[n], x + PW - 12, PY + 13 + 9 * ts);
      if (cap[n]) { const gap = 3, cw = Math.min(11, (PW - 24 - (cap[n] - 1) * gap) / cap[n]), ch = 18, cy = PY + PH - 14 - ch;
        for (let q = 0; q < cap[n]; q++) { const cx = x + 12 + q * (cw + gap), v = S.slot[n][q], col = C.p[S.slotP[n][q]];
          c.fillStyle = rgba(C.ink, dayk ? 0.05 : 0.045); rr(c, cx, cy, cw, ch, 2.5); c.fill(); c.lineWidth = 1; c.strokeStyle = C.line2; rr(c, cx + 0.5, cy + 0.5, cw - 1, ch - 1, 2.5); c.stroke();
          if (v > 0.02) { c.save(); c.globalAlpha = v; if (!dayk) { c.shadowColor = col; c.shadowBlur = 9; } const cg = c.createLinearGradient(0, cy, 0, cy + ch); cg.addColorStop(0, mix(col, '#ffffff', 0.28)); cg.addColorStop(0.5, col); cg.addColorStop(1, mix(col, '#000000', 0.18)); c.fillStyle = cg; rr(c, cx, cy, cw, ch, 2.5); c.fill(); c.restore(); } } }
      else { const k = Math.min(S.cpu[n], 14); for (let q = 0; q < 14; q++) { c.fillStyle = q < k ? C.ink2 : C.line2; c.fillRect(x + 12 + q * 6, PY + PH - 14 - (q < k ? 12 : 6), 2, q < k ? 12 : 6); } } }

    /* ── 广播与自言自语：从这个角色身边散开的一圈细线 ── */
    for (const r of S.rip) { const n = NODES[r.id], k = r.age / 0.9, e = 1 - Math.pow(1 - k, 3), s = HALF + 3 + e * (r.big ? 16 : 8); c.lineWidth = 1; c.strokeStyle = rgba(r.ask ? C.p[r.p] : C.ink2, (1 - k) * 0.6); rr(c, n.x - s, n.y - 4 - s, s * 2, s * 2, s * 0.42); c.stroke(); }
    /* ── 信到了：收信人身边亮一下 ── */
    ORDER.forEach((id) => { const n = NODES[id], k = (S.clk - n.flash) / 0.7; if (k < 0 || k >= 1) return; const s = HALF - 2 + k * 6; c.lineWidth = 1.2; c.strokeStyle = rgba(n.flashP >= 0 ? C.p[n.flashP] : C.ink, (1 - k) * 0.75); rr(c, n.x - s, n.y - 4 - s, s * 2, s * 2, s * 0.42); c.stroke(); });
    /* ── 细光点：一封信，或一条刚交出去的作业 ── */
    for (const d of S.dots) { const u = ease(clamp(d.age / d.dur, 0, 1)), fade = (d.age > d.dur ? 1 - (d.age - d.dur) / 0.35 : Math.min(1, d.age / 0.12)) * (dayk ? 0.8 : 1), col = d.ask ? C.p[d.p] : dayk ? C.ink3 : C.ink;
      const N = 12, tail = 0.26; c.lineWidth = d.kind === 'job' ? 1.2 : 1.6;
      for (let i = 0; i < N; i++) { const u1 = u - tail * (1 - i / N), u2 = u - tail * (1 - (i + 1) / N); if (u2 <= 0) continue; const a = at(d, Math.max(0, u1)), b = at(d, u2); c.strokeStyle = rgba(col, fade * 0.75 * Math.pow((i + 1) / N, 1.6)); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      const q = at(d, u), R = d.kind === 'job' ? 6 : 9, g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], R); g.addColorStop(0, rgba(col, (dayk ? 0.3 : 0.55) * fade)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], R, 0, 6.3); c.fill();
      c.fillStyle = dayk ? rgba(col, fade) : mixa(col, '#ffffff', 0.6, fade); c.beginPath(); c.arc(q[0], q[1], d.kind === 'job' ? 1.6 : 2.2, 0, 6.3); c.fill(); }

    /* ── 头像：只有短片在画布上画（位图）；网页上是叠在画布上的真标记，这一段跳过 ── */
    if (sprite) ORDER.forEach((id) => { const n = NODES[id], st = state(id), im = sprite(id, st), dim = st === 'unknown';
      c.globalAlpha = dim ? 0.3 : 1; if (im && im.naturalWidth) { const D = HALF * 2 * (1 + 2 * (opt.spritePad || 0)); c.drawImage(im, n.x - D / 2, n.y - D / 2, D, D); }
      if (!dim) { const per = st === 'awake' ? 1.6 : 3, ph = (S.clk % per) / per, e = (1 - Math.cos(2 * Math.PI * ph)) / 2, sc = st === 'awake' ? 1 + 0.15 * e : 1 + 0.025 * e, al = st === 'awake' ? 0.9 - 0.6 * e : 1 - 0.2 * e, s = 26 * sc;
        c.lineWidth = 1.25; c.strokeStyle = rgba(st === 'awake' ? (C.ring[n.finish] || C.ink2) : C.quiet, al); rr(c, n.x - s, n.y - 4 - s, s * 2, s * 2, s * 0.48); c.stroke(); }
      c.globalAlpha = dim ? 0.45 : 1; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = FS(10.5, st === 'awake' ? '600' : '500'); c.fillStyle = st === 'awake' ? C.ink : C.ink3; c.fillText(n.zh, n.x, n.y + HALF + 13); c.globalAlpha = 1; });
  }
  function draw() { const r = canvas.getBoundingClientRect(), d = Math.min(root.devicePixelRatio || 1, 2.5), w = Math.round(r.width), hh = Math.round(r.height); if (!w) return;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(hh * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(hh * d); }
    const c = canvas.getContext('2d'), sc = w / W; c.setTransform(d * sc, 0, 0, d * sc, 0, 0); c.clearRect(0, 0, W, HH); paint(c, null, clamp(0.92 / sc, 1, 1.9)); }
  /* 指针落在哪台机器上（头像是页面元素，自己接事件） */
  function hit(cx, cy) { const r = canvas.getBoundingClientRect(), x = (cx - r.left) / r.width * W, y = (cy - r.top) / r.height * HH; if (y < PY || y > PY + PH) return null; for (let n = 0; n < NN; n++) if (x >= plateX(n) && x <= plateX(n) + PW) return { plate: n }; return null; }
  return { S, END, NODES, ORDER, first, cap, nodeOf, setTime, step, draw, paint, hit, state, stateAt, info, infoAt, plateInfo, plateBox: (n) => [plateX(n), PY, PW, PH] };
}
root.LabScene = { create, W, H: HH, nightK, HALF };
})(window);
