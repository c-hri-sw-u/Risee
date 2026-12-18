// Fit the fixed-size demo stage to the page, play it when it comes into view, and let the eyes toggle the blur.
const fit = document.querySelector('.stage-fit');
const stage = document.querySelector('.stage');
const resize = () => stage.style.setProperty('--s', fit.clientWidth / 1136);
new ResizeObserver(resize).observe(fit);
resize();

// After the panel opens, a pointer picks an action (which only selects it), then a language (which runs it). Then
// visitors can use it: pick actions and languages, pin it, drag it by the hand, close it with X or by clicking
// elsewhere, and open it again with the keys. The rings are redrawn every frame with the app's geometry (qp.js), so
// they stretch as the boxes grow, and the language ring rolls so the picked language sits beside the action.
// The results are written here in advance; nothing is sent anywhere.
const qp = stage.querySelector('.qp');
const inBox = qp.querySelector('.box.in');
const outBox = qp.querySelector('.box.out');
const out = outBox.querySelector('span');
const pointer = stage.querySelector('.stage-cursor');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const source = inBox.querySelector('span').textContent;
// Each result is written as chunks, each tied to the parts of the selection it comes from (0 to 8 below), so any
// part a visitor selects can be matched on the other side, as Highlight does in the app.
const SRC = [['Every unfamiliar word', 0], ' ', ['is', 1], ' ', ['a small door', 2], ' ', ['left ajar.', 3], ' ',
  ['Some lead', 4], ' ', ['nowhere.', 5], ' ', ['Others open onto', 6], ' ', ['a whole room', 7], ' ', ['you did not know was there.', 8]];
const chunked = {
  '🔤 Translate': {
    '简体中文': [['每一个陌生的单词', 0], '，', ['都是', 1], ['一扇', 2], ['虚掩的', 3], ['小门', 2], '。', ['有些门后', 4], ['什么也没有', 5], '，', ['有些却通向', 6], ['一整个', 7], ['你从不知道的', 8], ['房间', 7], '。'],
    'English': SRC,
    '日本語': [['知らない単語は', 0], '、どれも', ['少しだけ開いた', 3], ['小さな扉', 2], ['だ', 1], '。', ['どこにも通じない', 5], ['扉もあれば', 4], '、', ['知らなかった', 8], ['部屋へと', 7], ['続く扉もある', 6], '。'],
  },
  '🚀 Summarize': {
    '简体中文': [['每个生词', 0], ['都可能为你打开', 6], ['一个新世界', 7], '。'],
    'English': [['Every new word', 0], ' ', ['might open up', 6], ' ', ['something', 7], ' ', ['you never knew', 8], '.'],
    '日本語': [['新しい単語は', 0], '、', ['未知の', 8], ['世界への', 7], ['入口になりうる', 6], '。'],
  },
  '💅 Polish': {
    '简体中文': [['每个陌生的词', 0], '，', ['都是', 1], ['一扇', 2], ['半掩的', 3], ['门', 2], '。', ['有的门后', 4], ['空无一物', 5], '，', ['有的却通向', 6], ['一间', 7], ['你从未知晓的', 8], ['房间', 7], '。'],
    'English': [['Every unfamiliar word', 0], ' ', ['is', 1], ' ', ['a door', 2], ' ', ['left slightly ajar', 3], '. ', ['Some lead', 4], ' ', ['nowhere', 5], '; ', ['others open onto', 6], ' ', ['a room', 7], ' ', ['you never knew was there', 8], '.'],
    '日本語': [['見知らぬ言葉は', 0], 'どれも、', ['半ば開いた', 3], ['扉', 2], ['のようなもの', 1], '。', ['行き止まりの', 5], ['扉もあれば', 4], '、', ['思いもよらない', 8], ['部屋へと', 7], ['開く扉もある', 6], '。'],
  },
};
const flat = (chunks) => chunks.map((c) => typeof c === 'string' ? c : c[0]).join('');
const results = {};
for (const [a, langs] of Object.entries(chunked)) { results[a] = {}; for (const [l, c] of Object.entries(langs)) results[a][l] = flat(c); }
const fresh = () => ({ output: 0, outputH: 40, action: null, language: null, langOffset: null, pressed: null });
const state = { ...fresh(), pinned: false, inputH: 40 };
let langLength = 1;
const render = () => {
  state.inputH = inBox.offsetHeight;
  const r = RiseeQP.drawPanel(state);
  langLength = r.langLength;
  qp.querySelector('.qp-rings').outerHTML = r.svg;
  qp.style.height = r.height + 'px';
  if (state.pressed) qp.querySelector(`.cap[data-label="${state.pressed}"], .cap[data-tool="${state.pressed}"]`)?.classList.add('pressed');
  outBox.style.top = 84 + state.inputH + 7 + 'px';
  outBox.style.height = state.outputH + 'px';
  outBox.style.alignItems = 'flex-start';
  outBox.style.opacity = state.output;
  outBox.style.clipPath = `inset(0 0 ${((1 - state.output) * 100).toFixed(1)}% 0 round 20px)`;
};
const measure = (text) => {          // the output box's height for this text
  const keep = out.textContent, keepH = outBox.style.height;
  outBox.style.height = ''; out.textContent = text;
  const hh = outBox.offsetHeight;
  out.textContent = keep; outBox.style.height = keepH;
  return hh;
};
// The language ring's start when it sits by the current action
const restingOffset = () => RiseeQP.drawPanel({ ...state, langOffset: null }).langOffset;
let tween = 0;
const animate = (to, ms, done) => {
  cancelAnimationFrame(tween);
  const from = {};
  for (const k of Object.keys(to)) from[k] = k === 'langOffset' ? (state.langOffset ?? restingOffset()) : state[k];
  if (to.langOffset != null) {   // roll the shorter way round
    let d = (to.langOffset - from.langOffset) % langLength;
    if (d > langLength / 2) d -= langLength; if (d < -langLength / 2) d += langLength;
    to = { ...to, langOffset: from.langOffset + d };
  }
  const t0 = performance.now();
  const step = (now) => {
    const k = reduced() ? 1 : Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    for (const key of Object.keys(to)) state[key] = from[key] + (to[key] - from[key]) * e;
    render();
    if (k < 1) tween = requestAnimationFrame(step); else { state.langOffset = null; render(); done?.(); }
  };
  tween = requestAnimationFrame(step);
};
let typing = 0;
const typeOut = (text) => {
  clearInterval(typing);
  out.lang = { '简体中文': 'zh', 'English': 'en', '日本語': 'ja' }[state.language];
  if (reduced()) { out.textContent = text; return; }
  let i = 0; out.textContent = '';
  typing = setInterval(() => { out.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(typing); }, Math.min(40, 1600 / text.length));
};
const typed = () => out.textContent.length > 0 && out.textContent === (results[state.action]?.[state.language] ?? '') ;
// Roll the language ring after a change to the action or the language
const roll = (change) => {
  const fromOffset = restingOffset();
  change();
  const to = { langOffset: restingOffset() };
  state.langOffset = fromOffset;
  return to;
};
const pick = (kind, label) => {
  if (kind === 'process') {        // choosing an action only selects it
    if (label === state.action) return;
    animate(roll(() => { state.action = label; }), 450);
    return;
  }
  const to = roll(() => { state.language = label; });   // choosing a language runs the action
  if (!state.action) { animate(to, 450); return; }
  const text = results[state.action][label];
  clearInterval(typing); out.textContent = ''; marks.clear();
  to.output = 1; to.outputH = measure(text);
  animate(to, 450, () => typeOut(text));
};
const press = (name) => { state.pressed = name; render(); setTimeout(() => { state.pressed = null; render(); }, 140); };

// Closing and opening again
const isOpen = () => !qp.classList.contains('closed');
const close = () => { stopPointer(); clearInterval(typing); marks.clear(); qp.classList.add('closed'); };
const open = () => {
  cancelAnimationFrame(tween); clearInterval(typing); out.textContent = ''; marks.clear();
  Object.assign(state, fresh());
  render();
  qp.classList.remove('closed');
  if (!reduced()) qp.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
};
const keycaps = [...stage.querySelectorAll('.keys kbd')];
const pressKeys = () => keycaps.forEach((k, i) => k.animate(
  [{}, { transform: 'translateY(2px)', background: '#EDEDEA', borderBottomWidth: '1px' }, {}],
  { duration: 250, delay: i * 120 }));
stage.querySelector('.keys').addEventListener('click', (e) => { e.stopPropagation(); stopPointer(); pressKeys(); setTimeout(open, 450); });
addEventListener('keydown', (e) => {   // the real shortcut, ⇧⌥Space, while the demo is on screen
  if (e.code !== 'Space' || !e.shiftKey || !e.altKey) return;
  const r = stage.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  e.preventDefault(); stopPointer(); pressKeys(); setTimeout(open, 450);
});
stage.addEventListener('click', (e) => {   // a click anywhere else closes it, unless it is pinned
  if (!isOpen() || state.pinned || e.composedPath().includes(qp)) return;   // (the capsule clicked may be redrawn by now)
  close();
});

// The capsules: actions, languages, pin, drag, close
qp.addEventListener('click', (e) => {
  const cap = e.target.closest('.cap');
  if (!cap) return;
  stopPointer();
  if (cap.dataset.pick) { press(cap.dataset.label); pick(cap.dataset.pick, cap.dataset.label); }
  else if (cap.dataset.tool === 'pin') { state.pinned = !state.pinned; render(); }
  else if (cap.dataset.tool === 'close') close();
});
qp.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('[data-tool="drag"]')) return;
  e.preventDefault(); stopPointer();
  const s = parseFloat(getComputedStyle(stage).getPropertyValue('--s')) || 1;
  const x = qp.offsetLeft, y = qp.offsetTop, px = e.clientX, py = e.clientY;
  qp.classList.add('dragging');
  const move = (m) => {
    qp.style.left = Math.min(1136 - 300, Math.max(-200, x + (m.clientX - px) / s)) + 'px';
    qp.style.top = Math.min(740 - 160, Math.max(-60, y + (m.clientY - py) / s)) + 'px';
  };
  const up = () => { qp.classList.remove('dragging'); removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
});

// Select text in the input or the result: a bubble offers Highlight (marks the matching part on the other side),
// Speak, and Add to History, which puts the pair at the top of the eye panel. Selecting the same text again
// brings back its highlight and saved state, as in the app (SelectionBubble.swift).
const inSpan = inBox.querySelector('span');
const heroEye = stage.querySelector('.hero-eye .eye-box');
const entryTemplate = heroEye.querySelector('.entry').cloneNode(true);
const BOOKMARK = '<svg class="bm" viewBox="0 0 24 24"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>';
const bubble = document.createElement('div');
bubble.className = 'sel-bubble'; bubble.hidden = true;
bubble.innerHTML = `<button type="button" class="hl" title="Highlight the matching part"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6M8 11h6"/></svg></button><span class="note" hidden>No match</span>`
  + `<button type="button" class="say" title="Read aloud"><svg viewBox="0 0 24 24"><path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.7"/></svg></button>`
  + `<button type="button" class="save" title="Add to History">${BOOKMARK}</button><i></i>`;
stage.append(bubble);
const ranges = (chunks) => { let at = 0; return chunks.map((c) => { const t = typeof c === 'string' ? c : c[0]; const r = { s: at, e: at + t.length, id: typeof c === 'string' ? -1 : c[1] }; at += t.length; return r; }); };
const sideChunks = (side) => side === 'in' ? SRC : chunked[state.action]?.[state.language];
const marks = {
  sel: null,            // { side, s, e, ids, key }
  memory: new Map(),    // key -> { hl, entry }
  paint(side, ids) {    // mark the chunks tied to ids on this side
    const span = side === 'in' ? inSpan : out, chunks = sideChunks(side);
    if (!chunks) return;
    if (!ids || !ids.size) { span.textContent = flat(chunks); return; }
    span.innerHTML = '';
    for (const c of chunks) {
      const t = typeof c === 'string' ? c : c[0];
      if (typeof c !== 'string' && ids?.has(c[1])) { const m = document.createElement('mark'); m.className = 'match'; m.textContent = t; span.append(m); }
      else span.append(t);
    }
  },
  matched(side, ids) {  // the other side's text tied to ids
    return (sideChunks(side) || []).filter((c) => typeof c !== 'string' && ids.has(c[1])).map((c) => c[0]).join(side === 'in' ? ' … ' : '');
  },
  clear() { bubble.hidden = true; this.sel = null; inSpan.textContent = source; if (state.language && typed()) this.paint('out', null); },
  unsaveAll() { for (const m of this.memory.values()) m.entry?.remove(); this.memory.clear(); renumber(); },
};
const renumber = () => heroEye.querySelectorAll('.entry').forEach((en, i) => en.querySelectorAll('.card i').forEach((x) => { x.firstChild.textContent = String(i + 1); }));
const offsetIn = (span, node, off) => { const r = document.createRange(); r.setStart(span, 0); r.setEnd(node, off); return r.toString().length; };
const showBubble = (side, s, e, rect) => {
  const chunks = sideChunks(side);
  const ids = new Set(ranges(chunks).filter((r) => r.id >= 0 && r.e > s && r.s < e).map((r) => r.id));
  const key = `${state.action}|${state.language}|${side}|${s}|${e}`;
  marks.sel = { side, s, e, ids, key };
  const mem = marks.memory.get(key) || {};
  const other = side === 'in' ? 'out' : 'in';
  marks.paint(other, mem.hl ? ids : null);
  bubble.querySelector('.hl').hidden = !typed();
  bubble.querySelector('.note').hidden = true;
  bubble.querySelector('.hl').classList.toggle('on', !!mem.hl);
  bubble.querySelector('.save').classList.toggle('on', !!mem.entry);
  bubble.hidden = false;
  // Above the selection; below it when that would cover the input (a selection on the result's first line)
  const sr = stage.getBoundingClientRect(), sc = sr.width / 1136;
  const x = ((rect.left + rect.right) / 2 - sr.left) / sc, top = (rect.top - sr.top) / sc, bottom = (rect.bottom - sr.top) / sc;
  const inBottom = (inBox.getBoundingClientRect().bottom - sr.top) / sc;
  const below = side === 'out' && top - 35 < inBottom;
  bubble.classList.toggle('below', below);
  bubble.style.left = Math.max(8, x - bubble.offsetWidth / 2) + 'px';
  bubble.style.top = (below ? bottom + 7 : top - 35) + 'px';
};
const readSelection = () => {
  const sel = getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return;
  const r = sel.getRangeAt(0);
  const span = [inSpan, out].find((sp) => sp.contains(r.startContainer) && sp.contains(r.endContainer));
  if (!span || (span === out && !typed())) return;
  const s = offsetIn(span, r.startContainer, r.startOffset), e = offsetIn(span, r.endContainer, r.endOffset);
  if (e <= s) return;
  stopPointer();
  showBubble(span === inSpan ? 'in' : 'out', s, e, r.getBoundingClientRect());
};
qp.addEventListener('mouseup', () => setTimeout(readSelection));
stage.addEventListener('mousedown', (e) => { if (!bubble.contains(e.target) && !bubble.hidden) marks.clear(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !bubble.hidden) marks.clear(); });
bubble.addEventListener('mousedown', (e) => e.preventDefault());   // keep the selection
bubble.addEventListener('click', (e) => e.stopPropagation());
const toggleHighlight = () => {
  const m = marks.sel; if (!m) return;
  const mem = marks.memory.get(m.key) || {}; mem.hl = !mem.hl; marks.memory.set(m.key, mem);
  const other = m.side === 'in' ? 'out' : 'in';
  const found = mem.hl && marks.matched(other, m.ids);
  marks.paint(other, mem.hl ? m.ids : null);
  bubble.querySelector('.hl').classList.toggle('on', !!found);
  bubble.querySelector('.note').hidden = !mem.hl || !!found;
  if (mem.hl && !found) mem.hl = false;
};
const selectedText = () => { const m = marks.sel; return m ? (m.side === 'in' ? source : results[state.action][state.language]).slice(m.s, m.e) : ''; };
const toggleSave = () => {
  const m = marks.sel; if (!m) return;
  const mem = marks.memory.get(m.key) || {};
  if (mem.entry) { mem.entry.remove(); mem.entry = null; }
  else {
    const other = m.side === 'in' ? 'out' : 'in';
    const pair = mem.hl ? marks.matched(other, m.ids) : '';
    const [top, bottom] = m.side === 'in' ? [selectedText(), pair] : [pair, selectedText()];
    const entry = entryTemplate.cloneNode(true);
    const rows = entry.querySelectorAll('.row');
    rows[0].querySelector('.card > span').textContent = top;
    rows[1].querySelector('.card > span').textContent = bottom;
    rows[1].querySelector('.card > span').lang = out.lang;
    if (!top) rows[0].remove(); if (!bottom) rows[1].remove();
    entry.querySelector('.card i').insertAdjacentHTML('beforeend', BOOKMARK);
    heroEye.querySelector('.entry').before(entry);
    const all = heroEye.querySelectorAll('.entry');
    if (all.length > 3) all[all.length - 1].remove();
    if (!reduced()) entry.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 300 });
    mem.entry = entry;
  }
  marks.memory.set(m.key, mem);
  renumber();
  bubble.querySelector('.save').classList.toggle('on', !!mem.entry);
};
bubble.querySelector('.hl').addEventListener('click', () => { stopPointer(); toggleHighlight(); });
bubble.querySelector('.save').addEventListener('click', () => { stopPointer(); toggleSave(); });
bubble.querySelector('.say').addEventListener('click', () => {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(selectedText());
  u.lang = marks.sel?.side === 'in' ? 'en-US' : { zh: 'zh-CN', ja: 'ja-JP', en: 'en-US' }[out.lang];
  speechSynthesis.cancel(); speechSynthesis.speak(u);
});
// For the guided run: select a part of the input as a visitor would
const selectInput = (text) => {
  const s = source.indexOf(text), r = document.createRange();
  inSpan.textContent = source;
  r.setStart(inSpan.firstChild, s); r.setEnd(inSpan.firstChild, s + text.length);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  showBubble('in', s, s + text.length, r.getBoundingClientRect());
};
const elPoint = (el) => { const sr = stage.getBoundingClientRect(), sc = sr.width / 1136, r = el.getBoundingClientRect(); return { x: (r.left + r.width / 2 - sr.left) / sc, y: (r.top + r.height / 2 - sr.top) / sc }; };
const pointAt = (p, ms) => { pointer.style.transitionDuration = `.25s, ${ms}ms`; pointer.style.transform = `translate(${p.x - 5}px, ${p.y - 3}px)`; };

// The guided run
let timers = [];
const later = (ms, fn) => timers.push(setTimeout(fn, ms));
const capPoint = (label) => {           // the capsule's centre, in stage pixels
  const b = qp.querySelector(`.cap[data-label="${label}"]`).getBBox();
  return { x: qp.offsetLeft + b.x + b.width / 2, y: qp.offsetTop + b.y + b.height / 2 };
};
const moveTo = (label, ms) => { const p = capPoint(label); pointer.style.transitionDuration = `.25s, ${ms}ms`; pointer.style.transform = `translate(${p.x - 5}px, ${p.y - 3}px)`; };
function stopPointer() { timers.forEach(clearTimeout); timers = []; pointer.style.opacity = 0; }
const reset = () => {
  stopPointer(); clearInterval(typing); cancelAnimationFrame(tween); out.textContent = ''; marks.clear(); marks.unsaveAll();
  Object.assign(state, fresh(), { pinned: false });
  qp.style.left = qp.style.top = '';
  qp.classList.remove('closed');
  render();
};
const click = (kind, label) => { press(label); pick(kind, label); };
const tour = () => {
  if (reduced()) { pick('process', '🔤 Translate'); pick('language', '简体中文'); return; }
  const a = capPoint('🔤 Translate');
  pointer.style.transition = 'none';
  pointer.style.transform = `translate(${a.x + 140}px, ${a.y - 90}px)`;
  void pointer.offsetWidth; pointer.style.transition = '';
  later(2500, () => { pointer.style.opacity = 1; moveTo('🔤 Translate', 700); });
  later(3350, () => click('process', '🔤 Translate'));
  later(4100, () => moveTo('简体中文', 700));
  later(4950, () => click('language', '简体中文'));
  // Select “a small door”, highlight its match in the result, and keep the pair in the eye panel
  later(7600, () => { const r = document.createRange(), s = source.indexOf('a small door'); r.setStart(inSpan.firstChild, s); r.setEnd(inSpan.firstChild, s + 12); const b = r.getBoundingClientRect(), sr = stage.getBoundingClientRect(), sc = sr.width / 1136; pointAt({ x: (b.left - sr.left) / sc, y: (b.top + b.height / 2 - sr.top) / sc }, 700); });
  later(8400, () => selectInput('a small door'));
  later(9000, () => pointAt(elPoint(bubble.querySelector('.hl')), 500));
  later(9600, () => toggleHighlight());
  later(10500, () => pointAt(elPoint(bubble.querySelector('.save')), 400));
  later(11000, () => toggleSave());
  later(12600, () => { marks.clear(); getSelection().removeAllRanges(); pointer.style.opacity = 0; });
};
const play = () => { reset(); stage.classList.remove('play'); void stage.offsetWidth; stage.classList.add('play'); tour(); };
render();
new IntersectionObserver((entries, observer) => {
  if (entries.some((e) => e.isIntersecting)) { play(); observer.disconnect(); }
}, { threshold: 0.4 }).observe(stage);
document.querySelector('.replay').addEventListener('click', play);

for (const button of document.querySelectorAll('.eye-toggle')) {
  button.addEventListener('click', () => {
    const eye = button.closest('.eye');
    const revealed = eye.classList.toggle('revealed');
    button.setAttribute('aria-pressed', String(revealed));
  });
}

// The tour of Risee's windows: tabs, with arrow keys between them
const tabList = [...document.querySelectorAll('.tour-tabs [role="tab"]')];
const select = (tab) => {
  for (const t of tabList) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  }
};
tabList.forEach((tab, i) => {
  tab.addEventListener('click', () => select(tab));
  tab.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = tabList[(i + step + tabList.length) % tabList.length];
    select(next);
    next.focus();
  });
});

// The eye panel docking (EyePlacement): dragged by its eyes to the screen edge, dropped, folded into a pair of
// eyes; it opens under the pointer and folds when the pointer leaves. One loop, driven frame by frame so the
// pointer and the panel move as one.
const screen = document.querySelector('.dock-screen');
if (screen) {
  const panel = screen.querySelector('.dock-panel');
  const tab = screen.querySelector('.dock-tab');
  const cursor = screen.querySelector('.dock-cursor');
  const grab = { x: 22, y: 16 };                         // the eyes in the panel's toolbar
  const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const LOOP = 6.4;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let start = performance.now();
  let visible = false;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) start = performance.now(); }).observe(screen);

  const frame = (now) => {
    requestAnimationFrame(frame);
    if (!visible) return;
    const W = screen.clientWidth;
    const startX = 36, dockX = W - 216;                   // docked: the panel's box flush with the edge
    const tabPoint = { x: W - 20, y: 44 + 24 };
    const away = { x: W - 190, y: 230 };
    let t = reduce.matches ? 2.2 : (Math.max(0, now - start) / 1000) % LOOP;

    let px, panelOn, tabOn, cx, cy, grabbing = false, reset = false;
    if (t < 0.4) {                                        // grab
      px = startX; panelOn = 1; tabOn = 0; cx = startX + grab.x; cy = 44 + grab.y; grabbing = t > 0.25;
    } else if (t < 1.7) {                                 // drag to the edge, pointer and panel together
      px = lerp(startX, dockX, ease(seg(t, 0.4, 1.7))); panelOn = 1; tabOn = 0; cx = px + grab.x; cy = 44 + grab.y; grabbing = true;
    } else if (t < 2.0) {                                 // drop: it folds into the eyes, quickly
      px = dockX; const f = seg(t, 1.75, 1.93); panelOn = 1 - f; tabOn = f; cx = px + grab.x; cy = 44 + grab.y;
    } else if (t < 3.6) {                                 // the pointer wanders off, then comes back to the eyes
      px = dockX; panelOn = 0; tabOn = 1;
      const out = ease(seg(t, 2.0, 2.7)), back = ease(seg(t, 2.9, 3.6));
      const from = { x: dockX + grab.x, y: 44 + grab.y };
      cx = back > 0 ? lerp(away.x, tabPoint.x, back) : lerp(from.x, away.x, out);
      cy = back > 0 ? lerp(away.y, tabPoint.y, back) : lerp(from.y, away.y, out);
    } else if (t < 4.9) {                                 // under the pointer it opens
      px = dockX; const f = seg(t, 3.6, 3.78); panelOn = f; tabOn = 1 - f;
      const m = ease(seg(t, 3.9, 4.6)); cx = lerp(tabPoint.x, W - 110, m); cy = lerp(tabPoint.y, 130, m);
    } else if (t < 5.6) {                                 // the pointer leaves and it folds again
      px = dockX; const m = ease(seg(t, 4.9, 5.4)); cx = lerp(W - 110, away.x - 60, m); cy = lerp(130, away.y + 20, m);
      const f = seg(t, 5.15, 5.33); panelOn = 1 - f; tabOn = f;
    } else {                                              // rest, then start again
      const r = seg(t, 6.1, 6.4); px = r > 0 ? startX : dockX; panelOn = r; tabOn = 1 - r; reset = r > 0;
      const m = ease(seg(t, 5.8, 6.4)); cx = lerp(away.x - 60, startX + grab.x, m); cy = lerp(away.y + 20, 44 + grab.y, m);
    }
    if (reduce.matches) { cursor.style.opacity = 0; }
    const s = reset ? 1 : 0.12 + 0.88 * panelOn;         // folds into the eyes at the edge (a reset only fades in)
    panel.style.transform = `translateX(${px}px) scale(${s})`;
    panel.style.opacity = panelOn;
    tab.style.opacity = tabOn;
    cursor.style.transform = `translate(${cx - 4}px, ${cy - 3}px)`;
    cursor.classList.toggle('grabbing', grabbing);
  };
  requestAnimationFrame(frame);
}

// For language learners: the pointer clicks the eyes to show the text in your language, then clicks again to blur it.
const learn = document.querySelector('.learn-demo');
if (learn) {
  const eye = learn.querySelector('.eye');
  const button = learn.querySelector('.eye-toggle');
  const cursor = learn.querySelector('.learn-cursor');
  const cap = document.querySelector('.learn-cap');
  const card = learn.querySelectorAll('.card.native')[1] || learn.querySelector('.card.native');
  const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const local = (el) => { let x = 0, y = 0; for (let n = el; n && n !== learn; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y }; };
  const LOOP = 6;
  let start = performance.now(), visible = false, stopped = false, lastRevealed = null;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) start = performance.now(); }, { threshold: 0.3 }).observe(learn);
  const setRevealed = (on) => {
    if (on === lastRevealed) return;
    lastRevealed = on;
    eye.classList.toggle('revealed', on);
    button.setAttribute('aria-pressed', String(on));
    cap.textContent = on ? 'Eyes open: check yourself' : 'Eyes closed: recall first';
  };
  // A real click takes over from the animation
  button.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    stopped = true; cursor.style.display = 'none'; button.classList.remove('pressed');
    lastRevealed = eye.classList.contains('revealed');
    cap.textContent = lastRevealed ? 'Eyes open: check yourself' : 'Eyes closed: recall first';
  });
  const frame = (now) => {
    if (stopped) return;
    requestAnimationFrame(frame);
    if (!visible) return;
    const b = local(button), c = local(card);
    const at = { x: b.x + 11, y: b.y + 11 };                       // the eyes
    const read = { x: c.x + card.offsetWidth * 0.6, y: c.y + 10 };  // a line in your language
    const rest = { x: learn.offsetWidth + 18, y: learn.offsetHeight * 0.7 };      // just off the panel
    const t = matchMedia('(prefers-reduced-motion: reduce)').matches ? -1 : (Math.max(0, now - start) / 1000) % LOOP;
    if (t < 0) { cursor.style.display = 'none'; setRevealed(false); return; }
    let p;
    if (t < 1.0) p = { x: lerp(rest.x, at.x, ease(seg(t, 0.2, 1.0))), y: lerp(rest.y, at.y, ease(seg(t, 0.2, 1.0))) };
    else if (t < 1.6) p = at;
    else if (t < 3.0) { const m = ease(seg(t, 1.6, 2.3)); p = { x: lerp(at.x, read.x, m), y: lerp(at.y, read.y, m) }; }
    else if (t < 4.2) { const m = ease(seg(t, 3.0, 3.7)); p = { x: lerp(read.x, at.x, m), y: lerp(read.y, at.y, m) }; }
    else { const m = ease(seg(t, 4.6, 5.6)); p = { x: lerp(at.x, rest.x, m), y: lerp(at.y, rest.y, m) }; }
    const press = (t > 1.1 && t < 1.25) || (t > 3.9 && t < 4.05);
    button.classList.toggle('pressed', press);
    setRevealed(t >= 1.25 && t < 4.05);
    cursor.style.transform = `translate(${p.x - 4}px, ${p.y - 2}px)${press ? ' scale(.9)' : ''}`;
  };
  requestAnimationFrame(frame);
}

// Actions: the same selection through each action. It steps through them until a visitor picks one.
const actDemo = document.querySelector('.act-demo');
if (actDemo) {
  const actions = [
    ['r0i0', 'Translate the text into 简体中文.', '每一个陌生的单词，都是一扇虚掩的小门。', 'zh'],
    ['r0i1', 'Sum up the text in one short sentence.', 'New words open new doors.'],
    ['r0i2', 'Make the text clearer and more natural. Keep its meaning.', 'Each unfamiliar word is a door left slightly open.'],
    ['r0i3', 'Explain what the text means, in plain words.', 'It’s a metaphor: every new word is a small chance to discover something, if you choose to look it up.'],
    ['r0i4', 'Write a short, friendly reply to the text.', 'Love this. I’m going to start keeping a list of my doors.'],
    ['r0i5', 'Pick the hardest word. Give its meaning and an example.', 'ajar (adj.): slightly open. “She left the door ajar so the cat could get in.”', 'en', true],
  ];
  const promptEl = actDemo.querySelector('.act-prompt .t'), ownEl = actDemo.querySelector('.act-prompt .own');
  const resultBox = actDemo.querySelector('.act-result'), resultEl = resultBox.querySelector('.t');
  const historyEl = actDemo.querySelector('.act-history'), countEl = historyEl.querySelector('b');
  let count = 0, flyTimer = 0;
  // Every result is kept: a copy of it drops into History
  const collect = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { countEl.textContent = ++count; return; }
    const from = resultEl.getBoundingClientRect(), to = historyEl.getBoundingClientRect();
    const fly = document.createElement('div');
    fly.className = 'act-fly'; fly.textContent = resultEl.textContent; fly.lang = resultEl.lang;
    fly.style.left = from.left + 'px'; fly.style.top = from.top + 'px';
    document.body.append(fly);
    const dx = to.left + to.width / 2 - from.left - fly.offsetWidth / 2, dy = to.top + to.height / 2 - from.top - fly.offsetHeight / 2;
    fly.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: .3 }],
      { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => {
      fly.remove();
      countEl.textContent = ++count;
      historyEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 250 });
    };
  };
  let current = -1, auto = 0;
  const show = (n) => {
    current = n;
    const [key, prompt, result, lang = 'en', own = false] = actions[n];
    for (const el of actDemo.querySelectorAll('.act-chain .k')) {
      const on = el.classList.contains(key);
      el.setAttribute('fill', el.tagName === 'text' ? (on ? '#fff' : '#333') : (on ? '#1A1A1A' : '#fff'));
    }
    promptEl.textContent = prompt;
    ownEl.hidden = !own;
    resultEl.textContent = result; resultEl.lang = lang;
    resultBox.classList.remove('fresh'); void resultBox.offsetWidth; resultBox.classList.add('fresh');
    clearTimeout(flyTimer); flyTimer = setTimeout(collect, 900);
  };
  const start = () => { if (!auto && !matchMedia('(prefers-reduced-motion: reduce)').matches) auto = setInterval(() => show((current + 1) % actions.length), 3200); };
  const stop = () => { clearInterval(auto); auto = 0; };
  let shown = false;
  new IntersectionObserver((e) => {
    if (e[0].isIntersecting && !shown) { shown = true; show(0); }
    if (e[0].isIntersecting && auto !== -1) start(); else if (auto !== -1) stop();
  }, { threshold: 0.4 }).observe(actDemo);
  actDemo.querySelector('.act-chain').addEventListener('click', (e) => {
    const k = [...e.target.classList].find((c) => /^r\di\d$/.test(c));
    if (!k) return;
    stop(); auto = -1;   // a visitor took over
    show(actions.findIndex((a) => a[0] === k));
  });
}

// Links that open a tab of the tour, such as "+ Your own action"
for (const link of document.querySelectorAll('a[data-tab]')) {
  link.addEventListener('click', () => { const tab = document.getElementById(link.dataset.tab); if (tab) select(tab); });
}

// Highlight and keep: the panel's two boxes with the app's selection bubble, for translating, polishing and
// checking grammar. Select text in either box: Highlight marks the matching part on the other side in yellow,
// the bookmark keeps the pair in History. Until a visitor selects something, it shows this by itself.
const matchDemo = document.querySelector('.match-demo');
if (matchDemo) {
  const scenes = [
    { name: '🔤 Translate', out: '简体中文', lang: 'zh', src: SRC, res: chunked['🔤 Translate']['简体中文'], tour: ['a small door', 'left ajar.', 'a whole room'] },
    { name: '💅 Polish', out: 'English', lang: 'en', src: SRC, res: chunked['💅 Polish']['English'], tour: ['left ajar.', 'you did not know was there.'] },
    { name: '✅ Grammar check', out: 'English', lang: 'en', tour: ['words', 'are', 'leaved ajar.'],
      src: [['Every unfamiliar words', 0], ' ', ['are', 1], ' ', ['a small door', 2], ' ', ['leaved ajar.', 3], ' ', ['Some lead', 4], ' ', ['to nowhere.', 5]],
      res: [['Every unfamiliar word', 0], ' ', ['is', 1], ' ', ['a small door', 2], ' ', ['left ajar.', 3], ' ', ['Some lead', 4], ' ', ['nowhere.', 5]] },
  ];
  const tools = inBox.querySelector('b').outerHTML;   // speak and copy, as on the panel's boxes
  matchDemo.innerHTML = `<div class="scenes" role="tablist">${scenes.map((s, i) => `<button type="button" role="tab" data-i="${i}">${s.name}</button>`).join('')}</div>`
    + `<div class="mpanel"><div class="box mbox in"><span></span>${tools}</div><div class="box mbox out"><span></span>${tools}</div></div>`
    + `<div class="mfoot"><div class="act-history">${document.querySelector('.act-history svg')?.outerHTML || ''}History<b>0</b></div></div>`
    + `<p class="hint">Select any words in either box</p>`;
  const mb = document.createElement('div');
  mb.className = 'sel-bubble'; mb.hidden = true; mb.innerHTML = bubble.innerHTML;
  matchDemo.append(mb);
  const spans = { in: matchDemo.querySelector('.mbox.in span'), out: matchDemo.querySelector('.mbox.out span') };
  const hist = matchDemo.querySelector('.act-history'), histCount = hist.querySelector('b');
  let kept = 0;
  let scene = scenes[0], sel = null, auto = 0, at = 0, touched = false, visible = false;
  const memory = new Map();
  const chunksOf = (side) => side === 'in' ? scene.src : scene.res;
  const paint = (side, ids) => {
    const cs = chunksOf(side), span = spans[side];
    if (!ids || !ids.size) { span.textContent = flat(cs); return; }
    span.innerHTML = '';
    for (const c of cs) { const t = typeof c === 'string' ? c : c[0]; if (typeof c !== 'string' && ids.has(c[1])) { const m = document.createElement('mark'); m.className = 'match'; m.textContent = t; span.append(m); } else span.append(t); }
  };
  const matched = (side, ids) => chunksOf(side).filter((c) => typeof c !== 'string' && ids.has(c[1])).map((c) => c[0]).join(scene.lang === 'zh' && side === 'out' ? '' : ' … ');
  const hide = () => { mb.hidden = true; sel = null; paint('in'); paint('out'); };
  const show = (side, s, e, rect) => {
    const text = flat(chunksOf(side)).slice(s, e);
    const ids = new Set(ranges(chunksOf(side)).filter((r) => r.id >= 0 && r.e > s && r.s < e).map((r) => r.id));
    const key = `${scene.name}|${side}|${s}|${e}`, mem = memory.get(key) || {};
    sel = { side, s, e, ids, key, text };
    paint(side === 'in' ? 'out' : 'in', mem.hl ? ids : null);
    mb.querySelector('.note').hidden = true;
    mb.querySelector('.hl').classList.toggle('on', !!mem.hl);
    mb.querySelector('.save').classList.toggle('on', !!mem.row);
    mb.hidden = false;
    const box = matchDemo.getBoundingClientRect(), x = (rect.left + rect.right) / 2 - box.left;
    const below = side === 'out' && rect.top - 35 < spans.in.closest('.mbox').getBoundingClientRect().bottom;
    mb.classList.toggle('below', below);
    mb.style.left = Math.max(0, x - mb.offsetWidth / 2) + 'px';
    mb.style.top = (below ? rect.bottom - box.top + 7 : rect.top - box.top - 35) + 'px';
  };
  const highlight = () => {
    if (!sel) return;
    const mem = memory.get(sel.key) || {}, want = !mem.hl;
    const other = sel.side === 'in' ? 'out' : 'in', found = want ? matched(other, sel.ids) : '';
    mem.hl = want && !!found;
    memory.set(sel.key, mem);
    paint(other, mem.hl ? sel.ids : null);
    mb.querySelector('.hl').classList.toggle('on', mem.hl);
    mb.querySelector('.note').hidden = !(want && !found);
  };
  const save = () => {
    if (!sel) return;
    const mem = memory.get(sel.key) || {};
    if (mem.row) { mem.row = null; histCount.textContent = --kept; }
    else {
      // Same as the actions demo: a copy of the pair drops into History
      const other = sel.side === 'in' ? 'out' : 'in', pair = mem.hl ? matched(other, sel.ids) : '';
      const [a, b] = sel.side === 'in' ? [sel.text, pair] : [pair, sel.text];
      const done = () => { histCount.textContent = ++kept;
        if (!reduced()) hist.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 250 }); };
      if (reduced()) done();
      else {
        const from = getSelection().rangeCount ? getSelection().getRangeAt(0).getBoundingClientRect() : spans[sel.side].getBoundingClientRect();
        const to = hist.getBoundingClientRect();
        const fly = document.createElement('div');
        fly.className = 'act-fly'; fly.innerHTML = `${a}${a && b ? ' · ' : ''}<span lang="${scene.lang}">${b}</span>`;
        fly.style.left = from.left + 'px'; fly.style.top = from.top + 'px';
        document.body.append(fly);
        const dx = to.left + to.width / 2 - from.left - fly.offsetWidth / 2, dy = to.top + to.height / 2 - from.top - fly.offsetHeight / 2;
        fly.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: .3 }],
          { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => { fly.remove(); done(); };
      }
      mem.row = true;
    }
    memory.set(sel.key, mem);
    mb.querySelector('.save').classList.toggle('on', !!mem.row);
  };
  mb.addEventListener('mousedown', (e) => e.preventDefault());
  mb.querySelector('.hl').addEventListener('click', () => { touched = true; clearInterval(auto); highlight(); });
  mb.querySelector('.save').addEventListener('click', () => { touched = true; clearInterval(auto); save(); });
  mb.querySelector('.say').addEventListener('click', () => {
    if (!sel || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(sel.text); u.lang = sel.side === 'in' || scene.lang === 'en' ? 'en-US' : 'zh-CN';
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  });
  matchDemo.addEventListener('mousedown', (e) => { if (mb.contains(e.target)) return; touched = true; clearInterval(auto); hide(); });
  matchDemo.addEventListener('mouseup', () => setTimeout(() => {
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0);
    const side = ['in', 'out'].find((k) => spans[k].contains(r.startContainer) && spans[k].contains(r.endContainer));
    if (!side) return;
    const a = offsetIn(spans[side], r.startContainer, r.startOffset), b = offsetIn(spans[side], r.endContainer, r.endOffset);
    if (b > a) show(side, a, b, r.getBoundingClientRect());
  }));
  const select = (text) => {   // as a visitor would: select it, then press Highlight
    const span = spans.in; paint('in');
    const s = span.textContent.indexOf(text), r = document.createRange();
    r.setStart(span.firstChild, s); r.setEnd(span.firstChild, s + text.length);
    show('in', s, s + text.length, r.getBoundingClientRect());
    const g = getSelection(); g.removeAllRanges(); g.addRange(r);
    setTimeout(() => { if (!touched && sel) { memory.delete(sel.key); highlight(); } }, 700);
  };
  const step = () => select(scene.tour[at++ % scene.tour.length]);
  const run = () => { clearInterval(auto); if (visible && !touched && !reduced()) { step(); auto = setInterval(step, 2600); } };
  const pickScene = (i) => {
    scene = scenes[i]; at = 0; hide();
    matchDemo.querySelectorAll('.scenes button').forEach((b, n) => b.setAttribute('aria-selected', String(n === i)));
    run();
  };
  matchDemo.querySelector('.scenes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pickScene(+b.dataset.i); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !mb.hidden) hide(); });
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (!visible) { clearInterval(auto); getSelection().removeAllRanges(); } else run(); }, { threshold: 0.5 }).observe(matchDemo);
  pickScene(0);
}
