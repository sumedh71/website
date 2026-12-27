// 'Crumple the paper' / 'Read today's paper': the page is pictured once onto a single sheet (one continuous grid of points),
// the sheet is crushed into a ball by hand, and the ball drops onto the road below the intersection. Reading it again plays the same motion backwards.
{
const b = document.getElementById('roll'), body = document.body; let busy = false;
const calmM = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a = 0, z = 1) => Math.min(z, Math.max(a, x)), mix = (a, z, t) => a + (z - a)*t;
const sm = (a, z, t) => { const x = clamp((t - a)/(z - a)); return x*x*(3 - 2*x); };
const ease = t => t*t*t*(t*(6*t - 15) + 10);
const wait = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => requestAnimationFrame(r));

// ---------- the background's perspective (same numbers as tools/background/generate.py) ----------
const VPX = 800, HZ = 505, K = 210;
// Where the ball lies: SPOT is its depth and SIDE its place across the road, on bare asphalt between the centre line and the northbound cars.
// RAD is its radius in the scene's units, true to scale: a car there is 14 wide (1.8 m), so a newspaper balled up to some 35 cm is 2.8 across.
const SPOT = 2.05, SIDE = 7, RAD = 1.4;
function toScreen(x, y){
  const svg = document.getElementById('farm'), m = svg && svg.getScreenCTM();
  if (m) return { x: m.a*x + m.c*y + m.e, y: m.b*x + m.d*y + m.f, k: m.a };
  // before the live SVG is in, the poster shows the same picture: viewBox 1600x1000 scaled to cover, anchored bottom centre
  const k = Math.max(innerWidth/1600, innerHeight/1000);
  return { x: (innerWidth - 1600*k)/2 + x*k, y: innerHeight - 1000*k + y*k, k };
}
function landing(){
  const p = toScreen(VPX + SIDE*SPOT, HZ + K*SPOT), s2 = 1/(1/SPOT - 2*RAD*.75/K);   // s2: where the top of the ball's shadow ends (_reach in farm_light.py)
  return { x: p.x, y: p.y, r: RAD*SPOT*p.k, reach: K*(s2 - SPOT)*p.k, grow: s2/SPOT };
}

// ---------- a picture of the page as it stands, for the sheet ----------
const cache = new Map();
const dataURL = url => { if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(bl => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(bl); })).catch(() => { cache.delete(url); return ''; })); return cache.get(url); };
async function inlineURLs(css, base){
  const urls = [...new Set([...css.matchAll(/url\(\s*["']?((?!data:|#|%23|["'])[^"')]+)["']?\s*\)/g)].map(m => m[1]))];
  const got = await Promise.all(urls.map(u => dataURL(new URL(u, base).href)));
  urls.forEach((u, i) => { css = css.split(u).join(got[i] || 'data:,'); });
  return css;
}
let cssP = null;
const pageCSS = () => cssP || (cssP = (async () => {
  const parts = await Promise.all([...document.querySelectorAll('link[rel=stylesheet]')].map(async l => {
    let css = await (await fetch(l.href)).text();
    if (new URL(l.href).origin !== location.origin) css = css.split('@font-face').filter(f => f.includes('U+0000-00FF')).map(f => '@font-face' + f.slice(0, f.indexOf('}') + 1)).join('\n');   // web fonts: the Latin files are all the page uses
    return inlineURLs(css, l.href); }));
  return ':where(a[href]){text-decoration:underline}' + parts.join('\n') + '\nbody{background:none!important;overflow:hidden}body::before{display:none!important}.rollbox .sheetw{visibility:hidden}.rollbox.pic .sheetw{visibility:visible}header{visibility:hidden}';
})().catch(e => { cssP = null; throw e; }));
// the live 3D scene keeps its pixels only until the frame is shown, so it is copied straight after it draws
async function grabCanvas(c){
  await wait(0); await frame();
  try { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d'); g.drawImage(c, 0, 0);
    if (g.getImageData(o.width >> 1, o.height >> 1, 1, 1).data[3]) return o.toDataURL('image/jpeg', .9); } catch(e){}
  return dataURL(new URL('assets/scene/campsite-still.webp', document.baseURI).href);
}
async function snapshot(page, shown, k){
  const W = innerWidth, H = innerHeight, cw = document.documentElement.clientWidth, css = await pageCSS();
  const wrap = document.querySelector('.wrap'), copy = wrap.cloneNode(false);
  shown.forEach(x => x.classList.add('pic'));
  copy.append(wrap.querySelector('header').cloneNode(true), page.cloneNode(true));
  shown.forEach(x => x.classList.remove('pic'));
  const live = [...page.querySelectorAll('canvas')], imgs = [...copy.querySelectorAll('img')];
  await Promise.all([...copy.querySelectorAll('canvas')].map(async (c, i) => { const im = document.createElement('img'), box = live[i]; for (const a of c.attributes) if (a.name !== 'width' && a.name !== 'height') im.setAttribute(a.name, a.value);
    im.style.width = box.offsetWidth + 'px'; im.style.height = box.offsetHeight + 'px'; if (box.offsetWidth) im.src = await grabCanvas(box); c.replaceWith(im); }));
  await Promise.all(imgs.map(async im => { const src = im.getAttribute('src'); im.removeAttribute('loading'); im.removeAttribute('srcset'); if (src && !src.startsWith('data:')) im.setAttribute('src', await dataURL(new URL(src, document.baseURI).href)); }));
  const inner = document.createElement('body'), st = document.createElement('style'); st.textContent = css;
  inner.style.cssText = `margin:0;position:absolute;left:0;top:${-scrollY}px;width:${cw}px`;
  const ink = document.getElementById('ink'); inner.append(st); if (ink) inner.append(ink.closest('svg').cloneNode(true)); inner.append(copy);
  const xml = new XMLSerializer().serializeToString(inner);
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${xml}</foreignObject></svg>`);
  await im.decode();
  const c = document.createElement('canvas'); c.width = Math.round(W*k); c.height = Math.round(H*k); const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
  g.getImageData(0, 0, 1, 1);   // throws where the browser won't hand such a picture over
  return c;
}
// plainer picture for browsers that refuse the one above: the cards as blank newsprint, with their words set in place
function sketch(page, shown, k){
  const c = document.createElement('canvas'); c.width = Math.round(innerWidth*k); c.height = Math.round(innerHeight*k); const g = c.getContext('2d'); g.scale(k, k); g.textBaseline = 'middle';
  for (const box of shown){ const r = box.querySelector('.sheetw').getBoundingClientRect(); g.fillStyle = box.querySelector('.sheet') ? '#ad9a6c' : '#553819'; g.fillRect(r.left, r.top, r.width, r.height);
    box.querySelectorAll('.band').forEach(x => { const q = x.getBoundingClientRect(); g.fillStyle = '#1b1510'; g.fillRect(q.left, q.top, q.width, q.height); });
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), rg = document.createRange();
    for (let n; (n = walk.nextNode());){ const cs = getComputedStyle(n.parentElement); g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color;
      for (const m of n.data.matchAll(/\S+/g)){ rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length); const q = rg.getBoundingClientRect(); if (q.width && q.bottom > 0 && q.top < innerHeight) g.fillText(m[0], q.left, q.top + q.height/2, q.width); } } }
  return c;
}
let early = null;   // taken as the pointer or focus reaches the button, so the click answers at once
const spot = page => [page.id, scrollY, innerWidth, innerHeight].join();
function prepare(){ if (busy || b.hidden || calmM.matches || !(G = setUp())) return; const page = document.querySelector('main:not([hidden])'); if (early && early.at === spot(page) && performance.now() - early.when < 2500) return;
  early = { at: spot(page), when: performance.now(), pic: capture(page, [...page.querySelectorAll('.rollbox')].filter(onScreen)) }; }
function picture(page, shown){ const ok = early && early.at === spot(page) && performance.now() - early.when < 4000, pic = ok ? early.pic : capture(page, shown); early = null; return pic; }
async function capture(page, shown){
  const k = Math.min(devicePixelRatio || 1, 2, 4096/Math.max(innerWidth, innerHeight));
  try { const c = await Promise.race([snapshot(page, shown, k), wait(2500)]); if (c) return c; } catch(e){}
  return sketch(page, shown, k);
}

// ---------- the sheet: one grid of points, never cut ----------
const NX = 150, NY = 104, NV = (NX + 1)*(NY + 1), M = 30;   // M: margin round the cards, for their shadows
const pos = new Float32Array(NV*3), out = new Float32Array(NV*7), uv = new Float32Array(NV*2);
const dirx = new Float32Array(NV), diry = new Float32Array(NV), len = new Float32Array(NV), far = new Float32Array(NV), part = new Float32Array(NV);
const fold = new Float32Array(NV*3), crimp = new Float32Array(NV*3);
const SEED = 177;   // which set of creases
const rnd = (i, j, n) => { let h = Math.imul(i + 57, 374761393) ^ Math.imul(j + 91, 668265263) ^ Math.imul(n + 13, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0)/4294967296; };
// creases: random heights on a triangle lattice, joined by flat facets, so the paper bends only along sharp lines and stays in one piece
function facets(x, y, n, to, at, amt){
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, flip = rnd(i, j, n + 9) < .5; let a, q, c, wa, wq;
  if (flip){ if (fx + fy < 1){ a = [i, j]; q = [i + 1, j]; c = [i, j + 1]; wa = 1 - fx - fy; wq = fx; } else { a = [i + 1, j + 1]; q = [i, j + 1]; c = [i + 1, j]; wa = fx + fy - 1; wq = 1 - fx; } }
  else if (fx > fy){ a = [i, j]; q = [i + 1, j]; c = [i + 1, j + 1]; wa = 1 - fx; wq = fx - fy; } else { a = [i, j]; q = [i, j + 1]; c = [i + 1, j + 1]; wa = 1 - fy; wq = fy - fx; }
  const wc = 1 - wa - wq; for (let d = 0; d < 3; d++) to[at + d] += amt*2*(wa*rnd(a[0], a[1], n + d) + wq*rnd(q[0], q[1], n + d) + wc*rnd(c[0], c[1], n + d) - .5);
}
let sheet = null;   // { l, t, w, h } on screen, margin included
function layOut(U){
  sheet = { l: U.l - M, t: U.t - M, w: U.r - U.l + 2*M, h: U.b - U.t + 2*M, sy: scrollY }; const { w, h } = sheet, cell = Math.sqrt(w*h/70);
  fold.fill(0); crimp.fill(0);
  for (let j = 0, v = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, v++){
    const x = (i/NX - .5)*w, y = (j/NY - .5)*h, l = Math.hypot(x, y); uv[v*2] = i/NX; uv[v*2 + 1] = j/NY; len[v] = l;
    dirx[v] = l ? x/l : 0; diry[v] = l ? y/l : 0; far[v] = l ? Math.min(w/2/Math.max(1e-6, Math.abs(dirx[v])), h/2/Math.max(1e-6, Math.abs(diry[v]))) : Math.min(w, h)/2; part[v] = l/far[v];
    const wx = x/cell + .22*Math.sin(y/cell*1.7) + SEED, wy = y/cell + .22*Math.sin(x/cell*1.3) + SEED;
    facets(wx, wy, 1, fold, v*3, 1); facets(wx*2.3 + 7, wy*2.3 + 3, 21, crimp, v*3, 1); facets(wx*5.1, wy*5.1, 41, crimp, v*3, .42);
  }
}
// shape of the sheet when it is e of the way crumpled (0 flat, 1 a ball of radius R): the edges curl up toward the reader and close over the middle
function shape(e, R, tilt, spin){
  const { w, h } = sheet, curl = Math.PI*.95*sm(0, .86, e), q = sm(.18, 1, e), big = (w + h)/4;
  const size = mix(big*.5, R, q), a1 = size*.34*sm(.02, .8, e), a2 = size*.15*sm(.12, .95, e), zc = mix(big*.3*sm(0, .5, e), R, q);
  const cs = Math.cos(spin), sn = Math.sin(spin), ct = Math.cos(tilt), st = Math.sin(tilt); let low = -1e9;
  for (let v = 0, p = 0; v < NV; v++, p += 3){
    const f = curl*part[v], sf = Math.sin(f), cf = Math.cos(f), l = len[v], nat = f > 1e-4 ? l/f : 0;
    const rad = mix(f > 1e-4 ? nat*sf : l, R*sf, q), zz = mix(f > 1e-4 ? nat*(1 - cf) : 0, R*(1 - cf), q);
    let x = dirx[v]*rad + fold[p]*a1 + crimp[p]*a2, y = diry[v]*rad + fold[p + 1]*a1 + crimp[p + 1]*a2, z = zz - zc + fold[p + 2]*a1 + crimp[p + 2]*a2;
    // how deep in a fold this point lies: pushed in from the ball's skin is dark, standing out is open
    const deep = ((dirx[v]*sf*(fold[p]*a1 + crimp[p]*a2*1.5) + diry[v]*sf*(fold[p + 1]*a1 + crimp[p + 1]*a2*1.5) - cf*(fold[p + 2]*a1 + crimp[p + 2]*a2*1.5))/size);
    const y1 = y*ct - z*st, z1 = y*st + z*ct, x2 = x*cs - y1*sn, y2 = x*sn + y1*cs, per = 2600/(2600 - z1*(1 - q*.7));
    pos[p] = x2*per; pos[p + 1] = y2*per; pos[p + 2] = z1; if (pos[p + 1] > low) low = pos[p + 1]; out[v*7 + 6] = deep;
  }
  const S = NX + 1;
  for (let j = 0, v = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, v++){
    const l = (i ? v - 1 : v)*3, r = (i < NX ? v + 1 : v)*3, u = (j ? v - S : v)*3, d = (j < NY ? v + S : v)*3;
    const ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2], bx = pos[d] - pos[u], by = pos[d + 1] - pos[u + 1], bz = pos[d + 2] - pos[u + 2];
    const nx = ay*bz - az*by, ny = az*bx - ax*bz, nz = ax*by - ay*bx, n = Math.hypot(nx, ny, nz) || 1, o = v*7;
    out[o] = pos[v*3]; out[o + 1] = pos[v*3 + 1]; out[o + 2] = pos[v*3 + 2]; out[o + 3] = nx/n; out[o + 4] = ny/n; out[o + 5] = nz/n;
  }
  return low;   // the lowest point, which is what touches the road
}

// ---------- drawing ----------
const VS = `#version 300 es
in vec3 p;in vec3 n;in float d;in vec2 u;uniform vec2 at,view;out vec3 N;out float D;out vec2 U;
void main(){N=n;D=d;U=u;vec2 q=(p.xy+at)/view*2.-1.;gl_Position=vec4(q.x,-q.y,-p.z/4000.,1.);}`;
const FS = `#version 300 es
precision highp float;in vec3 N;in float D;in vec2 U;uniform sampler2D page;uniform vec4 box;uniform vec2 px,pick,view2;uniform float e,g;out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
const vec3 L=vec3(.299,.587,.114);
void main(){
  vec2 q=U*px;                                    // place on the sheet, in screen pixels
  float edge=min(min(q.x,px.x-q.x),min(q.y,px.y-q.y))-${M}.-3.*n2(q*.09)-2.*n2(q*.4);
  float whole=smoothstep(0.,.16,e),in_=smoothstep(-.7,.7,edge);
  vec3 stock=vec3(.665,.59,.41)*(.93+.1*n2(q*.02)+.05*n2(q*.7));
  vec2 t=box.xy+U*box.zw;vec4 c=texture(page,t);vec2 inb=step(vec2(0.),t)*step(t,vec2(1.));c*=inb.x*inb.y;
  float a=mix(c.a,in_,whole);if(a<.004)discard;
  vec3 pap=c.rgb+stock*(1.-c.a);                 // the gaps between the cards fill with newsprint, making one sheet
  vec3 col=mix(c.a>0.?c.rgb/c.a:stock,pap,whole);
  vec3 m=normalize(N);
  if(!gl_FrontFacing){                           // the outside of the ball is the back of the page, printed too
    vec2 b=box.xy+(vec2(1.-U.x,U.y)*.5+.25)*box.zw;vec4 k=texture(page,b,-.7);float l=dot(k.rgb+stock*(1.-k.a),L);
    // small on the road, the whole page would blur to grey: show a closer piece of it there, so some print can still be made out
    vec2 P=(U-.5)*px;float dd=max(abs(P.x)/px.x,abs(P.y)/px.y)*2.;
    vec4 k2=texture(page,pick+normalize(P+1e-4)*vec2(1.,-1.)*dd*190./view2,-1.);float l2=dot(k2.rgb+stock*(1.-k2.a),L);
    l=mix(l,l2,smoothstep(.2,.9,g));col=stock*mix(1.,clamp(l/.58,.1,1.1),.8);m=-m;}
  float open=smoothstep(-.34,.2,D),ao=mix(.34,1.,open);
  if(gl_FrontFacing)ao*=mix(1.,.45,smoothstep(.6,1.,e));   // looking into the ball
  // in the hand: soft light from above
  float hand=clamp(.42+.62*dot(m,normalize(vec3(-.25,-.65,.72))),.12,1.12)/.866;
  vec3 near=col*mix(vec3(1.),pow(vec3(hand*mix(1.,ao,.75)),vec3(.9,1.,1.14)),smoothstep(0.,.3,e));
  // on the road: a low sun behind it, so the reader's side is in shade and the tops and edges catch the light
  float sun=clamp((dot(m,normalize(vec3(0.,-.62,-.78)))+.42)/1.42,0.,1.),rim=pow(1.-clamp(m.z,0.,1.),2.2)*smoothstep(.0,.75,-m.y);
  float sky=clamp(.5-.4*m.y+.16*m.x,.08,1.);
  float tone=clamp(dot(col,L)/.585,0.,1.2);
  vec3 lit=vec3(.74,.56,.33)*sky*ao+vec3(1.05,.79,.46)*sun*mix(.55,1.,ao)+vec3(1.5,1.12,.65)*rim;
  lit=lit/(1.+max(0.,dot(lit,L)-.45)*.8);
  vec3 road=mix(vec3(.05,.03,.012),vec3(1.),tone)*lit;
  road=mix(road,vec3(.30,.205,.10),.10);         // the same brown haze that lies over this distance
  o=vec4(mix(near,road,g)*a,a);
}`;
let G = null;
function setUp(){
  if (G) return G.gl.isContextLost() ? null : G;
  const cv = document.createElement('canvas'); cv.className = 'papersheet'; cv.setAttribute('aria-hidden', 'true'); cv.style.display = 'none';
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true }); if (!gl) return null;
  const pr = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]){ const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(pr, o); }
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
  const idx = new Uint16Array(NX*NY*6); for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++){ const a = j*(NX + 1) + i, c = a + NX + 1; idx.set([a, c, a + 1, a + 1, c, c + 1], k); k += 6; }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  const at = (name, n, st, off) => { const l = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, off); };
  const ub = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferData(gl.ARRAY_BUFFER, uv.byteLength, gl.DYNAMIC_DRAW); at('u', 2, 0, 0);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, out.byteLength, gl.DYNAMIC_DRAW); at('p', 3, 28, 0); at('n', 3, 28, 12); at('d', 1, 28, 24);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const loc = {}; for (const n of ['at', 'view', 'box', 'px', 'pick', 'view2', 'e', 'g']) loc[n] = gl.getUniformLocation(pr, n);
  body.append(cv);
  // the ground layer lies in the background, under the drifting smoke: the ball's shadow while it falls, then the ball itself
  const rest = document.createElement('canvas'); rest.className = 'paperball'; rest.setAttribute('aria-hidden', 'true'); rest.style.display = 'none'; document.getElementById('smoke').before(rest);
  return (G = { cv, gl, ub, vb, loc, rest, g2: rest.getContext('2d') });
}
const dpr = () => Math.min(devicePixelRatio || 1, 2);
function fit(){ const k = dpr(), w = Math.round(innerWidth*k), h = Math.round(innerHeight*k); G.vw = innerWidth; G.vh = innerHeight; if (G.cv.width !== w || G.cv.height !== h){ G.cv.width = w; G.cv.height = h; } }
function load(U, pic){
  const { gl, ub, vb, loc } = G; layOut(U); G.frozen = null;
  gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferSubData(gl.ARRAY_BUFFER, 0, uv); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic); gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform4f(loc.box, sheet.l/innerWidth, sheet.t/innerHeight, sheet.w/innerWidth, sheet.h/innerHeight); gl.uniform2f(loc.px, sheet.w, sheet.h);
  // the closer piece: the middle of the biggest block of words in view
  let at = [.5, .5], most = 0; const rg = document.createRange();
  document.querySelectorAll('main:not([hidden]) .sheet p').forEach(x => { rg.selectNodeContents(x); const q = rg.getBoundingClientRect(), t = Math.max(q.top, 0), z = Math.min(q.bottom, innerHeight), a = q.width*(z - t); if (z > t && a > most){ most = a; at = [(q.left + q.width/2)/innerWidth, (t + z)/2/innerHeight]; } });
  gl.uniform2f(loc.pick, at[0], at[1]); gl.uniform2f(loc.view2, innerWidth, innerHeight);
}
function paint(x, y, e, g){
  const { gl, loc, cv } = G; gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, out); gl.uniform2f(loc.at, x, y); gl.uniform2f(loc.view, G.vw, G.vh); gl.uniform1f(loc.e, e); gl.uniform1f(loc.g, g);
  gl.drawElements(gl.TRIANGLES, NX*NY*6, gl.UNSIGNED_SHORT, 0);
}
// the ball's shadow on the road, h pixels below it: a dark patch where it touches, and a long soft one thrown toward the reader, away from the sun
function shadow(L, h, a){
  const { rest, g2 } = G, k = dpr(), w = L.r*7, ht = L.r*3 + L.reach*1.7, x0 = L.x0 - w/2, y0 = L.y - L.r*2.6, clear = a <= .003;
  if (clear && G.clear) return; G.clear = clear;   // nothing on the road yet: leave the layer alone
  if (rest.width !== Math.round(w*k) || rest.height !== Math.round(ht*k)){ rest.width = Math.round(w*k); rest.height = Math.round(ht*k); }
  const css = `width:${w}px;height:${ht}px;transform:translate(${x0}px,${y0}px)`; if (G.css !== css || rest.style.display === 'none') rest.style.cssText = G.css = css;
  g2.setTransform(k, 0, 0, k, -x0*k, -y0*k); g2.clearRect(x0, y0, w, ht); if (clear) return;
  const blob = (x, y, rx, ry, al, core) => { g2.save(); g2.translate(x, y); g2.scale(rx, ry); const q = g2.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(12,6,1,${al})`); q.addColorStop(core, `rgba(12,6,1,${al*.72})`); q.addColorStop(1, 'rgba(12,6,1,0)'); g2.fillStyle = q; g2.fillRect(-1, -1, 2, 2); g2.restore(); };
  const up = h/L.r, soft = 1 + up*.25, off = Math.min(up*.35, .8)*L.reach;
  for (let i = 0; i < 9; i++){ const t = i/8; blob(L.x, L.y + off + L.reach*t*.8, L.r*mix(.98, L.grow*1.02, t)*soft, L.r*mix(.34, .62, t)*soft, a*mix(.4, .08, t)/(1 + up*.5), .45); }   // cast
  blob(L.x, L.y + L.r*.02, L.r*1.12*soft, L.r*.36*soft, a*.9/(1 + up*2.2), .5);   // contact
  return { x0, y0, w, ht };
}

// ---------- the motion, as one function of time, so it can be run either way ----------
const CR = 1100, FALL = 560, HOP = 270, HOP2 = 170, ROLL = 200, END = CR + FALL + HOP + HOP2 + ROLL;
function pose(t){
  const L = landing(), C = { x: sheet.l + sheet.w/2, y: sheet.t + sheet.h/2 }, R0 = Math.max(L.r*1.5, Math.min(74, Math.min(innerWidth, innerHeight)*.15)), e = ease(clamp(t/CR));
  const f = clamp((t - CR)/FALL), after = clamp((t - CR - FALL)/(END - CR - FALL)), r = mix(R0, L.r, sm(0, 1, f)*.6 + f*f*.4);
  // the mesh stands a little proud of its nominal radius, so it is shaped slightly small
  const roll = f*f*1.9 + (1 - (1 - after)**2)*.75, low = shape(e, r*.86, -.35*e - roll, .5*sm(.25, 1, e) + .22*f + .1*after);
  const drift = (G.frozen == null ? sheet.sy - scrollY : G.frozen)*(1 - e);
  let h = 0; const h1 = t - CR - FALL, h2 = h1 - HOP;   // two soft hops, then it rolls to rest
  if (h1 > 0 && h1 < HOP) h = L.r*.42*4*(h1/HOP)*(1 - h1/HOP); else if (h2 > 0 && h2 < HOP2) h = L.r*.1*4*(h2/HOP2)*(1 - h2/HOP2);
  const ground = L.y - low - h, y = mix(C.y, ground, f*f), x = mix(C.x, L.x, sm(0, 1, f)) - L.r*.35*(1 - after)**2*sm(0, 1, f);
  paint(x, y + drift, e, sm(CR*.45, CR + FALL*.9, t));
  L.x0 = L.x; L.x = x; return { L, up: Math.max(0, ground - y) + h, seen: f*f*f, x, y };
}
function draw(t){ const p = pose(t); return shadow(p.L, p.up, p.seen); }
// the ball at rest is copied into the ground layer
function settle(){ fit(); const r = draw(END), k = G.cv.width/G.vw; G.g2.drawImage(G.cv, r.x0*k, r.y0*k, r.w*k, r.ht*k, r.x0, r.y0, r.w, r.ht); }
// The town's traffic and the campsite (moved out of view, which stops its drawing) hold still for these two seconds: redrawing them takes more than a whole frame, and the paper needs every one.
function hold(on){ body.classList.toggle('papering', on); const f = document.getElementById('farm'); if (!f) return; f.classList.toggle('hold', on); if (!calmM.matches) on ? f.pauseAnimations() : f.unpauseAnimations(); }
async function play(back, first){
  const { cv } = G; let last = null, t = 0;
  hold(true);
  draw(back ? END : 0); cv.style.opacity = ''; cv.style.display = ''; if (first) first();
  await frame(); await frame();   // the cards are swapped for the sheet, and the page has settled, before anything moves
  try { for (;;){ const now = await frame(); if (last !== null) t = Math.min(END, t + Math.min(now - last, 40)); last = now;   // a late frame slows the motion for a moment instead of making it skip
    draw(back ? END - t : t);
    if (t >= END || G.stop) return; } }
  finally { hold(false); }
}

// ---------- the button ----------
const onScreen = x => { const r = x.querySelector('.sheetw').getBoundingClientRect(); return r.width && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; };
function extent(shown){
  const U = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
  shown.forEach(x => { const r = x.querySelector('.sheetw').getBoundingClientRect(); U.l = Math.min(U.l, r.left); U.t = Math.min(U.t, Math.max(r.top, 0)); U.r = Math.max(U.r, r.right); U.b = Math.max(U.b, Math.min(r.bottom, innerHeight)); });
  return shown.length ? U : { l: innerWidth*.2, t: innerHeight*.2, r: innerWidth*.8, b: innerHeight*.8 };
}
const goneAll = (list, on) => list.forEach(x => x.classList.toggle('gone', on));
async function crumple(page, all){
  const shown = all.filter(onScreen), U = extent(shown), sy = scrollY, pic = await picture(page, shown); if (scrollY !== sy) U.t += sy - scrollY, U.b += sy - scrollY;
  G.stop = false; fit(); load(U, pic); if (scrollY !== sy) G.gl.uniform4f(G.loc.box, sheet.l/innerWidth, (sheet.t + scrollY - sy)/innerHeight, sheet.w/innerWidth, sheet.h/innerHeight);
  await play(false, () => goneAll(all, true));
  settle(); await G.cv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in-out' }).finished; G.cv.style.display = 'none';   // it sinks under the smoke
}
async function smooth(page, all){
  const shown = all.filter(onScreen), U = extent(shown), pic = await picture(page, shown);
  G.stop = false; fit(); load(U, pic); draw(END); G.cv.style.display = ''; settle();
  await G.cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-in-out' }).finished;
  await play(true); goneAll(all, false); for (let i = 0; i < 5; i++) await frame(); G.cv.style.display = G.rest.style.display = 'none';
}
// reduced motion (or no WebGL): the cards fade and shrink a touch, and the ball is simply there
async function quiet(page, all, away){
  const ws = all.filter(onScreen).map(x => x.querySelector('.sheetw')), k = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], o = { duration: 220, easing: 'ease-in-out' };
  const fade = (el, a) => el.animate([{ opacity: +!a }, { opacity: +a }], { duration: 180 }).finished;
  if (away){ const pic = G && await picture(page, all.filter(onScreen)), U = extent(all.filter(onScreen)); await Promise.all(ws.map(w => w.animate(k, o).finished)); goneAll(all, true);
    if (G){ fit(); load(U, pic); settle(); await fade(G.rest, true); } }
  else { if (G && G.rest.style.display !== 'none'){ await fade(G.rest, false); G.rest.style.display = 'none'; } goneAll(all, false); await Promise.all(ws.map(w => w.animate([k[1], k[0]], o).finished)); }
}
for (const ev of ['pointerenter', 'focus']) b.addEventListener(ev, prepare);
b.addEventListener('click', async () => {
  if (busy || b.hidden) return; busy = true;
  const away = !body.classList.contains('rolled'), page = document.querySelector('main:not([hidden])'), all = [...page.querySelectorAll('.rollbox')];
  body.classList.toggle('rolled', away); b.setAttribute('aria-pressed', away);
  try { G = setUp(); await (calmM.matches || !G ? quiet(page, all, away) : away ? crumple(page, all) : smooth(page, all)); }
  catch(e){ console.error(e); goneAll(all, away); if (G) G.cv.style.display = 'none'; }
  if (!away && G) G.cv.style.display = G.rest.style.display = 'none';
  b.textContent = away ? 'Read today\u2019s paper' : 'Crumple the paper'; busy = false;
});
// switching pages while the paper is away keeps the other page's cards away too
addEventListener('hashchange', () => { const on = body.classList.contains('rolled'); document.querySelectorAll('.rollbox').forEach(x => x.classList.toggle('gone', on)); if (G){ G.frozen = 0; if (!on) G.stop = true; } });
// the ball keeps its place on the road when the window changes size
addEventListener('resize', () => requestAnimationFrame(() => { if (!busy && sheet && body.classList.contains('rolled') && setUp()) settle(); }));
// fonts, styles and pictures are fetched ahead, so the button answers at once
const ready = () => (window.requestIdleCallback || (f => setTimeout(f, 800)))(() => { pageCSS().catch(() => {}); document.querySelectorAll('.rollbox img[src]').forEach(i => dataURL(i.src)); });
// (on About me, once the campsite is in: the pictures of every page would compete with it)
const later = () => { if (document.getElementById('about').hidden || window.sceneLive) return ready(); let done = false; const go = () => { if (!done){ done = true; ready(); } }; document.addEventListener('scene-live', go, { once: true }); addEventListener('hashchange', go, { once: true }); setTimeout(go, 15000); };
if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true });
}
