// Prepares the background's movement for phones, where animating the whole of assets/farm.svg makes scrolling choppy:
//   assets/farm-phone/still.webp   everything that holds still, cut into as few layers as the moving parts need (cars pass behind buildings)
//   assets/farm-phone/parts.webp   the moving parts, one picture each (car bodies, wheels, birds, flags, lamps, ...)
//   assets/farm-phone/parts.json   how they are stacked and how each one moves, read from the SVG and from css/styles.css
// js/farm-phone.js draws them. Run after generate.py and make_poster.mjs, or after changing a #farm animation in the CSS:
//   node tools/background/make_phone_farm.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = path.join(ROOT, 'assets', 'farm-phone');
const STILL = 1.25, PART = 2;   // pixels per SVG unit: the still layers match the poster, the moving parts are a little sharper
const css = fs.readFileSync(path.join(ROOT, 'css', 'styles.css'), 'utf8').split('\n').filter(l => l.startsWith('#farm') && !l.startsWith('#farm{')).join('\n');
const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Smokum&family=Besley:ital,wght@0,400..900;1,400..700&display=swap" rel="stylesheet">
<style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block}#farm{width:1600px;height:1000px}${css}</style>
</head><body>${fs.readFileSync(path.join(ROOT, 'assets', 'farm.svg'), 'utf8')}</body></html>`;

let browser;
try { browser = await chromium.launch({ channel: 'chrome' }); } catch { browser = await chromium.launch(); }
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on('pageerror', e => { throw e; });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);

const plan = await page.evaluate(({ STILL, PART }) => {
  const svg = document.getElementById('farm'), NS = svg.namespaceURI; svg.pauseAnimations(); svg.setCurrentTime(0);
  const cssAnim = new Map(); for (const a of svg.getAnimations({ subtree: true })){ a.pause(); a.currentTime = 0; cssAnim.set(a.effect.target, a); }
  const r = (x, n = 4) => +(+x).toFixed(n), smil = el => [...el.children].filter(c => c.tagName.startsWith('animate'));
  const moves = el => cssAnim.has(el) || smil(el).length > 0, holds = new Map();
  const hasMove = el => { if (!holds.has(el)) holds.set(el, moves(el) || [...el.children].some(hasMove)); return holds.get(el); };
  const own = el => { const t = el.transform && el.transform.baseVal.consolidate(); return t ? new DOMMatrix([t.matrix.a, t.matrix.b, t.matrix.c, t.matrix.d, t.matrix.e, t.matrix.f]) : new DOMMatrix(); };
  const ctm = el => { const m = el.getCTM(); return new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]); };
  const six = m => [m.a, m.b, m.c, m.d, m.e, m.f].map(x => r(x, 5));
  const box = (b, m, pad = 0) => { const p = [[b.x-pad, b.y-pad], [b.x+b.width+pad, b.y-pad], [b.x-pad, b.y+b.height+pad], [b.x+b.width+pad, b.y+b.height+pad]].map(([x, y]) => m.transformPoint({ x, y })); const X = p.map(q => q.x), Y = p.map(q => q.y); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
  const join = (a, b) => a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b, hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const pad = el => { let w = .4; for (const e of [el, ...el.querySelectorAll('*')]){ const s = getComputedStyle(e); if (s.stroke !== 'none') w = Math.max(w, parseFloat(s.strokeWidth)); } return w; };

  // ---- how one element moves ----
  const EASE = { linear: 0, ease: 1, 'ease-in': 1, 'ease-in-out': 1 };
  const ops = s => s === 'none' ? [] : [...s.matchAll(/(\w+)\(([^)]*)\)/g)].map(m => { const v = m[2].split(',').map(parseFloat);
    return { rotate: ['r', v[0]], translateX: ['t', v[0], 0], translateY: ['t', 0, v[0]], translate: ['t', v[0], v[1] || 0], scale: ['s', v[0], v[1] ?? v[0]], scaleX: ['s', v[0], 1], scaleY: ['s', 1, v[0]], skewX: ['kx', v[0]], skewY: ['ky', v[0]] }[m[1]]; });
  const none = o => o[0] === 's' ? ['s', 1, 1] : [o[0], ...o.slice(1).map(() => 0)];
  function motion(el){
    const out = [];
    for (const a of smil(el)){
      const v = a.getAttribute('values').split(';').map(x => x.trim()), n = v.length, attr = a.getAttribute('attributeName'), type = a.tagName === 'animateMotion' ? 'm' : a.getAttribute('type') || attr;
      const one = { d: r(parseFloat(a.getAttribute('dur'))), b: r(parseFloat(a.getAttribute('begin') || 0)), t: (a.getAttribute('keyTimes') || v.map((_, i) => i/(n-1)).join(';')).split(';').map(x => r(x, 5)) };
      if (a.getAttribute('calcMode') === 'discrete') one.x = 1;
      if (type === 'fill') out.push({ ...one, k: 'f', v });
      else out.push({ ...one, k: { m: 'm', translate: 't', rotate: 'r', scale: 's', skewX: 'kx', opacity: 'o' }[type], v: v.map(x => { const p = x.split(/[\s,]+/).map(y => r(y)); return type === 'scale' && p.length < 2 ? [p[0], p[0]] : p; }) });
      if (!out.at(-1).k) throw new Error('no phone version of ' + type);
    }
    const c = cssAnim.get(el);
    if (c){
      const T = c.effect.getTiming(), K = c.effect.getKeyframes(), cs = getComputedStyle(el), one = { d: r(T.duration/1000), b: r(T.delay/1000), t: K.map(k => r(k.computedOffset, 5)) };
      const ease = K.slice(0, -1).map(k => /^steps\(2/.test(k.easing) ? 2 : EASE[k.easing] ?? (() => { throw new Error('easing ' + k.easing); })()); if (ease.some(Boolean)) one.e = ease;
      if (T.direction.startsWith('alternate')) one.alt = 1; if (T.direction.endsWith('reverse')) one.rev = 1;
      if ('transform' in K[0] || 'transform' in K.at(-1)){
        const L = K.map(k => ops(k.transform)), long = L.reduce((a, b) => b.length > a.length ? b : a), o = cs.transformOrigin.split(' ').map(parseFloat), b = cs.transformBox === 'fill-box' ? el.getBBox() : { x: 0, y: 0 };
        long.forEach((op, i) => out.push({ ...one, k: op[0], c: [r(b.x + o[0], 3), r(b.y + o[1], 3)], v: L.map(l => (l[i] || none(op)).slice(1)) }));
      } else if (K.some(k => 'opacity' in k)) out.push({ ...one, k: 'o', v: K.map(k => [+(k.opacity ?? 1)]) });
      else if (K.some(k => 'strokeDashoffset' in k)) out.push({ ...one, k: 'dash', v: K.map(k => [parseFloat(k.strokeDashoffset) || 0]) });
      else throw new Error('no phone version of ' + c.animationName);
    }
    return out;
  }

  // ---- the moving parts: a small tree of pictures ----
  const parts = [], seen = new Map();
  function part(els, wrap, scale, fill){   // els: neighbours that hold still relative to each other
    let b = null; for (const e of els) b = join(b, box(e.getBBox(), own(e), pad(e)));
    const g = document.createElementNS(NS, 'g');
    for (const w of wrap) for (const a of w.attributes) if (/^(fill|stroke|font|letter|text)/.test(a.name)) g.setAttribute(a.name, a.value);
    for (const e of els){ const c = e.cloneNode(true); if (moves(e)){ c.removeAttribute('class'); c.removeAttribute('style'); c.removeAttribute('opacity'); smil(c).forEach(a => a.remove()); if (fill) c.setAttribute('fill', fill); } g.append(c); }
    const rim = wrap.map(w => w.getAttribute('filter')).find(Boolean);   // a rim light around the whole mover becomes one around each part, equally thick once the part is scaled
    if (rim){ const k = r(scale, 3), a = g.outerHTML; g.replaceChildren(); [...g.attributes].forEach(x => g.removeAttribute(x.name)); g.setAttribute('transform', `scale(${r(1/k, 5)})`); g.innerHTML = `<g filter="${rim}"><g transform="scale(${k})">${a}</g></g>`; }
    const markup = g.outerHTML, had = seen.get(markup);
    if (had !== undefined){ parts[had].scale = Math.max(parts[had].scale, scale); return had; }
    seen.set(markup, parts.length); parts.push({ markup, b, scale }); return parts.length - 1;
  }
  const size = m => Math.sqrt(Math.abs(m.a*m.d - m.b*m.c));
  function tree(el, wrap, scale){
    const a = motion(el), n = {}, grow = a.filter(x => x.k === 's' && !x.c).reduce((s, x) => Math.max(s, ...x.v.map(v => Math.sqrt(Math.abs(v[0]*v[1])))), 0);
    const replaced = a.some(x => x.k !== 'm' && x.k !== 'o' && x.k !== 'f' && x.k !== 'dash'), m = own(el);   // an animated transform takes the place of the element's own
    if (!replaced && !m.isIdentity) n.m = six(m);
    scale *= (replaced ? 1 : size(m)) * (grow || 1);
    if (!a.some(x => x.k === 'o') && el.hasAttribute('opacity')) n.o = +el.getAttribute('opacity');
    const fill = a.find(x => x.k === 'f'), dash = a.find(x => x.k === 'dash'), rest = a.filter(x => x !== fill); if (rest.length) n.a = rest;
    if (dash){ const s = getComputedStyle(el); n.p = { d: el.getAttribute('d'), stroke: s.stroke, w: parseFloat(s.strokeWidth), dash: s.strokeDasharray.split(/[\s,]+/).map(parseFloat) }; return n; }
    if (el.tagName !== 'g'){ if (fill) n.f = { ...fill, v: fill.v.map(v => part([el], wrap, scale, v)) }; else n.s = part([el], wrap, scale); return n; }
    const w = [...wrap, el]; let run = []; n.c = [];
    const flush = () => { if (run.length) n.c.push({ s: part(run, w, scale) }); run = []; };
    for (const c of el.children){ if (c.tagName.startsWith('animate')) continue; if (hasMove(c)){ flush(); n.c.push(tree(c, w, scale)); } else run.push(c); }
    flush(); return n;
  }

  // ---- where a moving part can be: its boxes at many moments ----
  const bez = x => x*x*(3 - 2*x);   // near enough to CSS ease-in-out for finding the reach
  function at(a, p){ if (a.rev) p = 1 - p; const t = a.t; let i = 0; while (i < t.length - 2 && p >= t[i+1]) i++; if (a.x){ i = 0; while (i < t.length - 1 && p >= t[i+1]) i++; return a.v[i]; } const u = t[i+1] > t[i] ? Math.min(1, (p - t[i])/(t[i+1] - t[i])) : 1; const e = a.e && a.e[i] === 1 ? bez(u) : u; return a.v[i].map((x, j) => x + (a.v[i+1][j] - x)*e); }
  function boxes(n, m, p, out){
    m = m.multiply(new DOMMatrix(n.m || [1,0,0,1,0,0]));
    for (const a of [...(n.a || [])].sort((x, y) => (y.k === 'm') - (x.k === 'm'))){ const v = at(a, p); if (a.k === 'o'){ if (v[0] === 0 && a.x) return; continue; } if (a.k === 'dash') continue;
      const c = a.c || [0, 0]; m = m.translate(...c); m = a.k === 'm' || a.k === 't' ? m.translate(...v) : a.k === 'r' ? m.translate(v[1] || 0, v[2] || 0).rotate(v[0]).translate(-(v[1] || 0), -(v[2] || 0)) : a.k === 's' ? m.scale(...v) : a.k === 'kx' ? m.skewX(v[0]) : m.skewY(v[0]); m = m.translate(-c[0], -c[1]); }
    for (const s of n.f ? n.f.v : n.s !== undefined ? [n.s] : []){ const [x, y, X, Y] = parts[s].b, b = box({ x, y, width: X-x, height: Y-y }, m); if (b.every(Number.isFinite)) out.push(b); }
    for (const c of n.c || []) boxes(c, m, p, out);
  }
  function reach(n, m, el){ const out = []; if (n.p) return [box(el.getBBox(), m, 2)]; for (let i = 0; i < 800; i++) boxes(n, m, i/800, out);   // parts of one mover share a clock or stay close to it
    const on = out.filter(b => hit(b, [0, 0, 1600, 1000])), grid = new Set();   // to 8-unit squares, so that thousands of boxes stay quick to test
    for (const b of on) for (let y = Math.max(0, b[1]>>3); y <= Math.min(124, b[3]>>3); y++) for (let x = Math.max(0, b[0]>>3); x <= Math.min(199, b[2]>>3); x++) grid.add(y*200 + x);
    return grid; }

  // ---- the stacking order: every still shape goes in the lowest layer that keeps it above what it covers ----
  const cells = b => { const out = []; for (let y = Math.max(0, b[1]>>3); y <= Math.min(124, b[3]>>3); y++) for (let x = Math.max(0, b[0]>>3); x <= Math.min(199, b[2]>>3); x++) out.push(y*200 + x); return out; };
  const top = new Int16Array(25000), movers = [], still = []; let layers = 1;   // top: for each square, the lowest layer a new shape there may use
  const inkCells = el => { const m = ctm(el), w = pad(el), all = cells(box(el.getBBox(), m, w)); if (all.length < 40 || !el.isPointInFill || !el.getTotalLength || el.tagName === 'g') return all;
    const inv = m.inverse(), cs = getComputedStyle(el), got = new Set();   // a big shape: only the squares it really covers
    if (cs.fill !== 'none') for (const c of all){ const X = c%200*8, Y = Math.floor(c/200)*8; let inn = false; for (let j = 0; j <= 8 && !inn; j += 2) for (let i = 0; i <= 8; i += 2) if (el.isPointInFill(inv.transformPoint({ x: X+i, y: Y+j }))){ inn = true; break; } if (inn) got.add(c); }
    const len = el.getTotalLength(), k = size(m), step = 6/k; if (len/step > 600) return all;   // and its outline, whose thin lines the samples above can miss
    for (let d = 0; d <= len + step; d += step){ const q = m.transformPoint(el.getPointAtLength(Math.min(d, len))), e = w*k + 2; for (const c of cells([q.x-e, q.y-e, q.x+e, q.y+e])) got.add(c); }
    return [...got]; };
  function lay(el, wrap, op){
    if (el.tagName === 'defs' || el.tagName.startsWith('animate')) return;
    if (moves(el)){
      const M = ctm(el.parentNode), n = tree(el, wrap, size(M)), g = reach(n, M, el), sq = g instanceof Set ? [...g] : cells(g[0]);
      if (!sq.length) return;
      let L = 0; for (const c of sq) L = Math.max(L, top[c]);   // drawn right after still layer L
      for (const c of sq) top[c] = L;
      const root = { L, x: [Math.min(...sq.map(c => c%200))*8, Math.max(...sq.map(c => c%200))*8 + 8], c: [n] }; if (!M.isIdentity) root.m = six(M); if (op < 1) root.o = op;
      movers.push(root); for (const c of sq) under[c] = L + 1; return;
    }
    if (hasMove(el) || (el.tagName === 'g' && !el.hasAttribute('opacity') && !el.hasAttribute('filter'))){ for (const c of el.children) lay(c, [...wrap, el], op*+(el.getAttribute('opacity') || 1)); return; }
    const sq = inkCells(el); if (!sq.length) return; let L = 0; for (const c of sq) L = Math.max(L, top[c], under[c]); for (const c of sq) top[c] = L; layers = Math.max(layers, L + 1); el.dataset.layer = L; still.push(el);
  }
  const under = new Int16Array(25000); for (const c of svg.children) lay(c, [], 1);
  window.PARTS = parts;
  const count = Array(layers).fill(0); still.forEach(e => count[e.dataset.layer]++);

  // ---- the parts sheet: shelves, tallest first ----
  const W = 2048; let x = 0, y = 0, h = 0; const order = parts.map((p, i) => { p.k = Math.min(Math.max(.25, p.scale*PART), (W - 3)/(p.b[2] - p.b[0])); p.w = Math.ceil((p.b[2]-p.b[0])*p.k) + 2; p.h = Math.ceil((p.b[3]-p.b[1])*p.k) + 2; return i; }).sort((a, b) => parts[b].h - parts[a].h);
  for (const i of order){ const p = parts[i]; if (x + p.w > W){ x = 0; y += h; h = 0; } p.x = x; p.y = y; x += p.w; h = Math.max(h, p.h); }
  return { layers, count, movers, sheet: [W, y + h], parts: parts.map(p => ({ r: [p.x, p.y, p.w, p.h], b: [r(p.b[0] - 1/p.k, 3), r(p.b[1] - 1/p.k, 3), r(p.w/p.k, 3), r(p.h/p.k, 3)] })) };
}, { STILL, PART });
console.log(`${plan.movers.length} movers, ${plan.parts.length} parts on a ${plan.sheet.join('x')} sheet, still shapes per layer: ${plan.count.join(' ')}`);

// ---------- pictures ----------
const shot = async (w, h, k) => { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: k, mobile: false }); await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } }); await cdp.detach(); return data; };
const layerPng = [];
await page.addStyleTag({ content: '#farm .gone{display:none!important}' });
for (let L = 0; L < plan.layers; L++){
  await page.evaluate(L => { const svg = document.getElementById('farm'); if (!window.leaf) window.leaf = [...svg.querySelectorAll('[data-layer]')];
    if (!L){ const keep = new Set(leaf); for (const e of leaf) for (let p = e.parentNode; p !== svg; p = p.parentNode) keep.add(p); const cut = e => { for (const c of [...e.children]) if (c.tagName !== 'defs'){ if (!keep.has(c)) c.remove(); else if (!c.dataset.layer) cut(c); } }; cut(svg); }   // the moving parts go
    for (const e of leaf) e.classList.toggle('gone', +e.dataset.layer !== L); }, L);
  layerPng.push(await shot(1600, 1000, STILL));
}
await page.evaluate(({ sheet, parts }) => { const svg = document.getElementById('farm'), defs = svg.querySelector('defs'); [...svg.children].forEach(c => c !== defs && c.remove()); svg.id = 'sheet'; svg.setAttribute('viewBox', `0 0 ${sheet.join(' ')}`); svg.style.cssText = `width:${sheet[0]}px;height:${sheet[1]}px`;
  parts.forEach((p, i) => { const [x, y, w, h] = p.r; svg.insertAdjacentHTML('beforeend', `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${p.b.join(' ')}" preserveAspectRatio="none">${PARTS[i].markup}</svg>`); }); }, plan);
const partPng = await shot(...plan.sheet, 1);

// trim the still layers to what they hold, stack them on one sheet (a gap between, so none bleeds into the next), and encode
const enc = await page.evaluate(async ({ layerPng, partPng }) => {
  const load = async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); return i; }, canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const out = async (c, q) => { const u = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/webp', q))).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
  const cut = []; let H = 0, W = 0;
  for (const b of layerPng){ const i = await load(b), c = canvas(i.width, i.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y*c.width + x)*4 + 3] > 2){ if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0){ cut.push(null); continue; } const w = x1-x0+1, h = y1-y0+1; cut.push({ c, r: [x0, y0, w, h], y: H }); H += h + 8; W = Math.max(W, w); }
  const s = canvas(W, H), g = s.getContext('2d'); for (const k of cut) if (k) g.drawImage(k.c, ...k.r, 0, k.y, k.r[2], k.r[3]);
  const p = await load(partPng), pc = canvas(p.width, p.height); pc.getContext('2d').drawImage(p, 0, 0);
  return { still: await out(s, .72), parts: await out(pc, .85), layers: cut.map(k => k && [k.y, ...k.r]), size: [W, H] };
}, { layerPng, partPng });
await browser.close();

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'still.webp'), Buffer.from(enc.still, 'base64')); fs.writeFileSync(path.join(OUT, 'parts.webp'), Buffer.from(enc.parts, 'base64'));
fs.writeFileSync(path.join(OUT, 'parts.json'), JSON.stringify({ scale: STILL, layers: enc.layers, parts: plan.parts.map(p => [...p.r, ...p.b]), movers: plan.movers }));
for (const f of ['still.webp', 'parts.webp', 'parts.json']) console.log(`${f} ${(fs.statSync(path.join(OUT, f)).size/1024).toFixed(1)} KB`);
console.log(`still sheet ${enc.size.join('x')}, layers`, JSON.stringify(enc.layers));
