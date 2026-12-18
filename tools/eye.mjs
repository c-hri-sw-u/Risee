import { icons } from './icons.mjs';
// The eye panel (Sources/Risee/Eye/EyeView.swift) as HTML. Used by build.mjs.
const items = [
  ['threshold', '门槛'],
  ['to linger', '流连，逗留'],
  ['serendipity', '意外的惊喜'],
];
const sym = icons;
const small = (n) => `<span class="pb s"><svg viewBox="0 0 24 24" aria-hidden="true">${sym[n]}</svg></span>`;
const large = (n, label) => `<button type="button" class="pb l" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${sym[n]}</svg></button>`;
const icon = (n, cls) => `<span class="ai ${cls}"><svg viewBox="0 0 24 24" aria-hidden="true">${sym[n]}</svg></span>`;
export function eyePanel({ theme = 'light', revealed = false } = {}) {
  const rows = items.map(([en, zh], i) => `
      <div class="entry">
        <div class="row"><span class="card"><i>${i + 1}</i><span>${en}</span></span>${icon('speaker', '')}${icon('trash', 'two')}</div>
        <div class="row"><span class="card native"><i>${i + 1}</i><span lang="zh">${zh}</span></span>${icon('speaker', '')}</div>
      </div>`).join('');
  return `<div class="eye ${theme}${revealed ? ' revealed' : ''}">
    <div class="eye-box">
      <div class="tb">
        <button type="button" class="eye-toggle" aria-pressed="${revealed}" aria-label="Blur or show text in my language"><img class="closed" src="img/eyes_closed.png" alt="" width="20" height="20"><img class="opened" src="img/eyes_opened.png" alt="" width="20" height="20"></button>
        <span class="pill">${small('left')}<span class="pl">🔤 Translate</span>${small('right')}</span>
      </div>
      <div class="tb">
        <span class="pill">${small('minus')}<span class="pl"><svg viewBox="0 0 24 24" aria-hidden="true">${sym.eye}</svg>3</span>${small('plus')}</span>
        <span class="pill">${small('minus')}<span class="pl"><svg viewBox="0 0 24 24" aria-hidden="true">${sym.ruler}</svg>≤30</span>${small('plus')}</span>
      </div>
      <div class="tb">
        <span class="pill">${large('clock', 'History')}</span><span class="pill">${large('gear', 'Settings')}</span>
        <span class="sp"></span>
        <span class="pill">${large('xmark', 'Hide')}</span><span class="pill">${large('hand', 'Move')}</span><span class="pill">${large('up', 'Hide the toolbar')}</span>
      </div>${rows}
    </div>
  </div>`;
}
