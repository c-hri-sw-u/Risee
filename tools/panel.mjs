// Draws Risee's quick panel as SVG, using the app's own geometry
// (Sources/Risee/QuickInput/RingGeometry.swift, RingLayout.swift, RingViews.swift).
// Usage: node panel.mjs > panel.svg
import { icons as lucide } from './icons.mjs';
const QI = { windowWidth: 546, frameWidth: 376, paddingY: 84, processInset: 23, languageInset: 57, boardInset: 6,
  capsuleGap: 5, pinGap: 10, toolGap: 24, instructionAfterToolsGap: 108, startLead: 8, capsuleHeight: 24,
  capsulePaddingX: 12, capsuleBoardHeight: 34, chainWidth: 8, fusionRadius: 10, outputGap: 7, minBoxHeight: 40 };
const x0 = (QI.windowWidth - QI.frameWidth) / 2, y0 = QI.paddingY, FW = QI.frameWidth;
// The boxes grow with their text; h is the panel's height now (it grows when a result comes), H the window's.
let h = QI.minBoxHeight, H = 0;
const f = (n) => +n.toFixed(2);

// Approximate SF Pro widths (12 pt medium) so capsules are as long as in the app.
function textWidth(t, size = 12) {
  let w = 0;
  for (const ch of t) {
    const c = ch.codePointAt(0);
    if (c >= 0x1F000 || (c >= 0x2600 && c < 0x2800)) w += size * 1.25;
    else if (c > 0x2E80) w += size;
    else if (/[MW]/.test(ch)) w += size * 0.82;
    else if (/[A-Z]/.test(ch)) w += size * 0.66;
    else if (/[ilj.:|'!,]/.test(ch)) w += size * 0.27;
    else if (/[ frt]/.test(ch)) w += size * 0.36;
    else if (/[mw]/.test(ch)) w += size * 0.84;
    else w += size * 0.56;
  }
  return w;
}

function makeRing(d) {
  const r = Math.min(24, h / 2), R = r + d, sV = Math.max(0, h - 2 * r), sH = Math.max(0, FW - 2 * r), arc = Math.PI * R / 2;
  const pieces = [
    ['l', [x0 - d, y0 + h / 2], [x0 - d, y0 + r], sV / 2],
    ['a', [x0 + r, y0 + r], Math.PI, 1.5 * Math.PI, arc],
    ['l', [x0 + r, y0 - d], [x0 + FW - r, y0 - d], sH],
    ['a', [x0 + FW - r, y0 + r], 1.5 * Math.PI, 2 * Math.PI, arc],
    ['l', [x0 + FW + d, y0 + r], [x0 + FW + d, y0 + h - r], sV],
    ['a', [x0 + FW - r, y0 + h - r], 0, 0.5 * Math.PI, arc],
    ['l', [x0 + FW - r, y0 + h + d], [x0 + r, y0 + h + d], sH],
    ['a', [x0 + r, y0 + h - r], 0.5 * Math.PI, Math.PI, arc],
    ['l', [x0 - d, y0 + h - r], [x0 - d, y0 + h / 2], sV / 2],
  ];
  const L = 2 * sV + 2 * sH + 4 * arc;
  const wrap = (s) => { const m = s % L; return m < 0 ? m + L : m; };
  const point = (s) => {
    let rem = wrap(s);
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i], len = p[0] === 'l' ? p[3] : p[4];
      if (rem <= len || i === pieces.length - 1) {
        const t = len > 0 ? Math.min(1, rem / len) : 0;
        if (p[0] === 'l') { const [a, b] = [p[1], p[2]]; return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
        const th = p[2] + (p[3] - p[2]) * t;
        return { x: p[1][0] + R * Math.cos(th), y: p[1][1] + R * Math.sin(th), ang: th + Math.PI / 2 };
      }
      rem -= len;
    }
  };
  const path = `M${f(x0 - d)} ${f(y0 + h / 2)} V${f(y0 + r)} A${f(R)} ${f(R)} 0 0 1 ${f(x0 + r)} ${f(y0 - d)} H${f(x0 + FW - r)} A${f(R)} ${f(R)} 0 0 1 ${f(x0 + FW + d)} ${f(y0 + r)} V${f(y0 + h - r)} A${f(R)} ${f(R)} 0 0 1 ${f(x0 + FW - r)} ${f(y0 + h + d)} H${f(x0 + r)} A${f(R)} ${f(R)} 0 0 1 ${f(x0 - d)} ${f(y0 + h - r)} Z`;
  const closest = (q) => { let best = 0, bd = Infinity; for (let s = 0; s < L; s += 0.25) { const p = point(s); const dd = (p.x - q.x) ** 2 + (p.y - q.y) ** 2; if (dd < bd) { bd = dd; best = s; } } return best; };
  // Port of RingGeometry.fusedCapsule: a capsule whose round ends flare into the chain.
  const fused = (start, l, before, after) => {
    const cap = QI.capsuleHeight / 2, neck = QI.chainWidth / 2, rr = QI.fusionRadius;
    const reach = Math.sqrt((cap + rr) ** 2 - (neck + rr) ** 2);
    const contact = cap * reach / (cap + rr);
    const from = start + cap, to = start + Math.max(l - cap, cap);
    const hw = (dd, joined) => joined && dd > contact ? neck + rr - Math.sqrt(Math.max(0, rr * rr - (reach - dd) ** 2)) : Math.sqrt(Math.max(0, cap * cap - dd * dd));
    const b = before ? reach : cap, a = after ? reach : cap;
    const samples = [];
    for (let i = 0; i <= 20; i++) { const dd = b * Math.cos(i / 20 * Math.PI / 2); samples.push([from - dd, hw(dd, before)]); }
    const n = Math.max(1, Math.floor((to - from) / 2));
    for (let i = 1; i <= n; i++) samples.push([from + (to - from) * i / n, cap]);
    for (let i = 1; i <= 20; i++) { const dd = a * Math.sin(i / 20 * Math.PI / 2); samples.push([to + dd, hw(dd, after)]); }
    const edge = ([s, w], side) => { const p = point(s); return [p.x - Math.sin(p.ang) * w * side, p.y + Math.cos(p.ang) * w * side]; };
    const pts = samples.map((s) => edge(s, 1)).concat(samples.slice().reverse().map((s) => edge(s, -1)));
    return 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
  };
  const subpath = (start, len) => { // polyline along the ring
    const pts = []; const n = Math.max(2, Math.ceil(len / 2));
    for (let i = 0; i <= n; i++) { const p = point(start + len * i / n); pts.push(`${f(p.x)} ${f(p.y)}`); }
    return 'M' + pts.join('L');
  };
  return { path, L, point, wrap, closest, fused, subpath, r };
}

const dy = (size) => f(size * 0.705 / 2 + 1);   // see PathText.draw below
// Text rides the middle lap of a three-lap copy of each ring, so a label that crosses the ring's start (as the
// language ring rolls) is never cut off.

// One frame of the panel. output: how far the output box has opened (0 to 1). action, language: the picked ones.
// langOffset: where the language ring starts, to roll it between two anchors; by default it sits under the action.
// inputH, outputH: the boxes' heights. pinned: the pin is on.
export function drawPanel({ output = 0, action = null, language = null, langOffset = null, pinned = false,
  inputH = QI.minBoxHeight, outputH = QI.minBoxHeight, ids = 'qp' } = {}) {
  h = inputH + (QI.outputGap + outputH) * output;
  H = QI.paddingY * 2 + h;
  const P = makeRing(QI.processInset), LR = makeRing(QI.languageInset), B = makeRing(QI.boardInset);

  const cap = (spec) => {
    if (spec.symbol && !spec.label) return spec.page ? 36 : 16 + 2 * 12;
    if (spec.home) return 16 + textWidth(spec.label) + 24;
    return Math.max((spec.symbol ? 16 : 0) + textWidth(spec.label, spec.kind === 'instruction' ? 10 : 12) + 24, 24);
  };
  const specs = [
    // The first page of actions (QuickInputState.processPageSize = 3), then its page controls
    ...['🔤 Translate', '🚀 Summarize', '💅 Polish'].map((label, i) => ({ id: 'p' + i, label, kind: 'process' })),
    { id: 'pp', symbol: 'left', page: true, kind: 'process' }, { id: 'ph', label: '1/2', home: true, kind: 'process' }, { id: 'pn', symbol: 'right', page: true, kind: 'process' },
    { id: 'edit', symbol: 'wand', kind: 'tool' }, { id: 'pin', symbol: 'pin', kind: 'tool' },
    { id: 'drag', symbol: 'hand', kind: 'tool' }, { id: 'close', symbol: 'xmark', kind: 'tool' },
    { id: 'ins', label: 'Return ⏎: Run  |  ⌥ + Arrows: Navigate |  Esc: Close / Go Back', kind: 'instruction' },
  ];
  // RingLayout.layoutProcesses
  const laid = []; let cursor = 0, prevTool = false;
  const straightV = Math.max(0, h - 2 * P.r);
  for (const s of specs) {
    const len = cap(s), isTool = s.kind === 'tool';
    let eff = cursor, gap = QI.capsuleGap;
    if (isTool) { if (!prevTool && cursor > 0) gap = QI.pinGap; else if (prevTool) gap = QI.toolGap; if (cursor > 0) eff = cursor - QI.capsuleGap; }
    if (s.kind === 'instruction' && prevTool && cursor > 0) { gap = Math.round(QI.instructionAfterToolsGap + straightV); eff = cursor - QI.capsuleGap; }
    const start = QI.startLead + gap + eff;
    if (start + len > P.L - QI.capsuleHeight - 0.5) break;
    // CapsuleKind.board: the edit wand sits on the actions strip; pin, drag and close have their own
    laid.push({ ...s, start, len, board: s.kind === 'process' || s.id === 'edit' ? 'actions' : s.kind === 'tool' ? 'tools' : null });
    cursor += len + QI.capsuleGap; prevTool = isTool;
  }
  // RingLayout.layoutLanguages, anchored on the active action
  // The pinned languages, the pages of the others, and the globe that opens the language settings
  const languages = [{ label: '简体中文' }, { label: 'English' }, { label: '日本語' }, { symbol: 'left', page: true }, { label: '1/22', home: true }, { symbol: 'right', page: true }, { symbol: 'globe' }]
    .map((c, i) => ({ id: 'l' + i, ...c, kind: 'language', board: 'languages' }));
  const anchorAction = laid.find((c) => c.label === action) || laid[0];
  const anchorPoint = P.point(anchorAction.start + anchorAction.len / 2);
  const align = LR.closest(anchorPoint);
  const lens = languages.map(cap);
  // The picked language (or the first) sits beside the active action
  const pickedIndex = Math.max(0, languages.findIndex((c) => c.label === language));
  const anchorCenter = QI.startLead + QI.capsuleGap + lens.slice(0, pickedIndex).reduce((a, l) => a + l + QI.capsuleGap, 0) + lens[pickedIndex] / 2;
  const startOffset = langOffset ?? LR.wrap(align - anchorCenter);
  const laidL = []; let lc = 0;
  for (let i = 0; i < languages.length; i++) {
    const start = startOffset + QI.startLead + QI.capsuleGap + lc;
    if (start + lens[i] > startOffset + LR.L - QI.capsuleHeight - 0.5) break;
    laidL.push({ ...languages[i], start, len: lens[i] }); lc += lens[i] + QI.capsuleGap;
  }

  const C = { capsuleActive: '#1A1A1A', capsuleDefault: '#FFFFFF', textActive: '#FFFFFF', textDefault: '#333333',
    boardBg: 'rgba(220,220,220,0.2)', markerActive: '#1A1A1A', instructionBg: 'rgba(220,220,220,0.95)', instructionText: '#555555' };
  const span = (g) => { if (!g.length) return null; const a = g[0], z = g[g.length - 1]; const s = a.start + 12; return [s, z.start + z.len - 12 - s]; };

  const out = [];
  out.push(`<svg class="qp-rings" width="${QI.windowWidth}" height="${H}" viewBox="0 0 ${QI.windowWidth} ${H}" aria-hidden="true">`);
  // The shadows' regions are set in the panel's own units: as a share of each shape's box (the default), a board
  // along a straight edge is so flat that its region clips the board's round ends square.
  const region = `filterUnits="userSpaceOnUse" x="-40" y="-40" width="${QI.windowWidth + 80}" height="${H + 80}"`;
  out.push(`<defs><filter id="qp-board" ${region}><feDropShadow dx="0" dy="0" stdDeviation="2.5" flood-color="rgb(80,80,80)" flood-opacity="0.2"/></filter>`
    + `<filter id="qp-glow" ${region}><feDropShadow dx="0" dy="0" stdDeviation="1" flood-color="#000" flood-opacity="0.08"/></filter>`
    + `<path id="qp-pr" d="${P.path.repeat(3)}"/><path id="qp-lr" d="${LR.path.repeat(3)}"/></defs>`);
  // The app blurs what is behind its boards. Browsers can't clip that blur to these shapes reliably (Safari draws a
  // rectangle), so the page paints a frosted fill in the boards' exact shapes instead.
  const FROST = 'rgba(238,238,236,0.9)';
  out.push(`<path d="${B.path}" fill="${FROST}"/>`);
  for (const [ring, g] of [[P, laid.filter((c) => c.board === 'actions')], [P, laid.filter((c) => c.board === 'tools')], [LR, laidL]]) { const sp = span(g); if (sp) out.push(`<path d="${ring.subpath(sp[0], sp[1])}" fill="none" stroke="${FROST}" stroke-width="${QI.capsuleBoardHeight}" stroke-linecap="round" stroke-linejoin="round"/>`); }
  out.push(`<path class="qp-board" d="${B.path}" fill="${C.boardBg}" filter="url(#qp-board)"/>`);
  const groups = [[P, laid.filter((c) => c.board === 'actions')], [P, laid.filter((c) => c.board === 'tools')], [LR, laidL]];
  for (const [ring, g] of groups) { const sp = span(g); if (sp) out.push(`<path d="${ring.subpath(sp[0], sp[1])}" fill="none" stroke="${C.boardBg}" stroke-width="${QI.capsuleBoardHeight}" stroke-linecap="round" stroke-linejoin="round" filter="url(#qp-board)"/>`); }
  for (const [ring, g] of groups) { const sp = span(g); if (sp) out.push(`<path d="${ring.subpath(sp[0], sp[1])}" fill="none" stroke="${C.capsuleDefault}" stroke-width="${QI.chainWidth}" stroke-linecap="round"/>`); }

  // The little triangles where each ring starts (RingMarker)
  const marker = (ring, s, color, cls = '') => {
    const p = ring.point(s), a = p.ang + Math.PI;
    const pts = [[4, 0], [-2, 3.5], [-2, -3.5]].map(([x, y]) => [p.x + x * Math.cos(a) - y * Math.sin(a), p.y + x * Math.sin(a) + y * Math.cos(a)]);
    out.push(`<path${cls ? ` class="${cls}"` : ''} d="M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z" fill="${color}" stroke="${color}" stroke-width="3" stroke-linejoin="round"/>`);
  };
  marker(P, 0, C.markerActive);
  marker(LR, startOffset, language ? C.markerActive : '#BBBBBB', 'lang-marker');

  // SF Symbols at 11 pt semibold in the app; Lucide icons at 13 px here
  const ICON = 14;
  const glyph = (name, x, y, color, deg = 0) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)}) scale(${f(ICON / 24)}) translate(-12 -12)" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${lucide[name]}</g>`;
  // PathText.draw: the baseline sits capHeight / 2 + 1 below the ring, so the capitals are centred on it.
  // Set with dy instead of dominant-baseline, which Safari ignores on textPath. SF Pro's cap height is 0.705 em.
  const isBottom = (ring, s) => { const p = ring.point(s); return Math.abs(Math.cos(p.ang)) >= Math.abs(Math.sin(p.ang)) && p.y > y0 + h / 2; };
  const drawCapsule = (ring, rid, c, all) => {
    const same = all.filter((o) => o.board && o.board === c.board);
    const before = same.some((o) => o.start < c.start), after = same.some((o) => o.start > c.start);
    const on = c.id === 'pin' ? pinned : !!c.label && (c.kind === 'process' ? c.label === action : c.kind === 'language' && c.label === language);
    const fill = c.kind === 'instruction' ? C.instructionBg : on ? C.capsuleActive : C.capsuleDefault;
    const tc = c.kind === 'instruction' ? C.instructionText : on ? C.textActive : C.textDefault;
    if (before || after) out.push(`<path d="${ring.fused(c.start, c.len, before, after)}" fill="${C.capsuleDefault}"/>`);
    const pick = (c.kind === 'process' || c.kind === 'language') && c.label && !c.home && !c.symbol ? ` data-pick="${c.kind}" data-label="${c.label}"`
      : ['pin', 'drag', 'close'].includes(c.id) ? ` data-tool="${c.id}"` : '';
    if (pick) out.push(`<g class="cap${pick.includes('data-tool') ? ' tool' : ''}${on ? ' on' : ''}"${pick}>`);
    out.push(`<path class="cap-fill" d="${ring.fused(c.start, c.len, false, false)}" fill="${fill}" filter="url(#qp-glow)"/>`);
    const mid = c.start + c.len / 2;
    if (c.home) {
      const dir = 1, lw = textWidth(c.label), content = 16 + lw;
      const at = mid + dir * (-content / 2 + 8 - 1.5), lc = mid + dir * (content / 2 - lw / 2);
      const p = ring.point(at), deg = p.ang * 180 / Math.PI;
      out.push(glyph('home', p.x, p.y, tc, deg));
      out.push(`<text font-size="12" font-weight="500" fill="${tc}" dy="${dy(12)}" text-anchor="middle"><textPath href="#${rid}" startOffset="${f(ring.wrap(lc) + ring.L)}" text-anchor="middle">${c.label}</textPath></text>`);
    } else if (c.symbol) {
      const p = ring.point(mid);
      out.push(glyph(c.symbol, p.x, p.y, tc));
    } else if (c.kind === 'instruction' && isBottom(ring, mid)) {
      const p = ring.point(mid);
      out.push(`<text x="${f(p.x)}" y="${f(p.y)}" font-size="10" fill="${tc}" text-anchor="middle" dy="${dy(10)}">${c.label}</text>`);
    } else {
      const size = c.kind === 'instruction' ? 10 : 12, weight = c.kind === 'instruction' ? 400 : 500;
      out.push(`<text class="cap-text" font-size="${size}" font-weight="${weight}" fill="${tc}" dy="${dy(size)}" text-anchor="middle"><textPath href="#${rid}" startOffset="${f(ring.wrap(mid) + ring.L)}" text-anchor="middle">${c.label}</textPath></text>`);
    }
    if (pick) out.push('</g>');
  };
  for (const c of laid) drawCapsule(P, 'qp-pr', c, laid);
  for (const c of laidL) drawCapsule(LR, 'qp-lr', c, laidL);
  out.push('</svg>');
  // ids: a prefix for the SVG's ids, so two panels on one page don't share their paths
  const svg = out.join('\n').replace(/(id="|#)qp-(board|glow|pr|lr)\b/g, `$1${ids}-$2`);
  return { svg, langOffset: startOffset, langLength: LR.L, height: H };
}

// CLI
const isCli = typeof process !== 'undefined' && process.argv?.[1]?.endsWith('panel.mjs');
if (isCli && !process.argv[2]) console.log(drawPanel().svg);

// Straight chains of capsules, for the Actions section and the steps.
// on: the [row, index] pairs drawn picked. Every capsule's shape and label carry the class k r<row>i<index>, so CSS
// can pick them. Returns the SVG and each capsule's centre.
export function chainSvg(rows, { width = 420, rowH = 52, on = [[0, 0]], cls = 'chain' } = {}) {
  const W = width, centres = [];
  const o = [`<svg class="${cls}" width="${W}" height="${rows.length * rowH}" viewBox="0 0 ${W} ${rows.length * rowH}" aria-hidden="true">`];
  rows.forEach((labels, ri) => {
    const items = labels.map((label) => ({ label, len: Math.max(textWidth(label) + 24, 24) }));
    const total = items.reduce((a, c) => a + c.len, 0) + QI.capsuleGap * (items.length - 1);
    const y = ri * rowH + rowH / 2, sx = (W - total) / 2;
    let s = 0;
    items.forEach((c) => { c.start = s; s += c.len + QI.capsuleGap; });
    const a = items[0].start + 12, z = items[items.length - 1].start + items[items.length - 1].len - 12;
    o.push(`<line x1="${f(sx + a)}" y1="${y}" x2="${f(sx + z)}" y2="${y}" stroke="rgba(220,220,220,0.55)" stroke-width="34" stroke-linecap="round" filter="url(#qp-board)"/>`);
    o.push(`<line x1="${f(sx + a)}" y1="${y}" x2="${f(sx + z)}" y2="${y}" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`);
    const fusedLine = (start, l, before, after) => {
      const cap = 12, neck = 4, rr = 10;
      const reach = Math.sqrt((cap + rr) ** 2 - (neck + rr) ** 2), contact = cap * reach / (cap + rr);
      const from = start + cap, to = start + Math.max(l - cap, cap);
      const hw = (dd, j) => j && dd > contact ? neck + rr - Math.sqrt(Math.max(0, rr * rr - (reach - dd) ** 2)) : Math.sqrt(Math.max(0, cap * cap - dd * dd));
      const b = before ? reach : cap, af = after ? reach : cap, smp = [];
      for (let i = 0; i <= 20; i++) { const dd = b * Math.cos(i / 20 * Math.PI / 2); smp.push([from - dd, hw(dd, before)]); }
      smp.push([to, cap]);
      for (let i = 1; i <= 20; i++) { const dd = af * Math.sin(i / 20 * Math.PI / 2); smp.push([to + dd, hw(dd, after)]); }
      const pts = smp.map(([s2, w]) => [sx + s2, y + w]).concat(smp.slice().reverse().map(([s2, w]) => [sx + s2, y - w]));
      return 'M' + pts.map(([x, yy]) => `${f(x)} ${f(yy)}`).join('L') + 'Z';
    };
    items.forEach((c, i) => {
      const isOn = on.some(([r, n]) => r === ri && n === i), k = `k r${ri}i${i}`;
      if (items.length > 1) o.push(`<path d="${fusedLine(c.start, c.len, i > 0, i < items.length - 1)}" fill="#fff"/>`);
      o.push(`<path class="${k}" d="${fusedLine(c.start, c.len, false, false)}" fill="${isOn ? '#1A1A1A' : '#fff'}" filter="url(#qp-glow)"/>`);
      o.push(`<text class="${k}" x="${f(sx + c.start + c.len / 2)}" y="${y}" font-size="12" font-weight="500" fill="${isOn ? '#fff' : '#333'}" text-anchor="middle" dy="${dy(12)}">${c.label}</text>`);
      centres.push({ row: ri, i, x: f(sx + c.start + c.len / 2), y });
    });
  });
  o.push('</svg>');
  return { svg: o.join('\n'), centres };
}
if (isCli && process.argv[2] === 'chain') {
  console.log(chainSvg([['🔤 Translate', '🚀 Summarize', '💅 Polish'], ['💡 Explain', '💬 Reply', '✉️ Email']]).svg);
}
