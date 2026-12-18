// Fills the generated parts of index.html: node tools/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { eyePanel } from './eye.mjs';
import { drawPanel, chainSvg } from './panel.mjs';
import { icons as lucideIcons } from './icons.mjs';
import { actionsWindow, keysWindow, historyWindow, dockDemo, learnDemo } from './mocks.mjs';
const here = new URL('.', import.meta.url).pathname;
const file = new URL('../index.html', import.meta.url).pathname;
const run = (...a) => execFileSync('node', [here + 'panel.mjs', ...a], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
// The small pictures in the three steps
const speaker = '<b aria-hidden="true"></b>';
const steps = {
  'step-select': `<div class="step-vis sel" aria-hidden="true"><p>Some lead nowhere. Every unfamiliar word is <mark>a small door left ajar.</mark> Others open onto a room.</p></div>`,
  'step-keys': `<div class="step-vis keys-vis" aria-hidden="true"><kbd>⇧</kbd><kbd>⌥</kbd><kbd class="space">Space</kbd></div>`,
  'step-pick': (() => {
    // Redrawn for this card. Languages above, actions below. Picking an action slides the languages so the first
    // one is centred on it; picking another language slides that one onto the action, and the result comes.
    // Played by CSS (style.css).
    const W = 290;
    const acts = chainSvg([['🔤 Translate', '🚀 Summarize', '💅 Polish']], { width: W, rowH: 40, on: [], cls: 'pick-chain acts' });
    const langs = chainSvg([['简体中文', 'English', '日本語']], { width: W, rowH: 40, on: [], cls: 'pick-chain langs' });
    const a0 = acts.centres[0].x, a1 = acts.centres[1].x, l0 = langs.centres[0].x, l1 = langs.centres[1].x;
    const vars = `--s0:${a0 - l0}px;--s1:${a1 - l0}px;--s2:${a1 - l1}px;--ax:${a1}px;--ex:${l1 + a1 - l0}px`;
    return `<div class="step-vis pick" aria-hidden="true"><div class="pick-demo" style="${vars}">
<div class="pick-langs">${langs.svg}</div>
${acts.svg}
<div class="pick-out" lang="en"><span>New words open new rooms.</span></div>
<svg class="pick-cursor" viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10 19z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>
</div></div>`;
  })(),
};
const parts = {
  ...steps,
  blur: '',
  panel: run(),
  // Actions: the same selection through each action, in each language. The prompt behind the picked pair sits over
  // the rows, and the rows are the panel's own (as in Highlight below): languages over actions, sliding so the picked
  // language sits over the picked action, with blank blurred capsules past each end, as the rings go on. ⌥ and the
  // arrows step along the actions, as in the app. page.js runs it.
  chain: `<div class="act-demo">
<div class="act-src"><span class="lbl">Selected text</span>Every unfamiliar word is a small door left ajar.</div>
<p class="act-prompt" aria-live="polite"><span class="lbl">Prompt</span><span class="t"></span><span class="own" hidden>Your own</span></p>
<div class="mrows one"><div class="mrow langs" role="radiogroup" aria-label="Language">${[92, 70, 84].map((w, i) => `<span class="ghost g${2 - i}" style="width:${w}px" aria-hidden="true"></span>`).join('')}${['简体中文', 'English', '日本語'].map((n, i) => `<button type="button" role="radio" aria-checked="false" tabindex="-1" data-l="${i}">${n}</button>`).join('')}${[76, 96, 66].map((w, i) => `<span class="ghost g${i}" style="width:${w}px" aria-hidden="true"></span>`).join('')}</div><div class="mrow acts" role="radiogroup" aria-label="Action">${[110, 84, 98].map((w, i) => `<span class="ghost g${2 - i}" style="width:${w}px" aria-hidden="true"></span>`).join('')}${['🔤 Translate', '🚀 Summarize', '💅 Polish', '💡 Explain', '💬 Reply', '🃏 Flashcard'].map((n, i) => `<button type="button" role="radio" aria-checked="false" tabindex="-1" data-a="${i}">${n}</button>`).join('')}${[92, 112, 80].map((w, i) => `<span class="ghost g${i}" style="width:${w}px" aria-hidden="true"></span>`).join('')}</div></div>
<div class="act-keys"><button type="button" class="kb" data-k="alt" aria-label="Option">⌥</button><button type="button" class="kb" data-k="-1" aria-label="Option left arrow: the previous action">←</button><button type="button" class="kb" data-k="1" aria-label="Option right arrow: the next action">→</button><span>to move along the actions</span></div>
<div class="act-card" aria-live="polite"><p class="act-result"><span class="lbl">Result</span><span class="t"></span></p></div>
<div class="act-foot"><a class="act-add" href="#tour" data-tab="tab-actions">+ Your own action</a><div class="act-history"><svg viewBox="0 0 24 24">${lucideIcons.clock}</svg>History<b>0</b></div></div>
</div>`,
  'eye-hero': eyePanel(),
  'eye-learn': learnDemo(eyePanel({ theme: 'dark' })),
  dock: dockDemo(eyePanel()),
  'mock-history': historyWindow(),
  'mock-actions': actionsWindow(),
  'mock-keys': keysWindow(),
};
let html = readFileSync(file, 'utf8');
for (const [name, body] of Object.entries(parts)) {
  const re = new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- /${name} -->)`);
  if (!re.test(html)) throw new Error('missing marker ' + name);
  html = html.replace(re, `$1\n${body}\n$2`);
}
writeFileSync(file, html);

// The same panel geometry for the browser, so page.js can redraw the rings as the panel grows
const icons = readFileSync(here + 'icons.mjs', 'utf8').replace('export const icons', 'const lucide');
const panel = readFileSync(here + 'panel.mjs', 'utf8').replace(/^import .*\n/m, '').replace('export function drawPanel', 'function drawPanel').split('\n// CLI\n')[0];
writeFileSync(new URL('../qp.js', import.meta.url).pathname,
  `// Generated by tools/build.mjs from panel.mjs and icons.mjs: do not edit\nwindow.RiseeQP = (() => {\n${icons}\n${panel}\nreturn { drawPanel };\n})();\n`);
