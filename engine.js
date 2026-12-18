'use strict';
/* engine.js — 문장 큐 · <burst> 연타 · 4단계 개입 · HUD/팝업 · Canvas FX · Web Audio
   AI 연결: window.AI.request(ctx) → 태그 문자열(<timeline>…). 없으면 더미(mockAI)로 동작 (2단계 api.js에서 교체) */

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const icon = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
// 선택 연출 설정 (기본 모두 꺼짐, ⚙ 설정에서 켬): amb 환경음 · vib 진동 · locTitle 장소 표시 · approach 접근 긴장
const opt = k => typeof CFG !== 'undefined' && !!CFG[k];
const vib = p => { if (opt('vib')) navigator.vibrate?.(p); };

/* ---------- 상수 ---------- */
const GENRES = {
  vr:      { name: 'VR 판타지 게임',   stats: { HP: 100, MP: 60, WILL: 60, STR: 14, AGI: 12, SEN: 10 }, bars: ['HP', 'MP', 'WILL'], vitals: 'bar' },
  mystery: { name: '미스터리 방탈출',  stats: { HP: 100, WILL: 60, TIME: 60, SEN: 15, AGI: 10 },     bars: ['HP', 'WILL', 'TIME'], vitals: 'body' },
  talk:    { name: '외국인 실전 회화', stats: { WILL: 60, AFF: 20, FLU: 30 },                         bars: ['WILL', 'AFF', 'FLU'], vitals: 'none' }
};
const MAX = { HP: 100, MP: 60, WILL: 100, AFF: 100, FLU: 100, TIME: 60 };
const LABEL = { HP: 'HP', MP: 'MP', WILL: '의지', AFF: '호감', FLU: '유창', TIME: '남은분', STR: '근력', AGI: '민첩', SEN: '감각' };
const BUFF = { BLD: '출혈', PSN: '중독', STN: '기절', FRC: '골절', FEAR: '공포', CNF: '혼란', BRN: '화상' };
const CAT = { SWD: ['sword', '무기'], ARM: ['shield', '방어구'], POT: ['potion', '소모품'], KEY: ['key', '열쇠'], TOL: ['gear', '도구'], ETC: ['gem', '기타'] };
const DB_LABEL = DICT.LABEL;

/* ---------- 상태 ---------- */
const G = window.G = {
  genre: 'vr', lang: 'en', st: {}, buffs: {}, inv: [], skills: [], clues: [], db: [], log: [],
  queue: [], busy: false, loading: false, popup: false, author: false, hudPeek: false, turn: 0, mockIdx: 0,
  laws: LS.get('laws', []), dict: LS.get('dict', {}), muted: LS.get('muted', false)
};
const buffName = c => G.dict[c] || BUFF[c] || c;

/* ---------- Web Audio 효과음 (파일 0개) ---------- */
const SFX = (() => {
  let ac;
  const ctx = () => {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  let GAIN = 1; // 거리 감쇠용 전체 배율
  function tone(f, d, { type = 'sine', vol = .12, to, at = 0 } = {}) {
    vol *= GAIN;
    if (G.muted) return;
    try {
      const c = ctx(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + .02);
    } catch {}
  }
  function noise(d, { vol = .2, freq = 800, q = 1, type = 'lowpass', at = 0 } = {}) {
    vol *= GAIN;
    if (G.muted) return;
    try {
      const c = ctx(), t = c.currentTime + at, n = c.sampleRate * d | 0, b = c.createBuffer(1, n, c.sampleRate), ch = b.getChannelData(0);
      for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
      s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
    } catch {}
  }
  return {
    click: () => tone(1200, .04, { type: 'square', vol: .03 }),
    ding: () => { tone(1318.5, .3, { vol: .1 }); tone(1975.5, .45, { vol: .08, at: .08 }); },
    thud: () => { tone(140, .35, { vol: .5, to: 40 }); noise(.18, { vol: .35, freq: 400 }); },
    tick: () => tone(220, .08, { type: 'triangle', vol: .2, to: 90 }),
    slash: () => noise(.22, { vol: .3, freq: 3000, type: 'bandpass', q: .8 }),
    whoosh: () => noise(.3, { vol: .25, freq: 1500, type: 'bandpass', q: 2 }),
    magic: () => [880, 1108.7, 1318.5, 1760].forEach((f, i) => tone(f, .4, { vol: .05, at: i * .07 })),
    drip: () => tone(1800 + Math.random() * 900, .12, { vol: .05, to: 700 }),
    heart: () => { tone(62, .14, { vol: .45, to: 40 }); tone(58, .14, { vol: .35, to: 38, at: .2 }); },
    roar: () => { tone(90, 1.1, { type: 'sawtooth', vol: .25, to: 55 }); tone(135, .9, { type: 'sawtooth', vol: .12, to: 70, at: .05 }); noise(1, { vol: .25, freq: 300 }); },
    clang: () => { tone(1567, .5, { type: 'triangle', vol: .12 }); tone(2350, .35, { vol: .06 }); noise(.08, { vol: .25, freq: 5000, type: 'highpass' }); },
    boom: () => { tone(70, 1, { vol: .6, to: 30 }); noise(.9, { vol: .5, freq: 500 }); },
    at(g, fn) { GAIN = g; try { fn(); } finally { GAIN = 1; } },
    unlock: () => { try { ctx(); } catch {} }
  };
})();

/* ---------- Canvas 이펙트 ---------- */
const FX = (() => {
  const cv = $('fx'), c = cv.getContext('2d');
  let W = 0, H = 0, raf = 0, parts = [], trails = [];
  const fit = () => { const d = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); };
  addEventListener('resize', fit); fit();

  function loop(now) {
    c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    trails = trails.filter(t => {
      const k = (now - t.t0) / t.dur; if (k >= 1.6) return false;
      const p = Math.min(1, Math.max(0, k)), a = k < 1 ? 1 : 1 - (k - 1) / .6, q = Math.max(0, p - t.len);
      const x = t.x1 + (t.x2 - t.x1) * p, y = t.y1 + (t.y2 - t.y1) * p, tx = t.x1 + (t.x2 - t.x1) * q, ty = t.y1 + (t.y2 - t.y1) * q;
      const g = c.createLinearGradient(tx, ty, x, y);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, t.color);
      c.globalAlpha = a; c.strokeStyle = g; c.lineWidth = t.w; c.shadowColor = t.color; c.shadowBlur = 22;
      c.beginPath(); c.moveTo(tx, ty); c.lineTo(x, y); c.stroke();
      return true;
    });
    parts = parts.filter(p => {
      if (--p.life <= 0) return false;
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= .98;
      c.globalAlpha = p.life / p.max; c.fillStyle = p.color; c.shadowColor = p.color; c.shadowBlur = 12;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill();
      return true;
    });
    c.globalAlpha = 1; c.shadowBlur = 0;
    if (trails.length || parts.length) raf = requestAnimationFrame(loop);
    else { c.clearRect(0, 0, W, H); raf = 0; }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const spray = (x, y, n, color, spd, g, life) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, s = Math.random() * spd;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g, life: life * (.6 + Math.random() * .4) | 0, max: life, r: 1 + Math.random() * 2.5, color });
    }
    kick();
  };
  const trail = (x1, y1, x2, y2, color, w, dur, len) => { trails.push({ x1, y1, x2, y2, color, w, dur, len, t0: performance.now() }); kick(); };
  const shake = () => { const b = document.body; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 450); };
  const flash = color => { const f = $('flash'); f.style.background = color; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); };

  /* 위치 이펙트: p = { x, y, s(크기 배율), g(소리 배율), loud, near } — 남이 맞거나 싸우는 곳에서 작게.
     p가 없으면 주인공 자신에게 일어난 일(화면 전체) */
  const local = {
    hit: p => { SFX.at(p.g, SFX.thud); spray(p.x, p.y, 10 + 24 * p.s, '#ff4060', 2 + 4 * p.s, .15, 35); },
    slash: p => { SFX.at(p.g, SFX.slash); const L = 60 * p.s + 14; trail(p.x - L, p.y - L * .7, p.x + L, p.y + L * .5, '#bfefff', 1.5 + 4 * p.s, 160, .75); spray(p.x, p.y, 6 + 14 * p.s, '#cdf3ff', 1 + 3 * p.s, 0, 25); },
    clash: p => { SFX.at(p.g, SFX.clang); spray(p.x, p.y, 8 + 20 * p.s, '#ffe9a8', 2 + 4 * p.s, .05, 22); },
    arrow: p => { SFX.at(p.g, SFX.whoosh); trail(p.fx ?? -30, p.fy ?? p.y - 20, p.x, p.y, '#ffd27a', 1.5 + 2 * p.s, 230, .35); },
    magic: p => { SFX.at(p.g, SFX.magic); spray(p.x, p.y, 20 + 30 * p.s, '#8fb8ff', 1 + 2 * p.s, -.02, 60); },
    heal: p => { SFX.at(p.g, SFX.magic); spray(p.x, p.y, 14 + 20 * p.s, '#6dffb0', 1 + 2 * p.s, -.03, 60); },
    roar: p => { SFX.at(p.g, SFX.roar); if (p.loud || p.near) { shake(); vib([60, 40, 120]); } },
    boom: p => { SFX.at(p.g, SFX.boom); flash(`rgba(255,180,90,${.15 + .3 * p.s})`); spray(p.x, p.y, 20 + 40 * p.s, '#ffb35a', 2 + 6 * p.s, .1, 50); if (p.loud || p.near) { shake(); vib(200); } }
  };
  function play(type, p) {
    if (p && local[type]) return local[type](p);
    if (p) { SFX.at(p.g, () => SFX[type]?.()); return; }
    (self[type] || (() => SFX[type]?.()))();
  }
  const self = {
    shake, flash, play,
    clash() { SFX.clang(); flash('rgba(255,240,200,.2)'); spray(W / 2, H * .45, 30, '#ffe9a8', 6, .05, 30); },
    roar() { SFX.roar(); shake(); vib([80, 40, 160]); },
    boom() { SFX.boom(); shake(); vib(250); flash('rgba(255,170,80,.45)'); spray(W / 2, H * .5, 70, '#ffb35a', 8, .1, 60); },
    hit() { shake(); flash('radial-gradient(transparent 30%, rgba(255,20,50,.6))'); SFX.thud(); vib(120); spray(W / 2, H * .45, 40, '#ff4060', 6, .15, 45); },
    slash() { SFX.slash(); flash('rgba(200,240,255,.18)'); trail(W * .08, H * .22, W * .92, H * .66, '#bfefff', 6, 170, .75); setTimeout(() => trail(W * .88, H * .18, W * .15, H * .72, '#7fd8ff', 4, 150, .7), 110); spray(W / 2, H * .45, 26, '#cdf3ff', 5, 0, 35); },
    arrow() { SFX.whoosh(); trail(-30, H * .34, W + 30, H * .44, '#ffd27a', 3, 230, .35); },
    magic() { SFX.magic(); for (let i = 0; i < 60; i++) parts.push({ x: W / 2 + (Math.random() - .5) * W * .7, y: H * .72 + Math.random() * H * .22, vx: (Math.random() - .5) * .6, vy: -1 - Math.random() * 2.5, g: -.01, life: 80, max: 80, r: 1 + Math.random() * 3, color: Math.random() < .5 ? '#5ad1ff' : '#a98bff' }); kick(); },
    heal() { SFX.magic(); spray(W / 2, H * .5, 50, '#6dffb0', 3, -.03, 70); }
  };
  return self;
})();

// <fx type at="대상id" from="대상id" loud="1"/> → 시야 속 그 대상 위치·거리에 맞춘 이펙트·소리
function fxPoint(a) {
  if (!a || (!a.at && !a.from)) return null;
  const spot = id => {
    const o = (G.scene || []).find(x => x.id === id); if (!o) return null;
    const el = document.querySelector(`#scene [data-id="${CSS.escape(id)}"] svg`), d = polar(o).d;
    const r = el && +el.closest('.sil').style.opacity > 0 ? el.getBoundingClientRect() : null;
    return { d, x: r ? r.left + r.width / 2 : null, y: r ? r.top + r.height * .45 : null };
  };
  const at = a.at ? spot(a.at) : null, from = a.from ? spot(a.from) : null, loud = a.loud === '1';
  if (a.from && !a.at) { // 그 대상이 주인공을 향해 (예: 궁수가 나에게 화살)
    return from?.x != null ? { x: innerWidth / 2, y: innerHeight * .55, fx: from.x, fy: from.y, s: 1, g: 1, near: true } : null;
  }
  if (!at) return null;
  const d = at.d, g = loud ? Math.max(.6, 1 / (1 + d / 10)) : 1 / (1 + d / 4);
  // 시야 밖(등 뒤 등)이면 소리만
  return { x: at.x ?? -999, y: at.y ?? -999, fx: from?.x, fy: from?.y, s: Math.max(.15, Math.min(1, 2.6 / d)), g, loud, near: d < 4 };
}

/* ---------- 파서 (XML 누락 Fallback 포함) ---------- */
function attrs(s) { const o = {}; String(s || '').replace(/([\w-]+)\s*=\s*"([^"]*)"/g, (_, k, v) => { o[k] = v; }); return o; }
const splitBar = s => String(s).split('|').map(x => x.trim()).filter(Boolean);

function parse(raw) {
  const items = [];
  const s = String(raw || '').replace(/<\/?timeline\s*>/gi, '\n');
  const re = /<(burst|popup_window|choices|d|say|fx|see|gone|view|t|move|turn|look|face|wait|note)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1\s*>)/gi;
  let last = 0, m;
  while ((m = re.exec(s))) {
    pushText(s.slice(last, m.index));
    last = re.lastIndex;
    const tag = m[1].toLowerCase(), a = attrs(m[2]), body = (m[3] || '').trim();
    if (tag === 'burst') { const l = splitBar(body); if (l.length) items.push({ t: 'burst', lines: l }); }
    else if (tag === 'choices') { const o = splitBar(body); if (o.length) items.push({ t: 'choices', opts: o }); }
    else if (tag === 'd') { const c = body.split(/[,\n]/).map(x => x.trim()).filter(Boolean); if (c.length) items.push({ t: 'd', codes: c }); }
    else if (tag === 'fx') items.push({ t: 'fx', type: a.type || body, a });
    else if (tag === 'say') items.push({ t: 'say', text: body, ko: a.ko, hint: a.hint });
    else if (tag === 'see') items.push({ t: 'see', a });
    else if (tag === 'move') items.push({ t: 'move', a });
    else if (tag === 'turn') items.push({ t: 'turn', dir: a.dir || body });
    else if (tag === 'look') items.push({ t: 'look', id: a.at || body });
    else if (tag === 'note') items.push({ t: 'note', title: a.title || '', body: String(body || '').trim() });
    else if (tag === 'wait') items.push({ t: 'wait', opts: String(body || '').split('|').map(x => x.trim()).filter(Boolean).slice(0, 4) });
    else if (tag === 'face') items.push({ t: 'face', id: a.id || body, emo: a.emo, off: a.off === '1' });
    else if (tag === 'gone') items.push({ t: 'gone', id: a.id || body });
    else if (tag === 'view') items.push({ t: 'view', type: a.type || body, off: a.off === '1' });
    else if (tag === 't') { if (body) items.push({ t: 'line', text: body.replace(/<[^>]*>/g, ''), tone: a.tone }); }
    else if (tag === 'popup_window' && a.off === '1') items.push({ t: 'popoff' });
    else if (tag === 'popup_window') {
      const parts = splitBar(body), opts = parts.filter(p => /^\[.+\]$/.test(p)).map(p => p.slice(1, -1));
      items.push({ t: 'popup', title: a.title || 'SYSTEM', kind: a.kind || 'info', stay: a.stay === '1', block: a.block === '1', body: parts.filter(p => !/^\[.+\]$/.test(p)).join('\n'), opts });
    }
  }
  pushText(s.slice(last));
  return items;

  // 태그 밖 텍스트·깨진 태그 → 문장 단위로 분리
  function pushText(t) {
    t = t.replace(/<\/?[a-zA-Z_][^<>]*>?/g, ' ');
    t.split(/\n+|\s*\|\s*/).flatMap(splitSent)
      .map(x => x.trim()).filter(x => x && /[^\s.·…—-]/.test(x))
      .forEach(text => items.push({ t: 'line', text }));
  }
}

// 문장 분리: 따옴표 안의 대사는 자르지 않음
function splitSent(t) {
  const out = []; let buf = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]; buf += c;
    if (c === '"') q = !q; else if ('“「『'.includes(c)) q = true; else if ('”」』'.includes(c)) q = false;
    if (!q && /\s/.test(t[i + 1] || '') && (/[.!?。！？…]/.test(c) || (/["”」』]/.test(c) && /[.!?。！？…]/.test(t[i - 1] || '')))) { out.push(buf); buf = ''; }
  }
  out.push(buf);
  return out;
}

/* ---------- 본문 렌더 ---------- */
function scrollEnd() { const s = $('story'); requestAnimationFrame(() => { s.scrollTop = s.scrollHeight; }); }
function addLine(text, cls) {
  cls = cls || (/^["“'‘「『]/.test(text) ? 'dlg' : 'narr');
  const p = document.createElement('p');
  p.className = 'ln ' + cls; p.textContent = text;
  $('lines').append(p);
  if (cls !== 'sys') G.log.push(cls.startsWith('act') ? '▶ ' + text : text);
  scrollEnd();
  return p;
}
function addSay(it) {
  const p = document.createElement('p');
  p.className = 'ln say';
  p.innerHTML = `<span class="fl">${esc(it.text)}</span><span class="tr" hidden>${esc(it.ko)}${it.hint ? `<small>💡 ${esc(it.hint)}</small>` : ''}</span>`;
  p.addEventListener('click', e => { e.stopPropagation(); SFX.click(); const tr = p.querySelector('.tr'); tr.hidden = !tr.hidden; scrollEnd(); });
  $('lines').append(p);
  G.log.push(it.text);
  scrollEnd();
}
function updateTap() {
  document.body.classList.toggle('explore', !!G.waiting && exploreMode()); document.body.classList.toggle('away', !!G.home);
  const t = $('tap');
  t.classList.toggle('loading', G.loading);
  t.textContent = G.loading ? '◌ 미래 타임라인 생성 중…' : G.busy ? '' : G.waiting ? (exploreMode() ? '‹ › 둘러보고 · 대상을 눌러 조사 · 버튼이나 입력으로 행동' : '▼ 버튼을 고르거나 직접 입력') : $('choices').children.length ? '▼ 행동 버튼을 눌러 진행 (다른 행동은 직접 입력)' : G.queue.some(i => !['d', 'fx'].includes(i.t)) ? '▼ 터치하여 진행' : '▼ 터치 = 가만히 지켜보기';
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800); }

/* ---------- 큐 진행 ---------- */
function instant(it) {
  if (it.t === 'd') { it.codes.forEach(applyCode); renderHUD(); return true; }
  if (it.t === 'fx') { FX.play(it.type, fxPoint(it.a)); return true; }
  if (it.t === 'see') { seeObj(it.a); return true; }
  if (it.t === 'move') { moveMe(it.a); return true; }
  if (it.t === 'popoff') { closePopup(); return true; }
  if (it.t === 'turn') { turnMe(it.dir); return true; }
  if (it.t === 'look') { lookAt(it.id); return true; }
  if (it.t === 'gone') { faceOff(it.id); G.scene = G.scene.filter(o => o.id !== it.id); renderHUD(); return true; }
  if (it.t === 'face') { if (it.off) faceOff(); else faceOn(it.id, it.emo); return true; }
  if (it.t === 'view') { setView(it.type, it.off); return true; }
  return false;
}
function drainInstant() { while (G.queue.length && instant(G.queue[0])) G.queue.shift(); }

function step() {
  // 시간이 한 줄 흐름: 머무는(stay) 창이 아니면 창은 닫힘
  if (!G.popup && !G.popStay && !$('popup').hidden) closePopup();
  while (G.queue.length) {
    const it = G.queue.shift();
    if (instant(it)) continue;
    show(it);
    return;
  }
  passTurn();
}

async function show(it) {
  if (it.t === 'line') { const p = addLine(it.text); if (it.tone) p.classList.add('tone-' + it.tone); }
  else if (it.t === 'say') addSay(it);
  else if (it.t === 'choices') renderChoices(it.opts);
  else if (it.t === 'wait') { // 열린 상황: 다음 행동은 유저가 직접 (퍼즐·추리·중요한 결정)
    G.waiting = true; G.queue.length = 0; clearChoices();
    // 탐색 선택지(방을 둘러본다·안에 들어가 본다 등): 정답이 아닌 '어디를 볼지' 정도. 누르면 그 행동으로 새로 씀
    (it.opts || []).forEach(t => { const b = document.createElement('button'); b.className = 'hbtn choice open'; b.textContent = t; b.onclick = () => { SFX.click(); send(t); }; $('choices').append(b); });
    const s = document.createElement('button'); s.className = 'hbtn choice stay'; s.textContent = '… 가만히';
    s.onclick = () => { SFX.click(); send('아무것도 하지 않고 가만히 상황을 지켜본다', 'stay'); };
    $('choices').append(s); updateTap();
  }
  else if (it.t === 'note') { // 주인공 눈에 보이는 글: 글로 묘사하지 않고 시야(위쪽)에 그대로 보여 줌 = 시야 공유
    let n = $('sceneNote'); if (!n) { n = document.createElement('div'); n.id = 'sceneNote'; n.onclick = e => { e.stopPropagation(); n.hidden = true; }; $('stage').append(n); }
    n.innerHTML = (it.title ? `<b>${esc(it.title)}</b>` : '') + esc(it.body); n.hidden = false; n.dataset.loc = G.curLoc || '';
    G.log.push(`[${it.title || '보이는 글'}] ${it.body.replace(/\n/g, ' / ')}`); SFX.click?.(); step(); return;
  }
  else if (it.t === 'popup') {
    // 시야를 가리는 창 대신: 경고는 몸의 감각(본문·시야 연출)으로 이미 전달되므로 생략, 나머지는 글 흐름 속 얇은 줄
    if (it.kind === 'warn') { step(); return; }
    // 시스템 창이 실제로 있는 세계(게임 시스템 등): 글이 아니라 진짜 반투명 창으로 띄움
    if (typeof sysUI === 'function' && sysUI()) { G.log.push(`[${it.title}] ${it.body.replace(/\n/g, ' / ')}`); openPopup(it); return; }
    const p = document.createElement('p');
    p.className = 'ln win ' + (it.kind || 'info');
    p.innerHTML = `<b>${esc(it.title)}</b>${esc(it.body)}`;
    $('lines').append(p); G.log.push(`[${it.title}] ${it.body.replace(/\n/g, ' / ')}`); scrollEnd(); SFX.ding();
    if (it.opts.length) renderChoices(it.opts);
  }
  else if (it.t === 'burst') {
    // 불가항력 자동 연타: 입력 차단 후 0.3초 간격 확정 출력
    G.busy = true; document.body.classList.add('bursting'); updateTap();
    for (let i = 0; i < it.lines.length; i++) {
      addLine(it.lines[i], 'burst'); SFX.tick(); vib(25);
      if (i < it.lines.length - 1) await sleep(300);
    }
    await sleep(150);
    G.busy = false; document.body.classList.remove('bursting');
    drainInstant();
  }
  updateTap();
  maybePrefetch();
}

async function passTurn() {
  if (G.loading) return;
  window.AI?.snapshot?.(); clearChoices();
  if (PF.p) { // 미리 받아둔 타임라인 즉시 사용
    const p = PF.p; PF.p = null;
    G.loading = true; updateTap();
    const r = await p;
    G.loading = false;
    const items = r.err ? [] : parse(r.raw);
    if (items.length) {
      G.turn++; G.queue.push(...items);
      window.AI?.afterTurn?.(r.raw, r.ctx);
      step(); updateTap();
      return;
    }
  }
  request({ kind: 'pass', action: null });
}

/* ---------- 선행 로딩 (Pre-fetch): 남은 줄이 2줄 이하이고 선택지가 없으면 다음 타임라인을 미리 받아둔다 ---------- */
const PF = { p: null, tok: 0 };
function makeCtx(o) {
  const mv = G.moves?.length ? `(직전에 주인공이 직접 움직임: ${G.moves.join(' → ')}) ` : ''; if (G.moves) G.moves.length = 0;
  return {
    genre: G.genre, lang: G.lang, turn: G.turn + 1, laws: G.laws.slice(), stats: { ...G.st }, buffs: { ...G.buffs },
    hudPeek: G.hudPeek, sight: mv + sceneText(), recent: G.log.slice(G.db.some(r => r[0] === 'SS') ? -6 : -12), ...o
  };
}
function maybePrefetch() {
  if (G.waiting || PF.p || G.loading || G.busy || !G.genre || $('game').hidden) return;
  if (G.queue.some(i => i.t === 'popup' && i.opts.length > 1)) return;
  const future = G.queue.filter(i => ['line', 'say', 'burst', 'choices'].includes(i.t))
    .map(i => i.t === 'burst' ? i.lines.join(' ') : i.t === 'choices' ? '▶ ' + i.opts[0] : i.text);
  if (future.length > 2) return;
  const tok = ++PF.tok;
  const ctx = makeCtx({ kind: 'pass', action: null, prefetch: true, hudPeek: false, recent: [...G.log, ...future].slice(-12) });
  PF.p = Promise.resolve().then(() => (window.AI?.request || mockAI)(ctx)).then(raw => ({ raw, ctx, tok }), err => ({ err, tok }));
}
function dropPrefetch() { PF.p = null; PF.tok++; }

/* ---------- 개입 (선택지/입력/작가/팝업) ---------- */
function send(text, kind = 'input') {
  text = String(text || '').trim();
  if (!text || G.loading || G.busy) return false;
  if (G.popup && kind !== 'popup') { nudgePop(); return false; }
  G.waiting = false; if (!G.popStay) closePopup();
  if ($('sceneNote')) $('sceneNote').hidden = true; // 행동하면 시선이 옮겨감
  window.AI?.snapshot?.(); dropPrefetch();
  G.queue.length = 0; clearChoices();
  const author = kind === 'input' && G.author;
  addLine(text, author ? 'act author' : 'act');
  let judge = null;
  const power = kind === 'input' ? G.power : 3;
  if (power === 5 && !author && 'WILL' in G.st) { // 전력: 의지력 소모 판정
    judge = G.st.WILL >= 50 ? 'HIGH' : 'LOW';
    applyCode('S:WILL:-10');
  }
  setPower(3);
  if (author) { $('author').checked = false; setAuthor(false); }
  request({ kind, action: text, author, judge, power });
  return true;
}

// 시야 자동 정리(장르 무관 한 가지 기준): 장소가 바뀌면 이전 장소의 사물은 치움. 같은 장소에 있는 동안은 유지
function tidyScene() {
  if (!G.curLoc) return;
  const before = G.scene.length;
  G.scene = G.scene.filter(o => !o.obj || !o.loc || o.loc === G.curLoc);
  const nt = $('sceneNote'); if (nt && nt.dataset.loc && nt.dataset.loc !== G.curLoc) nt.hidden = true;
  if (G.home && ![...G.home.keys()].some(id => G.scene.some(o => o.id === id && o.obj))) G.home = null; // 장소가 바뀌면 이동 기준점 초기화
  if (G.scene.length !== before) renderScene();
}
async function request(o) {
  if (G.loading) return;
  dropPrefetch(); tidyScene();
  const ctx = makeCtx(o);
  G.loading = true; G.turn++; updateTap();
  G.hudPeek = false;
  try {
    const raw = await (window.AI?.request || mockAI)(ctx);
    const items = parse(raw);
    if (!items.length) throw new Error('빈 응답');
    G.queue.push(...items);
    G.loading = false;
    window.AI?.afterTurn?.(raw, ctx);
    step();
  } catch (e) {
    G.loading = false;
    addLine('⚠ 응답 오류: ' + (e.message || e), 'sys');
  }
  updateTap();
}

/* ---------- 압축 코드 적용 (<d>) ---------- */
function applyCode(code) {
  const p = code.split(':').map(s => s.trim()), k = p[0].toUpperCase();
  if (k === 'S') {
    const key = p[1], v = Number(p[2]) || 0, old = G.st[key] ?? 0;
    G.st[key] = Math.max(0, Math.min(MAX[key] ?? 999, old + v));
    if (key === 'HP' && v < 0) FX.hit();
    if (key === 'HP' && v > 0) FX.heal();
  } else if (k === 'B') {
    const v = Number(p[2]) || 0;
    if (v) G.buffs[p[1]] = v; else delete G.buffs[p[1]];
  } else if (k === 'I') {
    const [, cat, name, dq, ...rest] = p, q = Number(dq) || 0, opt = rest.join(':');
    if (!name) return;
    if (cat === 'CLU') { if (q > 0 && !G.clues.some(c => c.name === name)) G.clues.push({ name, opt }); return; }
    let it = G.inv.find(i => i.name === name);
    if (!it) { if (q <= 0) return; it = { cat, name, qty: 0, opt }; G.inv.push(it); }
    it.qty += q; if (opt) it.opt = opt;
    if (it.qty <= 0) G.inv.splice(G.inv.indexOf(it), 1);
  } else if (k === 'K') {
    const [, name, grade = '', ...eff] = p, s = G.skills.find(x => x.name === name);
    if (s) Object.assign(s, { grade, eff: eff.join(':') }); else if (name) G.skills.push({ name, grade, eff: eff.join(':') });
  } else if (k === 'W') { // 부상 부위 W:LLEG:0~3
    const v = Math.max(0, Math.min(3, Number(p[2]) || 0));
    if (v) G.wounds[p[1]] = v; else delete G.wounds[p[1]];
  } else if (k === 'UI' && p[1] === 'VIT' && ['bar', 'body', 'none'].includes(p[2])) {
    G.vitals = p[2];
  } else if (k === 'DICT') {
    G.dict[p[1]] = p.slice(2).join(':'); LS.set('dict', G.dict); toast(`사전 등록: ${p[1]}`);
  } else if (DB_LABEL[k] && (p[1] || k === 'SS')) {
    p[0] = k;
    const id = DICT.key(p), i = G.db.findIndex(r => r[0] === k && DICT.key(r) === id);
    if (k === 'L' && opt('locTitle') && G.curLoc !== p[1]) showLoc(p);
    if (k === 'L') G.curLoc = p[1];
    if (i >= 0) G.db[i] = p; else G.db.push(p);
  }
}

/* ---------- HUD ---------- */
// 상시 수치 대신: 주인공 시야(실루엣) + 세계관별 신체 표시
function renderHUD() {
  renderScene(); renderView();
}

/* ---------- 시야 연출 (<view type=.. off="1"/>) + 상태 자동 연출 ---------- */
const VIEW_ONCE = { shake: () => FX.shake(), flash: () => FX.flash('rgba(255,255,255,.85)') };
const VIEW_KEEP = ['dizzy', 'blur', 'dark', 'tunnel', 'blood', 'underwater', 'night', 'rain', 'fog'];
function setView(type, off) {
  type = String(type || '').toLowerCase();
  if (type === 'clear') G.views = [];
  else if (VIEW_ONCE[type]) return VIEW_ONCE[type]();
  else if (VIEW_KEEP.includes(type)) {
    G.views = (G.views || []).filter(v => v !== type);
    if (!off) G.views.push(type);
  }
  renderView();
}
let heartTimer = 0;
/* ---------- 선택 연출: 장소 표시 · 접근 긴장 ---------- */
function showLoc(r) {
  const el = document.createElement('div');
  el.className = 'loc-title';
  el.innerHTML = `<b>${esc(r[2] || '')}</b><small>${esc(window.DICT ? [DICT.get(r[3]), String(r[5] || '').split('_').map(DICT.get).join(' ')].filter(Boolean).join(' · ') : '')}</small>`;
  document.body.append(el); setTimeout(() => el.remove(), 3200);
}
function approach(dist) {
  const el = document.createElement('div');
  el.className = 'vw-approach ' + dist; $('view').append(el);
  SFX.heart(); vib(dist === 'near' ? [60, 80, 60] : 40);
  setTimeout(() => el.remove(), 1400);
}

/* ---------- 환경음 (Web Audio 합성, 파일 0개) ---------- */
function ambKind(v, loc) {
  if (!opt('amb') || $('game').hidden || G.muted) return '';
  if (v.has('underwater')) return 'water';
  if (v.has('rain')) return 'rain';
  const ter = loc?.[3] || '';
  if (ter === 'TER03' || ter === 'TER02') return 'cave';
  if (ter === 'TER04' || ter === 'TER05') return 'wind';
  if (ter === 'TER01') return 'crowd';
  return '';
}
const AMB = (() => {
  let ac, cur = '', nodes = null;
  const make = kind => {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const n = ac.sampleRate * 3, buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = kind === 'rain' || kind === 'crowd' ? w : (last + .02 * w) / 1.02; ch[i] = kind === 'rain' || kind === 'crowd' ? w : last * 3.5; }
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; src.loop = true;
    const P = { rain: ['highpass', 1200, .05], wind: ['lowpass', 500, .35], cave: ['lowpass', 180, .5], crowd: ['bandpass', 700, .025], water: ['lowpass', 260, .45] }[kind];
    f.type = P[0]; f.frequency.value = P[1]; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
    g.gain.linearRampToValueAtTime(P[2], ac.currentTime + 2);
    let lfo = null;
    if (kind === 'wind' || kind === 'water') { // 바람 세기 출렁임
      lfo = ac.createOscillator(); const lg = ac.createGain();
      lfo.frequency.value = kind === 'wind' ? .15 : .3; lg.gain.value = kind === 'wind' ? 300 : 80;
      lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    }
    let drip = kind === 'cave' ? setInterval(() => { if (Math.random() < .5) SFX.drip?.(); }, 2600) : 0;
    return { src, g, lfo, drip };
  };
  const stop = () => {
    if (!nodes) return;
    const { src, g, lfo, drip } = nodes; nodes = null; clearInterval(drip);
    try { g.gain.linearRampToValueAtTime(0, ac.currentTime + 1.2); setTimeout(() => { src.stop(); lfo?.stop(); }, 1300); } catch {}
  };
  return {
    set(kind) {
      if (kind === cur) return;
      cur = kind; stop();
      if (kind) try { if (ac?.state === 'suspended') ac.resume(); nodes = make(kind); } catch {}
    }
  };
})();

function renderView() {
  const v = new Set(G.views || []);
  if ('HP' in (G.st || {}) && G.st.HP / (MAX.HP || 100) <= .3 && G.genre) v.add('lowhp');
  if ((G.wounds?.HEAD || 0) >= 2) v.add('dizzy');
  const loc = (G.db || []).filter(r => r[0] === 'L').pop();
  if (loc && /NT/.test(loc[5] || '')) v.add('night');
  if (loc && /RN/.test(loc[5] || '')) v.add('rain');
  if ($('game').hidden) v.clear();
  const list = [...v], el = $('view');
  if (el.dataset.v !== list.join()) {
    el.dataset.v = list.join();
    el.innerHTML = list.map(t => `<div class="vw-${t}"></div>`).join('');
    document.body.className = document.body.className.replace(/\bvw-\S+/g, '').trim();
    list.forEach(t => document.body.classList.add('vw-' + t));
  }
  AMB.set(ambKind(v, loc));
  if (v.has('lowhp') && !heartTimer) heartTimer = setInterval(() => { SFX.heart(); vib([40, 120, 40]); }, 1100);
  if (!v.has('lowhp') && heartTimer) { clearInterval(heartTimer); heartTimer = 0; }
}

/* ---------- 주인공 시야: <see id icon label dist hostile/> ---------- */
// 실루엣 라이브러리: 기본 + 데이터 AI가 그려 저장한 것(재사용)
G.silLib = LS.get('sils', {});
const hasSil = n => SIL.includes(n) || !!G.silLib[n] || !!document.getElementById('s-' + n);
function injectSil(name, d) {
  if (document.getElementById('s-' + name)) return;
  const ns = 'http://www.w3.org/2000/svg', sym = document.createElementNS(ns, 'symbol'), path = document.createElementNS(ns, 'path');
  sym.id = 's-' + name; sym.setAttribute('viewBox', '0 0 24 24'); path.setAttribute('d', d);
  sym.append(path); document.querySelector('svg[aria-hidden]').append(sym);
}
Object.entries(G.silLib).forEach(([n, d]) => injectSil(n, d));
const SIL = ['person', 'wolf', 'beast', 'bird', 'dragon', 'skull', 'slime', 'door', 'chest', 'fire', 'item'];
/* ---------- 주인공 시야: 간이 3D (주인공 기준 좌표) ----------
   모든 대상은 주인공 기준 x(오른쪽+ m)·z(앞쪽 m)로 저장. 원근 투영으로 위치·크기를 그리고,
   주인공이 움직이거나 돌면(<move>/<turn>) 좌표가 바뀌어 시점이 따라 변함 */
const ANG = { l: -36, cl: -17, c: 0, cr: 17, r: 36, sl: -90, sr: 90, b: 180 };
const DEP = { near: 2.6, mid: 6, far: 14 };
// 실제 크기 [높이 m, 너비 m]
const SIZE = { person: [1.7, .55], wolf: [.9, 1.2], beast: [1.6, 1.6], bird: [.4, .6], dragon: [6, 8], skull: [.3, .3], slime: [.6, .8], door: [2.2, 1.1], chest: [.6, .9], fire: [.8, .8], item: [.35, .35], unknown: [1.6, .8],
  woman: [1.65, .5], knight: [1.85, .65], robe: [1.75, .6], elf: [1.8, .5], goblin: [1.1, .6], orc: [2.1, .9], child: [1.2, .4], skeleton: [1.75, .5],
  pillar: [4.5, .9], altar: [1.1, 2], gate: [5, 4], wall: [3, 6], window: [1.5, 1.2], stairs: [2.5, 3], table: [.8, 1.6], tree: [6, 3], rock: [1.2, 1.8], statue: [2.6, 1], torch: [1.8, .35], crate: [.8, .8], bed: [.7, 2], building: [10, 8], car: [1.5, 4] };
const polar = o => ({ d: Math.hypot(o.x, o.z), a: Math.atan2(o.x, o.z) * 180 / Math.PI });
const distCat = d => d < 4 ? 'near' : d < 10 ? 'mid' : 'far';
const posCat = a => Math.abs(a) > 120 ? 'b' : a < -45 ? 'sl' : a > 45 ? 'sr' : a < -27 ? 'l' : a < -8 ? 'cl' : a <= 8 ? 'c' : a <= 27 ? 'cr' : 'r';
function seeObj(a) {
  if (!a.id) return;
  const icon = String(a.icon || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (icon && !hasSil(icon)) window.AI?.makeSil?.(icon, a.label);
  const prev = (G.scene || []).find(x => x.id === a.id);
  const o = { id: a.id, loc: G.curLoc || prev?.loc || null, obj: a.kind === 'obj' || prev?.obj || false, icon: icon || prev?.icon || 'unknown', label: a.label || prev?.label || '??', hostile: a.hostile === '1' };
  // 방향·거리를 새로 주면 그 자리로, 안 주면 이전 좌표 유지
  if (a.dist || a.pos || !prev) {
    const p0 = prev ? polar(prev) : { d: 6, a: 0 };
    const d = DEP[a.dist] ?? p0.d, ang = (a.pos in ANG ? ANG[a.pos] : prev ? p0.a : [0, -25, 25, -50, 50][(G.scene || []).length % 5]) * Math.PI / 180;
    o.x = d * Math.sin(ang); o.z = d * Math.cos(ang);
  } else { o.x = prev.x; o.z = prev.z; }
  if (opt('approach') && o.hostile && prev && polar(o).d < polar(prev).d - 1) approach(distCat(polar(o).d));
  // 바라보는 방향 h(주인공 기준 각도). face="me|away|l|r|대상id", 없으면 이전 값, 처음이면 주인공 쪽
  const bear = polar(o).a, tgt = a.face && (G.scene || []).find(x => x.id === a.face);
  o.h = tgt ? Math.atan2(tgt.x - o.x, tgt.z - o.z) * 180 / Math.PI
    : { me: bear + 180, away: bear, l: bear - 90, r: bear + 90 }[a.face] ?? prev?.h ?? (o.obj ? 180 : bear + 180);
  if (FACE === o.id && polar(o).d > 4) faceOff();
  // 곁에 온 인물이 더 가까운 큰 사물(기둥 등)에 가려지면, 그 사물 옆으로 살짝 비켜 세움 (멀리 있는 적의 엄폐는 그대로)
  if (!o.obj) { const oc = occluder(o); if (oc && polar(o).d < 4.5) { const po = polar(oc), pl = polar(o), side = pl.a >= po.a ? 1 : -1, na = (po.a + side * (oc.half + 9)) * Math.PI / 180; o.x = pl.d * Math.sin(na); o.z = pl.d * Math.cos(na); } }
  const walk = prev && (Math.hypot(prev.x - o.x, prev.z - o.z) > .3 || Math.abs((prev.h ?? 0) - (o.h ?? 0)) > 5), snap = walk ? snapScene() : null;
  if (prev) Object.assign(prev, o); else G.scene.push(o);
  ['obj', 'live'].forEach(t => { const list = G.scene.filter(x => !!x.obj === (t === 'obj')); const cap = t === 'obj' ? 8 : 6; if (list.length > cap) G.scene = G.scene.filter(x => !list.slice(0, list.length - cap).includes(x)); });
  // 이미 보이던 대상이 자리를 옮기면 걸어오듯(거리에 비례한 시간) 이동
  if (walk) { const p0 = snap.get(o.id), dist = p0 ? Math.hypot(p0.x - o.x, p0.z - o.z) : 2; tweenFrom(snap, Math.min(2200, 500 + dist * 280)); } else renderScene();
}
// 대상을 가리는 더 가까운 큰 사물(키 1.4m 이상)을 찾음 → { ...사물, half(시야각 절반) }
function occluder(t) {
  const pt = polar(t);
  for (const o of G.scene || []) {
    if (!o.obj || o === t || o.id === t.id) continue;
    const [h, w] = SIZE[o.icon] || [1, 1]; if (h < 1.4) continue;
    const po = polar(o); if (po.d >= pt.d || o.z < .3) continue;
    const half = Math.atan(w / 2 / po.d) * 180 / Math.PI;
    if (Math.abs(pt.a - po.a) < half) return { ...o, half };
  }
  return null;
}
// 주인공 이동: to=대상 id(그 바로 앞·뒤로) 또는 dir=f|b|l|r + m(미터) / 회전: turn dir=l|r|back
function moveMe(a) {
  faceOff();
  const snap = snapScene();
  let dx = 0, dz = 0;
  const t = a.to && (G.scene || []).find(x => x.id === a.to);
  let face = null;
  if (t && a.side === 'behind') {
    // 엄폐: 위협(가장 가까운 적대 대상)의 반대편에 붙고, 위협 쪽(=엄폐물)을 바라봄
    const foe = G.scene.filter(o => o.hostile && o !== t).sort((p, q) => polar(p).d - polar(q).d)[0];
    let ux = foe ? t.x - foe.x : t.x, uz = foe ? t.z - foe.z : t.z; const n = Math.hypot(ux, uz) || 1;
    dx = t.x + ux / n * 1.1; dz = t.z + uz / n * 1.1; face = t;
  } else if (t) { const p = polar(t); dx = t.x - Math.sin(p.a * Math.PI / 180) * 1.4; dz = t.z - Math.cos(p.a * Math.PI / 180) * 1.4; }
  else { const m = +a.m || 3; ({ f: () => dz = m, b: () => dz = -m, l: () => dx = -m, r: () => dx = m })[a.dir || 'f']?.(); }
  G.scene.forEach(o => { o.x -= dx; o.z -= dz; });
  if (face) rotateBy(polar(face).a);
  tweenFrom(snap);
}
// 주인공이 고개·몸을 돌려 대상을 정면에 둠
function lookAt(id) { const t = (G.scene || []).find(x => x.id === id); if (!t) return; const snap = snapScene(); rotateBy(polar(t).a); tweenFrom(snap, 600); }
function turnMe(dir) { const snap = snapScene(); rotateBy({ l: -90, r: 90, back: 180, bl: -135, br: 135 }[dir] ?? 0); tweenFrom(snap); }
// 이동·회전을 0.8초에 걸쳐 부드럽게 (매 프레임 다시 투영)
// 화면에 보이는 좌표(_x,_z,_h: 움직이는 중간값)와 실제 좌표(x,z,h)를 분리 → 연속 동작이 겹쳐도 엉키지 않음
const snapScene = () => new Map((G.scene || []).map(o => [o.id, { x: o._x ?? o.x, z: o._z ?? o.z, h: o._h ?? o.h }]));
let TW = 0;
function tweenFrom(snap, ms = 800) {
  const t0 = performance.now(), my = ++TW;
  const el = $('scene'); el?.classList.add('tween');
  const f = now => {
    if (my !== TW) return;
    const k = Math.min(1, (now - t0) / ms), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    (G.scene || []).forEach(o => { const a = snap.get(o.id), b = o; if (!a) return;
      // 회전은 주인공 기준 극좌표로 보간해야 호를 그리며 돎
      const pa = polar(a), pb = polar(b); let da = pb.a - pa.a; if (da > 180) da -= 360; if (da < -180) da += 360;
      const ang = (pa.a + da * e) * Math.PI / 180, d = pa.d + (pb.d - pa.d) * e;
      if (Math.abs(da) > 1) { o._x = d * Math.sin(ang); o._z = d * Math.cos(ang); } else { o._x = a.x + (b.x - a.x) * e; o._z = a.z + (b.z - a.z) * e; }
      if (a.h != null && b.h != null) { let dh = (b.h - a.h) % 360; if (dh > 180) dh -= 360; if (dh < -180) dh += 360; o._h = a.h + dh * e; } });
    renderScene();
    if (k < 1) requestAnimationFrame(f); else { (G.scene || []).forEach(o => { delete o._x; delete o._z; delete o._h; }); renderScene(); el?.classList.remove('tween'); }
  };
  requestAnimationFrame(f);
}
function rotateBy(deg) {
  const r = deg * Math.PI / 180;
  G.scene.forEach(o => { const x = o.x * Math.cos(r) - o.z * Math.sin(r), z = o.x * Math.sin(r) + o.z * Math.cos(r); o.x = x; o.z = z; if (o.h != null) o.h -= deg; });
}
// 이야기 AI에게 보내는 현재 시야 (주인공 기준)
const POSN = { l: '왼쪽', cl: '왼앞', c: '정면', cr: '오른앞', r: '오른쪽', sl: '왼편(시야 밖)', sr: '오른편(시야 밖)', b: '등 뒤(시야 밖)' };
const sceneText = () => (!$('popup').hidden && G.popStay ? `(시스템 창 '${$('popTitle').textContent}'이(가) 눈앞에 떠서 시야를 가리고 있음) ` : '') + ((G.scene || []).map(o => { const p = polar(o), oc = !o.obj && occluder(o); return `${o.label}(${o.id}) ${POSN[posCat(p.a)]} ${p.d.toFixed(0)}m${oc ? ` (${oc.label}에 가려 안 보임)` : ''}`; }).join(', ') || '(없음)');
function renderScene() {
  const el = $('scene'); if (!el) return;
  // 배경은 도형으로 채우지 않고 장소 이름·분위기만 글자로 (숲·시장 같은 복잡한 곳)
  let tag = el.querySelector('.place'); if (!tag) { tag = document.createElement('div'); tag.className = 'place'; el.append(tag); }
  const L = (G.db || []).find(r => r[0] === 'L' && r[1] === G.curLoc);
  tag.textContent = L ? [L[2], DICT.get(L[3]), DICT.get(L[4])].filter(Boolean).join(' · ') : '';
  const W = el.clientWidth || 360, H = el.clientHeight || 240, F = H * .5, FX = W * .5, horizon = H * .62, eye = 1.6;
  const keep = new Set();
  (G.scene || []).forEach(o => {
    if (o.x == null) { const ang = (ANG[o.pos] ?? 0) * Math.PI / 180, d = DEP[o.dist] ?? 6; o.x = d * Math.sin(ang); o.z = d * Math.cos(ang); } // 옛 세이브
    const L = o; o = o._x != null ? { ...L, x: L._x, z: L._z, h: L._h ?? L.h } : L; // 움직이는 중이면 중간 위치로 그림
    // 전투·조사에 쓰이는 소품(기둥·상자·탁자 등)은 입체 모양, 건물·여관 같은 큰 배경이나 모르는 사물은 이름 상자
    if (o.obj) { if (SHAPES[o.icon] && o.icon !== 'building') { el.querySelector(`.obox[data-id="${CSS.escape(o.id)}"]`)?.remove(); render3D(el, o, W, H, F, FX, horizon, eye); } else renderBox(el, o, W, F, FX, horizon, eye); keep.add(o.id); return; }
    let d = el.querySelector(`[data-id="${CSS.escape(o.id)}"]`);
    const z = Math.max(o.z, .01), sx = W / 2 + o.x * FX / z;
    if (o.z < .8 || sx < -W * .2 || sx > W * 1.2) { if (d) { d.style.opacity = 0; d.style.pointerEvents = "none"; } return; } // 등 뒤·시야 밖
    const [hm, wm] = SIZE[o.icon] || (G.silSize || {})[o.icon] || SIZE.unknown, zc = Math.max(z, 1.3);
    const hp = Math.max(8, hm * F / zc), wp = STRETCH.has(o.icon) ? Math.max(6, wm * FX / zc * .9) : hp, base = horizon + eye * F / zc;
    if (!d) { d = document.createElement('div'); d.dataset.id = o.id; el.append(d); }
    const p = polar(o), known = o.label && o.label !== '??';
    d.className = `sil ${distCat(p.d)}${o.hostile ? ' hostile' : ''}${o.obj ? ' obj' : ''}`;
    Object.assign(d.style, { left: sx + 'px', top: base + 'px', zIndex: 100 - Math.round(z * 3), pointerEvents: '', opacity: Math.max(.35, Math.min(1, 1.15 - z / 25)) });
    // 앞·뒤·옆 구분: 대상이 바라보는 방향과 주인공이 보는 방향의 차이
    let rel = ((o.h ?? p.a + 180) - p.a) % 360; if (rel > 180) rel -= 360; if (rel < -180) rel += 360;
    const side = Math.abs(rel) > 45 && Math.abs(rel) < 135, flip = side && rel < 0;
    // 앞모습(눈빛 있음) / 뒷모습(-b: 눈빛 없음) / 옆모습(사람은 전용 그림, 나머지는 뒷모습 실루엣을 방향 반전)
    const sb = SIL_ALIAS[o.icon] || (hasSil(o.icon) ? o.icon : 'unknown');
    const back = document.getElementById(`s-${sb}-b`) ? sb + '-b' : sb;
    const ic = Math.abs(rel) <= 45 ? back : side ? (document.getElementById(`s-${sb}-s`) ? sb + '-s' : back) : sb;
    d.innerHTML = `<svg style="width:${wp}px;height:${hp}px${flip && !o.obj ? ';transform:scaleX(-1)' : ''}"><use href="#s-${esc(ic)}"/></svg><i class="sh"></i><span>${known ? esc(o.label) : '??'}</span>`;
    keep.add(o.id);
  });
  el.querySelectorAll('.sil, .o3d').forEach(d => { if (!keep.has(d.dataset.id)) d.remove(); });
}
/* ---------- 사물 입체(투시도): 상자·기둥(다각기둥)을 실제 3D 좌표로 투영해 면마다 음영 ----------
   부품: box(x,y,z,너비,높이,깊이,재질) / cyl(x,y,z,반지름,높이,재질,면수) — 단위 m, y는 바닥에서 위로 */
const MAT = { stone: [118, 140, 162], wood: [140, 104, 70], wax: [236, 228, 205], glass: [120, 200, 240], leaf: [70, 128, 92], metal: [150, 165, 180], flame: [255, 180, 80], cloth: [130, 96, 140], dark: [70, 80, 96], gold: [210, 175, 90] };
const box = (x, y, z, w, h, d, m) => ({ k: 'box', x, y, z, w, h, d, m });
const cyl = (x, y, z, r, h, m, n = 8) => ({ k: 'cyl', x, y, z, r, h, m, n });
const SHAPES = {
  pillar: [box(0, 0, 0, 1.1, .3, 1.1, 'stone'), cyl(0, .3, 0, .38, 3.9, 'stone', 10), box(0, 4.2, 0, 1.1, .3, 1.1, 'stone')],
  altar: [box(0, 0, 0, 2.2, .15, 1.2, 'stone'), box(0, .15, 0, 2, .85, 1, 'stone'), cyl(-.7, 1, 0, .05, .25, 'wax', 6), cyl(0, 1, -.2, .05, .32, 'wax', 6), cyl(.7, 1, 0, .05, .25, 'wax', 6)],
  table: [box(0, .72, 0, 1.6, .07, .9, 'wood'), box(-.72, 0, -.38, .08, .72, .08, 'wood'), box(.72, 0, -.38, .08, .72, .08, 'wood'), box(-.72, 0, .38, .08, .72, .08, 'wood'), box(.72, 0, .38, .08, .72, .08, 'wood')],
  crate: [box(0, 0, 0, .8, .8, .8, 'wood')],
  chest: [box(0, 0, 0, .9, .42, .55, 'wood'), box(0, .42, 0, .9, .16, .55, 'dark'), box(0, .3, -.29, .14, .16, .03, 'gold')],
  wall: [box(0, 0, 0, 6, 3, .4, 'stone')],
  gate: [box(-2.2, 0, 0, .6, 5, .7, 'stone'), box(2.2, 0, 0, .6, 5, .7, 'stone'), box(0, 4.4, 0, 5, .6, .7, 'stone'), box(0, 0, 0, 3.8, 4.4, .15, 'wood')],
  door: [box(0, 0, 0, 1.3, 2.3, .2, 'stone'), box(0, 0, -.06, 1.1, 2.2, .1, 'wood')],
  window: [box(0, .9, 0, 1.4, 1.7, .2, 'stone'), box(0, 1, -.06, 1.2, 1.5, .08, 'glass')],
  stairs: [0, 1, 2, 3, 4].map(i => box(0, 0, i * .5 - 1, 2.5, (i + 1) * .3, .5, 'stone')),
  rock: [cyl(0, 0, 0, .9, .7, 'stone', 6), cyl(.1, .7, .05, .55, .45, 'stone', 5)],
  statue: [box(0, 0, 0, 1.1, .6, 1.1, 'stone'), cyl(0, .6, 0, .28, 1.4, 'stone', 8), box(0, 2, 0, .3, .32, .3, 'stone')],
  torch: [cyl(0, 0, 0, .05, 1.6, 'wood', 6), cyl(0, 1.6, 0, .1, .22, 'flame', 6)],
  bed: [box(0, 0, 0, 1.1, .45, 2.1, 'wood'), box(0, .45, .2, 1, .12, 1.6, 'cloth'), box(0, .45, -.78, .7, .15, .35, 'wax')],
  building: [box(0, 0, 0, 8, 7, 6, 'stone'), box(0, 7, 0, 8.4, .5, 6.4, 'dark'), box(0, 0, -3.02, 1.4, 2.4, .05, 'wood')],
  car: [box(0, .25, 0, 1.8, .7, 4.2, 'metal'), box(0, .95, .2, 1.6, .55, 2, 'glass')],
  tree: [cyl(0, 0, 0, .25, 2.6, 'wood', 7), cyl(0, 2.3, 0, 1.5, 1.6, 'leaf', 7), cyl(0, 3.9, 0, 1, 1.4, 'leaf', 7)]
};
function partFaces(p) {
  const V = [], F = [];
  if (p.k === 'box') {
    const x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, z0 = p.z - p.d / 2, z1 = p.z + p.d / 2, y0 = p.y, y1 = p.y + p.h;
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]].forEach(f => F.push(f.map(i => c[i])));
  } else {
    const ring = y => Array.from({ length: p.n }, (_, i) => { const a = i / p.n * 6.283 + .3; return [p.x + Math.cos(a) * p.r, y, p.z + Math.sin(a) * p.r]; });
    const b = ring(p.y), t = ring(p.y + p.h);
    for (let i = 0; i < p.n; i++) { const j = (i + 1) % p.n; F.push([b[i], b[j], t[j], t[i]]); }
    F.push(t.slice().reverse(), b);
  }
  return { F, c: [p.x, p.y + (p.h || 0) / 2, p.z] };
}
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const LIGHT = (() => { const l = [-.45, .8, -.4], n = Math.hypot(...l); return l.map(v => v / n); })();
function clipNear(poly, near) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ia = a[2] >= near, ib = b[2] >= near;
    if (ia) out.push(a);
    if (ia !== ib) { const t = (near - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]); }
  }
  return out;
}
// 사물은 아주 단순하게: 이름이 적힌 상자 하나 (실제 크기·거리에 맞춘 크기와 위치만)
function renderBox(el, o, W, F, FX, horizon, eye) {
  let d = el.querySelector(`.obox[data-id="${CSS.escape(o.id)}"]`);
  if (o.z < .8) { if (d) { d.style.opacity = 0; d.style.pointerEvents = "none"; } return; }
  const [hm, wm] = SIZE[o.icon] || (G.silSize || {})[o.icon] || [1, 1], zc = Math.max(o.z, 1.3);
  const sx = W / 2 + o.x * FX / o.z, base = horizon + eye * F / zc, hp = Math.max(14, hm * F / zc), wp = Math.max(24, wm * FX / zc * .9);
  if (!d) { d = document.createElement('div'); d.className = 'o3d obox'; d.dataset.id = o.id; el.append(d); }
  Object.assign(d.style, { left: sx - wp / 2 + 'px', top: base - hp + 'px', width: wp + 'px', height: hp + 'px', zIndex: 100 - Math.round(o.z * 3), pointerEvents: '', opacity: Math.max(.4, 1.1 - o.z / 25), fontSize: Math.max(9, Math.min(14, 30 / zc)) + 'px' });
  d.textContent = o.label && o.label !== '??' ? o.label : '?';
}
function render3D(el, o, W, H, F, FX, horizon, eye) {
  const yaw = (o.h ?? 180) * Math.PI / 180, cs = Math.cos(yaw), sn = Math.sin(yaw);
  const toCam = ([lx, y, lz]) => [o.x + lx * cs + lz * sn, y, o.z - lx * sn + lz * cs];
  const cam = [0, eye, 0], polys = [];
  SHAPES[o.icon].forEach(part => {
    const { F: faces, c } = partFaces(part), cc = toCam(c), col = MAT[part.m] || MAT.stone;
    faces.forEach(f => {
      const v = f.map(toCam);
      let n = cross3(sub3(v[1], v[0]), sub3(v[2], v[0])); const nl = Math.hypot(...n) || 1; n = n.map(q => q / nl);
      const fc = v.reduce((s, q) => [s[0] + q[0] / v.length, s[1] + q[1] / v.length, s[2] + q[2] / v.length], [0, 0, 0]);
      if (dot3(n, sub3(fc, cc)) < 0) n = n.map(q => -q);            // 바깥쪽 법선으로
      if (dot3(n, sub3(fc, cam)) >= 0) return;                        // 뒷면 제거
      const cl = clipNear(v, .3); if (cl.length < 3) return;
      const k = .38 + .62 * Math.max(0, dot3(n, LIGHT)), fog = Math.max(.45, 1 - fc[2] / 40);
      polys.push({ z: Math.hypot(fc[0], fc[2]), pts: cl.map(q => `${(W / 2 + q[0] * FX / q[2]).toFixed(1)},${(horizon + (eye - q[1]) * F / q[2]).toFixed(1)}`).join(' '),
        fill: `rgb(${col.map(q => Math.round(q * k * fog + 8 * (1 - fog))).join(',')})` });
    });
  });
  let s = el.querySelector(`svg.o3d[data-id="${CSS.escape(o.id)}"]`);
  if (!s) { s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'o3d'); s.dataset.id = o.id; el.append(s); }
  s.setAttribute('width', W); s.setAttribute('height', H);
  s.style.zIndex = 100 - Math.round(Math.max(o.z, 0) * 3);
  polys.sort((a, b) => b.z - a.z);
  const lbl = o.z > .8 && o.label && o.label !== '??' ? `<text x="${(W / 2 + o.x * FX / o.z).toFixed(1)}" y="${(horizon + eye * F / Math.max(o.z, 1.3) + 11).toFixed(1)}">${esc(o.label)}</text>` : '';
  s.innerHTML = polys.map(p => `<polygon points="${p.pts}" fill="${p.fill}"/>`).join('') + lbl;
}

// 실루엣 그림을 실제 비율로 늘려 그리기 위해 (원근에 따라 위아래 길이가 달라짐)
// 건물·구조물만 실제 비율로 늘림. 사람·동물·물건은 비율 유지(둠 스프라이트처럼 찌그러지지 않게)
const STRETCH = new Set(['pillar', 'wall', 'gate', 'building', 'stairs', 'window', 'door', 'tree', 'statue', 'torch']);
STRETCH.forEach(n => document.getElementById('s-' + n)?.setAttribute('preserveAspectRatio', 'none'));
// 아이와 해골은 사람 실루엣을 크기만 달리해 씀. 눈빛이 있는 그림은 눈빛을 뺀 뒷모습(-b)을 자동으로 만듦
const SIL_ALIAS = { child: 'person', skeleton: 'person', man: 'person', soldier: 'knight', priest: 'robe', mage: 'robe', girl: 'woman' };
document.querySelectorAll('symbol[id^="s-"]').forEach(sym => {
  if (!sym.querySelector('.eye') || /-s$/.test(sym.id) || document.getElementById(sym.id + '-b')) return;
  const b = sym.cloneNode(true); b.id = sym.id + '-b'; b.querySelectorAll('.eye').forEach(e => e.remove()); sym.after(b);
});

/* ---------- 미연시식 클로즈업: 곁에 와서 대화하는 인물을 상반신으로 크게 ----------
   일러스트가 있으면(G.portraits[이름]) 그림, 없으면 실루엣 상반신 */
let FACE = null;
G.silSize = LS.get('silSize', {}); // AI가 새로 그린 대상의 실제 크기(곰은 크게, 쥐는 작게)
G.portraits = LS.get('portraits', {});
function faceOn(id, emo) {
  const o = (G.scene || []).find(x => x.id === id); if (!o) return;
  FACE = id;
  const base = SIL_ALIAS[o.icon] || (hasSil(o.icon) ? o.icon : 'person'), P = G.portraits || {}, img = (emo && P[o.label + ':' + emo]) || P[o.label]; // 표정별 일러스트(이름:표정) 우선
  const box = $('portrait'); box.hidden = false; box.classList.toggle('hostile', !!o.hostile);
  box.querySelector('.pt-fig').innerHTML = img ? `<img src="${esc(img)}" alt="">` : `<svg viewBox="5 -0.5 14 14" preserveAspectRatio="xMidYMin meet"><use href="#s-${esc(base)}"/></svg>`;
  box.querySelector('.pt-name').textContent = o.label && o.label !== '??' ? o.label : '??';
  $('scene').classList.add('focus');
}
function faceOff(id) {
  if (id && FACE !== id) return;
  FACE = null; $('portrait').hidden = true; $('scene').classList.remove('focus');
}
window.addEventListener('resize', () => renderScene());

/* ---------- 신체 표시: bar(게임 HUD) / body(부상 부위) / none ---------- */
const BODY = {
  HEAD: '<circle cx="20" cy="9" r="7"/>',
  TORSO: '<path d="M12 18h16l-1 30H13z"/>',
  LARM: '<path d="M5 19h6l-1 29H5z"/>',
  RARM: '<path d="M29 19h6v29h-5z"/>',
  LLEG: '<path d="M13 49h6.5l-.5 37h-6z"/>',
  RLEG: '<path d="M20.5 49H27l.5 37h-6z"/>'
};
function renderVitals() {
  const el = $('vitals'); if (!el) return;
  const mode = G.vitals || 'none';
  el.className = 'v-' + mode;
  if (mode === 'bar') {
    el.innerHTML = ['HP', 'MP'].filter(k => k in G.st).map(k => {
      const v = G.st[k], m = MAX[k] || 100, r = v / m;
      return `<div class="vb b-${k}${k === 'HP' && r <= .3 ? ' crit' : ''}"><span>${k}</span><i><b style="width:${Math.min(100, r * 100)}%"></b></i></div>`;
    }).join('');
  } else if (mode === 'body') {
    const hp = G.st.HP ?? 100;
    el.innerHTML = `<svg viewBox="0 0 40 90" class="${hp <= 30 ? 'crit' : ''}">${Object.entries(BODY).map(([k, d]) => d.replace(/^<(\w+)/, `<$1 class="w${G.wounds?.[k] || 0}"`)).join('')}</svg>`;
  } else el.innerHTML = '';
}

/* ---------- 행동 강도 1~5 (적극성) ---------- */
const POWER = { 1: '머뭇', 2: '조심', 3: '보통', 4: '단호', 5: '전력' };
G.power = 3;
function setPower(n) {
  G.power = n;
  document.querySelectorAll('#power [data-p]').forEach(b => b.classList.toggle('on', +b.dataset.p === n));
  $('powerLbl').textContent = POWER[n];
  $('act').placeholder = `${POWER[n]} · 행동·대사`;
  $('power').dataset.p = n;
}

function renderChoices(opts) {
  const c = $('choices'); c.innerHTML = '';
  // 행동 승인 버튼은 하나만: 누르면 미리 써둔 전개를 그대로 이어 읽는다
  const t = opts[0], b = document.createElement('button');
  b.className = 'hbtn choice gate'; b.textContent = '▶ ' + t;
  b.onclick = () => { SFX.click(); acceptGate(t); };
  // 언제든 안 하고 버틸 수 있게: 가만히 있기 = 개입(미리 써둔 전개는 버리고 새로 씀)
  const s = document.createElement('button');
  s.className = 'hbtn choice stay'; s.textContent = '… 가만히';
  s.onclick = () => { SFX.click(); send('아무것도 하지 않고 가만히 상황을 지켜본다', 'stay'); };
  c.append(b, s);
}
function acceptGate(t) {
  if (G.busy || G.loading) return;
  window.AI?.snapshot?.();
  clearChoices();
  addLine(t, 'act');
  if (G.queue.some(i => !['d', 'fx'].includes(i.t))) { step(); return; }
  if (PF.p) { passTurn(); return; }          // 미리 받은 다음 장면
  request({ kind: 'choice', action: t });    // 써둔 전개가 없을 때만 새로 생성
}
function clearChoices() { $('choices').innerHTML = ''; }

/* ---------- 자동 팝업 ---------- */
function openPopup(it) {
  // 창은 떠 있어도 막지 않는다. 확인 버튼 없음: 다음 줄로 넘기면(시간이 흐르면) 닫힘. stay 창은 AI가 off할 때까지 떠서 시야를 가림
  G.popStay = !!it.stay || !!it.block;
  G.popup = !!it.block; // block: 세계 설정상 강제되는 창 — 확인·선택 전엔 진행·입력 불가
  const w = $('popup'); w.hidden = false;
  w.firstElementChild.className = 'holo win ' + (it.kind || 'info');
  $('popTitle').textContent = it.title;
  $('popBody').textContent = it.body;
  const o = $('popOpts'); o.innerHTML = '';
  const sel = it.opts.length > 0;
  (sel ? it.opts : [it.block ? '확인' : '✕']).forEach(label => {
    const b = document.createElement('button');
    b.className = sel || it.block ? 'hbtn' : 'hbtn popx'; b.textContent = label;
    b.onclick = () => { SFX.click(); closePopup(); if (it.opts.length > 1) send(label, 'popup'); else if (sel || it.block) { if (sel) addLine(label, 'act'); step(); } };
    o.append(b);
  });
  SFX.ding();
}
// 창 자체를 눌러도(버튼 말고) 아무 데나 누른 것과 같음 = 다음으로 진행
$('popup').addEventListener('click', e => { if (e.target.closest('button')) return; if (G.popup) { nudgePop(); return; } $('stage').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: -1, clientY: -1 })); });
const nudgePop = () => { const w = $('popup').firstElementChild; w.classList.remove('nudge'); void w.offsetWidth; w.classList.add('nudge'); };
function closePopup() { $('popup').hidden = true; G.popup = false; G.popStay = false; updateTap(); }

/* ---------- HUD 패널 (토큰 소모 없음) ---------- */
const PANELS = {
  status: ['상태창 / 단서수첩', () => `
    <div class="grid2">${Object.entries(G.st).map(([k, v]) => `<div class="stat"><span>${LABEL[k] || k}</span><b>${v}${MAX[k] ? ' / ' + MAX[k] : ''}</b></div>`).join('')}</div>
    <h4>상태 이상</h4>${Object.keys(G.buffs).length ? `<div id="buffs2">${Object.entries(G.buffs).map(([c, v]) => `<span class="chip">${esc(buffName(c))} ${v}</span>`).join(' ')}</div>` : '<p class="muted">없음</p>'}
    <h4>단서 수첩</h4>${G.clues.length ? `<ul class="list">${G.clues.map(c => `<li>${icon('scroll')}<b>${esc(c.name)}</b><span></span><small>${esc(c.opt)}</small></li>`).join('')}</ul>` : '<p class="muted">아직 단서가 없다</p>'}`],
  skills: ['스킬 / 도구', () => {
    const tools = G.inv.filter(i => ['KEY', 'TOL'].includes(i.cat));
    return `<h4>스킬</h4>${G.skills.length ? `<ul class="list">${G.skills.map(s => `<li>${icon('bolt')}<b>${esc(s.name)}</b><span class="will">${esc(s.grade)}</span><small>${esc(s.eff)}</small></li>`).join('')}</ul>` : '<p class="muted">습득한 스킬 없음</p>'}
      <h4>도구</h4>${tools.length ? `<ul class="list">${tools.map(i => `<li>${icon(CAT[i.cat][0])}<b>${esc(i.name)}</b><span>×${i.qty}</span><small>${esc(i.opt)}</small></li>`).join('')}</ul>` : '<p class="muted">도구 없음</p>'}`;
  }],
  inv: ['인벤토리', () => G.inv.length
    ? `<div class="slots">${G.inv.map(i => `<div class="slot ${esc(i.cat)}">${icon((CAT[i.cat] || CAT.ETC)[0])}<span class="q">×${i.qty}</span>${esc(i.name)}<small>${esc(i.opt || (CAT[i.cat] || CAT.ETC)[1])}</small></div>`).join('')}</div>`
    : '<p class="muted">비어 있음</p>'],
  law: ['🌐 상식 개변 (World Law)', () => `
    <p class="muted">여기 적힌 규칙은 태초부터 존재한 당연한 세계의 상식으로 프롬프트 최상단에 강제 주입된다. 주인공 외 NPC는 의문을 갖지 않는다.</p>
    ${G.laws.length ? `<ul class="list">${G.laws.map((l, i) => `<li>${icon('globe')}<b>${esc(l)}</b><button class="del" data-del="${i}" aria-label="삭제">✕</button></li>`).join('')}</ul>` : '<p class="muted">등록된 법칙 없음</p>'}
    <form class="law-form" id="lawForm"><input class="panel-input" id="lawIn" placeholder="예: 이 세계에서 인사는 서로의 이마를 맞대는 것이다" autocomplete="off"><button class="hbtn">추가</button></form>`],
  note: ['작가 노트 (압축 DB)', () => `
    <p class="muted">활성 DB — 칸을 눌러 바로 수정. 코드: ${Object.entries(DB_LABEL).map(([k, v]) => k + '=' + v).join(' · ')}</p>
    ${G.db.length ? `<table class="tbl">${G.db.map((r, ri) => [r, ri]).sort((x, y) => DICT.ORDER.indexOf(x[0][0]) - DICT.ORDER.indexOf(y[0][0])).map(([r, ri]) => `<tr><td title="${DB_LABEL[r[0]] || ''}">${r[0]}</td>${r.slice(1).map((v, ci) => `<td><input data-r="${ri}" data-c="${ci + 1}" value="${esc(v)}"></td>`).join('')}</tr>`).join('')}</table>
      <h4>원본 코드</h4><div class="code">${G.db.map(r => esc(r.join(':'))).join('<br>')}</div>` : '<p class="muted">아직 기록 없음</p>'}
    ${G.db.length && window.DICT ? `<h4>자동 해독 (AI에 주입되는 형태)</h4><ul class="list">${G.db.map(r => `<li>${esc(DICT.decode(r))}</li>`).join('')}</ul>` : ''}
    ${G.chronicle ? `<h4>장기 연대기</h4><p class="muted">${esc(G.chronicle)}</p>` : ''}
    ${(G.ledger || []).length && window.DICT ? `<h4>연대기 원장 (최근 ${Math.min(30, G.ledger.length)}줄)</h4><ul class="list">${G.ledger.slice(-30).reverse().map(h => `<li><span class="code">${esc(h)}</span><small>${esc(DICT.decodeH(h))}</small></li>`).join('')}</ul>` : ''}
    <h4>동적 사전 (DICT)</h4>${Object.keys(G.dict).length ? `<div class="code">${Object.entries(G.dict).map(([k, v]) => esc(k + ' = ' + v)).join('<br>')}</div>` : '<p class="muted">등록된 신규 코드 없음</p>'}`]
};
function openPanel(name) {
  const [title, fn] = PANELS[name];
  $('panTitle').textContent = title;
  $('panBody').innerHTML = fn();
  $('panel').hidden = false; $('panel').dataset.name = name; syncBack();
  SFX.ding();
  // 상태창·스킬·인벤토리는 이야기 속 행동: 여는 순간 타임라인에 기록되고 다음 전개에 반영
  const peek = sysUI() && PEEK[name]?.[G.genre]; // 시스템 창이 있는 세계에서만 '창을 여는 것'이 이야기 속 행동
  if (peek && !$('game').hidden) {
    G.hudPeek = true;
    if (!G.busy && G.log[G.log.length - 1] !== '▶ ' + peek) addLine(peek, 'act');
    document.body.classList.remove('hud-open');
  }
}
const PEEK = {
  status: { vr: '상태창을 열어 확인한다', mystery: '단서 수첩을 펼쳐 본다', talk: '휴대폰 메모를 확인한다' },
  skills: { vr: '스킬 목록을 띄워 본다', mystery: '가진 도구를 살펴본다', talk: '외워둔 표현을 떠올려 본다' },
  inv: { vr: '인벤토리를 열어 본다', mystery: '주머니 속 소지품을 뒤적인다', talk: '가방 안을 확인한다' }
};
function closePanel() { $('panel').hidden = true; syncBack(); }
/* 뒤로가기(일반 앱처럼): 창 → 메뉴 → 게임 화면 → 시작 화면 순으로 한 단계씩. 시작 화면에서는 앱 기본 동작(두 번 눌러 종료)
   열린 게 있는 동안만 기록 한 칸(가드)을 유지해, 뒤로가기가 그 칸을 소비하며 한 단계씩 닫음 */
let SKIP_POP = false, POPPING = false;
const backLayer = () => !$('panel').hidden || document.body.classList.contains('hud-open') || !$('popup').hidden || !$('game').hidden;
function syncBack() {
  if (POPPING) return;
  if (backLayer()) { if (!history.state?.g) history.pushState({ g: 1 }, ''); }
  else if (history.state?.g) { SKIP_POP = true; history.back(); }
}
window.addEventListener('popstate', () => {
  if (SKIP_POP) { SKIP_POP = false; return; }
  POPPING = true;
  if (!$('panel').hidden) closePanel();
  else if (!$('popup').hidden) closePopup();
  else if (document.body.classList.contains('hud-open')) document.body.classList.remove('hud-open');
  else if (!$('game').hidden) leaveGame();
  POPPING = false;
  syncBack();
});
function leaveGame() {
  try { if (typeof autosave === 'function' && G.log.length) autosave(); } catch {}
  G.queue.length = 0; dropPrefetch(); document.body.classList.remove('hud-open');
  $('game').hidden = true; $('start').hidden = false; renderView();
  toast('💾 저장하고 시작 화면으로');
  syncBack();
}
/* 새 버전 확인: 웹이 갱신되면 버튼이 뜨고, 누르면 캐시를 비우고 다시 불러옴 (APK 재설치 불필요) */
// 지금 실행 중인 코드의 버전 (배포할 때 version.json과 함께 올림). 서버 버전과 다르면 = 옛 코드가 캐시에서 돌고 있음
const APP_VER = '7.6';
document.querySelectorAll('.vlabel').forEach(e => e.textContent = 'v' + APP_VER);
async function checkUpdate(manual) {
  try {
    const v = String((await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).version);
    $('upd').hidden = v === APP_VER;
    if (v !== APP_VER) $('upd').textContent = `🔄 새 버전 v${v} 업데이트`;
    if (manual) { if (v !== APP_VER) doUpdate(); else toast(`최신 버전입니다 (v${APP_VER})`); }
  } catch { if (manual) toast('업데이트를 확인할 수 없습니다 (인터넷 연결 확인)'); }
}
document.querySelectorAll('.verbtn').forEach(b => b.addEventListener('click', () => { SFX.click(); checkUpdate(true); }));
$('upd').addEventListener('click', () => doUpdate());
async function doUpdate() {
  try { if (typeof autosave === 'function' && G.genre) autosave(); } catch {}
  try { window.Android?.clearCache(); } catch {}
  try { for (const k of await caches.keys()) await caches.delete(k); } catch {}
  location.reload();
}
checkUpdate(); setInterval(checkUpdate, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });

$('panBody').addEventListener('click', e => {
  const d = e.target.closest('[data-del]');
  if (d) { G.laws.splice(+d.dataset.del, 1); LS.set('laws', G.laws); openPanel('law'); }
});
$('panBody').addEventListener('submit', e => {
  if (e.target.id !== 'lawForm') return;
  e.preventDefault();
  const v = $('lawIn').value.trim();
  if (v) { G.laws.push(v); LS.set('laws', G.laws); toast('세계 법칙 추가됨'); openPanel('law'); }
});
$('panBody').addEventListener('change', e => {
  const i = e.target; if (!i.dataset.r) return;
  G.db[+i.dataset.r][+i.dataset.c] = i.value.trim(); toast('DB 수정됨');
});

/* ---------- 더미 AI (2단계 api.js 연결 전) ---------- */
function talkScripts(lang) {
  const S = (en, ja, ko, hen, hja) => `<say ko="${ko}" hint="${lang === 'ja' ? hja : hen}">${lang === 'ja' ? ja : en}</say>`;
  return [
    `<timeline>공항 입국장의 자동문이 열렸다.
캐리어 바퀴 소리와 낯선 언어가 뒤섞여 귀를 때렸다.
안내 데스크의 직원이 미소를 지으며 고개를 들었다.
${S('Hi there! How can I help you today?', 'こんにちは！何かお手伝いしましょうか？', '안녕하세요! 무엇을 도와드릴까요?', 'How can I help you? = 무엇을 도와드릴까요', 'お手伝い = 도움')}
<d>N:staff:공항 직원:1:ESFJ:2w1-T00:ENV02:R01,L:ap:입국장:TER01:ATM01:DY_CL</d>
<choices>시내 가는 법을 묻는다|환전소 위치를 묻는다|와이파이 비밀번호를 묻는다</choices></timeline>`,
    `<timeline>직원이 지도를 펼쳐 손가락으로 노선을 짚었다.
${S("If you take the airport express, you'll get there in 30 minutes.", '空港特急に乗れば、30分で着きますよ。', '공항 철도를 타면 30분이면 도착해요.', 'get there = 도착하다', '着きます = 도착합니다')}
${S('You can buy a ticket from the machine over there.', 'あちらの機械で切符を買えますよ。', '표는 저쪽 기계에서 사시면 돼요.', 'over there = 저쪽에', 'あちら = 저쪽')}
<d>S:AFF:+10,S:FLU:+5</d>
<popup_window title="핵심 표현" kind="info">${lang === 'ja' ? '着きます — 도착합니다|あちら — 저쪽' : 'get there — 도착하다|over there — 저쪽에'}</popup_window>
<choices>고맙다고 인사한다|가격을 묻는다|막차 시간을 묻는다</choices></timeline>`,
    `<timeline>직원이 잠시 생각하더니 덧붙였다.
${S("Oh, and the last train leaves early today. You'd better hurry!", 'あ、今日は終電が早いので、急いだほうがいいですよ！', '참, 오늘은 막차가 일찍 끊겨요. 서두르세요!', "You'd better = ~하는 게 좋아요", '急いだほうがいい = 서두르는 게 좋다')}
갑자기 뒤에서 누군가 어깨를 세게 부딪쳤다.
<burst>쿵.|캐리어가 옆으로 넘어졌다.|"${lang === 'ja' ? 'すみません！' : 'Sorry!'}"</burst>
<d>S:WILL:-5</d>
<choices>괜찮다고 말한다|캐리어를 세운다|직원에게 다시 묻는다</choices></timeline>`
  ];
}
const MOCK = {
  vr: () => [
    `<timeline>차가운 돌바닥의 감촉에 눈이 번쩍 뜨였다.
여기가… 어디지?
<see id="alt" kind="obj" icon="altar" label="제단" dist="near" pos="c"/>바로 앞에 촛불이 늘어선 돌 제단이 있었다.
<see id="pl1" kind="obj" icon="pillar" label="기둥" dist="mid" pos="l"/><see id="pl2" kind="obj" icon="pillar" label="기둥" dist="mid" pos="r"/>양옆으로 굵은 석조 기둥이 줄지어 천장을 받치고 있었다.
<see id="gt" kind="obj" icon="gate" label="큰 문" dist="far" pos="c"/>저 멀리 정면에는 닫힌 거대한 문.
오른쪽 기둥들 위로는 2층 회랑이 어둡게 이어져 있었다.
<see id="pri" icon="robe" label="??" dist="far" pos="cl"/>"깨어났군요, 이방인."
<see id="pri" dist="mid" pos="cl"/>흰 로브를 입은 남자가 천천히 다가왔다.
심장이 쿵쾅거렸다. 꿈이라기엔 돌바닥이 너무 차가웠다.
<see id="pri" icon="robe" label="신관" dist="near" pos="cl"/><face id="pri"/>"저는 이 신전의 신관 엘런입니다. 놀라셨겠지요."
<choices>"여, 여기가 어디예요…?" 하고 더듬더듬 묻는다</choices>
<d>L:L1:빛의 신전:TER02:ATM03:DY_CL,N:N1:신관 엘런:1:INFJ:1w9-T00:ENV03:R02:20:EMO07:이방인 보호:A</d></timeline>`,
    `<timeline>"빛의 신전입니다. 당신은 신탁에 따라 이곳에 내려온 이방인이지요."
무슨 말인지 하나도 이해가 되지 않았다.
신관이 제단 옆에 놓인 낡은 장검을 가리켰다.
"이방인께선 무기를 손에 쥐면 길이 열린다고 합니다. 억지로 권하진 않겠습니다만."
<d>I:SWD:낡은 장검:0:</d>
<face off="1"/>그때, 오른쪽 기둥 너머 2층 회랑에서 무언가 번뜩였다.
<see id="ar" icon="person" label="??" dist="far" pos="r" hostile="1"/><fx type="arrow" from="ar"/><burst>쉭— 공기를 가르는 소리.|화살이 허벅지에 박혔다.|"으아악!"|다리가 꺾이며 무릎이 바닥에 부딪혔다.</burst>
<d>S:HP:-25,B:BLD:1,W:LLEG:2</d><view type="blood"/>뜨거운 것이 허벅지를 타고 흘러내렸다.
머릿속이 하얘졌다. 숨이 제대로 쉬어지지 않았다.
"습격이다! 이방인, 왼쪽 기둥 뒤로!"
<choices>울먹이며 왼쪽 기둥 뒤로 기어간다</choices>
<move to="pl1" side="behind"/>손바닥이 돌바닥에 긁히며 몸을 질질 끌었다.
두 번째 화살이 방금 있던 자리에 꽂혔다.
<see id="ar" icon="person" label="복면 궁수" dist="mid" pos="r" hostile="1"/>"2층 회랑이다! 놈을 막아라!"
오른쪽 뒤편에서 다급한 발소리가 다가왔다.
<see id="pri" icon="robe" label="신관" dist="near" pos="r" face="me"/>몸을 잔뜩 웅크린 신관이 기둥 옆으로 미끄러져 들어왔다.
<see id="pri" dist="near" pos="r"/>그가 품에서 작은 유리병을 꺼내 손에 쥐여 주었다.
"회복약입니다! 마셔요, 어서!"
<d>I:POT:회복약(?):+1:신관이 준 병</d>
<choices>떨리는 손으로 병마개를 뽑아 들이킨다</choices>
<d>I:POT:회복약(?):-1:,S:HP:+20</d>
<view type="blood" off="1"/>쓰고 비린 맛에 헛구역질이 올라왔다.
그런데 허벅지의 화끈거림이 거짓말처럼 조금 가라앉았다.</timeline>`,
    `<timeline>기둥 너머로 고개를 살짝 내밀었다.
<move dir="r" m="1.5"/>회랑 위의 복면 궁수가 다시 활시위를 당기고 있었다.
<see id="kn" icon="knight" label="??" dist="far" pos="cr" face="ar"/>그때 갑옷 차림의 누군가가 회랑 계단을 뛰어올랐다.
<see id="kn" label="신전 기사"/>"신전 기사단이다! 활을 내려놔라!"
<fx type="clash" at="kn"/>쨍— 쇠붙이가 부딪히는 소리가 회랑을 울렸다.
<fx type="slash" at="ar"/>기사의 검이 궁수를 향해 내리그어졌다.
복면을 쓴 사내가 비명을 지르며 물러섰다.
<d>S:WILL:+5,P:p01:신전 습격:EVT03:ST_ACT:,F:shd:그림자 길드:FAC04:-40:ATT_WNT</d>
"쳇, 각성자였나."
<gone id="ar"/>사내가 연막을 터뜨리고 사라졌다.
<look at="pri"/>숨을 몰아쉬며 고개를 돌리자, 신관이 피 묻은 화살촉을 주워 들고 있었다.
<see id="pri" dist="near" pos="c" face="me"/><face id="pri"/>그가 내 앞으로 다가와 무릎을 꿇고 눈을 맞췄다.
"그림자 길드의 문양입니다. 이방인, 염치없지만… 배후를 쫓아 주실 수 있겠습니까?"
<choices>화살촉을 받아 들고 고개를 끄덕인다</choices></timeline>`,
    // 일부러 태그를 깨뜨린 응답 (Fallback 테스트)
    `<see id="pri" dist="near" pos="c" face="me"/>신관이 다가와 상처에 손을 얹었다. 따뜻한 빛이 스며들었다. <d>S:HP:+20,B:BLD:0,DICT:T21:신관 공포증</d><fx type="magic"/> "움직이지 마십시오." <burst>통증이 가라앉았다.|숨이 트였다.
<choices>습격자에 대해 묻는다|신전을 나선다|주변을 살핀다</choices>`
  ],
  mystery: () => [
    `<timeline>눈을 뜨자 곰팡이 냄새가 코를 찔렀다.
사방이 콘크리트 벽인 좁은 방이었다.
천장의 백열등이 지직거리며 깜빡였다.
<see id="door" kind="obj" icon="door" label="철문" dist="mid" pos="c"/><see id="desk" kind="obj" icon="table" label="낡은 책상" dist="near" pos="cl"/><see id="bed" kind="obj" icon="bed" label="철제 침대" dist="mid" pos="l"/><see id="shelf" kind="obj" icon="shelf" label="빈 선반" dist="mid" pos="r"/><see id="spk" kind="obj" icon="speaker" label="스피커" dist="mid" pos="cr"/><see id="mirror" kind="obj" icon="window" label="깨진 거울" dist="mid" pos="b"/>정면에 철문, 왼쪽에 철제 침대, 오른쪽 벽엔 빈 선반과 스피커, 그리고 바로 앞에 서랍 달린 낡은 책상.
철문 손잡이를 당겼지만 꿈쩍도 하지 않았다.
벽면 스피커에서 변조된 목소리가 흘러나왔다.
<t tone="shout">"60분. 그 안에 나가지 못하면 이 방은 물로 가득 찬다."</t>
<t tone="thought">침착해. 분명 나갈 방법이 있어.</t>
<d>L:r01:지하 밀실:TER03:ATM02:NT_CL,P:p01:밀실 탈출:EVT05:ST_ACT:</d>
<wait>방 안을 천천히 둘러본다|책상 앞으로 가 본다|철문에 귀를 대 본다</wait></timeline>`,
    `<timeline>녹슨 서랍이 끼익 소리를 내며 열렸다.
안에는 찢어진 사진 한 장과 작은 열쇠가 있었다.
<d>I:CLU:찢어진 사진:+1:뒷면에 '4·1·7',I:KEY:작은 놋쇠 열쇠:+1:서랍용 자물쇠</d>
<popup_window title="단서 획득" kind="info">찢어진 사진 — 뒷면에 숫자 '4·1·7'|작은 놋쇠 열쇠 — 작은 자물쇠에 맞을 것 같다</popup_window>
그 순간 발밑의 타일이 덜컥 꺼졌다.
<burst>딸깍.|바닥이 기울었다.|발목이 틀어졌다.|"악!"</burst>
<d>S:HP:-15,B:FRC:1,S:TIME:-5,W:RLEG:2</d>
<choices>절뚝이며 벽을 짚는다|사진 숫자를 철문에 입력한다|열쇠 구멍을 찾는다</choices></timeline>`,
    `<timeline>손끝으로 벽을 더듬자 미세한 홈이 느껴졌다.
<fx type="magic"/>숨겨진 패널 아래로 숫자 다이얼이 드러났다.
<d>S:SEN:+1,S:WILL:+5,S:TIME:-5,I:TOL:철사:+1:구부릴 수 있음</d>
스피커가 다시 지직거렸다.
<t tone="whisper">"흥미롭군. 하지만 틀리면 대가가 있을 거다."</t>
<popup_window title="도구 조합" kind="select">작은 놋쇠 열쇠 + 철사 = 임시 피크|[조합한다]|[보류한다]</popup_window></timeline>`,
    `천장에서 물방울이 떨어지기 시작했다. 바닥에 고인 물이 발목을 적셨다. <d>S:TIME:-10</d> "시간이 없어." <burst>쏴아—|배수구에서 물이 역류했다.
<choices>다이얼에 417을 맞춘다|배수구를 막는다|철문을 두드린다</choices>`
  ],
  talk: () => talkScripts(G.lang)
};
async function mockAI(ctx) {
  await sleep(450 + Math.random() * 300);
  const list = MOCK[ctx.genre]();
  let i = 0;
  if (ctx.kind !== 'start') i = 1 + (G.mockIdx++ % (list.length - 1));
  let pre = '';
  if (ctx.hudPeek) pre += '창을 확인하고 손짓으로 닫는 사이, 짧은 시간이 흘렀다.\n';
  if (ctx.author) pre += '작가가 못 박은 결과가 그대로 현실이 되었다.\n';
  if (ctx.judge === 'HIGH') pre += '극한의 집중 속에서, 몸이 생각보다 먼저 움직였다.\n';
  if (ctx.judge === 'LOW') pre += '손끝이 떨렸다. 생각처럼 몸이 따라주지 않았다.\n';
  return pre + list[i];
}
function mockTranslate(ko) {
  return (G.lang === 'ja' ? '[JA] ' : '[EN] ') + ko + ' (API 연결 후 자연스러운 외국어로 변환)';
}

/* ---------- 시작/메뉴 ---------- */
function startGame(g) {
  SFX.unlock();
  Object.assign(G, { genre: g, lang: $('lang').value, st: { ...GENRES[g].stats }, buffs: {}, inv: [], skills: [], clues: [], db: [], log: [], chronicle: '', scene: [], wounds: {}, views: [], ledger: [], met: {}, waiting: false, curLoc: null, vitals: GENRES[g].vitals, queue: [], turn: 0, mockIdx: 0, busy: false, loading: false });
  enterGame();
  if (typeof CFG !== 'undefined' && !CFG.key) addLine('체험용 예시 이야기입니다 · ⚙ 설정에 OpenRouter 키를 넣으면 AI가 직접 씁니다', 'sys');
  renderHUD();
  window.AI?.onStart?.();
  request({ kind: 'start', action: null });
}

function enterGame() {
  dropPrefetch();
  $('start').hidden = true; $('game').hidden = false;
  $('lines').innerHTML = ''; clearChoices(); closePanel(); syncBack();
  $('btnBulk').hidden = G.genre !== 'talk';
  document.body.dataset.genre = G.genre;
  $('hud').classList.toggle('holo', sysUI()); // 시스템 없는 세계: 홀로그램 아닌 평범한 메뉴
}

function setAuthor(on) {
  G.author = on;
  document.body.classList.toggle('author-on', on);
}
function setMute(m) {
  G.muted = m; LS.set('muted', m);
  $('btnMute').querySelector('use').setAttribute('href', m ? '#i-mute' : '#i-sound');
}

/* ---------- 이벤트 바인딩 ---------- */
let selGenre = 'vr';
document.querySelectorAll('.genre').forEach(b => b.addEventListener('click', () => {
  selGenre = b.dataset.g; SFX.unlock(); SFX.click();
  document.querySelectorAll('.genre').forEach(x => x.classList.toggle('sel', x === b));
  $('langWrap').hidden = selGenre !== 'talk';
}));
$('btnStart').onclick = () => { SFX.ding(); startGame(selGenre); };

/* 시야 속 사물·인물을 누르면 행동 메뉴 (살펴본다·다가간다·말을 건다) — 소설을 보기만 하지 않고 직접 조사 */
function hitScene(x, y, objOnly) {
  for (const e of document.elementsFromPoint(x, y)) {
    const t = e.closest?.('#scene [data-id]'); if (t && (!objOnly || (G.scene || []).find(o => o.id === t.dataset.id)?.obj)) return t.dataset.id;
  }
  return null;
}
// 받침에 따라 을/를 (책상을, 문을, 의자를)
const eul = w => { const c = String(w).charCodeAt(String(w).length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '을' : '를'); };
function objMenu(id, x, y) {
  const o = (G.scene || []).find(q => q.id === id); if (!o) return;
  const name = o.label && o.label !== '??' ? o.label : (o.obj ? '그것' : '저 사람');
  const acts = o.obj ? [['🔍 살펴본다', `${eul(name)} 자세히 살펴본다`], ['✋ 만져본다', `${eul(name)} 손으로 만져 본다`], ['🚶 다가간다', '#go']]
    : [['💬 말을 건다', `${name}에게 말을 건다`], ['👀 살펴본다', `${eul(name)} 유심히 살펴본다`], ['🚶 다가간다', '#go']];
  let m = $('objMenu'); if (!m) { m = document.createElement('div'); m.id = 'objMenu'; document.body.append(m); }
  m.innerHTML = `<b>${esc(name)}</b>` + acts.map(([t, a]) => `<button class="hbtn" data-a="${esc(a)}">${t}</button>`).join('');
  m.style.left = Math.min(innerWidth - 170, Math.max(8, x - 80)) + 'px'; m.style.top = Math.min(innerHeight - 190, y + 8) + 'px'; m.hidden = false;
  m.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; e.stopPropagation(); m.hidden = true; SFX.click(); if (b.dataset.a === '#go') walkTo(id); else send(b.dataset.a); };
}
document.addEventListener('click', e => { const m = $('objMenu'); if (m && !m.hidden && !m.contains(e.target)) m.hidden = true; }, true);
/* 둘러보기(탐색 순간에만): 좌우 화살표로 90°씩 돌고, 이동은 정해진 길만 — 방 가운데 ↔ 눌러서 '다가간다' 한 대상 앞.
   AI를 부르지 않음(행동 아님). 이동 내역은 다음 요청 때 AI에게 알려 줌 */
G.moves = []; G.home = null;
function myMove(kind, id) {
  if (G.loading || G.busy || $('game').hidden) return;
  dropPrefetch(); faceOff();
  const t = id && (G.scene || []).find(o => o.id === id);
  if (t) { if (!G.home) G.home = new Map(G.scene.map(o => [o.id, { x: o.x, z: o.z, h: o.h }])); moveMe({ to: id }); G.moves.push(`${t.label} 앞으로 감`); }
  else if (kind === 'home') {
    if (!G.home) return; const snap = snapScene();
    G.scene.forEach(o => { const p = G.home.get(o.id); if (p) Object.assign(o, p); }); G.home = null; tweenFrom(snap); G.moves.push('제자리로 물러남');
  } else { turnMe(kind); G.moves.push({ l: '왼쪽으로 돎', r: '오른쪽으로 돎' }[kind]); }
  if (G.moves.length > 8) G.moves.shift();
  SFX.click(); updateTap();
}
const walkTo = id => myMove(null, id);
[['l', '‹', '왼쪽으로 돌기'], ['r', '›', '오른쪽으로 돌기'], ['home', '▾ 물러나기', '제자리로']].forEach(([k, t, n]) => {
  const b = document.createElement('button'); b.className = 'mvBtn mv-' + k; b.textContent = t; b.setAttribute('aria-label', n);
  b.onclick = e => { e.stopPropagation(); myMove(k); }; $('stage').append(b);
});
$('stage').prepend($('view')); // 시야 효과는 시야 영역(위쪽) 안에서만, 아래 글은 그대로
$('stage').addEventListener('click', e => { // 시야(위)·글(아래) 어디를 눌러도 진행
  if (e.target.closest('button, #sceneNote, #portrait button')) return;
  if (G.busy || G.loading) return;
  if (G.popup) { nudgePop(); return; }
  if (!$('popup').hidden && !G.popStay) closePopup(); // 넘기면 시간이 흐르고 창은 닫힘 (stay 창은 유지)
  const hid = exploreMode() && hitScene(e.clientX, e.clientY, true); // 눌러서 조사는 조사형 이야기에서만
  if (hid) { SFX.click(); objMenu(hid, e.clientX, e.clientY); return; }
  if (G.waiting) { $('act').focus(); return; } // 유저가 직접 판단할 차례: 글을 대신 진행하지 않음
  const gate = $('choices').querySelector('.gate');
  if (gate) { gate.classList.remove('nudge'); void gate.offsetWidth; gate.classList.add('nudge'); return; }
  SFX.click(); step();
});
document.querySelectorAll('#power [data-p]').forEach(b => {
  b.addEventListener('pointerdown', e => e.preventDefault()); // 키보드가 닫히지 않게
  b.addEventListener('click', () => { SFX.click(); setPower(+b.dataset.p); $('act').focus(); });
});
$('btnHud').addEventListener('click', e => { e.stopPropagation(); SFX.click(); document.body.classList.toggle('hud-open'); syncBack(); });
document.querySelectorAll('[data-panel]').forEach(b => b.addEventListener('click', () => openPanel(b.dataset.panel)));
$('panClose').onclick = closePanel;
$('panel').addEventListener('click', e => { if (e.target === $('panel')) closePanel(); });
$('btnMute').onclick = () => { setMute(!G.muted); renderView(); SFX.click(); toast(G.muted ? '음소거' : '소리 켬'); };
$('btnMenu').onclick = () => {
  leaveGame();
};

const act = $('act');
const autosize = () => { act.style.height = 'auto'; act.style.height = Math.min(act.scrollHeight, 120) + 'px'; };
act.addEventListener('input', autosize);
act.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('btnSend').click(); }
});
$('btnSend').onclick = () => {
  SFX.click();
  if (!act.value.trim()) { if (G.popup) { nudgePop(); return; } if (!G.busy && !G.loading) { if (!G.popStay) closePopup(); step(); } return; }
  if (send(act.value, 'input')) { act.value = ''; autosize(); }
};
$('author').addEventListener('change', e => { setAuthor(e.target.checked); SFX.click(); toast(e.target.checked ? '⚡ 작가 개입: 구체적 결과까지 적으면 그대로 확정' : '작가 개입 해제'); });
$('btnBulk').onclick = async () => {
  const v = act.value.trim();
  if (!v) { toast('한국어로 하고 싶은 말을 먼저 입력하세요'); return; }
  act.value = await (window.AI?.translate || mockTranslate)(v, G.lang); autosize(); SFX.ding();
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('panel').hidden) closePanel(); }
});

setMute(G.muted);
