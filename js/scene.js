// The three.js campsite on the About me page (an ES module, loaded by js/scene-loader.js as the card comes into view).
// The scene itself is built ahead of time: js/scene-build.js makes it, tools/background/bake_scene.mjs saves it, and this
// file loads it (js/scene-pack.js), draws it and handles looking around, picking, the panels and full screen.
import * as THREE from 'three';
import { pickTier, installShading, makeWorld, governor, LAYER, WIND, flameU } from './scene-fx.js?v=3';
import { openPack, bitmap } from './scene-pack.js?v=3';
{
const stage = document.getElementById('stage'), tip = document.getElementById('tip'), cap = document.getElementById('cap'), load = document.getElementById('load'), note = document.getElementById('load-note');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, query = new URLSearchParams(location.search), BAKE = query.has('bake');
const INFO = {
  tent: ['The tent', 'A two-person A-frame tent with a rain fly and a lantern.'],
  battery: ['Power station', 'A small battery backup that powers the record player, monitor, sports board and mini-fridge.'],
  shelf: ['Bookshelf', 'What I am reading right now.'],
  ddia: ['Designing Data-Intensive Applications, Martin Kleppmann', 'O\u2019Reilly, 2017.'],
  agents: ['Building Applications with AI Agents, Michael Albada', 'O\u2019Reilly, 2025.'],
  meridian: ['Blood Meridian, Cormac McCarthy', 'Vintage International paperback.'],
  bell: ['For Whom the Bell Tolls, Ernest Hemingway', 'Scribner paperback.'],
  eden: ['East of Eden, John Steinbeck', 'Penguin paperback.'],
  player: ['Record player', ''],
  alfredo: ['Alfredo, Freddie Gibbs & The Alchemist', 'One of the favourite records.'],
  bbb: ['beerbongs & bentleys, Post Malone', 'One of the favourite records.'],
  boniver: ['Bon Iver, Bon Iver', 'One of the favourite records.'],
  quietheavydreams: ['Quiet, Heavy Dreams, Zach Bryan', 'One of the favourite records.'],
  mechanicalbull: ['Mechanical Bull, Kings of Leon', 'One of the favourite records.'],
  haveaniceday: ['Have a Nice Day, Treaty Oak Revival', 'One of the favourite records.'],
  fire: ['The campfire', ''],
  chair: ['Camp chairs', 'Four folding chairs.'],
  monitor: ['Small monitor', 'For movie nights.'],
  nocountry: ['No Country for Old Men (2007)', 'Favourite film.'],
  twbb: ['There Will Be Blood (2007)', 'Favourite film.'],
  django: ['Django Unchained (2012)', 'Favourite film.'],
  board: ['Sports analytics screen', 'The 2025 Abu Dhabi GP pole lap, plus NFL trades, standings and playoff seeds. Click it for a close look.'],
  fridge: ['Mini-fridge', ''],
  cooler: ['Cooler', 'Ice and backups.'],
  beer: ['Beers', 'A few bottles.'],
  antiques: ['Antique shelf', 'Film posters, graded comics, Canada at war, a watch collection and early computing.'],
  fmj: ['Full Metal Jacket (1987)', 'US one-sheet, framed.'],
  starwars: ['Star Wars (1977)', 'One-sheet, Style A, first printing, framed.'],
  superman: ['Superman (1978)', 'US one-sheet by Bob Peak, framed.'],
  ms5: ['Marvel Spotlight #5 (1972)', 'First Ghost Rider, in its CGC 9.6 slab.'],
  asm129: ['The Amazing Spider-Man #129 (1974)', 'First Punisher, in its CGC 9.8 slab.'],
  ddaymap: ['D-Day map, "Canadian Assaults"', 'The Canadian landings of 6 June 1944. Canadian War Museum 19980056-271.'],
  bond: ['Victory Bonds poster, "Help Finish the Job"', 'Second World War poster by Franklin Arbuckle. Canadian War Museum 19750317-099.'],
  note5: ['Bank of Canada $5 note, 1937 series', 'Dated January 2, 1937. Source: Bank of Canada.'],
  osborn: ['Victoria Cross medal set, CSM John Osborn', 'Winnipeg Grenadiers, Hong Kong, 19 December 1941. Canadian War Museum 19950061-001.'],
  royaloak: ['Audemars Piguet Royal Oak, Ref. 5402ST', '39 mm steel case with a black Tapisserie dial.'],
  tank: ['Cartier Tank Louis', '18k yellow gold, 23.5 x 30 mm, with blued hands.'],
  pocketwatch: ['Waltham pocket watch, about 1901', '14k gold, 48.5 mm, white enamel dial and blued spade hands.'],
  byte: ['BYTE, issue #1, September 1975', 'The first issue of the small systems journal.'],
  punchcard: ['IBM 5081 punch card', 'A blank 80-column card.'],
  i4004: ['Intel C4004, 1971', 'The first commercial microprocessor, in white ceramic with gold pins. Shown true to size.']
};
const HOVER = { board: 'Sports news' };   // hover labels that differ from the caption's title
function say(id){ const i = INFO[id]; if(!i) return; cap.innerHTML = ''; const b = document.createElement('b'); b.textContent = i[0]; cap.append(b); if (i[1]){ const s = document.createElement('span'); s.textContent = i[1]; cap.append(s); } }

start().catch(e => { console.error(e); note.textContent = 'The 3D scene could not load here.'; load.classList.add('off'); });

async function start(){
const T = THREE;
let renderer;
try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch(e) { note.textContent = 'This browser cannot show the 3D scene.'; load.classList.add('off'); return; }
const Q = pickTier(renderer);   // quality tier: which of the heavier effects this machine gets (see scene-fx.js)
renderer.setPixelRatio(+query.get('dpr') || Math.min(devicePixelRatio, window.sceneSet === 'lo' ? Math.max(1.5, Q.dpr) : Q.dpr));
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0; renderer.autoClear = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;   // soft-filtered in r188 (PCFSoftShadowMap is deprecated)
renderer.debug.checkShaderErrors = BAKE;   // asking for errors would stop the page until each shader is built
const ASSET = 'assets/scene/', aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const DESCP = fetch(ASSET + 'descriptions.json?v=2').then(r => r.ok ? r.json() : null).catch(() => null);
const SUN = new T.Vector3(0.14, 0.1, -1).normalize();        // where the disc sits in the sky
const SUNL = new T.Vector3(0.14, 0.2, -1).normalize();       // the light itself comes from the bright sky just above the disc: long shadows, but not endless ones
installShading(SUNL);
const cam = new T.PerspectiveCamera(42, 2, 0.1, 900); cam.position.set(0, 1.55, 6.6); cam.lookAt(0, 1.05, 0);

// ---------- the scene: baked, or built here if the baked files cannot be used ----------
let scene, W, pond, named, ready, held = null, late = null, full = [];
try { if (BAKE || query.has('build')) throw 0; await baked(); }
catch(e){ if (e) console.warn('Baked scene unavailable, building it here.', e); await built(); }

async function baked(){
  const noise = new T.DataTexture(new Uint8Array(4), 1, 1); W = makeWorld({ renderer, scene: null, Q, SUN, noise, calm });
  const set = window.sceneSet || 'hi', pack = await openPack(ASSET + 'baked/', set, { SUN, W, aniso, ready: list => list.forEach(t => renderer.initTexture(t)) });
  late = pack.late; scene = pack.scene; W.setScene(scene); pond = pack.water; named = n => pack.names[n] || []; W.U.uContact.value = pack.loose('contact');
  scene.fog = new T.Fog(0x8a3e1c, 24, 150); scene.environmentIntensity = .42; scene.environmentRotation.set(0, Math.PI*.65, 0);
  // the light from the sky: its shaders and everyone else's are built against an empty map of the right size, filled when the picture is in
  const pm = new T.PMREMGenerator(renderer), blank = new T.DataTexture(new Uint16Array(1024*512*4), 1024, 512, T.RGBAFormat, T.HalfFloatType); blank.flipY = true; blank.mapping = T.EquirectangularReflectionMapping; blank.minFilter = blank.magFilter = T.LinearFilter; blank.needsUpdate = true;
  const env = pm.fromEquirectangular(blank); scene.environment = env.texture;
  if (pond.rt){ const h = pack.list.held; held = { t: pack.loose('reflect', { generateMipmaps: false, minFilter: T.LinearFilter, colorSpace: T.SRGBColorSpace }), k: h.k, m: h.m }; pond.hold(held); }
  full = pack.textures.filter(t => pack.list.full[t.userData.key]).map(t => ({ t, file: pack.list.full[t.userData.key], size: 0 }));
  ready = Promise.all([pack.shapes, pack.pictures.then(got => {
    blank.image.data.set(unpackSky(got.env, pack.list.sky)); blank.needsUpdate = true; pm.fromEquirectangular(blank, env); blank.dispose(); pm.dispose();
    const px = pixels(got.ruffle), n = got.ruffle.height, d = new Uint8Array(n*n*4); for (let i = 0; i < n*n; i++){ const x = i % n, y = (i/n) | 0, a = (y*n*2 + x)*4, b = a + n*4; d[i*4] = px[a]; d[i*4 + 1] = px[a + 1]; d[i*4 + 2] = px[a + 2]; d[i*4 + 3] = px[b]; }
    const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; W.U.uNoise.value = t; })]);
}
async function built(){
  const { buildScene } = await import('./scene-build.js?v=3'), b = await buildScene({ renderer, Q, calm, SUN, SUNL }); ({ scene, W, pond } = b); W.setScene(scene);
  const by = {}; scene.traverse(o => { if (o.name) (by[o.name] || (by[o.name] = [])).push(o); }); named = n => by[n] || []; ready = Promise.resolve(); if (BAKE){ const { packScene } = await import('./scene-pack.js?v=3'); window.bake = { ...b, renderer, T, cam, Q, packed: packScene(scene, { level: pond.level }, b.ripple) }; }
}
function pixels(im){ const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }
// the sky's light is kept as an ordinary picture on a logarithmic scale: [strongest light, detail in the shadows]
function unpackSky(im, [max, fine]){ const px = pixels(im), out = new Uint16Array(px.length), L = Uint16Array.from({ length: 256 }, (_, i) => T.DataUtils.toHalfFloat((Math.pow(1 + max*fine, i/255) - 1)/fine)), one = T.DataUtils.toHalfFloat(1); for (let i = 0; i < px.length; i += 4){ out[i] = L[px[i]]; out[i + 1] = L[px[i + 1]]; out[i + 2] = L[px[i + 2]]; out[i + 3] = one; } return out; }

// ---------- parts of it the page moves ----------
const one = n => named(n)[0], sky = one('sky'), bed = one('bed'), scr = one('scr'), boardScr = one('boardScr'), lcdScr = one('lcdScr'), lamp = one('lamp'), glow = one('glow'), fireL = one('fireL'), sparks = one('sparks'), sunL = one('sunL'), flames = named('flame'), smoke = named('smoke');
let charM; const pick = []; scene.traverse(o => { if (o.userData.id) pick.push(o); if (o.material && o.material.name === 'char') charM = o.material; });
const sparkG = sparks.geometry, sv = sparks.userData.sv, FIRE_CD = fireL.intensity; sunL.shadow.mapSize.set(Q.shadow, Q.shadow);
scene.updateMatrixWorld(true); stage.prepend(renderer.domElement);

// ---------- shaders: all built side by side by the graphics driver while the downloads finish ----------
const bloom = W.bloom(), extra = []; let bloomOn = !!bloom, block;
if (bloom){
  // everything that can stand in front of a light, as one plain black shape (filled in below, once the shapes are here)
  block = new T.Mesh(new T.BufferGeometry(), bloom.black); block.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(0), 3)); block.layers.set(LAYER.solid); block.raycast = () => {}; extra.push(block);
  // stand-ins that share the real objects' shapes, seen only by the bloom pass
  const lit = (o, color, map = null) => { const g = new T.Mesh(o.geometry, new T.MeshBasicMaterial({ color, map, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); g.raycast = () => {}; g.layers.set(LAYER.glow); o.add(g); extra.push(g); };
  flames.forEach(f => f.layers.enable(LAYER.glow)); bed.layers.enable(LAYER.glow);
  lit(scr, 0x3a3a3a, scr.material.emissiveMap); if (boardScr.material.emissiveMap) lit(boardScr, 0x303030, boardScr.material.emissiveMap); lit(lcdScr, 0x909090, lcdScr.material.map); lit(lamp, 0xffb45a);
  glow.material.userData.k = .45;   // the painted halo steps back where real bloom takes over
}
const only = list => ({ traverse: f => list.forEach(f), traverseVisible(){} });
const shaders = [renderer.compileAsync(scene, cam)];
if (bloom){ renderer.setRenderTarget(bloom.mask); shaders.push(renderer.compileAsync(only([...extra, ...flames, bed]), cam, scene)); bloom.compile(shaders); renderer.setRenderTarget(null); }
performance.mark('scene-shaders-started');
await Promise.all([ready.then(() => performance.mark('scene-downloaded')), ...shaders.map(p => p.then(() => performance.mark('scene-shaders-ready')))]);
scene.updateMatrixWorld(true);
if (bloom){ let n = 0; const list = [], v = new T.Vector3(); scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !flames.includes(o) && o !== sky && !o.userData.flat && o.name !== 'pondTop' && !extra.includes(o) && !o.material.transparent){ list.push(o); n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; } });
  const P = new Float32Array(n*3); let k = 0; for (const o of list){ const p = o.geometry.attributes.position, ix = o.geometry.index, c = ix ? ix.count : p.count; for (let i = 0; i < c; i++){ v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); P[k++] = v.x; P[k++] = v.y; P[k++] = v.z; } }
  block.geometry.setAttribute('position', new T.BufferAttribute(P, 3)); scene.add(block); }
const DESC = await DESCP; for (const [id, d] of Object.entries(DESC || {})) if (INFO[id] && d.title) INFO[id][0] = d.title;   // one name everywhere: tooltip, caption, panel

// ---------- artwork: small copies come with the scene, the full pictures only when something is seen large enough to need them ----------
full.forEach(a => { a.size = Math.max(a.t.image.width, a.t.image.height); a.on = []; }); scene.traverse(o => { const m = o.material; if (m && !extra.includes(o)) full.forEach(a => { if (m.map === a.t || m.emissiveMap === a.t) a.on.push(o); }); });
const ball = new T.Sphere(), eye = new T.Vector3();
function sharpen(from = cam.position){ const k = renderer.domElement.height/(2*Math.tan(cam.fov*Math.PI/360));
  full = full.filter(a => { const big = a.on.some(o => { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); return ball.radius*1.7/Math.max(.05, eye.copy(ball.center).distanceTo(from))*k > a.size && Math.abs(ball.center.x - from.x) < 3.2*Math.max(1, cam.aspect); }); if (big) fetchFull(a); return !big; }); }
async function fetchFull(a){ try { const r = await fetch(ASSET + a.file); if (!r.ok) return; const im = await bitmap(await r.blob()); a.t.dispose(); a.t.source.data = im; a.t.needsUpdate = true; } catch(e){} }   // the small copy simply stays
// ---------- camera, panning, picking ----------
let camX = 0, goal = 0, range = 8;
function resize(){ const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); const half = Math.tan(cam.fov*Math.PI/360) * cam.aspect * 6.6; range = Math.max(.4, 6.2 - half*.8); goal = Math.max(-range, Math.min(range, goal)); }
const ro = new ResizeObserver(resize); ro.observe(stage); resize();
const clamp = v => Math.max(-range, Math.min(range, v));
let drag = null, moved = false;
stage.addEventListener('pointerdown', e => { if (e.target.closest('.panel')) return; drag = { x: e.clientX, g: goal }; moved = false; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', e => {
  if (drag){ const dx = e.clientX - drag.x; if (Math.abs(dx) > 5){ moved = true; stage.classList.add('drag'); hide(); } if (moved && !focus.id) goal = clamp(drag.g - dx * (2 * range + 14) / stage.clientWidth * .9); return; }
  if (e.target.closest('.panel')) return hide();
  const hit = hitAt(e); if (hit){ const r = stage.getBoundingClientRect(); tip.textContent = HOVER[hit] || INFO[hit][0]; tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px'; tip.style.opacity = 1; stage.classList.add('hot'); } else hide();
});
stage.addEventListener('pointerup', e => { if (drag && !moved){ const hit = hitAt(e); if (hit && openPanel(hit)) say(hit); else if (hit && !focus.id){ say(hit); const g = pick.find(p => p.userData.id === hit); if (g) goal = clamp(new T.Vector3().setFromMatrixPosition(g.matrixWorld).x); } } drag = null; stage.classList.remove('drag'); });
stage.addEventListener('pointercancel', () => { drag = null; stage.classList.remove('drag'); });   // a finger that turned out to be scrolling the page
stage.addEventListener('pointerleave', hide);
stage.addEventListener('wheel', e => { if (!focus.id && Math.abs(e.deltaX) > Math.abs(e.deltaY)){ e.preventDefault(); goal = clamp(goal + e.deltaX * .01); } }, { passive: false });
stage.addEventListener('keydown', e => { if (focus.id) return; if (e.key === 'ArrowLeft'){ goal = clamp(goal - 2.5); e.preventDefault(); } if (e.key === 'ArrowRight'){ goal = clamp(goal + 2.5); e.preventDefault(); } });
document.getElementById('prev').onclick = () => { closePanel(); goal = clamp(goal - 3.5); };
document.getElementById('next').onclick = () => { closePanel(); goal = clamp(goal + 3.5); };
const sceneEl = stage.closest('.scene'), fullBtn = document.getElementById('full');
const isFull = () => document.fullscreenElement === sceneEl || sceneEl.classList.contains('full');
const markFull = () => { const f = isFull(); fullBtn.textContent = f ? 'Exit full screen' : 'Full screen'; fullBtn.setAttribute('aria-pressed', f); resize(); };
fullBtn.onclick = async () => {
  if (isFull()){ if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch(e){} } sceneEl.classList.remove('full'); document.body.style.overflow = ''; markFull(); return; }
  try { await sceneEl.requestFullscreen(); } catch(e){ sceneEl.classList.add('full'); document.body.style.overflow = 'hidden'; }
  markFull(); stage.focus();
};
document.addEventListener('fullscreenchange', markFull);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sceneEl.classList.contains('full')){ sceneEl.classList.remove('full'); document.body.style.overflow = ''; markFull(); } });
function hide(){ tip.style.opacity = 0; stage.classList.remove('hot'); }
// ---------- click to expand: the camera moves in on an object and a panel opens over the card ----------
// Titles and texts live in assets/scene/descriptions.json. The page's own camera position (camX, goal) is never touched,
// so closing the panel returns to exactly the same view.
const panelEl = document.getElementById('panel'), pTitle = document.getElementById('panel-title'), pText = document.getElementById('panel-text'), pBack = document.getElementById('panel-back');
const PANEL_IDS = ['monitor', 'nocountry', 'twbb', 'django', 'fmj', 'starwars', 'superman', 'ms5', 'asm129', 'shelf', 'antiques', 'player', 'alfredo', 'bbb', 'boniver', 'quietheavydreams', 'mechanicalbull', 'haveaniceday'];
const BOOKS = ['ddia', 'agents', 'meridian', 'bell', 'eden'], INSIDE = ['ddaymap', 'bond', 'note5', 'osborn', 'royaloak', 'tank', 'pocketwatch', 'byte', 'punchcard', 'i4004'], ONTOP = ['fmj', 'starwars', 'superman', 'ms5', 'asm129'];
const panelFor = id => BOOKS.includes(id) ? 'shelf' : INSIDE.includes(id) ? 'antiques' : PANEL_IDS.includes(id) || id === 'board' ? id : null;
const focus = { id: null, target: null, k: 0, pos: new T.Vector3(), quat: new T.Quaternion(), fromPos: new T.Vector3(), fromQuat: new T.Quaternion(), move: 1 };
// where the camera stands to see `target` head-on, filling the part of the card the panel leaves free
function aim(target){
  const ids = target === 'antiques' ? ['antiques', ...INSIDE, ...ONTOP] : target === 'shelf' ? ['shelf', ...BOOKS] : [target], gs = pick.filter(p => ids.includes(p.userData.id)), main = gs.find(g => g.userData.id === target);
  const q = main.getWorldQuaternion(new T.Quaternion()), inv = q.clone().invert(), b = new T.Box3(), v = new T.Vector3();
  gs.forEach(g => g.traverse(o => { if (o.isMesh && (target !== 'board' || o === boardScr)){ const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyQuaternion(inv)); } }));
  const size = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3()); c.z = b.max.z; c.applyQuaternion(q);
  const w = stage.clientWidth, h = stage.clientHeight, narrow = w < 760, bare = target === 'board', tan = Math.tan(cam.fov*Math.PI/360), asp = w/h;
  const books = target === 'shelf', fw = bare || narrow || books ? 1 : .62, fh = books ? (narrow ? (h < 460 ? .3 : .42) : h < 400 ? .3 : .54) : bare || !narrow ? 1 : target === 'monitor' ? .48 : .58, pad = bare ? 1.01 : 1.14;
  const dist = Math.max(.125, size.y*pad/(2*tan*fh), size.x*pad/(2*tan*asp*fw));
  const f = new T.Vector3(0, 0, 1).applyQuaternion(q); if (!bare && !ONTOP.includes(target)) f.y += target === 'player' ? .55 : target === 'shelf' ? .5 : .1; f.normalize();
  const m = new T.Matrix4().lookAt(f, new T.Vector3(), new T.Vector3(0, 1, 0)); focus.quat.setFromRotationMatrix(m);
  focus.pos.copy(c).addScaledVector(f, dist).add(new T.Vector3((1 - fw)*tan*asp*dist, -(1 - fh)*tan*dist, 0).applyQuaternion(focus.quat)); focus.pos.y = Math.max(.12, focus.pos.y);
}
// Two panels hold a gallery: the monitor's posters (one row that scrolls) and the bookshelf's covers (two sections).
// Clicking a cover shows it alone with its title; Back and Esc return to the covers, and from there close the panel.
const pGal = document.getElementById('panel-gal'); let single = false, backTo = null;
const el = (tag, cls, props = {}) => Object.assign(document.createElement(tag), { className: cls }, props);
const setText = t => { pText.textContent = t || ''; pText.hidden = !t; };   // no text, no gap
function fill(id, d){ const g = d.posters ? 'reel' : d.sections ? 'books' : ''; single = false;
  panelEl.classList.toggle('reel', g === 'reel'); panelEl.classList.toggle('books', g === 'books'); panelEl.classList.toggle('list', !!g); panelEl.classList.remove('one'); pGal.replaceChildren(); pGal.hidden = !g; panelEl.scrollTop = 0;
  pTitle.textContent = d.panel || d.title || INFO[id][0]; setText(g ? '' : d.description);
  const cover = it => { const b = el('button', 'cover', { type: 'button', title: it.title }); b.append(el('img', '', { src: ASSET + it.image, alt: it.title, draggable: false })); b.onclick = () => showOne(id, d, it, b); return b; };
  if (g === 'books') d.sections.forEach(s => { const sec = el('section', 'sec'), row = el('div', 'row'); sec.append(el('h4', '', { textContent: s.title }), row); row.append(...s.books.map(cover)); pGal.append(sec); });
  if (g === 'reel'){ const row = el('div', 'row'), prev = el('button', 'step', { type: 'button', textContent: '\u2039' }), next = el('button', 'step', { type: 'button', textContent: '\u203a' }); prev.setAttribute('aria-label', 'Scroll left'); next.setAttribute('aria-label', 'Scroll right'); row.append(...d.posters.map(cover)); pGal.append(prev, row, next); reel(row, prev, next); } }
function reel(row, prev, next){
  const ends = () => { prev.disabled = row.scrollLeft < 2; next.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 2; }, by = d => row.scrollBy({ left: d, behavior: calm ? 'auto' : 'smooth' });
  prev.onclick = () => by(-row.clientWidth*.7); next.onclick = () => by(row.clientWidth*.7); row.addEventListener('scroll', ends); new ResizeObserver(ends).observe(row); row.querySelectorAll('img').forEach(i => i.addEventListener('load', ends));
  row.addEventListener('wheel', e => { e.preventDefault(); row.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY)*(e.deltaMode ? 30 : 1); }, { passive: false });
  let from = null, pulled = false;   // drag with the mouse; touch scrolls the row natively
  row.addEventListener('pointerdown', e => { pulled = false; if (e.pointerType === 'mouse' && !e.button) from = { x: e.clientX, s: row.scrollLeft }; });
  row.addEventListener('pointermove', e => { if (!from) return; const dx = e.clientX - from.x; if (!pulled && Math.abs(dx) > 5){ pulled = true; row.setPointerCapture(e.pointerId); row.classList.add('drag'); } if (pulled) row.scrollLeft = from.s - dx; });
  const drop = () => { from = null; row.classList.remove('drag'); }; row.addEventListener('pointerup', drop); row.addEventListener('pointercancel', drop); row.addEventListener('pointerleave', () => { if (!pulled) drop(); });
  row.addEventListener('click', e => { if (pulled){ pulled = false; e.preventDefault(); e.stopPropagation(); } }, true); }
function showOne(id, d, it, from){ const row = from.parentElement; backTo = { kids: [...pGal.childNodes], from, row, at: row.scrollLeft, title: pTitle.textContent }; single = true;
  panelEl.classList.replace('list', 'one'); pTitle.textContent = it.title; setText(it.text); pGal.replaceChildren(el('img', 'shown', { src: ASSET + it.image, alt: '' })); pBack.focus({ preventScroll: true }); }
function goBack(){ if (!single) return closePanel(); single = false; panelEl.classList.replace('one', 'list'); pTitle.textContent = backTo.title; setText(''); pGal.replaceChildren(...backTo.kids); backTo.row.scrollLeft = backTo.at; backTo.from.focus({ preventScroll: true }); }
const shapeCard = () => { stage.classList.toggle('narrow', stage.clientWidth < 760); stage.classList.toggle('short', stage.clientWidth >= 760 && stage.clientHeight < 400); };   // short: a phone on its side
function openPanel(hit){
  const id = panelFor(hit); if (!id) return false;
  const first = !focus.id; focus.fromPos.copy(cam.position); focus.fromQuat.copy(cam.quaternion); focus.move = calm ? 1 : 0; focus.id = id; focus.target = INSIDE.includes(hit) ? hit : id;
  shapeCard(); aim(focus.target); sharpen(focus.pos);
  const d = (DESC && DESC[id]) || {}; fill(id, d);
  panelEl.classList.toggle('bare', id === 'board'); panelEl.hidden = false; stage.classList.add('open'); hide();
  if (first){ pBack.focus({ preventScroll: true }); if (document.fullscreenElement && navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {}); }
  return true;
}
function closePanel(){
  if (!focus.id) return; focus.id = focus.target = null; focus.fromPos.copy(cam.position); focus.fromQuat.copy(cam.quaternion); focus.move = calm ? 1 : 0;
  panelEl.hidden = true; stage.classList.remove('open'); if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); stage.focus({ preventScroll: true });
}
pBack.onclick = goBack;
// Esc goes back a step, then closes the panel; only the next Esc leaves full screen
document.addEventListener('keydown', e => { if (e.key === 'Escape' && focus.id){ e.preventDefault(); e.stopImmediatePropagation(); goBack(); } }, true);
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) closePanel(); });
addEventListener('hashchange', closePanel); document.getElementById('roll').addEventListener('click', closePanel, true);
new ResizeObserver(() => { if (focus.id){ shapeCard(); aim(focus.target); } }).observe(stage);
const homeP = new T.Vector3(), homeQ = new T.Quaternion();
function applyFocus(dt){   // called once a frame, after the normal camera has been placed
  if (focus.move < 1) focus.move = Math.min(1, focus.move + Math.min(dt, .3)/.9);
  if (!focus.id && focus.move >= 1) return;
  const t = focus.move, e = t*t*(3 - 2*t); homeP.copy(focus.id ? focus.pos : cam.position); homeQ.copy(focus.id ? focus.quat : cam.quaternion);
  cam.position.lerpVectors(focus.fromPos, homeP, e); cam.quaternion.slerpQuaternions(focus.fromQuat, homeQ, e);
}
const ray = new T.Raycaster(), ndc = new T.Vector2();
function hitAt(e){ const r = stage.getBoundingClientRect(); ndc.set((e.clientX - r.left)/r.width*2 - 1, -(e.clientY - r.top)/r.height*2 + 1); ray.setFromCamera(ndc, cam); const h = ray.intersectObjects(pick, true)[0]; if (!h) return null; let o = h.object; while (o && !o.userData.id) o = o.parent; return o ? o.userData.id : null; }

const timer = new T.Timer(); timer.connect(document);
function frame(){
  timer.update(); const t = timer.getElapsed();
  if (!calm) WIND.value = t;   // reduced motion: the grass stands still
  if (!isFinite(goal) || !isFinite(camX)) { goal = 0; camX = 0; }
  camX += (goal - camX) * (calm ? 1 : .08);
  cam.position.set(camX, 1.55, 6.6); cam.lookAt(camX, 1.05, 0); applyFocus(timer.getDelta());
  sky.position.copy(cam.position);
  if (!calm){
    flameU.t.value = t;
    flames.forEach((f, i) => { const k = 1 + Math.sin(t*7 + i*1.7)*.06 + Math.sin(t*17 + i)*.03; f.scale.set(1, k, 1); });
    fireL.intensity = FIRE_CD * (1 + Math.sin(t*11)*.1 + Math.sin(t*23.7)*.06 + Math.sin(t*5.3)*.05);
    charM.emissiveIntensity = .75 + Math.sin(t*2.3)*.15 + Math.sin(t*7.1)*.08;
    glow.material.opacity = (.62 + Math.sin(t*9)*.07)*(bloomOn ? glow.material.userData.k : 1); pond.fire.value = fireL.intensity/FIRE_CD; W.U.uT.value = t;
    const a = sparkG.attributes.position;
    for (let i = 0; i < sv.length; i++){ let y = a.getY(i) + sv[i]*.012; if (y > 2.4){ y = .4; a.setX(i, (Math.random()-.5)*.3); a.setZ(i, .6 + (Math.random()-.5)*.3); } a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t*3 + i)*.002); }
    a.needsUpdate = true;
    smoke.forEach(s => { const r = s.userData.r, p = (s.userData.p + t*.05) % 1, wind = .55 + .45*Math.sin(t*.45);   // same gusts as the grass
      s.position.set(Math.sin(p*5 + r*9)*.08*(1 - p) + p*p*.4*wind, .5 + p*1.15, -p*.2 + (r - .5)*.08); const sc = .18 + p*.5 + r*.12; s.scale.set(sc, sc, 1);
      s.material.opacity = Math.pow(Math.sin(p*Math.PI), 1.3) * (.3 - p*.2); s.material.rotation = p*(1.5 + r) + r*6; });
  }
  draw(); pace(timer.getDelta());
}
function draw(){
  pond.reflect(cam); if (bloomOn) bloom.draw(cam);
  renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, cam); if (bloomOn) bloom.over();
}
const pace = governor(Q, step => { if (step === 1 && renderer.getPixelRatio() > 1){ renderer.setPixelRatio(1); resize(); } else { bloomOn = false; Q.every = 30; W.U.uCaus.value = 0; } });
// nothing that casts a shadow moves (the sun is fixed, grass and flames don't cast), so the sun's shadow map is drawn once
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
cam.position.set(0, 1.55, 6.6); cam.lookAt(0, 1.05, 0); resize(); sky.position.copy(cam.position);
renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, cam);   // the full view first: the one-off sun shadow map only draws what this camera can see
draw();
await finished(renderer.getContext());   // the still goes only when the graphics card has the first frame done
// render only while the card is on screen (and its page is showing)
let running = false;
const run = on => { if (on === running) return; running = on; renderer.setAnimationLoop(on ? frame : null); };
new IntersectionObserver(([en]) => run(en.isIntersecting)).observe(stage);
performance.mark('scene-live'); window.sceneLive = true; document.dispatchEvent(new Event('scene-live'));
load.classList.add('out'); setTimeout(() => load.remove(), 600);   // the still fades into the live scene
// the last few shapes; the sun's shadow map is redrawn once, from a full view, with them in it
if (late) late().then(() => { scene.traverse(o => { if (o.geometry) o.geometry.boundingSphere = null; }); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(null); renderer.render(scene, cam); if (running) draw(); }).catch(() => {});
setInterval(() => { if (running && full.length) sharpen(); }, 400);
if (held){ renderer.setRenderTarget(pond.rt); const c = renderer.compileAsync(scene, pond.rc); renderer.setRenderTarget(null); await c; pond.release(); held.t.dispose(); }   // the pond's live reflection takes over from its picture
}
async function finished(gl){ if (!gl.fenceSync) return; const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let i = 0; i < 400; i++){ const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; await new Promise(f => setTimeout(f, 8)); } gl.deleteSync(s); }
}
