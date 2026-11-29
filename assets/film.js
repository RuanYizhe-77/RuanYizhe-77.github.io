/* 数据流短片「38 天 → 70 秒」：一帧一帧都由真实的时间戳算出来，不靠系统时钟，所以既可以逐帧渲染成视频，也可以在网页里现场画。
   画面 = 抽象表达（系统在场图：线上的光点是信，亮着的格子是在跑的 GPU，全部照 data.js 的真实记录在动）＋ 真实画面（驾驶舱实拍，名字已换成化名）
        ＋ 五处「系统部件」的简介（追问 #6）：决策卡、监理小报、外包线、课题开启、巡查。每处是右栏里一张不动的小图加一行字幕，只有进场与退场的渐显；
          在场图本身不为它们加任何东西，图上会动的仍然只有真实记录。
   头像是驾驶舱那一套的位图（video/avatars/，由 tools/shoot_avatars.mjs 拍出），外圈的呼吸在画布上按驾驶舱的周期画：醒着 1.6 秒，睡着 3 秒。
   片尾叠进来的两扇驾驶舱窗口用从严拍的那两张（real-strict/）：不出现显存数值、别人的用量与模型名。
   这一个文件两处用：
   · video/film.html 加 tools/render_video.mjs：逐帧截图、压成视频。直接加载即可，window.FILM.render(帧号)。
   · 网站的 Demo 页：先设 window.FILM_LAZY = true 再加载，等页面显示出来时调 window.FILM_START({ canvas, asset, onReady })；播放器在 site-src/js/player.js。 */
window.FILM_START = function (OPT) {
'use strict';
OPT = OPT || {};
const L = window.LAB, H = L.hourly, LS = window.LabScene;
const W = 1920, HT = 1080, FPS = 30, DUR = 70;
const cv = OPT.canvas || document.getElementById('film'), ctx = cv.getContext('2d'), K = cv.width / W;   /* 画布可以比 1920 小（窄屏上省像素），坐标一律按 1920×1080 写 */
/* 图片从哪里取：视频渲染时是相对路径；网站给一个函数（单文件版是内联的数据） */
const asset = OPT.asset || ((p) => p.indexOf('film/') === 0 ? './avatars/' + p.slice(5) : '../real-strict/' + p.slice(5));
/* 与网站夜班同一套颜色 */
const C = { bg: '#0b0d11', surface: '#13161c', surface2: '#1a1e26', line: '#20242d', line2: '#2f3541', ink: '#f2f3f5', ink2: '#b9bfc9', ink3: '#8a919d', ink4: '#5b626e', gold: '#f6d578', p: ['#5b9cf6', '#f0894d', '#3cc4a4'] };
const SANS = '"Inter Variable","Noto Sans SC Variable","Noto Sans CJK SC",sans-serif', MONO = '"JetBrains Mono Variable","Noto Sans SC Variable",monospace';
const DOW = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], p2 = (n) => String(n).padStart(2, '0'), nf = (n) => Math.round(n).toLocaleString('en-US');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
function lower(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; }
function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; };

/* 头像位图与驾驶舱实拍：都到齐了才开画 */
let loaded = 0, want = 0; const img = (src) => { const im = new Image(); want++; im.onload = im.onerror = () => { loaded++; }; im.src = src; return im; };
const CAST = ['pi', 'sup', 'rev', 'dirA', 'dirB', 'dirC', 'resA', 'resB', 'resC'], SPR = {}, PAD = 8 / 76;
for (const id of CAST) for (const st of ['awake', 'asleep', 'unknown']) SPR[id + '-' + st] = img(asset('film/' + id + '-' + st + '.png'));
/* 部件简介里另外用到的两位：一条施工线（外包线）与协调器（巡查） */
for (const id of ['eng', 'sys']) SPR[id + '-awake'] = img(asset('film/' + id + '-awake.png'));
const shots = { sessions: img(asset('real/cockpit-sessions-dark.png')), swimlane: img(asset('real/cockpit-swimlane-dark.png')) };

const scene = LS.create(document.createElement('canvas'), L, { sprite: (id, st) => SPR[id + '-' + st], spritePad: PAD });
const T0 = Date.parse(L.t0), TZ = L.tz_offset_h * 60, END = scene.END, TOT = L.agg.totals;
const site = (min) => { const d = new Date(T0 + (min + TZ) * 60000); return { mo: d.getUTCMonth() + 1, da: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes(), dow: d.getUTCDay() }; };
/* 站点时间（10-21 起第 d 天的 hh:mm）换成数据里的分钟数 */
const at = (d, hh, mm) => d * 1440 + (hh - L.tz_offset_h) * 60 + (mm || 0);

/* 真实数据的三条累计线 */
const subs = L.runs.map((r) => r[1]).sort((a, b) => a - b), msgT = L.msgs.map((m) => m[1]);
const gpuCum = new Float64Array(H.hours + 1); for (let h = 0; h < H.hours; h++) gpuCum[h + 1] = gpuCum[h] + H.gpu_busy[0][h] + H.gpu_busy[1][h] + H.gpu_busy[2][h];
const gpuK = TOT.gpu_hours / gpuCum[H.hours];   // 逐小时均值求和与总账差零点几，按总账对齐
const gpuAt = (t) => { const h = clamp(t / 60, 0, H.hours), i = Math.floor(h); return (gpuCum[i] + (i < H.hours ? (gpuCum[i + 1] - gpuCum[i]) * (h - i) : 0)) * gpuK; };
const piSent = L.msgs.filter((m) => m[2] === 0).map((m) => m[1]);
/* 凌晨那一段：PI 至少三小时没写信、机器最忙的一个小时（与网站首屏同一条规则） */
let nightT = 0; (function () { let best = -1; for (let hI = 24; hI < H.hours - 24; hI++) { const hh = (hI + L.tz_offset_h) % 24; if (hh < 1 || hh > 4) continue; const t = hI * 60 + 30; if (lower(piSent, t + 40) - lower(piSent, t - 180) > 0) continue;
  let v = 0; for (let p = 0; p < 3; p++) v += H.gpu_busy[p][hI] * 3 + H.runs_submitted[p][hI] + H.letters[p][hI] * 0.5; if (v > best) { best = v; nightT = t; } } })();
/* 最忙的一小时（按提交数） */
let peakH = 0, peakN = 0; for (let h = 0; h < H.hours; h++) { const n = H.runs_submitted[0][h] + H.runs_submitted[1][h] + H.runs_submitted[2][h]; if (n > peakN) { peakN = n; peakH = h; } }
const first = L.agg.project_first_hour.map((h) => h * 60);

/* 画面上的字都收在这里：既是文案，也是等字体到齐时要探的字 */
const TXT = { head: '全自主科研系统 · 38 天 → ' + DUR + ' 秒', night: '夜班', day: '白班', dayN: ['第 ', ' 天 · '], span: ['历时 ', ' 天 ', ' 小时'], rows: ['交出去的作业', 'GPU·小时', '往来的信', '此刻醒着'],
  t1: '我睡觉的时候，', t2a: '它们', t2b: '在做实验。', tsub: '38 天 → ' + DUR + ' 秒 · 每一个光点，都是一封真的信', part: '系统部件',
  win1: '驾驶舱 · 谁醒着', win2: '驾驶舱 · 一小时的作业', real: '实拍', alias: '名字是化名',
  name: 'Yizhe Ruan', sys: '全自主科研系统 · 第五代', tot: [' 条作业 · ', ' GPU·小时 · ', ' 封信 · 38 天'], src: '数据：真实记录的时间戳与计数；课题、机器、作业一律化名',
  cred: '头像：驾驶舱的原样 · DiceBear：Lorelei、Notionists（CC0）· Kenney（CC0）· Lorc，game-icons.net（CC BY 3.0）' };   /* 片里出现的头像用到的第三方素材，署名跟着片子走 */

/* ── 时间表：片中秒数 → 数据里的分钟数。慢镜头两段，其余快进 ── */
const peakT = peakH * 60;
const SEG = [
  { a: 0, b: 3.5, t0: nightT - 34, t1: nightT - 30, id: 'title' },
  { a: 3.5, b: 7.5, t0: first[0] - 300, t1: first[0] + 480, id: 'open', cap: ['10-21　题面交进去，', 'Project A 起跑。'] },
  { a: 7.5, b: 23, t0: first[0] + 480, t1: peakT - 90, id: 'lapseA', cap: ['快进两周：差不多一秒一天。', '亮着的格子，是一张正在跑的 GPU。'], capWin: [7.5, 12.2] },
  { a: 23, b: 28, t0: peakT - 90, t1: peakT + 150, id: 'peak', cap: ['慢下来看一个晚上——', '这一小时交出去 ' + peakN + ' 条作业，38 天里最多。'] },
  { a: 28, b: 42, t0: peakT + 150, t1: first[2] - 240, id: 'lapseB', cap: ['橙色的 Project B 接上来了。', '光点是信：素色的周知，带颜色的等回话。'], capWin: [28, 33.4] },
  { a: 42, b: 52, t0: first[2] - 240, t1: nightT - 120, id: 'lapseC', cap: ['青色的 Project C 也接上来了。', '三个课题接力，常有两个同时在忙。'], capWin: [47.5, 52] },   /* 这句出来时画面上的日期已经走到 11-21 之后，所以字幕里不写起跑那天的日期 */
  { a: 52, b: 57.5, t0: nightT - 120, t1: nightT + 120, id: 'night', cap: ['凌晨两点半。PI 三个多小时没写过信，', '它们没睡。'] },
  { a: 57.5, b: 62.5, t0: nightT + 120, t1: END, id: 'last' },
  { a: 62.5, b: 67.5, t0: END, t1: END, id: 'now', cap: ['38 天，一个人，没有夜班。'] },
  { a: 67.5, b: 70, t0: END, t1: END, id: 'end' },
];
/* 五处部件简介：片中的起止秒、名字、一行字幕、小图里从左到右摆什么。
   小图的元件只有三种：头像位图（av）、细线画的一张纸或卡（doc / card / sheet）、一排小格（cells）；之间是一根带箭头的细线。 */
const FEAT = [
  { a: 12.6, b: 17.4, id: 'decision', name: '决策卡', cap: '要 PI 拍板的事，写成一张决策卡。', row: [['av', 'dirA', '主任'], ['card', '', '决策卡'], ['av', 'pi', 'PI 签字']] },
  { a: 17.8, b: 22.6, id: 'digest', name: '监理小报', cap: '该 PI 看的，监理整理成一份小报。', row: [['av', 'sup', '监理'], ['sheet', '', '小报'], ['av', 'pi', 'PI']] },
  { a: 34, b: 39.4, id: 'forge', name: '外包线', cap: '主任把活派给独立的线，做完交回。', row: [['av', 'dirB', '主任'], ['av', 'eng', '一条独立的线']], back: true },
  { a: 42.3, b: 47.1, id: 'kickoff', name: '课题开启', cap: '新课题立项：主任与研究桌入场。', row: [['av', 'pi', 'PI'], ['doc', '', '题面'], ['av2', 'dirC resC', '主任与研究桌']] },
  { a: 57.9, b: 62.2, id: 'patrol', name: '巡查', cap: '最后三天。协调器照旧每分钟巡一轮。', row: [['av', 'sys', '协调器'], ['cells', '环境 对账 会话 等待 投递 拉起 归档', '一把锁，七步，先看清再动手']] },
];
const featAt = (sec) => FEAT.find((f) => sec >= f.a && sec < f.b) || null;
/* 这一刻该出哪句字幕：部件简介优先；段落自己的字幕只在它的时间窗里出 */
function capAt(sec, seg) { const f = featAt(sec); if (f) return { lines: [f.cap], a: f.a, b: f.b };
  if (!seg.cap) return null; const w = seg.capWin || [seg.a, seg.b]; return sec >= w[0] && sec < w[1] ? { lines: seg.cap, a: w[0], b: w[1] } : null; }
const segAt = (sec) => SEG.find((s) => sec >= s.a && sec < s.b) || SEG[SEG.length - 1];
function labT(sec) { const s = segAt(sec), k = clamp((sec - s.a) / (s.b - s.a), 0, 1); return lerp(s.t0, s.t1, k); }

/* ── 画面各部分 ── */
const DX = 64, DY = 64, DS = 1.9, DW = LS.W * DS, DH = LS.H * DS;          // 在场图：1216 × 893
const PX = DX + DW + 56, PW = W - PX - 64;                                   // 右栏
function text(s, x, y, font, fill, align) { ctx.font = font; ctx.fillStyle = fill; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, x, y); }
function card(x, y, w, h, r) { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, C.surface); g.addColorStop(1, '#0f1216'); ctx.fillStyle = g; rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = C.line2; rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x + r, y + 1.5, w - 2 * r, 1.5); }
function map() { card(DX, DY, DW, DH, 30); ctx.save(); rr(ctx, DX, DY, DW, DH, 30); ctx.clip(); ctx.translate(DX, DY); ctx.scale(DS, DS); scene.paint(ctx, null, 1); ctx.restore(); }
function panel(t, sec, seg) {
  const s = site(t), night = LS.nightK(s.hh + s.mm / 60) > 0.5, day = Math.floor(t / 1440) + 1;   /* 第 N 天：从起点算起的第 N 个 24 小时 */
  ctx.fillStyle = C.gold; ctx.fillRect(PX, DY + 19, 34, 2); text(TXT.head, PX + 50, DY + 26, '500 19px ' + MONO, C.ink3);
  const md = p2(s.mo) + '-' + p2(s.da); text(md, PX - 3, DY + 122, '600 76px ' + MONO, C.ink); text(p2(s.hh) + ':' + p2(s.mm), PX - 3 + ctx.measureText(md).width + 30, DY + 122, '500 76px ' + MONO, C.ink2);
  /* 白班 / 夜班：一枚细线描边的小牌 */
  const ty = DY + 152, tw = 76; ctx.lineWidth = 1.5; ctx.strokeStyle = C.line2; rr(ctx, PX + 0.75, ty + 0.75, tw - 1.5, 36.5, 9); ctx.stroke(); text(night ? TXT.night : TXT.day, PX + tw / 2, ty + 26, '600 20px ' + SANS, C.ink, 'center');
  text(seg.id === 'now' || seg.id === 'end' ? TXT.span[0] + Math.floor(END / 1440) + TXT.span[1] + Math.floor(END % 1440 / 60) + TXT.span[2] : TXT.dayN[0] + day + TXT.dayN[1] + DOW[s.dow], PX + tw + 16, ty + 26, '500 20px ' + SANS, C.ink3);
  /* 四个读数：三个累计数是真实记录到这一刻为止；第四个是在场图上此刻醒着的人数 */
  let awake = 0, present = 0; for (const id of scene.ORDER) { const st = scene.state(id); if (st !== 'unknown') present++; if (st === 'awake') awake++; }
  const rows = [[TXT.rows[0], nf(lower(subs, t + 0.001))], [TXT.rows[1], nf(gpuAt(t))], [TXT.rows[2], nf(lower(msgT, t + 0.001))], [TXT.rows[3], awake + ' / ' + present]]; let y = DY + 262;
  rows.forEach(([lab, v]) => { ctx.fillStyle = C.line2; ctx.fillRect(PX, y - 56, PW, 1.5); text(lab, PX, y - 14, '500 22px ' + SANS, C.ink2); text(v, PX + PW, y - 4, '560 54px ' + MONO, C.ink, 'right'); y += 96; });
  ctx.fillStyle = C.line2; ctx.fillRect(PX, y - 56, PW, 1.5);
  /* 旁白 */
  const cp = capAt(sec, seg);
  if (cp) { const k = easeOut((sec - cp.a) / 0.5) * clamp((cp.b - sec) / 0.35, 0, 1); ctx.globalAlpha = k; const cy = DY + DH - 30 - (cp.lines.length - 1) * 44 + (1 - k) * 10;
    ctx.fillStyle = C.gold; ctx.fillRect(PX, cy - 48, 34, 2); cp.lines.forEach((ln, i) => text(ln, PX, cy + i * 44, '600 ' + fitPx(ln, 28, '600', PW) + 'px ' + SANS, C.ink)); ctx.globalAlpha = 1; }
  feature(sec);
}
/* 字太长就缩一点，保证不出右栏 */
function fitPx(s, px, w, max) { ctx.font = w + ' ' + px + 'px ' + SANS; const m = ctx.measureText(s).width; return m > max ? Math.floor(px * max / m * 10) / 10 : px; }
/* ── 部件简介：右栏四个读数与字幕之间的一张小图。不动；只有进场与退场的渐显 ── */
function face(id, cx, cy, size) { const im = SPR[id + '-awake']; if (!im || !im.naturalWidth) return; const D = size * (1 + 2 * PAD) * (76 / 64); ctx.drawImage(im, cx - D / 2, cy - D / 2, D, D); }
function arrow(x1, x2, y, back) { ctx.lineWidth = 1.5; ctx.strokeStyle = C.ink3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const a = back ? x2 : x1, b = back ? x1 : x2, d = b > a ? -1 : 1;
  ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.moveTo(b + d * 9, y - 6); ctx.lineTo(b, y); ctx.lineTo(b + d * 9, y + 6); ctx.stroke(); }
function paper(kind, cx, cy) { const w = 46, h = 58, x = cx - w / 2, y = cy - h / 2; ctx.lineWidth = 1.5; ctx.strokeStyle = C.ink2; ctx.fillStyle = C.surface2; rr(ctx, x, y, w, h, 7); ctx.fill(); rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, 7); ctx.stroke();
  const ln = (dx, dy, len, col) => { ctx.fillStyle = col || C.ink4; ctx.fillRect(x + dx, y + dy, len, 2); };
  if (kind === 'card') { ln(9, 12, 22, C.ink2); for (let i = 0; i < 3; i++) { ctx.lineWidth = 1.5; ctx.strokeStyle = i === 0 ? C.gold : C.ink4; ctx.beginPath(); ctx.arc(x + 12.5, y + 26 + i * 10, 2.6, 0, 6.3); ctx.stroke(); ln(20, 25 + i * 10, 17); } }      /* 一句话标题，三个选项；金色的那一圈是 PI 选的 */
  else if (kind === 'sheet') { ln(9, 12, 16, C.ink2); [28, 22, 26, 18].forEach((len, i) => ln(9, 22 + i * 8, len)); }                                                                    /* 一个栏头，几行摘要 */
  else { ctx.fillStyle = C.gold; ctx.fillRect(x + 9, y + 11, 12, 2); [28, 28, 20].forEach((len, i) => ln(9, 22 + i * 9, len)); } }                                                         /* 题面：出自 PI，所以栏头是金色的一小段 */
function feature(sec) { const f = featAt(sec); if (!f) return; const k = easeOut((sec - f.a) / 0.5) * clamp((f.b - sec) / 0.35, 0, 1), top = 676 + (1 - k) * 10, cy = top + 96, n = FEAT.indexOf(f) + 1;
  ctx.save(); ctx.globalAlpha = k;
  text(f.name, PX, top + 32, '600 26px ' + SANS, C.ink); text(TXT.part + ' ' + n + ' / ' + FEAT.length, PX + PW, top + 30, '500 16px ' + MONO, C.ink4, 'right');
  const row = f.row, cells = row.find((r) => r[0] === 'cells');
  if (cells) { /* 巡查：协调器，后面七个小格 */
    face(row[0][1], PX + 30, cy, 52); text(row[0][2], PX + 30, cy + 54, '500 15px ' + SANS, C.ink3, 'center');
    const names = cells[1].split(' '), x0 = PX + 86, cw = 54, gap = 8; arrow(PX + 64, x0 - 6, cy);
    names.forEach((nm, i) => { const x = x0 + i * (cw + gap); ctx.lineWidth = 1.5; ctx.strokeStyle = C.line2; ctx.fillStyle = C.surface2; rr(ctx, x, cy - 17, cw, 34, 8); ctx.fill(); rr(ctx, x + 0.75, cy - 16.25, cw - 1.5, 32.5, 8); ctx.stroke(); text(nm, x + cw / 2, cy + 6, '500 16px ' + SANS, C.ink2, 'center'); });
    text(cells[2], x0, cy + 54, '500 15px ' + SANS, C.ink3); }
  else { const xs = row.length === 2 ? [PX + 96, PX + PW - 130] : [PX + 44, PX + PW / 2 - 8, PX + PW - 84];
    row.forEach((r, i) => { const x = xs[i];
      if (r[0] === 'av') face(r[1], x, cy, 52); else if (r[0] === 'av2') { const ids = r[1].split(' '); face(ids[0], x - 31, cy, 52); face(ids[1], x + 31, cy, 52); } else paper(r[0], x, cy);
      text(r[2], x, cy + 54, '500 15px ' + SANS, C.ink3, 'center');
      if (i < row.length - 1) { const half = (q) => q[0] === 'av2' ? 70 : q[0] === 'av' ? 38 : 32, x1 = x + half(r), x2 = xs[i + 1] - half(row[i + 1]);
        if (f.back) { arrow(x1, x2, cy - 9); arrow(x1, x2, cy + 9, true); text('派出', (x1 + x2) / 2, cy - 19, '500 14px ' + SANS, C.ink3, 'center'); text('交回', (x1 + x2) / 2, cy + 33, '500 14px ' + SANS, C.ink3, 'center'); } else arrow(x1, x2, cy); } }); }
  ctx.restore(); }
/* 底下那条时间带：38 天的提交量，播放头走到哪亮到哪 */
let stripCache = null;
function strip(t) { const x0 = DX, x1 = W - 64, y0 = 994, h = 50, pw = x1 - x0;
  if (!stripCache) { const c = document.createElement('canvas'); c.width = pw; c.height = h; const g = c.getContext('2d'), nb = Math.ceil(H.hours / 2); let mx = 1; const acc = [0, 1, 2].map(() => new Float32Array(nb));
    for (let p = 0; p < 3; p++) for (let hI = 0; hI < H.hours; hI++) { acc[p][hI >> 1] += H.runs_submitted[p][hI]; } for (let p = 0; p < 3; p++) for (const v of acc[p]) mx = Math.max(mx, v);
    for (let p = 0; p < 3; p++) for (let b = 0; b < nb; b++) { const v = Math.sqrt(acc[p][b] / mx) * (h / 3 - 2); if (v > 0.3) { g.fillStyle = C.p[p]; g.fillRect(b / nb * pw, (p + 1) * h / 3 - v, Math.max(1.4, pw / nb * 0.7), v); } } stripCache = c; }
  const px = x0 + clamp(t / END, 0, 1) * pw; ctx.globalAlpha = 0.26; ctx.drawImage(stripCache, x0, y0); ctx.globalAlpha = 1;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0 - 4, px - x0, h + 8); ctx.clip(); ctx.drawImage(stripCache, x0, y0); ctx.restore();
  text('10-21', x0, y0 + h + 22, '400 15px ' + MONO, C.ink4); for (let d = 7; d <= 38; d += 7) { const x = x0 + (at(d, 0) / END) * pw; const s = site(at(d, 0)); text(p2(s.mo) + '-' + p2(s.da), x, y0 + h + 22, '400 15px ' + MONO, C.ink4); ctx.fillStyle = C.line2; ctx.fillRect(x, y0 + h + 2, 1.5, 6); }
  ctx.fillStyle = C.ink; ctx.fillRect(px - 1, y0 - 8, 2, h + 14); ctx.beginPath(); ctx.arc(px, y0 - 10, 4, 0, 6.3); ctx.fill(); }
/* 一扇「驾驶舱」窗口：真实截图，平放；标题栏右边一枚「名字是化名」的小牌。进场只有渐显与一小段上移 */
function shotWin(im, x, y, w, k, title) { if (!im || !im.naturalWidth || k <= 0) return; const h = w * im.naturalHeight / im.naturalWidth, bar = 44, e = easeOut(k);
  ctx.save(); ctx.globalAlpha = clamp(k * 2.2, 0, 1); ctx.translate(x, y + (1 - e) * 28);
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24; ctx.fillStyle = C.surface; rr(ctx, 0, 0, w, h + bar, 16); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.save(); rr(ctx, 0, 0, w, h + bar, 16); ctx.clip(); ctx.fillStyle = '#0f1216'; ctx.fillRect(0, 0, w, bar); ctx.drawImage(im, 0, bar, w, h); ctx.fillStyle = C.line2; ctx.fillRect(0, bar - 1, w, 1.5); ctx.restore();
  text(title, 22, bar / 2 + 6, '500 17px ' + MONO, C.ink2); text(TXT.real, 22 + ctx.measureText(title).width + 14, bar / 2 + 6, '500 17px ' + MONO, C.ink4);
  ctx.font = '560 15px ' + MONO; const tw = ctx.measureText(TXT.alias).width + 22; ctx.lineWidth = 1.5; ctx.strokeStyle = C.line2; rr(ctx, w - tw - 14, 9, tw, 26, 7); ctx.stroke(); text(TXT.alias, w - 14 - tw / 2, 27, '560 15px ' + MONO, C.ink2, 'center');
  ctx.lineWidth = 1.5; ctx.strokeStyle = C.line2; rr(ctx, 0.75, 0.75, w - 1.5, h + bar - 1.5, 16); ctx.stroke();
  ctx.restore(); }
function titleCard(sec) { const k = clamp(sec / 0.6, 0, 1), out = clamp((SEG[0].b - sec) / 0.5, 0, 1); ctx.fillStyle = rgba(C.bg, 0.74 * out); ctx.fillRect(0, 0, W, HT);
  const F = '680 104px ' + SANS; ctx.globalAlpha = easeOut(k) * out; text(TXT.t1, W / 2, 452 + (1 - easeOut(k)) * 14, F, C.ink, 'center');
  const k2 = clamp((sec - 0.25) / 0.6, 0, 1), y2 = 584 + (1 - easeOut(k2)) * 14; ctx.globalAlpha = easeOut(k2) * out; ctx.font = F; const wa = ctx.measureText(TXT.t2a).width, wb = ctx.measureText(TXT.t2b).width, x0 = W / 2 - (wa + wb) / 2;
  text(TXT.t2a, x0, y2, F, C.gold); text(TXT.t2b, x0 + wa, y2, F, C.ink);
  ctx.globalAlpha = easeOut(clamp((sec - 0.5) / 0.6, 0, 1)) * out; text(TXT.tsub, W / 2, 676, '500 28px ' + MONO, C.ink2, 'center'); ctx.globalAlpha = 1; }
/* 一枚头像位图加一圈按驾驶舱周期呼吸的外圈（片尾用；在场图里的那些由 scene.js 自己画） */
function avatar(id, cx, cy, size, sec) { const im = SPR[id + '-awake']; if (!im || !im.naturalWidth) return; const D = size * (1 + 2 * PAD) * (76 / 64); ctx.drawImage(im, cx - D / 2, cy - D / 2, D, D);
  const e = (1 - Math.cos(2 * Math.PI * ((sec % 1.6) / 1.6))) / 2, s = (size / 2 + 2 * size / 64) * (1 + 0.15 * e), fin = scene.NODES[id].finish, ring = { gold: '#f6d578', silver: '#dceaff', brass: '#e8c787', steel: '#b1d7e5' }[fin];
  ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(ring, 0.9 - 0.6 * e); rr(ctx, cx - s, cy - 4 * size / 64 - s, s * 2, s * 2, s * 0.48); ctx.stroke(); }
function endCard(sec) { const k = easeOut((sec - SEG[SEG.length - 1].a) / 0.6); ctx.fillStyle = rgba(C.bg, 0.975 * k); ctx.fillRect(0, 0, W, HT); ctx.globalAlpha = k;
  const size = 80, step = 124, x0 = W / 2 - step * 4; CAST.forEach((id, i) => avatar(id, x0 + i * step, 330, size, sec));
  text(TXT.name, W / 2, 566, '660 84px ' + SANS, C.ink, 'center'); text(TXT.sys, W / 2, 632, '500 32px ' + SANS, C.ink2, 'center');
  ctx.fillStyle = C.gold; ctx.fillRect(W / 2 - 17, 676, 34, 2);
  text(nf(TOT.runs) + TXT.tot[0] + nf(TOT.gpu_hours) + TXT.tot[1] + nf(TOT.letters) + TXT.tot[2], W / 2, 740, '500 28px ' + MONO, C.ink, 'center');
  text(TXT.src, W / 2, 808, '400 21px ' + SANS, C.ink3, 'center'); text(TXT.cred, W / 2, 844, '400 21px ' + SANS, C.ink3, 'center'); ctx.globalAlpha = 1; }

/* ── 逐帧 ── */
let lastF = -9;
function advance(f) { const sec = f / FPS, t = labT(sec);
  if (lastF >= 0 && f > lastF + 1 && f - lastF <= 12) { for (let i = lastF + 1; i < f; i++) { scene.setTime(labT(i / FPS)); scene.step(1 / FPS); } }   /* 现场播放时偶尔落后几帧：补走这几步，不必热身 */
  else if (f !== lastF + 1) { /* 不是接着上一帧：先从两秒前热身，让光点、亮着的格子这些有惯性的东西到位 */
    const f0 = Math.max(0, f - 60); scene.setTime(labT(f0 / FPS), true); scene.S.clk = f0 / FPS; for (let i = f0 + 1; i < f; i++) { scene.setTime(labT(i / FPS)); scene.step(1 / FPS); } }
  scene.setTime(t); scene.step(1 / FPS); lastF = f; return { sec, t }; }
function render(f) { const { sec, t } = advance(f), seg = segAt(sec);
  ctx.setTransform(K, 0, 0, K, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, HT);
  const g = ctx.createRadialGradient(DX + DW * 0.6, DY + DH * 0.4, 80, DX + DW * 0.6, DY + DH * 0.4, 1100); g.addColorStop(0, 'rgba(132,150,190,0.10)'); g.addColorStop(1, 'rgba(132,150,190,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, HT);
  map(); panel(t, sec, seg); strip(t);
  if (seg.id === 'title') titleCard(sec);
  if (seg.id === 'now') { const k = sec - seg.a; ctx.fillStyle = rgba(C.bg, 0.6 * clamp((k - 0.9) / 0.5, 0, 1)); rr(ctx, DX, DY, DW, DH, 30); ctx.fill();
    shotWin(shots.sessions, 96, 108, 1010, (k - 1.0) / 0.7, TXT.win1); shotWin(shots.swimlane, 512, 446, 748, (k - 1.6) / 0.7, TXT.win2);
 }
  if (seg.id === 'end') endCard(sec);
  return { sec: +sec.toFixed(3), seg: seg.id, lab_minute: Math.round(t) };
}
const FILM = { render, FPS, DUR, frames: DUR * FPS, SEG: SEG.map((s) => ({ id: s.id, a: s.a, b: s.b, t0: Math.round(s.t0), t1: Math.round(s.t1), cap: s.cap || null })), FEAT: FEAT.map((f) => ({ id: f.id, a: f.a, b: f.b, name: f.name, cap: f.cap })), nightT, peakH, peakN,
  images: () => [loaded, want], shotsOk: () => Object.keys(shots).every((k) => shots[k].naturalWidth > 0), sprites: () => Object.keys(SPR).filter((k) => SPR[k].naturalWidth > 0).length, reset: () => { lastF = -9; },
  ready: () => loaded >= want && (document.fonts ? document.fonts.status === 'loaded' : true) };
/* 画布上的字不会自己触发字体下载：先把片子里用到的字放进一个看不见的元素，等字体分片都到齐再开画 */
const flat = (v) => Array.isArray(v) ? v.map(flat).join('') : String(v);
const GLYPHS = SEG.map((s) => (s.cap || []).join('')).join('') + FEAT.map((f) => f.name + f.cap + f.row.map((r) => r[1] + r[2]).join('')).join('') + '派出交回0123456789/' + Object.values(TXT).map(flat).join('') + DOW.join('') + scene.ORDER.map((id) => scene.NODES[id].zh).join('') + L.projects.join('') + L.nodes.join('');
const probe = document.createElement('div'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:absolute;left:-99999px;top:0;opacity:0;white-space:nowrap';
probe.innerHTML = [400, 500, 560, 600, 660, 680].map((w) => '<span style="font:' + w + ' 20px ' + SANS.replace(/"/g, "'") + '">' + GLYPHS + ' Aa0123</span>').join('') + '<span style="font:600 20px ' + MONO.replace(/"/g, "'") + '">' + GLYPHS + ' Aa0123456789</span>';
document.body.appendChild(probe);
const fl = document.fonts ? Promise.all([document.fonts.load('600 20px "Noto Sans SC Variable"', GLYPHS), document.fonts.load('600 20px "Inter Variable"', 'Aa1'), document.fonts.load('600 20px "JetBrains Mono Variable"', 'Aa1')]).then(() => document.fonts.ready) : Promise.resolve();
fl.then(() => { lastF = -9; render(0); if (OPT.onReady) OPT.onReady(FILM); else window.__ready = true; });
return FILM;
};
if (!window.FILM_LAZY) window.FILM = window.FILM_START(window.FILM_OPTS || {});
