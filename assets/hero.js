/* 全自主科研系统那一块的开头：系统在场图 ＋ 38 天时间带。搬自原型（prototype/app.js），画法没改，只是拆成了一个模块；
   七页时期它是首页的首屏，点色带会去「工作流」页的回放。现在整站只有一页、没有回放，色带只留悬停：指到哪一小时，上面的图就回到哪一小时。
   追问 10 起全站中英对照：这里写出来的字（头像下面的称呼、悬停卡、时刻那一行）都跟着语言开关走。
   线、光点与机器在 scene.js；头像是驾驶舱的原样标记（avatars.js），这里负责摆到位置上、照记录换状态。
   画面上没有摆出来的动效：会动的每一样都对着 data.js 里的一条记录。 */
(function () {
'use strict';
const S0 = window.Site;
S0.module('#scene', function () {
const { L, AV, COL, REDUCED, $, clamp, p2, nf, rgba, fit, dur, site, fmtMD, fmtHM, isNight, DOW, MONO, END, t, pair, roleEn } = S0, H = L.hourly, host = $('.lab-hero');
const { nightT, dayT } = S0.pickTimes();
const sceneEl = $('#scene'), mapEl = $('#map'), castLayer = $('#castLayer'), mapTip = $('#mapTip');
const scene = window.LabScene.create(sceneEl, L, { colors: () => COL });
/* 从那个凌晨开场：PI 三个多小时没写信、机器最忙的一刻 */
let heroT = nightT, heroFrozen = false, heroCapKey = '', castSize = 0, tipWho = '', tipPlate = -1;
const HERO_SPEED = 8; /* 每秒走 8 分钟：光点一个一个看得清 */
const heroEl = { clock: $('#heroClock'), dn: $('#heroDn'), run: $('#heroRun') };
const who = {}, pulse = (st) => st === 'awake' ? t('醒着', 'awake') : st === 'asleep' ? t('睡着', 'asleep') : t('课题还没开始', 'project not started');
const whoName = S0.whoName;
/* 头像是页面元素：位置照在场图的坐标摆，大小只用驾驶舱有的那几档 */
function buildCast() { const w = sceneEl.getBoundingClientRect().width, size = w >= 540 ? 48 : w >= 400 ? 32 : 24; if (!w || size === castSize) return; castSize = size;
  castLayer.innerHTML = scene.ORDER.map((id) => { const n = scene.NODES[id]; return '<div class="who" data-id="' + id + '" tabindex="0" style="left:' + (n.x / window.LabScene.W * 100).toFixed(3) + '%;top:' + (n.y / window.LabScene.H * 100).toFixed(3) + '%">' + AV.html(id, size, 'asleep', { title: false, label: whoName(id) }) + '<span class="lab">' + (roleEn(n.zh) === n.zh ? n.zh : pair(n.zh, roleEn(n.zh))) + '</span></div>'; }).join('');
  castLayer.querySelectorAll('.who').forEach((el) => { who[el.dataset.id] = { el, av: el.firstElementChild, st: '' }; }); syncCast(); }
function syncCast() { for (const id of scene.ORDER) { const w = who[id], st = scene.state(id); if (w && st !== w.st) { w.st = st; AV.set(w.av, st); w.el.dataset.state = st; } } }
function heroCap() { const s = site(heroT), n = (scene.S.occ || []).reduce((a, b) => a + b.length, 0), key = fmtHM(s).slice(0, 4) + n; if (key === heroCapKey) return; heroCapKey = key;
  heroEl.clock.textContent = fmtMD(s) + ' ' + fmtHM(s); const hh = s.hh; heroEl.dn.textContent = hh >= 7 && hh < 18 ? t('白班', 'day shift') : hh >= 18 && hh < 22 ? t('傍晚', 'evening') : hh < 5 || hh >= 22 ? t('夜班', 'night shift') : t('清晨', 'early morning'); heroEl.run.textContent = t(n + ' 张卡在跑', n + ' cards running'); }
/* 悬停卡只有一行，贴在头像正下方（机器的贴在正上方），刚好落在两排之间的空里：不盖住别的角色 */
const tick = (p) => p >= 0 ? '<i style="background:' + COL.p[p] + '"></i>' : '';
/* 提示卡：第一行是名字、那句话（中文；只看英文时是英文），后面可以跟几个小格；中英对照时英文那句话另起一行、淡一档 */
const tipRows = (head, zh, en, extra) => '<div class="r">' + head + '<span>' + (S0.lang === 'en' ? en : zh) + '</span>' + (extra || '') + '</div>' + (S0.lang === 'both' ? '<div class="r e" lang="en"><span>' + en + '</span></div>' : '');
const PULSE = { awake: ['醒着', 'awake'], asleep: ['睡着', 'asleep'], unknown: ['课题还没开始', 'project not started'] };
function whoTip(id) { const i = scene.info(id), ps = PULSE[i.state] || PULSE.unknown;
  const last = (en) => i.state === 'unknown' ? '' : ' · ' + (i.last == null ? (en ? 'no messages yet' : '还没有收发过信') : en ? 'last message ' + (i.last < 1 ? 'just now' : S0.durEn(i.last) + ' ago') : '上一封信 ' + (i.last < 1 ? '刚刚' : S0.durZh(i.last) + '前'));
  return tipRows('<b>' + tick(i.p) + whoName(id) + '</b>', ps[0] + last(false), ps[1] + last(true)); }
function plateTip(n) { const q = scene.plateInfo(n), by = [0, 1, 2].filter((p) => q.by[p]).map((p) => '<span>' + tick(p) + 'ABC'[p] + ' ' + q.by[p] + '</span>').join('');
  /* 分母不是这台机器的总卡数，是 38 天里我们在它上面同时用到过的最多卡数，所以写成「最多同时」 */
  const zh = (q.cap ? q.used + ' 张在跑 · 最多同时 ' + q.cap + ' 张' : '本机，只跑 CPU') + (q.cpu ? ' · CPU 作业 ' + q.cpu + ' 条' : ''), en = (q.cap ? q.used + ' GPUs busy · peak ' + q.cap : 'local, CPU only') + (q.cpu ? ' · CPU jobs ' + q.cpu : '');
  return tipRows('<b>' + q.name + '</b>', zh, en, by); }
function showMapTip(html, cx, y, above) { mapTip.innerHTML = html; mapTip.classList.add('on'); mapTip.style.left = '0px'; mapTip.style.top = '0px';   /* 先挪回左上角再量：停在右边时可用的宽度变窄，量出来的宽不准 */
  const W = mapEl.clientWidth, tw = mapTip.offsetWidth, th = mapTip.offsetHeight;
  mapTip.style.left = clamp(cx - tw / 2, 6, W - tw - 6) + 'px'; mapTip.style.top = (above ? y - th - 8 : y) + 'px'; }
function hideMapTip() { tipWho = ''; tipPlate = -1; scene.S.hover = -1; mapTip.classList.remove('on'); }
function showWho(id) { const w = who[id]; if (!w) return; tipWho = id; tipPlate = -1; scene.S.hover = -1; const r = mapEl.getBoundingClientRect(), b = w.el.getBoundingClientRect(), lab = w.el.querySelector('.lab'), under = lab ? lab.getBoundingClientRect().bottom : b.bottom + 14;   /* 排在头像下面那行称呼的下面 */
  showMapTip(whoTip(id), (b.left + b.right) / 2 - r.left, under - r.top + 5); }
function showPlate(n) { const b = scene.plateBox(n), k = sceneEl.clientWidth / window.LabScene.W; tipPlate = n; tipWho = ''; scene.S.hover = n; showMapTip(plateTip(n), (b[0] + b[2] / 2) * k, b[1] * k, true); }
castLayer.addEventListener('pointerover', (e) => { const el = e.target.closest('.who'); if (el && el.dataset.id !== tipWho) showWho(el.dataset.id); });
castLayer.addEventListener('pointerout', (e) => { const el = e.target.closest('.who'); if (el && !el.contains(e.relatedTarget)) hideMapTip(); });
castLayer.addEventListener('focusin', (e) => { const el = e.target.closest('.who'); if (el) showWho(el.dataset.id); });
castLayer.addEventListener('focusout', hideMapTip);
castLayer.addEventListener('click', (e) => { const el = e.target.closest('.who'); if (el) showWho(el.dataset.id); });
sceneEl.addEventListener('pointermove', (e) => { const h = scene.hit(e.clientX, e.clientY); if (!h) { if (tipPlate >= 0) hideMapTip(); return; } if (h.plate !== tipPlate) showPlate(h.plate); });
sceneEl.addEventListener('click', (e) => { const h = scene.hit(e.clientX, e.clientY); if (h) showPlate(h.plate); else hideMapTip(); });
sceneEl.addEventListener('pointerleave', () => { if (tipPlate >= 0) hideMapTip(); });

/* ── 38 天的时间带 ── */
const strip = $('#strip'), stripTip = $('#stripTip');
let stripStatic = null, stripGeo = null, stripHover = -1, stripProg = REDUCED ? 1 : 0, heroVisible = true;
function stripLayout() { const { w, h } = fit(strip); const pad = Math.max(20, Math.min(80, w * 0.055), w / 2 - 641), top = 26, bottom = 24;   /* 与样式表里的 --pad 同一个算法 */
  const gw = w - pad * 2, N = H.hours, colW = gw / N, bin = Math.max(1, Math.ceil(1.25 / colW)); return { w, h, pad, top, bottom, gw, N, colW, bin, laneH: (h - top - bottom) / 3 }; }
function buildStrip() { const g = stripGeo = stripLayout(), d = Math.min(window.devicePixelRatio || 1, 2.5); if (!g.w) return;
  const off = document.createElement('canvas'); off.width = Math.round(g.w * d); off.height = Math.round(g.h * d); const c = off.getContext('2d'); c.scale(d, d);
  c.fillStyle = COL.band;
  for (let hI = 0; hI < g.N; hI++) { const hh = (hI + L.tz_offset_h) % 24; if (isNight(hh)) c.fillRect(g.pad + hI * g.colW, g.top - 4, g.colW + 0.6, g.h - g.top - g.bottom + 8); }
  let maxR = 1, maxM = 1; const nb = Math.ceil(g.N / g.bin), R = [0, 1, 2].map(() => new Float32Array(nb)), M = [0, 1, 2].map(() => new Float32Array(nb));
  for (let p = 0; p < 3; p++) for (let hI = 0; hI < g.N; hI++) { const b = (hI / g.bin) | 0; R[p][b] += H.runs_submitted[p][hI]; M[p][b] += H.letters[p][hI]; }
  for (let p = 0; p < 3; p++) for (let b = 0; b < nb; b++) { maxR = Math.max(maxR, R[p][b]); maxM = Math.max(maxM, M[p][b]); }
  const lw = Math.max(1, g.colW * g.bin * 0.7);
  for (let p = 0; p < 3; p++) { const mid = g.top + g.laneH * (p + 0.5); c.fillStyle = COL.line; c.fillRect(g.pad, mid - 0.5, g.gw, 1);
    for (let b = 0; b < nb; b++) { const x = g.pad + (b + 0.5) * g.bin * g.colW - lw / 2, up = Math.sqrt(R[p][b] / maxR) * g.laneH * 0.47, dn = Math.sqrt(M[p][b] / maxM) * g.laneH * 0.4;
      if (up > 0.3) { c.fillStyle = COL.p[p]; c.fillRect(x, mid - 1.5 - up, lw, up); } if (dn > 0.3) { c.fillStyle = rgba(COL.p[p], 0.4); c.fillRect(x, mid + 1.5, lw, dn); } }
    c.font = '600 11px ' + MONO; c.fillStyle = COL.p[p]; c.textBaseline = 'middle'; c.textAlign = 'right'; c.fillText('ABC'[p], g.pad - (g.pad >= 40 ? 14 : 7), mid); }
  c.font = '11px ' + MONO; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; const every = g.w < 560 ? 14 : 7;
  for (let day = 0; day * 24 < g.N; day += every) { const off0 = (day * 24 + (24 - L.tz_offset_h) % 24), x = g.pad + (off0 / g.N) * g.gw, s = site(off0 * 60);
    c.fillStyle = COL.line2; c.fillRect(x, g.top - 4, 1, g.h - g.top - g.bottom + 8); c.fillStyle = COL.ink3; c.fillText(fmtMD(s), x + 6, g.h - 7); }
  stripStatic = off; }
function drawStrip() { if (!stripStatic) buildStrip(); if (!stripStatic) return; const { ctx, w, h } = fit(strip), g = stripGeo; ctx.clearRect(0, 0, w, h);
  const cut = g.pad + g.gw * stripProg; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, stripProg >= 1 ? w : cut, h); ctx.clip(); ctx.drawImage(stripStatic, 0, 0, w, h); ctx.restore();
  /* 此刻：一根细线，身后拖一小段渐暗 */
  const x = stripProg < 1 ? cut : g.pad + (heroT / 60) * g.colW, grd = ctx.createLinearGradient(x - 56, 0, x, 0); grd.addColorStop(0, rgba(COL.ink, 0)); grd.addColorStop(1, rgba(COL.ink, 0.1));
  ctx.fillStyle = grd; ctx.fillRect(x - 56, g.top - 4, 56, h - g.top - g.bottom + 8); ctx.fillStyle = COL.ink; ctx.fillRect(x - 0.5, g.top - 8, 1, h - g.top - g.bottom + 14); ctx.beginPath(); ctx.arc(x, g.top - 9, 2.6, 0, 6.3); ctx.fill(); }
function stripHourAt(clientX) { const r = strip.getBoundingClientRect(), g = stripGeo; return clamp(Math.floor((clientX - r.left - g.pad) / g.colW), 0, g.N - 1); }
function showStripTip(hI, clientX) { const s = site(hI * 60), g = stripGeo; let gpu = 0; const rows = [];
  /* 第一行写两列数各是什么（中英对照时两种都写），下面三行只写数 */
  rows.push(['', t('作业', 'jobs') + ' · ' + t('信', 'msgs')]);
  for (let p = 0; p < 3; p++) { gpu += H.gpu_busy[p][hI]; rows.push(['<i style="background:' + COL.p[p] + '"></i>' + L.projects[p], H.runs_submitted[p][hI] + ' · ' + H.letters[p][hI]]); }
  rows.push([t('占用的 GPU（均值）', 'GPUs busy (mean)'), gpu.toFixed(1)]);
  stripTip.innerHTML = S0.card('h5', fmtMD(s) + ' ' + DOW[s.dow] + ' ' + p2(s.hh) + ':00', -1, rows, (isNight(s.hh) ? t('夜里', 'night') + ' · ' : '') + t('上面的图回到了这一小时', 'the map above shows this hour')); stripTip.classList.add('on');
  stripTip.style.left = '0px'; const r = strip.getBoundingClientRect(), tw = stripTip.offsetWidth; let lx = clientX - r.left + 14; if (lx + tw > r.width - 8) lx = clientX - r.left - tw - 14;
  stripTip.style.left = Math.max(8, lx) + 'px'; stripTip.style.top = (g.top - 4 - (g.h < 190 ? stripTip.offsetHeight - 20 : 0)) + 'px'; }
const stripAt = (e) => { if (!stripGeo) return; stripHover = stripHourAt(e.clientX); showStripTip(stripHover, e.clientX); };
strip.addEventListener('pointermove', stripAt); strip.addEventListener('pointerdown', stripAt);   /* 触屏上没有悬停：点一下也算 */
strip.addEventListener('pointerleave', () => { stripHover = -1; stripTip.classList.remove('on'); });

/* ── 循环 ── */
let lastTs = 0, introDone = false;
function loop(ts) { const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0); lastTs = ts;
  if (heroVisible) { if (stripProg < 1) stripProg = Math.min(1, stripProg + 0.012);
    if (!heroFrozen) { if (stripHover >= 0) heroT = stripHover * 60 + ((ts / 1000 * 10) % 60); else if (!REDUCED) heroT = heroT + dt * HERO_SPEED >= END ? 0 : heroT + dt * HERO_SPEED;
      scene.setTime(heroT); scene.step(dt); scene.draw(); syncCast(); heroCap();
      if (tipWho && (ts | 0) % 500 < 17) mapTip.innerHTML = whoTip(tipWho); else if (tipPlate >= 0 && (ts | 0) % 500 < 17) mapTip.innerHTML = plateTip(tipPlate); }
    drawStrip(); }
  requestAnimationFrame(loop); }
S0.visible(host, (v) => { heroVisible = v; });
const rebuild = () => { stripStatic = null; castSize = 0; buildCast(); };
S0.onResize(rebuild); S0.onFonts(rebuild); S0.onTheme(() => { stripStatic = null; });
S0.onLang(() => { castSize = 0; buildCast(); heroCapKey = ''; heroCap(); hideMapTip(); stripHover = -1; stripTip.classList.remove('on'); drawStrip(); });   /* 开着的提示卡是上一种语言写的，收起来 */
/* 数字从零走到位：减速收尾，不回弹。这一块不在首屏了，所以等它第一次滚进视野再走 */
function countUp() { host.querySelectorAll('[data-count]').forEach((n) => { const to = +n.dataset.count, t0 = performance.now(); (function tk(now) { if (introDone) return; const k = Math.min(1, (now - t0) / 1400), e = 1 - Math.pow(1 - k, 4); n.textContent = nf(to * e); if (k < 1) requestAnimationFrame(tk); })(t0); }); }
if (!REDUCED && 'IntersectionObserver' in window) { const ro = host.querySelector('.readout'), cio = new IntersectionObserver((es) => { if (es[0].isIntersecting) { cio.disconnect(); countUp(); } }, { threshold: 0.4 }); if (ro) cio.observe(ro); }
scene.setTime(heroT, true); buildCast(); AV.crowd(); requestAnimationFrame(loop);

/* 自测与截图用的钩子 */
window.__hero = { scene, who, nightT, dayT, get t() { return heroT; },
  at(t, id, plate) { heroFrozen = true; heroT = t; scene.setTime(t - 26, true); for (let i = 0; i < 195; i++) { scene.setTime(t - 26 + i * (26 / 195)); scene.step(1 / 60); } castSize = 0; buildCast(); hideMapTip(); scene.draw(); syncCast(); heroCapKey = ''; heroCap(); drawStrip(); if (id) showWho(id); else if (plate != null) { showPlate(plate); scene.draw(); } },
  resume() { heroFrozen = false; },
  finishIntro() { introDone = true; document.documentElement.classList.add('still'); document.querySelectorAll('[data-count]').forEach((n) => { n.textContent = nf(+n.dataset.count); }); stripProg = 1; document.querySelectorAll('.reveal').forEach((n) => { n.style.transition = 'none'; n.classList.add('in'); }); stripHover = -1; drawStrip(); },
  hoverStrip(frac) { if (frac < 0) { stripHover = -1; stripTip.classList.remove('on'); drawStrip(); return -1; } const g = stripGeo, r = strip.getBoundingClientRect(), hI = clamp(Math.floor(frac * g.N), 0, g.N - 1); stripHover = hI; showStripTip(hI, r.left + g.pad + (hI + 0.5) * g.colW); return hI; },
  tip: () => mapTip.classList.contains('on') ? mapTip.textContent : '', stripTip: () => stripTip.classList.contains('on') ? stripTip.textContent : '' };
});
})();
