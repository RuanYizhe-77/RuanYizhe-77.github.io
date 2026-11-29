/* 整站公用的一层：语言开关、颜色、顶栏与手机菜单、图片与模块的登记。无依赖。
   追问 10 起没有昼夜开关：个人区是浅色的，系统区是深色的，都写在样式表里；画布上的颜色读的是 :root 上那套深色。
   整站只有一页，导航是页内的锚点，由浏览器自己跳；这里只管顶栏的样子、标出读到了哪一段。
   两种版本共用这一份：
   · 文件夹版：index.html 加 assets/，<body data-mode="multi">，图片是相对路径；
   · 单文件版：样式、脚本、图片全部内联在一个 HTML 里，<body data-mode="single">，图片从 window.SITE_ASSETS 里取。
   各个会动的模块（在场图、短片、驾驶舱实拍、升级史的图）各在自己的文件里，用 Site.module(选择器, 初始化函数) 登记，开门时一起初始化。 */
(function () {
'use strict';
const root = document.documentElement, body = document.body;
const SINGLE = body.dataset.mode === 'single';
const L = window.LAB || null, AV = window.AV || null;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const p2 = (n) => String(n).padStart(2, '0');
const nf = (n) => Math.round(n).toLocaleString('en-US');
function lower(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < x) lo = mid + 1; else hi = mid; } return lo; }
function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
function roundRect(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function fit(c) { const r = c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2.5), w = Math.round(r.width), h = Math.round(r.height);
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const ctx = c.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); return { ctx, w, h, d }; }
/* ── 语言：zh、en 或 both（两种都显示，默认）。页面上成对的文字由样式表按 <html data-lang> 藏掉一种；脚本自己写出来的字用 t(中文, 英文) 取 ── */
let LANG = 'both';
const t = (zh, en, sep) => LANG === 'zh' ? zh : LANG === 'en' ? en : zh + (sep == null ? ' ' : sep) + en;
/* 成对的标记：两种都显示时，中文在前，英文跟在后面（样式表管主次） */
const pair = (zh, en) => LANG === 'zh' ? zh : LANG === 'en' ? en : '<span class="zh">' + zh + '</span><span class="en" lang="en">' + en + '</span>';
const durZh = (m) => { if (m < 1) return '不到 1 分钟'; if (m < 60) return Math.round(m) + ' 分钟'; const h = Math.floor(m / 60), r = Math.round(m % 60); return h + ' 小时' + (r ? ' ' + r + ' 分' : ''); };
const durEn = (m) => { if (m < 1) return '<1 min'; if (m < 60) return Math.round(m) + ' min'; const h = Math.floor(m / 60), r = Math.round(m % 60); return h + ' h' + (r ? ' ' + r + ' min' : ''); };
function dur(m) { return LANG === 'en' ? durEn(m) : durZh(m); }
const DOW_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW = new Proxy([], { get: (o, k) => LANG === 'en' ? DOW_EN[k] : LANG === 'zh' || DOW_EN[k] == null ? DOW_ZH[k] : DOW_ZH[k] + ' ' + DOW_EN[k] });   /* 中英对照时两种都写：周一 Mon */
const ROLE_EN = { 'PI': 'PI', '监理': 'Supervisor', '主任': 'Director', '研究员': 'Researcher', '复核': 'Reviewer', '写手': 'Writer', '施工': 'Builder', '协调器': 'Coordinator' };
const roleEn = (zh) => ROLE_EN[zh] || zh;
const MONO = '"JetBrains Mono Variable","Noto Sans SC Variable",monospace', SANS = '"Inter Variable","Noto Sans SC Variable",sans-serif';

/* ── 颜色：从样式表里读，换主题时重读 ── */
const COL = {};
function readCols() { const cs = getComputedStyle(root), V = (n) => cs.getPropertyValue(n).trim();
  Object.assign(COL, { p: [V('--pA'), V('--pB'), V('--pC')], ink: V('--ink'), ink2: V('--ink-2'), ink3: V('--ink-3'), ink4: V('--ink-4'), line: V('--line'), line2: V('--line-2'),
    accent: V('--accent'), onAccent: V('--on-accent'), bg: V('--bg'), surface: V('--surface'), surface2: V('--surface-2'), band: V('--night-band'), gold: V('--gold'), day: false,
    ring: { gold: V('--av-gold-active'), silver: V('--av-silver-active'), brass: V('--av-brass-active'), steel: V('--av-steel-active') }, quiet: V('--av-quiet') }); }

/* ── 真实记录的时间：数据里的分钟数 ↔ 站点时间 ── */
const T0 = L ? Date.parse(L.t0) : 0, TZ = L ? L.tz_offset_h * 60 : 0, END = L ? Math.round((Date.parse(L.as_of) - T0) / 60000) : 0;
function site(min) { const d = new Date(T0 + (min + TZ) * 60000); return { mo: d.getUTCMonth() + 1, da: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes(), dow: d.getUTCDay() }; }
const fmtMD = (s) => p2(s.mo) + '-' + p2(s.da), fmtHM = (s) => p2(s.hh) + ':' + p2(s.mm);
const isNight = (hh) => hh >= 22 || hh < 6;
/* 两个开场时刻：一个 PI 至少三小时没写信、机器最忙的凌晨；一个人与机器都在忙的白天（在场图与短片同一条规则） */
let picks = null;
function pickTimes() { if (picks || !L) return picks; const H = L.hourly, piT = []; L.msgs.forEach((m) => { if (m[2] === 0) piT.push(m[1]); });
  let nightT = 0, dayT = 0, best = -1;
  for (let hI = 24; hI < H.hours - 24; hI++) { const hh = (hI + L.tz_offset_h) % 24; if (hh < 1 || hh > 4) continue; const t = hI * 60 + 30; if (lower(piT, t + 40) - lower(piT, t - 180) > 0) continue;
    let v = 0; for (let p = 0; p < 3; p++) v += H.gpu_busy[p][hI] * 3 + H.runs_submitted[p][hI] + H.letters[p][hI] * 0.5; if (v > best) { best = v; nightT = t; } }
  best = -1;
  for (let hI = 24; hI < H.hours - 24; hI++) { const hh = (hI + L.tz_offset_h) % 24; if (hh < 10 || hh > 16) continue; const t = hI * 60 + 30; if (lower(piT, t + 1) - lower(piT, t - 50) < 1) continue;
    let v = 0, np = 0; for (let p = 0; p < 3; p++) { v += H.gpu_busy[p][hI] * 3 + H.runs_submitted[p][hI] + H.letters[p][hI] * 0.5; if (H.letters[p][hI] > 3) np++; } v *= 1 + np * 0.25; if (v > best) { best = v; dayT = t; } }
  picks = { nightT, dayT, piT }; return picks; }
const whoName = (id) => { const w = AV.who[id], r = LANG === 'en' ? roleEn(w.zh) : LANG === 'zh' || roleEn(w.zh) === w.zh ? w.zh : w.zh + ' ' + roleEn(w.zh); return r + (w.p != null ? ' · ' + (L ? L.projects[w.p] : 'Project ' + 'ABC'[w.p]) : ''); };

/* ── 登记处 ── */
const mods = [], hooks = { theme: [], resize: [], fonts: [], lang: [] };
const on = (k) => (fn) => { hooks[k].push(fn); };
const emit = (k, a, b) => hooks[k].forEach((fn) => { try { fn(a, b); } catch (e) { console.error(e); } });
function initModules() { for (const m of mods) { if (m.done) continue; const el = document.querySelector(m.sel); if (!el) continue; m.done = true; try { m.init(el); } catch (e) { console.error(e); } } }

/* ── 图片：文件夹版是相对路径，单文件版是内联的数据；带 data-themed 的取深色那一张（系统那一块固定是深底，浅色的不随站） ── */
const asset = (p) => SINGLE ? ((window.SITE_ASSETS || {})[p] || '') : 'assets/' + p;
function applyAssets(scope) { $$('img[data-asset]', scope || document).forEach((im) => { const src = asset(im.dataset.asset + (im.hasAttribute('data-themed') && root.dataset.theme !== 'day' ? '-dark' : '') + '.png'); if (im.getAttribute('src') !== src) im.setAttribute('src', src); }); }

/* ── 配色只有一套：系统区的图一律按深色画（驾驶舱实拍用深色的那一张） ── */
function setTheme() { root.dataset.theme = 'night'; readCols(); applyAssets(document); emit('theme', 'night'); }
/* ── 语言开关 ── */
function setLang(m, quiet) { LANG = m === 'zh' || m === 'en' ? m : 'both'; if (LANG === 'both') delete root.dataset.lang; else root.dataset.lang = LANG; root.lang = LANG === 'en' ? 'en' : 'zh-Hans';
  $$('.lang-sw button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === LANG)));
  if (!quiet) { try { localStorage.setItem('site-lang', LANG); } catch (e) { /* 存不了就算了 */ } }
  emit('lang', LANG); emit('resize'); spyMark(); }

/* 页面里写了 data-av 的位置，换成驾驶舱的头像 */
function mountAvatars(scope) { if (!AV) return; $$('[data-av]', scope).forEach((el) => { if (el.dataset.done) return; el.dataset.done = '1'; const id = el.dataset.av;
    el.innerHTML = AV.html(id, +(el.dataset.size || 32), el.dataset.state || 'awake', { label: el.dataset.label || whoName(id), title: el.dataset.title === '1' }); }); AV.crowd(); }

/* ── 顶栏 ── */
const nav = $('#nav');
function solid() { if (nav) nav.classList.toggle('solid', scrollY > 40); }
function closeMenu() { if (nav && nav.classList.contains('open')) { nav.classList.remove('open'); const b = $('.menu-btn'); if (b) b.setAttribute('aria-expanded', 'false'); } }
function wireNav() { const b = $('.menu-btn'); if (b) b.addEventListener('click', () => { const o = !nav.classList.contains('open'); nav.classList.toggle('open', o); b.setAttribute('aria-expanded', String(o)); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  $$('.sheet a').forEach((a) => a.addEventListener('click', closeMenu));
  const sk = $('.skip'); if (sk) sk.addEventListener('click', (e) => { e.preventDefault(); const m = $('main'); if (m) { m.tabIndex = -1; m.focus({ preventScroll: true }); m.scrollIntoView(); } });
  $$('.lang-sw button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  addEventListener('scroll', solid, { passive: true }); }
/* 读到了哪一段：视口上面三分之一处落在哪一段里，顶栏与菜单里就标哪一项 */
let spyMark = () => {};
function spy() { const links = $$('.nav-links a[href^="#"], .sheet a[href^="#"]'), secs = Array.from(new Set(links.map((a) => a.getAttribute('href').slice(1)))).map((id) => document.getElementById(id)).filter(Boolean)
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);   /* 按页面上从上到下的顺序排：后面的循环靠这个顺序认「最靠下的那一段」 */
  if (!secs.length) return; let last = null;
  spyMark = () => { const y = innerHeight * 0.34; let cur = ''; for (const s of secs) if (s.getBoundingClientRect().top <= y) cur = s.id;
    if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) cur = secs[secs.length - 1].id;   /* 滚到底了：最后一段不够高、升不到那条线，也算读到它 */
    if (cur === last) return; last = cur;
    links.forEach((a) => { if (a.getAttribute('href') === '#' + cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); };
  addEventListener('scroll', spyMark, { passive: true }); hooks.resize.push(spyMark); spyMark(); }
/* 带着段落名打开的（…#film-sec）：画布初始化、字体换上之后版面还会动一动，落定之后再对两次位置 */
function settle() { let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { id = ''; } const el = id && document.getElementById(id); if (!el || el.closest('.sheet')) return;
  const jump = () => { el.scrollIntoView({ block: 'start', behavior: 'instant' }); solid(); spyMark(); }; requestAnimationFrame(jump); setTimeout(jump, 180); setTimeout(jump, 520); }

/* ── 进场：往上移一点、渐显，一次 ── */
let io = null;
function reveal(scope) { if (REDUCED || !('IntersectionObserver' in window)) { $$('.reveal', scope).forEach((n) => n.classList.add('in')); return; }
  if (!io) io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.08 });
  $$('.reveal:not(.in)', scope).forEach((n, i) => { n.style.transitionDelay = Math.min(i, 6) * 60 + 'ms'; io.observe(n); }); }

/* <html> 上的 js 类：页面最前面那一行脚本先加上（样式里「脚本跑起来才生效」的部分都挂在它下面，比如进场的淡入）；
   这里再确认一次，并立一面旗 __booted。页面读完时这面旗要是没立起来（脚本文件没取到、半路出错），最前面那一行会把 js 类摘掉，页面退回静态版。 */
function boot() { root.classList.add('js'); readCols(); wireNav(); setTheme();
  { let m = 'both'; try { m = localStorage.getItem('site-lang') || 'both'; } catch (e) { m = 'both'; } LANG = m === 'zh' || m === 'en' ? m : 'both'; }
  mountAvatars(document); initModules(); spy(); setLang(LANG, true); settle(); reveal(document); solid();
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => emit('resize'), 80); });
  window.__booted = true;
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => { emit('fonts'); window.__ready = true; }); }

window.Site = { single: SINGLE, L, AV, REDUCED, COL, T0, TZ, END, DOW, MONO, SANS, $, $$, clamp, p2, nf, lower, rgba, roundRect, fit, dur, durZh, durEn, site, fmtMD, fmtHM, isNight,
  pickTimes, whoName, roleEn, asset, applyAssets, setTheme, setLang, t, pair, get lang() { return LANG; }, boot, mountAvatars,
  module: (sel, init) => { mods.push({ sel, init, done: false }); }, onTheme: on('theme'), onResize: on('resize'), onFonts: on('fonts'), onLang: on('lang'),
  /* 一小段公用标记：一行标题，几行「名目 — 取值」（悬停卡用它） */
  card(tag, title, p, rows, hint) { return '<' + tag + '>' + (p >= 0 ? '<i style="background:' + COL.p[p] + '"></i>' : '') + title + '</' + tag.split(' ')[0] + '>' + rows.map((r) => '<p><span>' + r[0] + '</span><span>' + r[1] + '</span></p>').join('') + (hint ? '<span class="hint">' + hint + '</span>' : ''); },
  visible(el, fn) { if (!('IntersectionObserver' in window)) { fn(true); return; } new IntersectionObserver((es) => fn(es[0].isIntersecting), { threshold: 0 }).observe(el); } };
})();
