/* Grand Tour template - page renderer + in-browser editor.
 * Pages are drawn from window.SITE_DATA (data/site-data.js). Edits are kept in YOUR browser until you
 * export them ("Export bundle") and commit the files to GitHub. See README.md. */
(function () {
'use strict';

/* ------------------------------------------------------------------ constants */
const STAGE_W = 1200, PANEL_W = 310, MIN = 8, GRID = 10;
const LS_KEY = 'grand-tour-site:v1';
const DEF = {
  type: 'box', x: 0, y: 0, w: 200, h: 100, rot: 0,
  fill: '', op: 1, stroke: '#141418', sw: 0, r: 0, shadow: false, blend: '', stripes: 0,
  text: '', font: 'Montserrat', fs: 20, fw: 400, fi: false, tu: false, color: '#141418', align: 'left', valign: 'top',
  ls: 0, lh: 1.3, up: false, pad: 0, autoH: false, href: '', decor: false, lock: false, nav: false, name: '',
  src: '', alt: '', fit: 'cover', dot: '#7a1f5c', bt: .5,
  slides: null, auto: false, interval: 4, thumbs: true, children: null, clip: true, card: ''
};
const BASE_FONTS = ['Anton', 'Bebas Neue', 'Oswald', 'Montserrat', 'Bodoni Moda', 'Playfair Display', 'Archivo Black', 'Space Grotesk', 'DM Serif Display',
  'Poppins', 'Lora', 'Raleway', 'Rubik', 'Righteous', 'Abril Fatface', 'Fjalla One', 'Pacifico', 'Arial', 'Georgia', 'Courier New', 'Impact', 'Trebuchet MS', 'Verdana', 'Times New Roman'];
const SERIF = new Set(['Bodoni Moda', 'Playfair Display', 'DM Serif Display', 'Lora', 'Abril Fatface', 'Georgia', 'Times New Roman']);
const ff = n => '"' + n + '", ' + (n === 'Courier New' ? 'monospace' : SERIF.has(n) ? 'serif' : 'sans-serif');
const PALETTE = ['#2a9bab', '#00734d', '#7a1f5c', '#d42535', '#e85a2a', '#f2a83a', '#8cc63f', '#7fb0ae', '#3a1d4a', '#141418', '#f5e8d3', '#fff6e6'];

/* ------------------------------------------------------------------ helpers */
const $ = (s, r) => (r || document).querySelector(s);
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => 'n' + Math.random().toString(36).slice(2, 8);
function el(tag, props) {
  const e = document.createElement(tag);
  for (const k in (props || {})) {
    const v = props[k];
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (let i = 2; i < arguments.length; i++) {
    [].concat(arguments[i]).flat(Infinity).forEach(c => { if (c == null || c === false) return; e.append(c.nodeType ? c : document.createTextNode(c)); });
  }
  return e;
}
function toast(msg, ms) {
  const old = $('#toast'); if (old) old.remove();
  const t = el('div', { id: 'toast' }, msg); document.body.append(t);
  setTimeout(() => t.remove(), ms || 3800);
}
function norm(b) {
  for (const k in DEF) if (!(k in b)) b[k] = clone(DEF[k]);
  if (!b.id) b.id = uid();
  if (b.type === 'slideshow' && !b.slides) b.slides = [];
  if (b.type === 'group') { b.children = b.children || []; b.children.forEach(norm); }
  return b;
}
function reid(b) { b.id = uid(); (b.children || []).forEach(reid); return b; }
function strip(b) {
  const o = {};
  for (const k in b) {
    if (k === 'children') { if (b.children && b.children.length) o.children = b.children.map(strip); continue; }
    if (k === 'slides') { if (b.slides && b.slides.length) o.slides = b.slides; continue; }
    if (k === 'id' || k === 'type' || JSON.stringify(b[k]) !== JSON.stringify(DEF[k])) o[k] = b[k];
  }
  return o;
}

/* ------------------------------------------------------------------ data + persistence */
const D = window.SITE_DATA || { pages: {}, templates: {}, config: {} };
function loadLocal() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; } }
let local = loadLocal(); local.pages = local.pages || {}; local.fonts = local.fonts || []; local.deleted = local.deleted || [];
function saveLocal() {
  local.pages[key] = page; local.baseRev = D.rev;
  try { localStorage.setItem(LS_KEY, JSON.stringify(local)); }
  catch (e) { toast('Could not save in this browser (storage full or blocked). Use "Export bundle" now so you do not lose work.', 7000); }
  updateToggle();
}
let saveTimer = 0; const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveLocal, 250); };
const pageSource = k => local.deleted.includes(k) ? null : (local.pages[k] || D.pages[k] || null);
function pageKeys() { const s = new Set([...Object.keys(D.pages), ...Object.keys(local.pages)]); local.deleted.forEach(k => s.delete(k)); return [...s]; }
const urlFor = k => k === 'home' ? 'index.html' : k === 'art' ? 'art.html' : k === 'about' ? 'about.html' : 'piece.html?p=' + encodeURIComponent(k.slice(6));
function pageTitleOf(k) { const p = pageSource(k); return p ? (p.title || k) : k; }

/* uploaded images live in IndexedDB (not localStorage) so they do not hit the 5 MB limit */
const blobURL = {}, blobs = {};
function idb() { return new Promise((res, rej) => { const r = indexedDB.open('grand-tour-site', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbAll() { const db = await idb(); return new Promise((res, rej) => { const out = {}; const rq = db.transaction('img').objectStore('img').openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); }; rq.onerror = () => rej(rq.error); }); }
async function idbPut(k, v) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('img', 'readwrite'); tx.objectStore('img').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
const imgSrc = p => blobURL[p] || p;

/* ------------------------------------------------------------------ runtime state */
let key = 'home', page = null, idx = new Map();
let editing = false, stack = false, scale = 1;
let sel = null, enter = null, texting = null, snapOn = false;
let hist = [], hi = -1;
const ssIdx = {}, ssTimers = {}, ssCtl = {};
const viewport = $('#viewport'), stage = $('#stage'), overlay = $('#overlay');
const openSec = { Add: true, Selected: true, Layers: false, Page: false, File: false };

function indexPage() {
  idx = new Map();
  (function walk(list, parent) { list.forEach(b => { idx.set(b.id, { b, parent, list }); if (b.children) walk(b.children, b); }); })(page.boxes, null);
}
const get = id => { const m = idx.get(id); return m ? m.b : null; };
const selBox = () => sel ? get(sel) : null;
const elOf = id => stage.querySelector('[data-id="' + id + '"]');
const absRect = b => { const m = idx.get(b.id), p = m && m.parent; return { x: b.x + (p ? p.x : 0), y: b.y + (p ? p.y : 0), w: b.w, h: b.h, rot: b.rot || 0 }; };

/* ------------------------------------------------------------------ rendering */
function sanitize(node) {
  let out = '';
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) { out += n.nodeValue.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); return; }
    if (n.nodeType !== 1) return;
    const t = n.tagName;
    if (t === 'BR') { out += '<br>'; return; }
    if (t === 'DIV' || t === 'P') { if (out && !/<br>$/.test(out)) out += '<br>'; out += sanitize(n); return; }
    const inner = sanitize(n);
    if (t === 'B' || t === 'STRONG') out += '<b>' + inner + '</b>';
    else if (t === 'I' || t === 'EM') out += '<i>' + inner + '</i>';
    else if (t === 'U') out += '<u>' + inner + '</u>';
    else if (t === 'A') { const h = n.getAttribute('href') || ''; out += /^(https?:|mailto:|[\w./?=&#%-]+$)/i.test(h) ? '<a href="' + h.replace(/"/g, '&quot;') + '">' + inner + '</a>' : inner; }
    else out += inner;
  });
  return out;
}
const cleanText = n => sanitize(n).replace(/(<br>)+$/, '');

function buildBox(b) {
  const link = !editing && b.href;
  const e = document.createElement(link ? 'a' : 'div');
  e.className = 'box'; e.dataset.id = b.id; e.dataset.type = b.type;
  if (link) { e.href = b.href; if (/^https?:/i.test(b.href)) { e.target = '_blank'; e.rel = 'noopener'; } }
  const fill = el('div', { class: 'fill' });
  e.append(fill);
  if (b.type === 'image') fill.append(el('img', { class: 'pic', draggable: 'false', alt: '' }));
  else if (b.type === 'streak') e.append(el('div', { class: 'media' }));
  else if (b.type === 'slideshow') e.append(el('div', { class: 'ss' }));
  else if (b.type === 'box') e.append(el('div', { class: 'txtwrap' }, el('div', { class: 'txt' })));
  applyBox(e, b);
  if (b.type === 'group') (b.children || []).forEach(c => e.append(buildBox(c)));
  return e;
}

function applyBox(e, b) {
  const s = e.style;
  s.left = b.x + 'px'; s.top = b.y + 'px'; s.width = b.w + 'px'; s.height = b.h + 'px';
  s.transform = b.rot ? 'rotate(' + b.rot + 'deg)' : '';
  s.mixBlendMode = b.blend || '';
  s.setProperty('--w', b.w); s.setProperty('--h', b.h);
  e.classList.toggle('locked', !!b.lock);
  e.toggleAttribute('data-decor', !!b.decor); e.toggleAttribute('data-nav', !!b.nav); e.toggleAttribute('data-nt', b.type === 'box' && !b.text);
  const radius = b.r < 0 ? '50%' : b.r + 'px';
  const shadow = b.shadow ? Math.max(4, Math.round(Math.min(b.w, b.h) * .02) + 3) + 'px ' + Math.max(4, Math.round(Math.min(b.w, b.h) * .02) + 3) + 'px 0 rgba(20,20,24,.92)' : '';
  const f = e.querySelector(':scope>.fill'), fs = f.style;
  fs.backgroundColor = b.fill || 'transparent';
  fs.backgroundImage = b.stripes > 0 ? 'repeating-linear-gradient(to bottom,transparent 0,transparent ' + b.stripes * .6 + 'px,' + (page.bg || '#f5e8d3') + ' ' + b.stripes * .6 + 'px,' + (page.bg || '#f5e8d3') + ' ' + b.stripes + 'px)' : 'none';
  fs.opacity = b.op;
  fs.border = b.sw > 0 ? b.sw + 'px solid ' + b.stroke : '0';
  fs.borderRadius = radius;
  if (b.type === 'group') {
    s.borderRadius = radius; s.overflow = b.clip ? 'hidden' : 'visible'; s.boxShadow = shadow; fs.boxShadow = '';
    s.setProperty('--z', 1);
  } else fs.boxShadow = shadow;

  if (b.type === 'image') {
    const im = f.firstChild; const src = imgSrc(b.src);
    if (im.getAttribute('src') !== src) im.setAttribute('src', src);
    im.style.objectFit = b.fit; im.alt = b.alt || '';
  } else if (b.type === 'streak') {
    const d = b.h, rr = d / 2, bt = Math.max(1, b.h * b.bt);
    e.querySelector(':scope>.media').innerHTML = '<svg width="' + b.w + '" height="' + b.h + '" viewBox="0 0 ' + b.w + ' ' + b.h + '" style="display:block;overflow:visible">' +
      '<rect x="' + rr + '" y="' + (d - bt) / 2 + '" width="' + Math.max(0, b.w - rr) + '" height="' + bt + '" fill="' + (b.fill || 'none') + '" opacity="' + b.op + '"/>' +
      '<circle cx="' + rr + '" cy="' + rr + '" r="' + rr + '" fill="' + b.dot + '"/></svg>';
  } else if (b.type === 'box') {
    const wrap = e.querySelector(':scope>.txtwrap'), t = wrap.firstChild;
    wrap.style.padding = 'calc(' + b.pad + 'px * var(--fm,1))';
    wrap.style.justifyContent = b.valign === 'middle' ? 'center' : b.valign === 'bottom' ? 'flex-end' : 'flex-start';
    textStyle(t, b);
    if (texting !== b.id && t.dataset.h !== b.text) { t.innerHTML = b.text; t.dataset.h = b.text; }
  } else if (b.type === 'slideshow') {
    const sig = JSON.stringify([b.slides, b.thumbs, b.fit, b.auto, b.interval, editing]);
    if (e.__sig !== sig) { e.__sig = sig; ssRender(e, b); }
    textStyle(e.querySelector('.ss-cap'), b, true);
    const th = e.querySelector('.ss-main img'); if (th) th.style.objectFit = b.fit;
  }
}
function textStyle(t, b, cap) {
  if (!t) return;
  const s = t.style;
  s.fontFamily = ff(b.font); s.fontSize = 'calc(' + b.fs + 'px * var(--fm,1))'; s.fontWeight = b.fw; s.fontStyle = b.fi ? 'italic' : 'normal';
  s.textDecoration = b.tu ? 'underline' : 'none'; s.color = b.color; s.textAlign = b.align; s.letterSpacing = 'calc(' + b.ls + 'px * var(--fm,1))';
  s.lineHeight = b.lh; s.textTransform = b.up ? 'uppercase' : 'none';
}
const refreshBox = b => { const e = elOf(b.id); if (e) applyBox(e, b); };

/* ----- slideshow ----- */
function ssRender(e, b) {
  const root = e.querySelector(':scope>.ss'); root.innerHTML = '';
  clearInterval(ssTimers[b.id]);
  const slides = b.slides || [];
  if (!slides.length) { root.append(el('div', { class: 'ss-main' }, el('div', { class: 'ss-cap', style: 'position:static;padding:20px;color:#fff' }, 'No slides yet. Select this slideshow and add images in the panel.'))); return; }
  let i = Math.min(ssIdx[b.id] || 0, slides.length - 1);
  const img = el('img', { alt: '', draggable: 'false' }), cap = el('div', { class: 'ss-cap' }), cnt = el('div', { class: 'ss-count' });
  const prev = el('button', { class: 'ss-btn ss-prev', type: 'button', 'aria-label': 'Previous image' }, '\u2039');
  const next = el('button', { class: 'ss-btn ss-next', type: 'button', 'aria-label': 'Next image' }, '\u203A');
  const fsb = el('button', { class: 'ss-fs', type: 'button' }, '\u2922 Full');
  const main = el('div', { class: 'ss-main' }, img, cap, prev, next, cnt, fsb);
  const th = el('div', { class: 'ss-thumbs' });
  const thumbs = b.thumbs ? slides.map((s, n) => { const t = el('img', { src: imgSrc(s.src), alt: '', loading: 'lazy', draggable: 'false', onclick: () => show(n) }); th.append(t); return t; }) : [];
  root.append(main); if (b.thumbs) root.append(th);
  function show(n) {
    i = (n + slides.length) % slides.length; ssIdx[b.id] = i;
    img.style.opacity = 0;
    const s = slides[i]; img.onload = () => { img.style.opacity = 1; }; img.onerror = () => { img.style.opacity = .2; };
    img.src = imgSrc(s.src); img.alt = s.cap || '';
    cap.textContent = s.cap || ''; cnt.textContent = (i + 1) + ' / ' + slides.length;
    thumbs.forEach((t, k) => t.classList.toggle('on', k === i));
    const t = thumbs[i]; if (t) th.scrollTo({ left: t.offsetLeft - th.clientWidth / 2 + t.clientWidth / 2, behavior: 'smooth' });
  }
  prev.onclick = () => show(i - 1); next.onclick = () => show(i + 1);
  fsb.onclick = () => { const r = root; if (document.fullscreenElement) document.exitFullscreen(); else if (r.requestFullscreen) r.requestFullscreen(); };
  let x0 = null;
  main.addEventListener('pointerdown', ev => { x0 = ev.clientX; });
  main.addEventListener('pointerup', ev => { if (x0 != null && Math.abs(ev.clientX - x0) > 45) show(i + (ev.clientX < x0 ? 1 : -1)); x0 = null; });
  ssCtl[b.id] = { show, step: d => show(i + d) };
  show(i);
  if (b.auto && !editing) {
    let hover = false; root.onmouseenter = () => hover = true; root.onmouseleave = () => hover = false;
    ssTimers[b.id] = setInterval(() => { if (!hover && !document.hidden) show(i + 1); }, Math.max(1, b.interval) * 1000);
  }
}

/* ----- page render + layout ----- */
function pageHeight() {
  let h = page.h || 800;
  page.boxes.forEach(b => { if (!b.decor) h = Math.max(h, b.y + b.h + 60); });
  return Math.round(h);
}
function render() {
  Object.values(ssTimers).forEach(clearInterval);
  stage.innerHTML = ''; indexPage();
  document.title = page.title || document.title;
  document.documentElement.style.setProperty('--bgc', page.bg || '#f5e8d3'); document.body.style.background = page.bg || '#f5e8d3';
  page.boxes.forEach(b => stage.append(buildBox(b)));
  layout(); growAll(); layout();
  if (editing) drawSel();
}
function growAll() {
  if (stack) return;
  (function walk(list) {
    list.forEach(b => {
      if (b.type === 'box' && b.autoH && b.text && texting !== b.id) {
        const e = elOf(b.id), t = e && e.querySelector('.txt');
        if (t) { const need = Math.ceil(t.offsetHeight + 2 * b.pad); if (need > b.h + 1) { b.h = need; e.style.height = need + 'px'; e.style.setProperty('--h', need); } }
      }
      if (b.children) walk(b.children);
    });
  })(page.boxes);
}
function layout() {
  if (!page) return;
  const avail = document.documentElement.clientWidth - (editing ? PANEL_W : 0);
  stack = !editing && avail < 700;
  document.body.classList.toggle('stack', stack);
  const H = pageHeight();
  if (stack) {
    stage.style.height = ''; stage.style.transform = ''; viewport.style.height = 'auto'; overlay.style.display = 'none';
    const order = page.boxes.map((b, i) => ({ b, i })).sort((p, q) => (p.b.y - q.b.y) || (p.b.x - q.b.x));
    order.forEach((o, n) => {
      const e = elOf(o.b.id); if (!e) return;
      e.style.setProperty('--o', n);
      if (o.b.type === 'group') e.style.setProperty('--z', Math.min(1, (avail - 28) / o.b.w));
      else e.style.setProperty('--fm', Math.min(1, (avail - 28) / Math.max(o.b.w, 1)));
    });
  } else {
    overlay.style.display = '';
    page.boxes.forEach(b => { const e = elOf(b.id); if (e) e.style.removeProperty('--fm'); });
    scale = avail / STAGE_W;
    const left = Math.max(0, (avail - STAGE_W * scale) / 2);
    [stage, overlay].forEach(n => { n.style.height = H + 'px'; n.style.transform = 'scale(' + scale + ')'; n.style.left = left + 'px'; });
    overlay.style.setProperty('--inv', 1 / scale);
    viewport.style.height = Math.round(H * scale) + 'px';
  }
  updateSel();
}

/* ------------------------------------------------------------------ history */
function pushHist() {
  const s = JSON.stringify(page);
  if (s === hist[hi]) return;
  hist = hist.slice(0, hi + 1); hist.push(s); hi = hist.length - 1;
  if (hist.length > 100) { hist.shift(); hi--; }
}
function snap() { pushHist(); saveLocal(); }                 /* record + save */
function commit() { snap(); renderPanel(); updateSel(); }    /* also refresh panel */
function undo(d) {
  const n = hi + d; if (n < 0 || n >= hist.length) return;
  hi = n; page = JSON.parse(hist[hi]); local.pages[key] = page; saveLocal();
  if (!selBox()) { sel = null; enter = null; }
  render(); renderPanel();
}

/* ------------------------------------------------------------------ selection overlay */
let selEl = null;
function select(id) {
  if (texting && texting !== id) finishText();
  sel = id; const m = idx.get(id); if (m && !m.parent && enter && enter !== id) enter = null;
  drawSel(); renderPanel();
}
function selectNone() { finishText(); sel = null; enter = null; drawSel(); renderPanel(); }
function drawSel() {
  overlay.innerHTML = ''; selEl = null;
  const b = selBox(); if (!b || !editing) return;
  selEl = el('div', { class: 'sel' }, ...['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => el('div', { class: 'h', 'data-h': h })),
    b.type === 'group' ? null : el('div', { class: 'rot', 'data-h': 'rot' }), el('div', { class: 'chip' }));
  overlay.append(selEl); updateSel();
}
function updateSel() {
  const b = selBox(); if (!selEl) return;
  if (!b) { drawSel(); return; }
  const r = absRect(b), s = selEl.style;
  s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px'; s.transform = r.rot ? 'rotate(' + r.rot + 'deg)' : '';
  selEl.querySelector('.chip').textContent = (b.name ? b.name + '  ' : '') + Math.round(b.w) + ' \u00d7 ' + Math.round(b.h);
}

/* ------------------------------------------------------------------ pointer interaction (edit mode) */
let drag = null, resz = null, rotg = null;
const sv = (v, e) => (snapOn && !(e && e.altKey)) ? Math.round(v / GRID) * GRID : Math.round(v);
function chainOf(be) { const out = []; for (let n = be; n; n = n.parentElement && n.parentElement.closest('.box')) out.unshift(n); return out.map(n => get(n.dataset.id)).filter(Boolean); }
function pickTarget(be) {
  const ch = chainOf(be); if (!ch.length) return null;
  if (enter) { const i = ch.findIndex(b => b.id === enter); if (i >= 0) return ch[Math.min(i + 1, ch.length - 1)]; enter = null; }
  return ch[0];
}
viewport.addEventListener('pointerdown', e => {
  if (!editing || e.button !== 0) return;
  const h = e.target.closest('.h,.rot');
  if (h) { startHandle(e, h.dataset.h); return; }
  if (texting && e.target.closest('.txt[contenteditable="true"]')) return;
  const be = e.target.closest('.box');
  if (!be) { if (texting) finishText(); selectNone(); return; }
  const b = pickTarget(be); if (!b) return;
  if (texting) finishText();
  if (sel !== b.id) select(b.id);
  if (b.lock) { e.preventDefault(); return; }
  e.preventDefault();
  drag = { id: b.id, sx: e.clientX, sy: e.clientY, ox: b.x, oy: b.y, moved: false };
});
window.addEventListener('pointermove', e => {
  if (drag) {
    const b = get(drag.id); if (!b) return;
    const dx = (e.clientX - drag.sx) / scale, dy = (e.clientY - drag.sy) / scale;
    if (!drag.moved && Math.hypot(dx, dy) * scale < 3) return;
    drag.moved = true;
    b.x = sv(drag.ox + dx, e); b.y = sv(drag.oy + dy, e);
    const el_ = elOf(b.id); el_.style.left = b.x + 'px'; el_.style.top = b.y + 'px'; updateSel();
  } else if (resz) doResize(e);
  else if (rotg) doRotate(e);
});
function endPointer(e) {
  const moved = (drag && drag.moved) || resz || rotg;
  drag = null; resz = null; rotg = null;
  if (moved) commit();
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

function startHandle(e, kind) {
  const b = selBox(); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (kind === 'rot') { rotg = { id: b.id }; }
  else resz = { id: b.id, k: kind, sx: e.clientX, sy: e.clientY, base: { x: b.x, y: b.y, w: b.w, h: b.h, rot: b.rot || 0 }, kids: b.type === 'group' ? clone(b.children) : null };
}
function doResize(e) {
  const R = resz, b = get(R.id); if (!b) return;
  const th = R.base.rot * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
  const dx = (e.clientX - R.sx) / scale, dy = (e.clientY - R.sy) / scale;
  const lx = dx * c + dy * s, ly = -dx * s + dy * c;
  const dirx = /e/.test(R.k) ? 1 : /w/.test(R.k) ? -1 : 0, diry = /s/.test(R.k) ? 1 : /n/.test(R.k) ? -1 : 0;
  let w = R.base.w + dirx * lx, h = R.base.h + diry * ly;
  if (e.shiftKey && dirx && diry) { const ratio = R.base.w / R.base.h; if (Math.abs(w - R.base.w) >= Math.abs((h - R.base.h) * ratio)) h = w / ratio; else w = h * ratio; }
  w = Math.max(MIN, sv(w, e)); h = Math.max(MIN, sv(h, e));
  const cx0 = R.base.x + R.base.w / 2, cy0 = R.base.y + R.base.h / 2;
  const ax = -dirx * R.base.w / 2, ay = -diry * R.base.h / 2;
  const awx = cx0 + ax * c - ay * s, awy = cy0 + ax * s + ay * c;
  const bx = -dirx * w / 2, by = -diry * h / 2;
  const cx1 = awx - (bx * c - by * s), cy1 = awy - (bx * s + by * c);
  b.x = Math.round(cx1 - w / 2); b.y = Math.round(cy1 - h / 2); b.w = Math.round(w); b.h = Math.round(h);
  if (diry && b.type === 'box') b.autoH = false;
  if (b.type === 'group' && R.kids) {
    const kx = b.w / R.base.w, ky = b.h / R.base.h;
    b.children.forEach((k, i) => {
      const o = R.kids[i];
      k.x = Math.round(o.x * kx); k.y = Math.round(o.y * ky); k.w = Math.round(o.w * kx); k.h = Math.round(o.h * ky);
      if (k.type === 'box') { k.fs = Math.max(6, Math.round(o.fs * Math.min(kx, ky) * 10) / 10); k.pad = Math.round(o.pad * Math.min(kx, ky)); }
      refreshBox(k);
    });
  }
  refreshBox(b); updateSel();
}
function doRotate(e) {
  const b = get(rotg.id); if (!b || !selEl) return;
  const r = selEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let a = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI + 90;
  if (e.shiftKey) a = Math.round(a / 15) * 15;
  a = Math.round(((a + 180) % 360 + 360) % 360 - 180);
  b.rot = a; refreshBox(b); updateSel();
}

viewport.addEventListener('dblclick', e => {
  if (!editing) return;
  const be = e.target.closest('.box'); if (!be) return;
  const ch = chainOf(be), top = ch[0]; if (!top) return;
  if (top.type === 'group' && enter !== top.id) { enter = top.id; select((ch[1] || top).id); return; }
  const b = pickTarget(be); if (!b) return;
  if (sel !== b.id) select(b.id);
  if (b.type === 'box') startText(b, e);
  else if (b.type === 'image') replaceImage(b);
  else if (b.type === 'slideshow') { openSec.Selected = true; renderPanel(); const s = $('#ed .slides'); if (s) s.scrollIntoView({ block: 'center' }); }
});

/* ----- inline text editing ----- */
function startText(b, ev) {
  if (b.lock) return;
  finishText();
  const e = elOf(b.id), t = e && e.querySelector('.txt'); if (!t) return;
  texting = b.id; document.body.classList.add('texting');
  t.contentEditable = 'true'; t.focus();
  const sel_ = getSelection(); let placed = false;
  if (ev) {
    try {
      let r = null;
      if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(ev.clientX, ev.clientY);
      else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(ev.clientX, ev.clientY); if (p) { r = document.createRange(); r.setStart(p.offsetNode, p.offset); } }
      if (r && t.contains(r.startContainer)) { r.collapse(true); sel_.removeAllRanges(); sel_.addRange(r); placed = true; }
    } catch (_) { }
  }
  if (!placed) { const r = document.createRange(); r.selectNodeContents(t); r.collapse(false); sel_.removeAllRanges(); sel_.addRange(r); }
  t.addEventListener('input', onTextInput);
  t.addEventListener('paste', onPaste);
  t.addEventListener('blur', finishText, { once: true });
  renderPanel();
}
function onPaste(ev) { ev.preventDefault(); const txt = (ev.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, txt); }
function onTextInput() {
  const b = get(texting); if (!b) return;
  const e = elOf(b.id), t = e.querySelector('.txt');
  if (b.autoH) { const need = Math.ceil(t.offsetHeight + 2 * b.pad); if (need > b.h) { b.h = need; e.style.height = need + 'px'; updateSel(); } }
  saveSoonText();
}
let tt = 0; function saveSoonText() { clearTimeout(tt); tt = setTimeout(() => { const b = get(texting); if (!b) return; const t = elOf(b.id).querySelector('.txt'); b.text = cleanText(t); saveSoon(); }, 300); }
function finishText() {
  if (!texting) return;
  const id = texting; texting = null; clearTimeout(tt);
  document.body.classList.remove('texting');
  const b = get(id), e = elOf(id), t = e && e.querySelector('.txt');
  if (b && t) {
    t.removeEventListener('input', onTextInput); t.removeEventListener('paste', onPaste);
    b.text = cleanText(t); t.contentEditable = 'false'; t.innerHTML = b.text; t.dataset.h = b.text; e.toggleAttribute('data-nt', !b.text);
    snap();
  }
  renderPanel(); updateSel();
}

/* ----- keyboard ----- */
document.addEventListener('keydown', e => {
  const tag = e.target.tagName, inField = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || e.target.isContentEditable;
  if (!editing) {
    if (inField) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const ss = page.boxes.find(b => b.type === 'slideshow'); if (ss && ssCtl[ss.id]) ssCtl[ss.id].step(e.key === 'ArrowRight' ? 1 : -1);
    }
    return;
  }
  if (e.key === 'Escape') {
    if (texting) { finishText(); return; }
    const m = sel && idx.get(sel); if (m && m.parent) select(m.parent.id); else selectNone(); return;
  }
  if (inField) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); undo(e.shiftKey ? 1 : -1); return; }
  if (mod && k === 'y') { e.preventDefault(); undo(1); return; }
  const b = selBox(); if (!b) return;
  if (mod && k === 'd') { e.preventDefault(); duplicate(b); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeBox(b); return; }
  const st = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
  if (mv && !b.lock) { e.preventDefault(); b.x += mv[0]; b.y += mv[1]; refreshBox(b); updateSel(); clearTimeout(nudgeT); nudgeT = setTimeout(commit, 350); }
});
let nudgeT = 0;
window.addEventListener('resize', () => { layout(); });

/* ------------------------------------------------------------------ structure operations */
function addTop(props) {
  const b = norm(Object.assign({}, clone(DEF), { id: uid() }, props));
  const vis = Math.round((window.scrollY || 0) / scale);
  if (props.x == null) b.x = Math.round((STAGE_W - b.w) / 2);
  if (props.y == null) b.y = vis + 140;
  page.boxes.push(b); indexPage(); render(); select(b.id); snap(); return b;
}
function duplicate(b) {
  const m = idx.get(b.id), c = reid(clone(b)); c.x += 24; c.y += 24; c.name = b.name ? b.name + ' copy' : '';
  m.list.splice(m.list.indexOf(b) + 1, 0, c); indexPage(); render(); select(c.id); snap();
}
function removeBox(b) {
  const m = idx.get(b.id);
  if (b.card && (local.pages['piece:' + b.card] || D.pages['piece:' + b.card])) {
    if (confirm('Also delete this series\u2019 detail page and its slideshow?')) { delete local.pages['piece:' + b.card]; if (D.pages['piece:' + b.card] && !local.deleted.includes('piece:' + b.card)) local.deleted.push('piece:' + b.card); }
  }
  m.list.splice(m.list.indexOf(b), 1); sel = m.parent ? m.parent.id : null; indexPage(); render(); drawSel(); snap(); renderPanel();
}
function moveZ(b, how) {
  const m = idx.get(b.id), l = m.list, i = l.indexOf(b); l.splice(i, 1);
  const n = how === 'front' ? l.length : how === 'back' ? 0 : how === 'up' ? Math.min(l.length, i + 1) : Math.max(0, i - 1);
  l.splice(n, 0, b); indexPage(); render(); snap(); renderPanel();
}
function addPiece() {
  if (!D.templates || !D.templates.piece || !D.templates.card) { toast('Template data missing from data/site-data.js'); return; }
  const id = 'p' + Date.now().toString(36);
  const pg = norm_page(clone(D.templates.piece)); pg.title = 'New series \u2014 Art'; local.pages['piece:' + id] = pg;
  const cards = page.boxes.filter(b => b.type === 'group' && b.card), n = cards.length;
  const c = reid(norm(clone(D.templates.card))); c.card = id; c.href = 'piece.html?p=' + id; c.x = 60 + (n % 3) * 370; c.y = 540 + Math.floor(n / 3) * 470;
  c.fill = ['#f2a83a', '#8cc63f', '#2a9bab', '#fff6e6', '#e85a2a', '#cfe6e4'][n % 6];
  c.children.forEach(k => { if (k.type === 'box' && k.name === 'Card title') k.color = c.fill === '#2a9bab' || c.fill === '#e85a2a' ? '#f5e8d3' : '#141418'; });
  const tk = page.boxes.find(b => b.name === 'Ticker strip'); if (tk && tk.y < c.y + 480) tk.y = c.y + 500;
  if (page.h < c.y + 700) page.h = c.y + 700;
  page.boxes.push(c); indexPage(); render(); select(c.id); snap();
  toast('New series added. Double-click the card to edit it, then open it to edit its page.');
}
function norm_page(p) { p.boxes.forEach(norm); return p; }

/* ------------------------------------------------------------------ uploads */
function pickFiles(multi) {
  return new Promise(res => {
    const i = el('input', { type: 'file', accept: 'image/*', multiple: !!multi, style: 'display:none' });
    document.body.append(i); i.onchange = () => { res([...i.files]); i.remove(); }; i.oncancel = () => { res([]); i.remove(); }; i.click();
  });
}
function downscale(file) {
  if (/svg|gif/.test(file.type)) return Promise.resolve(file);
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1800 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); c.toBlob(bl => res(bl || file), 'image/webp', .86);
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Could not read ' + file.name)); };
    im.src = u;
  });
}
async function storeUpload(file) {
  const blob = await downscale(file);
  const base = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';
  const ext = { 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/gif': 'gif' }[blob.type] || 'jpg';
  const path = 'images/uploads/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4) + '-' + base + '.' + ext;
  blobs[path] = blob; blobURL[path] = URL.createObjectURL(blob);
  try { await idbPut(path, blob); } catch (e) { toast('Image kept in memory only (this browser blocks IndexedDB). Export before closing the tab.', 6000); }
  return path;
}
async function replaceImage(b) {
  const f = (await pickFiles(false))[0]; if (!f) return;
  try { b.src = await storeUpload(f); refreshBox(b); commit(); } catch (e) { toast(e.message); }
}

/* ------------------------------------------------------------------ export bundle (zip, no libraries) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), d = f.data, crc = crc32(d);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, d);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + d.length;
  }
  const cd = central.reduce((a, p) => a + p.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cd, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
function download(blob, name) { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
async function exportBundle() {
  finishText(); saveLocal();
  const pages = {};
  pageKeys().forEach(k => { const src = pageSource(k); const p = clone(src); (p.boxes || []).forEach(norm); pages[k] = Object.assign({}, p, { boxes: p.boxes.map(strip) }); });
  const tpl = clone(D.templates || {}); // templates stay in their compact stored form
  const data = { rev: String(Date.now()), config: D.config || {}, pages, templates: tpl };
  const js = '/* Exported from the in-browser editor on ' + new Date().toISOString() + ' */\nwindow.SITE_DATA = ' + JSON.stringify(data, null, 1) + ';\n';
  const files = [{ name: 'data/site-data.js', data: new TextEncoder().encode(js) }];
  const used = new Set((JSON.stringify(pages).match(/images\/uploads\/[^"\\]+/g) || [])); let missing = 0;
  for (const p of used) { if (blobs[p]) files.push({ name: p, data: new Uint8Array(await blobs[p].arrayBuffer()) }); else missing++; }
  files.push({ name: 'README-EXPORT.txt', data: new TextEncoder().encode('Unzip this into the ROOT of your GitHub repository (same folder as index.html), let it overwrite data/site-data.js, then commit and push.\nuploaded images go in images/uploads/.\n') });
  download(makeZip(files), 'site-export-' + new Date().toISOString().slice(0, 10) + '.zip');
  toast('Downloaded. Unzip it into your repo root, commit, push.' + (missing ? ' (' + missing + ' uploaded image(s) were made in another browser and are not included.)' : ''), 7000);
}

/* ------------------------------------------------------------------ fonts */
function loadFont(name) {
  if (BASE_FONTS.includes(name) && !local.fonts.includes(name)) return;
  const id = 'gf-' + name.replace(/\W/g, ''); if (document.getElementById(id)) return;
  const fam = encodeURIComponent(name).replace(/%20/g, '+');
  const l = el('link', { id, rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=' + fam + ':wght@400;700&display=swap' });
  l.onerror = () => { l.href = 'https://fonts.googleapis.com/css2?family=' + fam + '&display=swap'; l.onerror = null; };
  document.head.append(l);
}
const allFonts = () => [...BASE_FONTS, ...local.fonts.filter(f => !BASE_FONTS.includes(f))];

/* ------------------------------------------------------------------ side panel */
let panel = null, toggleBtn = null;
function updateToggle() { if (toggleBtn) toggleBtn.innerHTML = '\u270E Edit' + (Object.keys(local.pages).length || local.deleted.length ? '<span class="dot" title="This browser has unpublished edits"></span>' : ''); }

function section(title, ...content) {
  const d = el('details', { ontoggle: () => { openSec[title] = d.open; } }, el('summary', {}, title), el('div', { class: 'sec' }, ...content));
  d.open = !!openSec[title]; return d;
}
const row = (label, input) => el('label', { class: 'row' }, el('span', { class: 'lab' }, label), input);
function numIn(b, k, o) {
  o = o || {}; const i = el('input', { type: 'number', step: o.step || 1, min: o.min, max: o.max, value: b[k] });
  i.addEventListener('input', () => { let v = parseFloat(i.value); if (isNaN(v)) return; if (o.min != null) v = Math.max(o.min, v); b[k] = v; touch(b, k); });
  i.addEventListener('change', snap); return i;
}
function rangeIn(b, k, min, max, step) {
  const i = el('input', { type: 'range', min, max, step: step || 1, value: b[k] });
  i.addEventListener('input', () => { b[k] = parseFloat(i.value); touch(b, k); }); i.addEventListener('change', snap); return i;
}
function colorIn(b, k, none) {
  const i = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(b[k]) ? b[k] : '#ffffff' });
  i.addEventListener('input', () => { b[k] = i.value; touch(b, k); }); i.addEventListener('change', snap);
  if (!none) return i;
  const x = el('button', { class: 'small' + (b[k] ? '' : ' on'), type: 'button', title: 'No color', onclick: () => { b[k] = ''; touch(b, k); commit(); } }, 'none');
  return el('div', { class: 'inl' }, i, x);
}
function textIn(b, k, ph) { const i = el('input', { type: 'text', value: b[k] || '', placeholder: ph || '' }); i.addEventListener('input', () => { b[k] = i.value; touch(b, k); }); i.addEventListener('change', snap); return i; }
function selIn(b, k, opts, conv) {
  const s = el('select', {}, opts.map(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; const op = el('option', { value: v }, l); return op; }));
  s.value = String(b[k]); s.addEventListener('change', () => { b[k] = conv ? conv(s.value) : s.value; touch(b, k); commit(); }); return s;
}
function chk(b, k, label, after) { const i = el('input', { type: 'checkbox', checked: !!b[k] }); i.addEventListener('change', () => { b[k] = i.checked; touch(b, k); commit(); if (after) after(); }); return el('label', { class: 'chk' }, i, label); }
function btn(label, fn, cls, title) { return el('button', { type: 'button', class: cls || '', title: title || '', onclick: fn }, label); }
function toggleBtn_(label, b, k, title) { const x = el('button', { type: 'button', class: b[k] ? 'on' : '', title: title || '', onclick: () => { b[k] = !b[k]; touch(b, k); commit(); } }, label); return x; }
function touch(b, k) {
  refreshBox(b);
  if (['x', 'y', 'w', 'h', 'rot'].includes(k) || b.type === 'group') { updateSel(); if (b.type === 'group') (b.children || []).forEach(refreshBox); }
  if (k === 'h' || k === 'y') layout();
  saveSoon();
}

function renderPanel() {
  if (!panel) return;
  const sc = $('.scroll', panel), keep = sc.scrollTop; sc.innerHTML = '';
  sc.append(secAdd(), secSelected(), secLayers(), secPage(), secFile());
  sc.scrollTop = keep;
}

function secAdd() {
  const a = (label, props, cls) => btn(label, () => addTop(props), cls);
  const kids = [
    el('div', { class: 'grid3' },
      a('T  Text', { type: 'box', w: 380, h: 60, text: 'New text', font: 'Montserrat', fs: 32, fw: 700, autoH: true }),
      a('\u25A1  Box', { type: 'box', w: 320, h: 200, fill: '#2a9bab', r: 24, stroke: '#141418', sw: 3, shadow: true, text: 'Box', color: '#f5e8d3', font: 'Anton', fs: 36, align: 'center', valign: 'middle' }),
      a('\u25CF  Circle', { type: 'box', w: 220, h: 220, fill: '#e85a2a', r: -1, op: .9, blend: 'multiply', name: 'Circle' })),
    el('div', { class: 'grid3' },
      a('\u2501  Streak', { type: 'streak', w: 640, h: 44, fill: '#f2a83a', dot: '#7a1f5c', bt: .55, blend: 'multiply', name: 'Streak' }),
      a('\u25A3  Image', { type: 'image', w: 380, h: 260, src: 'images/placeholder.svg', r: 16, name: 'Image', alt: '' }),
      a('\u279C  Button', { type: 'box', w: 240, h: 60, fill: '#d42535', color: '#f5e8d3', font: 'Anton', fs: 24, ls: 2, up: true, align: 'center', valign: 'middle', text: 'Click me', href: 'index.html', name: 'Button' })),
    el('div', { class: 'grid2' },
      a('\u25B6  Slideshow', { type: 'slideshow', w: 900, h: 600, fill: '#141418', r: 20, sw: 3, stroke: '#141418', shadow: true, slides: [{ src: 'images/placeholder.svg', cap: 'Caption' }, { src: 'images/placeholder.svg', cap: 'Caption 2' }], color: '#f5e8d3', fs: 16, fw: 600, name: 'Slideshow' }),
      key === 'art' ? btn('+ Art piece', addPiece, 'red', 'Adds a card here and a new detail page with its own slideshow') : el('span', { class: 'hint' }, 'Art piece: only on the Art page'))
  ];
  return section('Add', ...kids);
}

function secSelected() {
  const b = selBox();
  if (!b) return section('Selected', el('p', { class: 'hint' }, 'Click anything on the page to select it.'), el('p', { class: 'hint' }, 'Drag to move \u00b7 handles resize \u00b7 yellow dot rotates \u00b7 double-click text to type \u00b7 double-click a card to work inside it \u00b7 Esc steps back \u00b7 Arrow keys nudge (Shift = 10px) \u00b7 Ctrl+Z undo.'));
  const out = [];
  const inGroup = !!idx.get(b.id).parent;
  out.push(el('div', { class: 'inl' }, el('span', { class: 'tag' }, b.type === 'box' ? (b.fill ? 'box' : 'text') : b.type), el('span', { class: 'hint' }, inGroup ? 'inside a card (position is relative to the card)' : '')));
  out.push(row('Name', textIn(b, 'name', 'optional label')));
  out.push(el('h4', {}, 'Position & size'));
  out.push(el('div', { class: 'grid2' }, row('X', numIn(b, 'x')), row('Y', numIn(b, 'y')), row('Width', numIn(b, 'w', { min: MIN })), row('Height', numIn(b, 'h', { min: MIN }))));
  if (b.type !== 'group') out.push(row('Rotate \u00b0', numIn(b, 'rot', { min: -180, max: 180 })));

  if (b.type === 'box' || b.type === 'slideshow') {
    out.push(el('h4', {}, b.type === 'slideshow' ? 'Caption text' : 'Text'));
    if (b.type === 'box' && texting === b.id) {
      const f = (label, cmd, arg) => el('button', { type: 'button', onmousedown: ev => { ev.preventDefault(); if (cmd === 'createLink') { const u = prompt('Link address (https://\u2026 or page.html):'); if (u) document.execCommand(cmd, false, u); } else document.execCommand(cmd, false, arg); } }, label);
      out.push(el('div', { class: 'grid4' }, f('B', 'bold'), f('I', 'italic'), f('U', 'underline'), f('\uD83D\uDD17', 'createLink')));
      out.push(el('p', { class: 'hint' }, 'Applies to the selected words. Press Esc when finished.'));
    }
    const fontSel = selIn(b, 'font', allFonts());
    [...fontSel.options].forEach(o => o.style.fontFamily = ff(o.value));
    out.push(row('Font', fontSel));
    const addF = el('input', { type: 'text', placeholder: 'Any Google Font name, e.g. Caveat' });
    out.push(el('div', { class: 'inl' }, addF, btn('Add', () => { const n = addF.value.trim(); if (!n) return; if (!local.fonts.includes(n) && !BASE_FONTS.includes(n)) local.fonts.push(n); loadFont(n); b.font = n; saveLocal(); touch(b, 'font'); commit(); }, 'small')));
    out.push(el('div', { class: 'grid2' }, row('Size', numIn(b, 'fs', { min: 4, step: 1 })), row('Weight', selIn(b, 'fw', [[400, 'Regular'], [600, 'Semi'], [700, 'Bold'], [800, 'Extra'], [900, 'Black']], Number))));
    out.push(el('div', { class: 'grid4' }, toggleBtn_('Italic', b, 'fi'), toggleBtn_('Under', b, 'tu'), toggleBtn_('CAPS', b, 'up'),
      btn('Reset', () => { Object.assign(b, { fi: false, tu: false, up: false, ls: 0, lh: 1.3 }); touch(b, 'fi'); commit(); }, 'small')));
    const al = (v, lab) => btn(lab, () => { b.align = v; touch(b, 'align'); commit(); }, b.align === v ? 'on' : '');
    out.push(el('div', { class: 'grid3' }, al('left', '\u2B05 Left'), al('center', '\u2194 Center'), al('right', 'Right \u27A1')));
    const va = (v, lab) => btn(lab, () => { b.valign = v; touch(b, 'valign'); commit(); }, b.valign === v ? 'on' : '');
    if (b.type === 'box') out.push(el('div', { class: 'grid3' }, va('top', 'Top'), va('middle', 'Middle'), va('bottom', 'Bottom')));
    out.push(row('Color', colorIn(b, 'color')));
    out.push(el('div', { class: 'grid2' }, row('Spacing', numIn(b, 'ls', { step: .5 })), row('Line ht', numIn(b, 'lh', { step: .05, min: .6 }))));
    if (b.type === 'box') {
      out.push(row('Padding', numIn(b, 'pad', { min: 0 })));
      out.push(chk(b, 'autoH', 'Grow to fit text'));
      out.push(btn('Fit height to text now', () => { const t = elOf(b.id).querySelector('.txt'); b.h = Math.max(MIN, Math.ceil(t.offsetHeight + 2 * b.pad)); touch(b, 'h'); commit(); }, 'small'));
    }
  }

  if (b.type !== 'streak') {
    out.push(el('h4', {}, 'Box look'));
    out.push(row('Fill', colorIn(b, 'fill', true)));
    out.push(el('div', { class: 'chips' }, PALETTE.map(c => el('button', { type: 'button', class: 'small', style: 'background:' + c + ';width:22px;height:22px;padding:0', title: c, onclick: () => { b.fill = c; touch(b, 'fill'); commit(); } }))));
    out.push(row('Opacity', rangeIn(b, 'op', 0, 1, .01)));
    out.push(row('Outline', colorIn(b, 'stroke')));
    out.push(row('Outline px', numIn(b, 'sw', { min: 0 })));
    out.push(row('Corners', rangeIn(b, 'r', 0, Math.max(60, Math.round(Math.min(b.w, b.h) / 2)), 1)));
    out.push(el('div', { class: 'grid4' }, btn('Square', () => { b.r = 0; touch(b, 'r'); commit(); }, 'small'), btn('Round', () => { b.r = 22; touch(b, 'r'); commit(); }, 'small'), btn('Pill', () => { b.r = 9999; touch(b, 'r'); commit(); }, 'small'), btn('Oval', () => { b.r = -1; touch(b, 'r'); commit(); }, 'small')));
    out.push(el('div', { class: 'grid2' }, chk(b, 'shadow', 'Hard shadow'), b.type === 'group' ? chk(b, 'clip', 'Clip content') : el('span')));
    out.push(row('Stripes px', numIn(b, 'stripes', { min: 0 })));
    out.push(el('label', { class: 'chk' }, (() => { const i = el('input', { type: 'checkbox', checked: b.blend === 'multiply' }); i.addEventListener('change', () => { b.blend = i.checked ? 'multiply' : ''; touch(b, 'blend'); commit(); }); return i; })(), 'Multiply blend (overlaps darken like ink)'));
  } else {
    out.push(el('h4', {}, 'Streak'));
    out.push(row('Bar color', colorIn(b, 'fill'))); out.push(row('Dot color', colorIn(b, 'dot'))); out.push(row('Bar thickness', rangeIn(b, 'bt', .05, 1, .01))); out.push(row('Opacity', rangeIn(b, 'op', 0, 1, .01)));
    out.push(el('label', { class: 'chk' }, (() => { const i = el('input', { type: 'checkbox', checked: b.blend === 'multiply' }); i.addEventListener('change', () => { b.blend = i.checked ? 'multiply' : ''; touch(b, 'blend'); commit(); }); return i; })(), 'Multiply blend'));
  }

  if (b.type === 'image') {
    out.push(el('h4', {}, 'Image'));
    out.push(row('File / URL', textIn(b, 'src', 'images/photo.jpg')));
    out.push(btn('Upload a picture\u2026', () => replaceImage(b), 'teal'));
    out.push(row('Fit', selIn(b, 'fit', [['cover', 'Fill (crop)'], ['contain', 'Fit inside']])));
    out.push(row('Alt text', textIn(b, 'alt', 'describe the image')));
  }
  if (b.type === 'slideshow') out.push(...slidesUI(b));

  if (b.type !== 'streak' || true) {
    out.push(el('h4', {}, 'Link'));
    const sel_ = el('select', {}, el('option', { value: '' }, '(no link)'), pageKeys().map(k => el('option', { value: urlFor(k) }, pageTitleOf(k))), el('option', { value: '__custom' }, 'Other\u2026'));
    const known = ['', ...pageKeys().map(urlFor)];
    sel_.value = known.includes(b.href) ? b.href : '__custom';
    const txt = textIn(b, 'href', 'https://\u2026 or art.html or mailto:you@mail.com');
    sel_.addEventListener('change', () => { if (sel_.value !== '__custom') { b.href = sel_.value; txt.value = b.href; touch(b, 'href'); commit(); } else txt.focus(); });
    out.push(sel_, txt);
    out.push(chk(b, 'nav', 'Is a navigation button (stays in a row on phones)'));
  }
  out.push(el('h4', {}, 'Arrange'));
  out.push(el('div', { class: 'grid4' }, btn('\u2912 Front', () => moveZ(b, 'front'), 'small'), btn('\u2191', () => moveZ(b, 'up'), 'small', 'Forward'), btn('\u2193', () => moveZ(b, 'down'), 'small', 'Backward'), btn('\u2913 Back', () => moveZ(b, 'back'), 'small')));
  out.push(el('div', { class: 'grid2' }, btn('Duplicate', () => duplicate(b)), btn('Delete', () => removeBox(b), 'red')));
  out.push(el('div', { class: 'grid2' }, chk(b, 'lock', 'Lock (click-through)', () => { drawSel(); }), chk(b, 'decor', 'Decorative (hide on phones)')));
  return section('Selected', ...out);
}

function slidesUI(b) {
  const out = [el('h4', {}, 'Slides (' + (b.slides || []).length + ')')];
  out.push(el('div', { class: 'grid2' }, row('Thumbs', el('div', {}, chk(b, 'thumbs', 'show'))), row('Fit', selIn(b, 'fit', [['cover', 'Fill'], ['contain', 'Fit']]))));
  out.push(el('div', { class: 'grid2' }, chk(b, 'auto', 'Autoplay'), row('Secs', numIn(b, 'interval', { min: 1 }))));
  out.push(btn('+ Add pictures\u2026 (pick many at once)', async () => {
    const files = await pickFiles(true); if (!files.length) return;
    toast('Adding ' + files.length + ' picture(s)\u2026');
    for (const f of files) { try { b.slides.push({ src: await storeUpload(f), cap: '' }); } catch (e) { toast(e.message); } }
    ssIdx[b.id] = b.slides.length - 1; refreshBox(b); commit();
  }, 'teal'));
  const list = el('div', { class: 'slides' });
  (b.slides || []).forEach((s, i) => {
    const mv = (d) => { const j = i + d; if (j < 0 || j >= b.slides.length) return; [b.slides[i], b.slides[j]] = [b.slides[j], b.slides[i]]; refreshBox(b); commit(); };
    const src = el('input', { type: 'text', value: s.src, placeholder: 'images/photo.jpg' });
    src.addEventListener('input', () => { s.src = src.value; refreshBox(b); saveSoon(); }); src.addEventListener('change', commit);
    const cap = el('input', { type: 'text', value: s.cap || '', placeholder: 'Caption' });
    cap.addEventListener('input', () => { s.cap = cap.value; const c = ssCtl[b.id]; refreshBox(b); saveSoon(); }); cap.addEventListener('change', snap);
    list.append(el('div', { class: 'slide-row' },
      el('img', { src: imgSrc(s.src), alt: '', title: 'Preview', onclick: () => { ssIdx[b.id] = i; const e = elOf(b.id); if (ssCtl[b.id]) ssCtl[b.id].show(i); } }),
      el('div', {}, src, cap, btn('Replace image\u2026', async () => { const f = (await pickFiles(false))[0]; if (!f) return; s.src = await storeUpload(f); refreshBox(b); commit(); }, 'small')),
      el('div', { class: 'sb' }, btn('\u2191', () => mv(-1)), btn('\u2193', () => mv(1)), btn('\u2715', () => { b.slides.splice(i, 1); refreshBox(b); commit(); }))));
  });
  out.push(list);
  return out;
}

function secLayers() {
  const box = el('div', { class: 'layers' });
  (function walk(list, depth) {
    list.slice().reverse().forEach(b => {
      const nm = b.name || (b.type === 'box' ? (b.text ? b.text.replace(/<[^>]+>/g, ' ').trim().slice(0, 28) : 'Box') : b.type);
      box.append(el('div', { class: 'layer' + (b.id === sel ? ' on' : ''), style: 'padding-left:' + (6 + depth * 14) + 'px', onclick: () => { const m = idx.get(b.id); enter = m.parent ? m.parent.id : null; select(b.id); } },
        el('span', {}, b.type === 'group' ? '\u25A6' : b.type === 'image' ? '\u25A3' : b.type === 'streak' ? '\u2501' : b.type === 'slideshow' ? '\u25B6' : (b.text && !b.fill) ? 'T' : '\u25A1'),
        el('span', { class: 'nm' }, (b.lock ? '\uD83D\uDD12 ' : '') + nm)));
      if (b.children) walk(b.children, depth + 1);
    });
  })(page.boxes, 0);
  return section('Layers', el('p', { class: 'hint' }, 'Top of the list = front. Locked decoration is click-through on the page; pick it here.'), box);
}

function secPage() {
  const pg = page;
  const bg = el('input', { type: 'color', value: pg.bg || '#f5e8d3' }); bg.addEventListener('input', () => { pg.bg = bg.value; render(); saveSoon(); }); bg.addEventListener('change', snap);
  const hh = el('input', { type: 'number', value: pg.h }); hh.addEventListener('input', () => { pg.h = Math.max(300, parseInt(hh.value) || 300); layout(); saveSoon(); }); hh.addEventListener('change', snap);
  const tt_ = el('input', { type: 'text', value: pg.title || '' }); tt_.addEventListener('input', () => { pg.title = tt_.value; document.title = pg.title; saveSoon(); }); tt_.addEventListener('change', snap);
  const sn = el('input', { type: 'checkbox', checked: snapOn }); sn.addEventListener('change', () => { snapOn = sn.checked; });
  const hasLocal = !!local.pages[key];
  return section('Page',
    row('Tab title', tt_), row('Background', bg), row('Page height', hh),
    btn('Fit height to content', () => { let h = 0; pg.boxes.forEach(b => { if (!b.decor) h = Math.max(h, b.y + b.h); }); pg.h = Math.round(h + 140); layout(); commit(); }, 'small'),
    el('label', { class: 'chk' }, sn, 'Snap to ' + GRID + 'px grid (hold Alt to bypass)'),
    el('h4', {}, 'Go to page'),
    el('div', { class: 'chips' }, pageKeys().filter(k => !k.startsWith('piece:')).map(k => btn(pageTitleOf(k).split('\u2014')[0].trim(), () => { location.href = urlFor(k); }, k === key ? 'on' : ''))),
    (() => { const ks = pageKeys().filter(k => k.startsWith('piece:')); const s = el('select', {}, el('option', { value: '' }, 'Open an art series\u2026'), ks.map(k => el('option', { value: k }, pageTitleOf(k)))); s.addEventListener('change', () => { if (s.value) location.href = urlFor(s.value); }); return s; })(),
    el('h4', {}, 'This page'),
    hasLocal ? el('p', { class: 'hint' }, 'This page has edits saved in this browser.') : el('p', { class: 'hint' }, 'No local edits on this page yet.'),
    btn('Reset this page to published version', () => { if (!confirm('Throw away the local edits on this page and go back to the version in data/site-data.js?')) return; delete local.pages[key]; if (key.startsWith('piece:') && !D.pages[key]) { location.href = 'art.html'; try { localStorage.setItem(LS_KEY, JSON.stringify(local)); } catch (_) { } return; } try { localStorage.setItem(LS_KEY, JSON.stringify(local)); } catch (_) { } openPage(key); sel = null; hist = []; hi = -1; pushHist(); render(); renderPanel(); updateToggle(); }, 'small'));
}

function secFile() {
  return section('File',
    el('p', { class: 'hint' }, 'Your edits are stored only in this browser. To put them on the live GitHub site: export, unzip into the repo, commit.'),
    btn('\u2B07 Export bundle (.zip)', exportBundle, 'red'),
    btn('Discard ALL local edits in this browser', async () => {
      if (!confirm('Delete every local edit and uploaded image from this browser? The published site files are not affected.')) return;
      localStorage.removeItem(LS_KEY); try { indexedDB.deleteDatabase('grand-tour-site'); } catch (_) { }
      sessionStorage.removeItem('gt-edit'); location.reload();
    }, 'small'),
    el('p', { class: 'hint' }, 'Undo / redo: Ctrl+Z / Ctrl+Shift+Z.'));
}

/* ------------------------------------------------------------------ edit mode on/off */
function buildPanel() {
  panel = el('aside', { id: 'ed', 'aria-label': 'Page editor' },
    el('header', {}, el('b', {}, 'Editor'), btn('\u21B6', () => undo(-1), 'small', 'Undo'), btn('\u21B7', () => undo(1), 'small', 'Redo'), btn('Done', () => setEditing(false), 'red small')),
    el('div', { class: 'scroll' }));
  document.body.append(panel);
}
function setEditing(on) {
  finishText(); editing = on;
  try { on ? sessionStorage.setItem('gt-edit', '1') : sessionStorage.removeItem('gt-edit'); } catch (_) { }
  document.body.classList.toggle('editing', on);
  if (on) { local.fonts.forEach(loadFont); if (!panel) buildPanel(); panel.style.display = ''; }
  else if (panel) panel.style.display = 'none';
  sel = null; enter = null; render(); if (on) renderPanel();
  if (on && document.documentElement.clientWidth < 1000) toast('The editor works best on a screen at least 1100px wide.', 5000);
}
function openPage(k) { page = clone(pageSource(k)); page.boxes.forEach(norm); }

/* ------------------------------------------------------------------ boot */
async function boot() {
  const body = document.body.dataset.page;
  key = body === 'piece' ? 'piece:' + (new URLSearchParams(location.search).get('p') || '') : body;
  try { const all = await idbAll(); for (const k in all) { blobs[k] = all[k]; blobURL[k] = URL.createObjectURL(all[k]); } } catch (_) { }
  local.fonts.forEach(loadFont);
  if (!pageSource(key)) {
    stage.style.cssText = 'position:relative;width:auto;height:auto;padding:80px 30px';
    stage.append(el('div', { style: 'font:400 80px Anton,Impact,sans-serif;text-transform:uppercase' }, 'Nothing here'),
      el('p', { style: 'font:20px Montserrat,system-ui,sans-serif' }, 'That page does not exist. ', el('a', { href: 'art.html' }, 'Back to the art page')));
    return;
  }
  openPage(key); hist = []; hi = -1; pushHist();
  const wantEdit = /[?&]edit\b/.test(location.search) || (function () { try { return sessionStorage.getItem('gt-edit') === '1'; } catch (_) { return false; } })();
  const showBtn = (D.config && D.config.showEditButton === false) ? /[?&]edit\b/.test(location.search) : true;
  if (showBtn) { toggleBtn = el('button', { id: 'ed-toggle', type: 'button', onclick: () => setEditing(true) }); document.body.append(toggleBtn); updateToggle(); }
  if (wantEdit && (showBtn || /[?&]edit\b/.test(location.search))) { setEditing(true); } else render();
  if (document.fonts) { document.fonts.ready.then(() => { growAll(); layout(); }); document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => { growAll(); layout(); }); }
  window.__gt = { get page() { return page; }, get sel() { return sel; }, get scale() { return scale; }, get local() { return local; }, select, render, setEditing };
}
boot();
})();
