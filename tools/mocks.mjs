// Mockups of Risee's windows (Sources/Risee/History, Settings) and the eye panel docking to a screen edge.
// Used by build.mjs. SF Symbols are stood in for by Lucide icons.
import { icons } from './icons.mjs';
const ic = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
const lights = '<span class="lights" aria-hidden="true"><i></i><i></i><i></i></span>';

// Settings: a preferences window with toolbar tabs (SettingsWindow.swift)
const tabs = (active) => `<div class="prefs-tabs">${[['gear', 'General'], ['keyboard', 'Shortcuts'], ['wand', 'Actions'], ['globe', 'Languages'], ['key', 'API Keys']]
  .map(([i, t]) => `<span class="${t === active ? 'on' : ''}">${ic(i)}${t}</span>`).join('')}</div>`;

export function actionsWindow() {
  const list = [['🔤', 'Translate'], ['🚀', 'Summarize'], ['💅', 'Polish'], ['💡', 'Explain'], ['💬', 'Reply'], ['✉️', 'Email'], ['🃏', 'Flashcard']];
  return `<div class="mac win prefs" role="img" aria-label="Risee Settings, Actions: a list of actions on the left, and the selected action's icon, name and instructions on the right">
  <div class="titlebar">${lights}<b>Actions</b></div>
  ${tabs('Actions')}
  <div class="actions-pane">
    <div class="fieldbox sidebar">
      <ul>${list.map(([e, n]) => `<li class="${n === 'Flashcard' ? 'sel' : ''}"><span>${e}</span>${n}</li>`).join('')}</ul>
      <div class="pm"><span>${ic('plus')}</span><span>${ic('minus')}</span></div>
    </div>
    <div class="detail">
      <div class="grid">
        <span>Icon</span><span class="emoji">🃏</span>
        <span>Name</span><span class="tf">Flashcard</span>
        <span>History</span><span class="cb"><i>${ic('check')}</i>Save results to history</span>
      </div>
      <p class="lab">Instructions</p>
      <div class="fieldbox prompt">Make a flashcard for the Content. Front: the word or phrase. Back: its meaning in the Target Language, one example sentence, and how to say it.</div>
    </div>
  </div>
</div>`;
}

export function keysWindow() {
  return `<div class="mac win prefs" role="img" aria-label="Risee Settings, API Keys: provider OpenRouter, a saved key, a model, and a working connection test">
  <div class="titlebar">${lights}<b>API Keys</b></div>
  ${tabs('API Keys')}
  <div class="keys-pane">
    <div class="seg"><span class="on">Actions</span><span>Read Aloud</span></div>
    <div class="form">
      <div class="row"><span>Provider</span><span class="pop">OpenRouter ${ic('updown')}</span></div>
      <div class="row"><span>API key</span><span class="key"><span class="tf secure">••••••••••••••••••••••</span><a>Get a key</a></span></div>
      <div class="row"><span>Model</span><span class="pop">openai/gpt-6-luna ${ic('updown')}</span></div>
    </div>
    <p class="foot">Risee calls the provider directly with your own key. The key is stored in your Mac's Keychain and is never sent anywhere else.</p>
    <div class="form"><div class="row"><span class="btnm">Test Connection</span><span class="ok">${ic('check-circle')}Working</span></div></div>
  </div>
</div>`;
}

export function historyWindow() {
  const box = (text, lang, zh) => `<div class="hbox"><p${zh ? ' lang="zh"' : ''}>${text}</p><div class="hb"><span class="langcap">${lang} ${ic('down')}</span><span class="sp"></span>${ic('speaker')}${ic('copy')}</div></div>`;
  const row = (action, when, a, al, b, bl) => `<div class="hrow"><div class="cap"><span>${action}</span><em>${when}</em><span class="sp"></span>${ic('trash')}</div>${box(a, al)}${box(b, bl, true)}</div>`;
  return `<div class="mac win history" role="img" aria-label="Risee History: each result with its input, output, languages, read aloud and copy buttons">
  <div class="titlebar tall">${lights}<b>History</b><span class="sp"></span><span class="pop">All Actions ${ic('updown')}</span><span class="tbtn">${ic('trash')}</span><span class="search">${ic('search')}Search</span></div>
  <div class="hlist">
    ${row('🔤 Translate', '2 minutes ago', 'Every unfamiliar word is a small door left ajar.', 'English', '每一个陌生的单词，都是一扇虚掩的小门。', '简体中文')}
    ${row('🔤 Translate', '1 hour ago', 'serendipity', 'English', '意外的惊喜', '简体中文')}
  </div>
</div>`;
}

// The eye panel on a desktop, to handle (EyePlacement): drag it by its eyes or the hand; dropped within 80 points of a
// side it docks there and folds into a pair of eyes (dockedSize 40 × 48). Point at the eyes and it opens; move away
// and it folds back. A pointer shows this until someone touches it. page.js runs it.
export function dockDemo(eyePanelHtml) {
  return `<div class="dock-screen" role="group" aria-label="Risee's eye panel on a desktop. Drag it by its eyes to either side of the screen and it folds into a pair of eyes; point at them and it opens again.">
  <div class="menubar" aria-hidden="true"><span></span><b>Risee</b><i></i><i></i><i></i></div>
  <div class="dock-win" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
  <div class="dock-zone l" aria-hidden="true"></div><div class="dock-zone r" aria-hidden="true"></div>
  <div class="dock-panel">${eyePanelHtml}</div>
  <div class="dock-tab" aria-hidden="true"><img src="img/eyes_closed.png" alt="" width="24" height="24"></div>
  <span class="dock-cursor" aria-hidden="true"><svg class="arrow" viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10 19z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg><svg class="grab" viewBox="0 0 24 24"><g fill="#fff" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11.5V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v1.4"/><path d="M14 10V8a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 9.9V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v5"/><path d="M6 14a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8 2 2 0 1 1 4 0"/></g><g fill="none" stroke="#111" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11.5V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v1.4"/><path d="M14 10V8a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 9.9V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v5"/><path d="M6 14a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8 2 2 0 1 1 4 0"/></g></svg></span>
</div>
<p class="dock-hint"><span class="fine">Drag the panel by its eyes to a side, then point at the eyes.</span><span class="coarse">Drag the panel by its eyes to a side, then tap the eyes.</span></p>`;
}

// For language learners: one eye panel, and a pointer that clicks its eyes to show the text in your language, then
// clicks again to blur it. page.js plays it.
export function learnDemo(eyePanelHtml) {
  return `<div class="learn-demo">
${eyePanelHtml}
  <span class="learn-cursor" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10 19z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg></span>
</div>`;
}
