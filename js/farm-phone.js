// The moving background on phones: a worker that draws assets/farm-phone/ (made from assets/farm.svg by
// tools/background/make_phone_farm.mjs) on a canvas. Same picture and same movements as the live SVG, but drawn away from the page's
// own thread and a little less often, so scrolling stays smooth. js/background.js starts it and tells it the size and when to hold still.
const FPS = 24, DIR = new URL('../assets/farm-phone/', self.location.href);
let cv, g, data, still, sheet, size, steps = [], view, t0 = 0, held = 0, last = -1e9, ready = false;

const file = async n => { const r = await fetch(new URL(n, DIR)); if (!r.ok) throw new Error(n); return r; };
const picture = async n => createImageBitmap(await (await file(n)).blob());

// The still layers, cropped to this screen at its own size; neighbours with nothing moving between them become one.
function lay(){
  const { w, h, dpr } = size, W = cv.width = Math.round(w*dpr), H = cv.height = Math.round(h*dpr), k = Math.max(W/1600, H/1000), ox = (W - 1600*k)/2, oy = H - 1000*k;   // cover, bottom centre: like the poster
  view = { k, ox, oy, x0: -ox/k, x1: (W - ox)/k }; steps = [];
  let c = null, box = null, bits = [];
  const flush = () => { if (!bits.length) return; const [x0, y0, x1, y1] = box; c = new OffscreenCanvas(x1 - x0, y1 - y0); const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; for (const b of bits) q.drawImage(still, ...b[0], b[1] - x0, b[2] - y0, b[3], b[4]); steps.push({ c, x: x0, y: y0 }); bits = []; box = null; };
  data.layers.forEach((l, i) => {
    if (l){ const [sy, x, y, lw, lh] = l, s = k/data.scale, dx = ox + x*s, dy = oy + y*s, dw = lw*s, dh = lh*s, a = [Math.max(0, Math.floor(dx)), Math.max(0, Math.floor(dy)), Math.min(W, Math.ceil(dx + dw)), Math.min(H, Math.ceil(dy + dh))];
      if (a[2] > a[0] && a[3] > a[1]){ box = box ? [Math.min(box[0], a[0]), Math.min(box[1], a[1]), Math.max(box[2], a[2]), Math.max(box[3], a[3])] : a; bits.push([[0, sy, lw, lh], dx, dy, dw, dh]); } }
    const m = data.movers.filter(m => m.L === i && m.x[1] > view.x0 && m.x[0] < view.x1);   // what never comes into view is left out
    if (m.length){ flush(); steps.push({ m }); }
  });
  flush(); last = -1e9;
}

// a movement's value at time t (seconds); times wrap round for ever, as they all do in the SVG
function now(a, t){
  let p = (t - a.b)/a.d, n = Math.floor(p), i = 0; p -= n; if (a.rev !== undefined ? !(a.alt && n & 1) : a.alt && n & 1) p = 1 - p;
  const T = a.t, V = a.v;
  if (a.x){ while (i < T.length - 1 && p >= T[i+1]) i++; return V[i]; }
  while (i < T.length - 2 && p >= T[i+1]) i++;
  let u = T[i+1] > T[i] ? Math.min(1, (p - T[i])/(T[i+1] - T[i])) : 1; const e = a.e && a.e[i]; if (e === 1) u = u*u*(3 - 2*u); else if (e === 2) u = Math.floor(u*2)/2;
  const A = V[i], B = V[i+1]; return u === 0 ? A : A.map((x, j) => x + (B[j] - x)*u);
}
const RAD = Math.PI/180;
function draw(n, t, o){
  if (n.o !== undefined) o *= n.o;
  if (n.a) for (const a of n.a) if (a.k === 'o') o *= now(a, t)[0];
  if (o <= 0) return;
  g.save(); let dash = 0;
  if (n.a) for (const a of n.a) if (a.k === 'm') g.translate(...now(a, t));   // the path travelled lies outside every other movement
  if (n.m) g.transform(...n.m);
  if (n.a) for (const a of n.a){
    if (a.k === 'o' || a.k === 'm') continue; const v = now(a, t); if (a.k === 'dash'){ dash = v[0]; continue; }
    if (a.c) g.translate(a.c[0], a.c[1]);
    if (a.k === 't') g.translate(v[0], v[1]);
    else if (a.k === 's') g.scale(v[0], v[1]);
    else if (a.k === 'r'){ if (v[1] || v[2]){ g.translate(v[1], v[2]); g.rotate(v[0]*RAD); g.translate(-v[1], -v[2]); } else g.rotate(v[0]*RAD); }
    else if (a.k === 'kx') g.transform(1, 0, Math.tan(v[0]*RAD), 1, 0, 0);
    else if (a.k === 'ky') g.transform(1, Math.tan(v[0]*RAD), 0, 1, 0, 0);
    if (a.c) g.translate(-a.c[0], -a.c[1]);
  }
  const s = n.f ? now(n.f, t) : n.s;
  if (s !== undefined){ const p = data.parts[s]; g.globalAlpha = o; g.drawImage(sheet, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]); }
  if (n.p){ g.globalAlpha = o; g.strokeStyle = n.p.stroke; g.lineWidth = n.p.w; g.setLineDash(n.p.dash); g.lineDashOffset = dash; g.stroke(n.p.path ||= new Path2D(n.p.d)); }
  if (n.c) for (const c of n.c) draw(c, t, o);
  g.restore();
}
function paint(t){
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, cv.width, cv.height);
  for (const s of steps){
    if (s.c){ g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(s.c, s.x, s.y); }
    else { g.setTransform(view.k, 0, 0, view.k, view.ox, view.oy); for (const m of s.m) draw(m, t, 1); }
  }
}
const next = self.requestAnimationFrame ? f => requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 1000/FPS);   // (also stops by itself while the page is hidden)
function tick(){
  if (held) return;
  const n = performance.now();
  if (n - last >= 1000/FPS - 4){ last = n; paint((n - t0)/1000); if (!ready){ ready = true; postMessage('ready'); } }
  next(tick);
}
onmessage = async ({ data: d }) => {
  if (d.canvas){
    cv = d.canvas; size = d.size;
    try { g = cv.getContext('2d'); [data, still, sheet] = await Promise.all([file('parts.json').then(r => r.json()), picture('still.webp'), picture('parts.webp')]); lay(); }
    catch (e){ postMessage('failed'); return; }   // the poster simply stays
    t0 = performance.now(); tick();
  } else if (d.size){ size = d.size; if (data && still && sheet){ lay(); if (held) paint((held - t0)/1000); } }
  else if (d.hold !== undefined && ready){ const n = performance.now(); if (d.hold && !held) held = n; else if (!d.hold && held){ t0 += n - held; held = 0; tick(); } }
};
