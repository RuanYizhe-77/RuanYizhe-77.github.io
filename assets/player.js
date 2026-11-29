/* 短片播放器。画面由 film.js 现场画在画布上（与渲染视频的是同一个文件），这里只管播放、暂停、拖动与分段跳转。
   不嵌视频文件；不自动播放；切到别的标签页或者滚出视野，就停下。
   片子里的字是中文的，没有重画（重画就得重渲视频）。全站中英对照，所以画面下面照片子自己的时间表另排一行字幕：中文是片子里的原话，英文是它的翻译。 */
window.FILM_LAZY = true;   /* 告诉 film.js：先别自己开始，等站点开门时再说 */
window.Site.module('#film', function (host) {
'use strict';
const S0 = window.Site, $ = S0.$, t = S0.t, pair = S0.pair;
const cv = $('#filmCanvas'), pp = $('.pp', host), ppText = $('.pp span', host), ppIcon = $('.pp path', host), rng = $('input[type="range"]', host), tc = $('.tc', host), big = $('.big-play', host), chap = $('.chapters', host);
/* 窄屏上画布不必是 1080p：少画一半多的像素，手机不发烫 */
const small = Math.min(window.innerWidth, window.innerHeight) < 700; cv.width = small ? 1280 : 1920; cv.height = small ? 720 : 1080;
let F = null, playing = false, f = 0, t0 = 0, f0 = 0, shown = -1, inView = true;
const mmss = (sec) => Math.floor(sec / 60) + ':' + S0.p2(Math.floor(sec % 60));
/* 分段的名字与字幕的英文：键是 film.js 里的段落 id 与部件名。片子里的中文在 film.js 里（网页上照 content/film-text.json 换成了追问 13 的重写稿），这里不抄第二遍 */
const SEGNAME = { title: ['片头', 'Title'], open: ['第一天', 'Day one'], lapseA: ['快进两周', 'Two weeks, fast'], peak: ['最忙的一小时', 'Busiest hour'], lapseB: ['Project B 加入', 'Project B joins'], night: ['凌晨两点半', '2:30 a.m.'], now: ['现在', 'Now'], end: ['片尾', 'Credits'] };
const SEG_EN = { open: 'Oct 21. The project brief goes in, and Project A starts running.', lapseA: 'Speeding through two weeks, about a day per second. Lit cells are running GPU jobs.',
  peak: (n) => 'Slowing down for one evening. ' + n + ' jobs were submitted this hour, the most in 38 days.',
  lapseB: 'Project B joins in orange. Dots are messages. Plain ones notify, and colored ones expect a reply.', lapseC: 'Project C starts up in teal. The three projects rotate, and two are often busy at once.',
  night: '2:30 a.m. No message from the PI in over three hours. The agents are still running.', now: 'One person kept this running for 38 days, with no night shift.' };
const FEAT_EN = { '决策卡': ['Decision card', 'Anything the PI needs to decide goes on a decision card.'], '监理小报': ['Supervisor digest', 'The supervisor gathers what the PI should read into a digest.'],
  '外包线': ['Outsourced line', 'The director sends work to a separate line, which returns it when done.'], '课题开启': ['New project', 'When a new project starts, a director and research desks come in.'],
  '巡查': ['Patrol', 'In the last three days, the coordinator still runs a check every minute.'] };
const featEn = (x) => FEAT_EN[x.name] || [x.name, ''];
let marks = [];
/* 画面下面的字幕（规则与 film.js 的 capAt 相同：部件简介优先，段落字幕只在它的时间窗里出） */
const capEl = $('#filmCap'); let capShown = null;
/* 片头那一段：片头卡上写的就是系统区的大标题，直接取页面上那一句（中文与它的英文），不另抄；片子还没放的时候这一栏也就不空着 */
const TITLE = (() => { const h = document.querySelector('#labH'), z = h && h.querySelector('.zh'), e = h && h.querySelector('.en'); return z && e ? [z.textContent.replace(/\s+/g, ''), e.textContent.trim()] : null; })();
function capOf(sec) { const x = F.FEAT.find((q) => sec >= q.a && sec < q.b); if (x) { const e = featEn(x); return [x.name + '　' + x.cap, e[0] + ': ' + e[1]]; }
  const s = F.SEG.find((q) => sec >= q.a && sec < q.b); if (s && s.id === 'title') return TITLE; if (!s || !s.cap) return null; const w = s.capWin || [s.a, s.b]; if (!(sec >= w[0] && sec < w[1])) return null;
  const zh = s.cap.join(''), e = SEG_EN[s.id]; return [zh, typeof e === 'function' ? e((/\d+/.exec(s.cap[s.cap.length - 1]) || [''])[0]) : e || '']; }
function paint() { const n = Math.round(f); if (n !== shown) { F.render(n); shown = n; } rng.value = n; const sec = n / F.FPS; tc.textContent = mmss(sec) + ' / ' + mmss(F.DUR);
  if (capEl) { const c = capOf(sec), key = (c ? c[0] : '') + '|' + S0.lang; if (key !== capShown) { capEl.innerHTML = c ? pair(c[0], c[1]) : ''; capShown = key; } }
  let cur = 0; marks.forEach((m, i) => { if (sec >= m.a - 0.01) cur = i; });
  Array.prototype.forEach.call(chap.children, (b, i) => { if (i === cur) { if (b.getAttribute('aria-current') !== 'true') { b.setAttribute('aria-current', 'true'); if (playing && chap.scrollTo) chap.scrollTo({ left: b.offsetLeft, behavior: S0.REDUCED ? 'auto' : 'smooth' }); } } else b.removeAttribute('aria-current'); }); }
const ppLabel = () => playing ? t('暂停', 'Pause') : (f > 0 && F && f < F.frames - 1 ? t('继续', 'Resume') : t('播放', 'Play'));
function setPlaying(v) { if (!F) return; if (v && f >= F.frames - 1) f = 0; playing = v; host.classList.toggle('playing', v); if (v) host.classList.add('touched');
  ppText.textContent = ppLabel(); ppIcon.setAttribute('d', v ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2 1l9 5-9 5z'); pp.setAttribute('aria-pressed', String(v));
  if (v) { t0 = 0; f0 = f; requestAnimationFrame(tick); } }
/* 照墙上的钟走：屏幕是 60 Hz 还是 120 Hz，都按每秒 30 帧放；落后了就跳帧，不拖慢 */
function tick(ts) { if (!playing) return; if (!t0) t0 = ts; f = f0 + (ts - t0) / 1000 * F.FPS;
  if (f >= F.frames - 1) { f = F.frames - 1; paint(); setPlaying(false); return; } paint(); requestAnimationFrame(tick); }
function seek(sec, keep) { if (!F) return; f = S0.clamp(Math.round(sec * F.FPS), 0, F.frames - 1); f0 = f; t0 = 0; host.classList.add('touched'); paint(); if (!keep && !playing) setPlaying(false); }
function chapters() { chap.innerHTML = marks.map((m) => '<button type="button" data-a="' + m.a + '"><i>' + mmss(m.a) + (m.part ? ' · ' + t('部件', 'part') : '') + '</i>' + pair(m.zh, m.en) + '</button>').join(''); }
pp.addEventListener('click', () => setPlaying(!playing));
big.addEventListener('click', () => setPlaying(true));
cv.addEventListener('click', () => setPlaying(!playing));
rng.addEventListener('input', () => { f = +rng.value; f0 = f; t0 = 0; host.classList.add('touched'); paint(); if (!playing) ppText.textContent = ppLabel(); });
chap.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) seek(+b.dataset.a, true); });
host.addEventListener('keydown', (e) => { if (e.target === rng) return; if (e.key === ' ' && e.target === cv) { e.preventDefault(); setPlaying(!playing); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) setPlaying(false); });
S0.visible(host, (v) => { inView = v; if (!v && playing) setPlaying(false); });
S0.onLang(() => { if (!F) return; chapters(); shown = shown; capShown = null; ppText.textContent = ppLabel(); paint(); });
ppText.textContent = t('播放', 'Play');
window.FILM_START({ canvas: cv, asset: S0.asset, onReady: function (film) { F = film; rng.max = F.frames - 1;
  /* 分段：片子自己的段落，加上五处部件简介；起点挨得太近的两个只留部件那一个 */
  marks = F.SEG.filter((s) => SEGNAME[s.id]).map((s) => ({ a: s.a, zh: SEGNAME[s.id][0], en: SEGNAME[s.id][1] })).concat(F.FEAT.map((x) => ({ a: x.a, zh: x.name, en: featEn(x)[0], part: true }))).sort((x, y) => x.a - y.a);
  chapters(); ppText.textContent = ppLabel(); paint(); host.classList.add('ready'); window.__filmReady = true; } });
window.__film = { get F() { return F; }, play: () => setPlaying(true), pause: () => setPlaying(false), seek, cap: () => capEl ? capEl.textContent : '', state: () => ({ playing, frame: Math.round(f), size: [cv.width, cv.height], marks: marks.length, inView }) };
});
