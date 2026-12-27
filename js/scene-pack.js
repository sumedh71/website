// Reads the baked campsite (assets/scene/baked/, written by tools/background/bake_scene.mjs) back into three.js objects.
//   scene-hi|lo.pack   the finished scene: first a list of its objects, materials and textures, then its shapes
//   late-hi|lo.pack    the shapes of a few tiny, intricate things (the watches, the chip), fetched after the first frame
//   tex-hi|lo.pack     every picture the first frame needs, small copies of the big artwork included
// Both are read while they download: the materials exist, and their shaders are being built, before the shapes and
// pictures have arrived. packScene() writes the first file and lives here so that both ends of the format sit together.
import * as T from 'three';
import { tune, addWind, flameMat, skyMaterial, cloudMaterial, woodsMaterial } from './scene-fx.js?v=3';
import { unpack, gunzip } from './scene-shapes.js?v=3';

// ---------- what is stored ----------
const TYPES = { S: T.MeshStandardMaterial, B: T.MeshBasicMaterial, L: T.MeshLambertMaterial, P: T.PointsMaterial, R: T.SpriteMaterial };
const COLORS = ['color', 'emissive'], MAPS = ['map', 'normalMap', 'roughnessMap', 'aoMap', 'emissiveMap'];
const PLAIN = ['roughness', 'metalness', 'opacity', 'transparent', 'side', 'depthWrite', 'alphaTest', 'vertexColors', 'toneMapped', 'fog', 'envMapIntensity', 'emissiveIntensity', 'blending', 'size'];
const FLAGS = ['castShadow', 'receiveShadow', 'frustumCulled', 'renderOrder', 'visible'];
const LIGHTS = { HemisphereLight: 1, DirectionalLight: 1, PointLight: 1 };
// numbers are kept as whole steps between each column's smallest and largest value: 255 for colours, 8191 for anything up to
// 8 m across (a millimetre at worst, far less on small things), 65535 for the rest
const LATE = ['royaloak', 'tank', 'pocketwatch', 'i4004'], steps = r => r > 8 ? 65535 : 8191;
const zig = v => v >= 0 ? v*2 : -v*2 - 1;

// ---------- writing (bake only) ----------
export function packScene(root, extra, ripple){
  const mats = [], matId = new Map(), geos = [], geoId = new Map(), texs = [], texId = new Map(), pics = new Map(), body = [[], [], []], after = [[], [], []]; let [wide, tall, byte] = body;
  const base = {}; for (const k in TYPES) base[k] = new TYPES[k]();
  const arr = v => v.toArray().map(x => +x.toPrecision(9));
  function texture(t){
    let key = t.userData.key || t.userData.file; if (!key){ const src = t.source.uuid; key = pics.get(src) || 'made_' + pics.size; pics.set(src, key); } if (!pics.has(key)) pics.set(key, t);
    const d = JSON.stringify([key, t.colorSpace === T.SRGBColorSpace ? 1 : 0, t.wrapS === T.RepeatWrapping ? 1 : 0, ...arr(t.repeat)]); if (!texId.has(d)){ texId.set(d, texs.length); texs.push(JSON.parse(d)); } if (!pics.get(key + '!')) pics.set(key + '!', t); return texId.get(d); }
  function material(m){
    if (matId.has(m)) return matId.get(m); let d;
    if (m.userData.sp) d = { sp: m.userData.sp };
    else { const k = Object.keys(TYPES).find(k => base[k].type === m.type); if (!k) throw new Error('cannot store ' + m.type); d = { t: k }; const b = base[k];
      COLORS.forEach(n => { if (m[n] && !m[n].equals(b[n])) d[n] = arr(m[n]); }); PLAIN.forEach(n => { if (m[n] !== undefined && m[n] !== b[n]) d[n] = m[n]; }); MAPS.forEach(n => { if (m[n]) d[n] = texture(m[n]); });
      if (m.normalScale && (m.normalScale.x !== 1 || m.normalScale.y !== 1)) d.ns = arr(m.normalScale);
      const def = Object.keys(m.defines || {}).filter(n => !['STANDARD', 'GRIME', 'THIN'].includes(n)); if (def.length) d.def = def; if (m.userData.gt) d.gt = arr(m.userData.gt); if (m.userData.hook) d.hook = m.userData.hook; }
    if (m.name) d.n = m.name; matId.set(m, mats.length); mats.push(d); return matId.get(m); }
  // columns of numbers, each step stored as its difference from the last
  function column(n, get, bits, out, N = 0){ let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++){ const v = get(i); if (v < lo) lo = v; if (v > hi) hi = v; } N = bits === 8 ? 255 : N || steps(hi - lo); const k = hi > lo ? N/(hi - lo) : 0; const q = new Int32Array(n); for (let i = 0; i < n; i++) q[i] = Math.round((get(i) - lo)*k); out.push(q); return [lo, k ? (hi - lo)/N : 0]; }
  const emit = (q, bits) => { let p = 0; for (const v of q){ let d = v - p; p = v; if (bits === 8){ byte.push(d & 255); continue; } d = (d << 16) >> 16; const z = zig(d); wide.push(z & 255); tall.push(z >> 8); } };
  // unit normals as two numbers (an octahedron unfolded onto a square)
  const oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x/s, v = y/s; if (z < 0){ const a = (1 - Math.abs(v))*(u < 0 ? -1 : 1), b = (1 - Math.abs(u))*(v < 0 ? -1 : 1); u = a; v = b; } return [Math.round((u + 1)*1023), Math.round((v + 1)*1023)]; };
  function geometry(g, late){
    if (geoId.has(g)) return geoId.get(g); [wide, tall, byte] = late ? after : body; const A = g.attributes, n = A.position.count, d = { n, a: {} }; if (late) d.late = 1;
    if (g.userData.grid){ const q = []; d.grid = 1; d.y = column(n, i => A.position.getY(i), 16, q); emit(q[0], 16); }
    else {
      const cols = [], bits = [], names = Object.keys(A).filter(k => k !== 'normal' && !(k === 'uv' && A.depth)).sort();
      for (const k of names){ const a = A[k], b = k === 'color' || k === 'aC' ? 8 : 16; d.a[k] = Array.from({ length: a.itemSize }, (_, c) => { bits.push(b); return column(n0(a), i => a.getComponent(i, c), b, cols); }); }
      if (A.normal){ const u = new Int32Array(n), v = new Int32Array(n); for (let i = 0; i < n; i++) [u[i], v[i]] = oct(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); cols.push(u, v); bits.push(16, 16); d.nor = 1; }
      if (g.isInstancedBufferGeometry){ d.each = g.instanceCount; d.ix = [...g.index.array]; cols.forEach((q, i) => emit(q, bits[i])); }
      else { // corners that are alike in every way are kept once
        const seen = new Map(), idx = [], first = [], src = g.index ? g.index.array : null, m = src ? src.length : n;
        for (let j = 0; j < m; j++){ const i = src ? src[j] : j; let key = ''; for (const q of cols) key += q[i] + ','; let id = seen.get(key); if (id === undefined){ id = first.length; seen.set(key, id); first.push(i); } idx.push(id); }
        d.n = first.length; d.i = idx.length; cols.forEach((q, c) => emit(first.map(i => q[i]), bits[c])); let top = 0; for (const id of idx){ const z = top - id; wide.push(z & 255); tall.push(z >> 8); if (!z) top++; } if (d.n > 65535) throw new Error('mesh too large'); } }
    geoId.set(g, geos.length); geos.push(d); return geoId.get(g); }
  const n0 = a => a.count;
  function node(o, id){
    const d = {}; id = o.userData.id || id; if (o.name) d.n = o.name; if (o.userData.id) d.id = o.userData.id;
    if (o.position.lengthSq()) d.p = arr(o.position); if (Math.abs(o.quaternion.w - 1) > 1e-12) d.q = o.quaternion.toArray(); if (o.scale.x !== 1 || o.scale.y !== 1 || o.scale.z !== 1) d.s = arr(o.scale);
    if (o.layers.mask !== 1 && !o.isLight) d.y = o.layers.mask; if (o.userData.flat) d.flat = 1; if (Object.hasOwn(o, 'raycast')) d.nr = 1; if (o.userData.sv) d.sv = o.userData.sv; if (o.name === 'smoke') d.sm = [o.userData.p, o.userData.r];
    const def = new T.Object3D(); FLAGS.forEach(f => { if (o[f] !== def[f]) d[f] = o[f]; });
    if (LIGHTS[o.type]){ d.t = o.type; d.c = arr(o.color); d.k = o.intensity; if (o.groundColor) d.g = arr(o.groundColor); if (o.isPointLight) d.r = [o.distance, o.decay]; if (o.castShadow){ const s = o.shadow, c = s.camera; d.sh = [s.radius, s.bias, s.normalBias, c.left, c.right, c.top, c.bottom, c.near, c.far]; } }
    else if (o.isSprite){ d.t = 'Sprite'; d.m = material(o.material); }
    else if (o.isMesh || o.isPoints){ d.t = o.isPoints ? 'Points' : 'Mesh'; d.m = Array.isArray(o.material) ? o.material.map(material) : material(o.material); d.g = geometry(o.geometry, LATE.includes(id)); if (Array.isArray(d.m)) throw new Error('unmerged mesh');
      if (o.isInstancedMesh){ const N = o.count, m = new T.Matrix4(), P = [], Q = [], S = [], c = new T.Color(), C = []; for (let i = 0; i < N; i++){ o.getMatrixAt(i, m); const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); m.decompose(p, q, s); if (!m.determinant()){ q.identity(); s.set(0, 0, 0); }   // plants and pebbles that would stand in water have no size
           if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); P.push(p.toArray()); Q.push(q.toArray()); S.push(s.toArray()); if (o.instanceColor){ o.getColorAt(i, c); C.push(c.toArray()); } }
        const cols = [], put = (L, k, b, n) => Array.from({ length: k }, (_, j) => { const q = [], r = column(N, i => L[i][j], b, q, n); emit(q[0], b); return r; }); [wide, tall, byte] = body; d.inst = { n: N, p: put(P, 3, 16), q: put(Q, 4, 16, 4095), s: put(S, 3, 16, 1023) }; if (C.length) d.inst.c = put(C, 3, 8); } }
    const kids = o.children.filter(c => !(c.isObject3D && c.type === 'Object3D' && !c.children.length)); if (kids.length) d.ch = kids.map(k => node(k, id)); return d; }
  const tree = node(root), bytes = ([wide, tall, byte]) => { const w = wide.length, b = new Uint8Array(4 + w*2 + byte.length); new DataView(b.buffer).setUint32(0, w, true); b.set(wide, 4); b.set(tall, 4 + w); b.set(byte, 4 + w*2); return b; };
  return { list: { ...extra, ripple: texture(ripple), tree, mats, geos, texs }, body: bytes(body), late: bytes(after), pics };
}

// ---------- reading ----------
// hands over a download piece by piece: await take(n) gives the next n bytes as soon as they are in
async function pieces(url){
  const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status); const rd = res.body.getReader(); let have = [], size = 0, ended = false;
  return async n => { while (size < n && !ended){ const { done, value } = await rd.read(); if (done) ended = true; else { have.push(value); size += value.length; } }
    if (n === Infinity) n = size; if (size < n) throw new Error(url + ' is cut short'); const out = new Uint8Array(n); let at = 0;
    while (at < n){ const c = have[0], k = Math.min(c.length, n - at); out.set(k === c.length ? c : c.subarray(0, k), at); at += k; if (k === c.length) have.shift(); else have[0] = c.subarray(k); } size -= n; return out; }; }
const u32 = b => new DataView(b.buffer, b.byteOffset).getUint32(0, true);

export const bitmap = (blob, flip = true) => createImageBitmap(blob, { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

// url: the folder; set: 'hi' or 'lo'. Resolves with the objects as soon as their list is in; `shapes` and `pictures` follow.
export async function openPack(url, set, { SUN, W, aniso, ready = () => {} }){
  const takeS = pieces(`${url}scene-${set}.pack`), takeT = pieces(`${url}tex-${set}.pack`); takeT.catch(() => {});
  const S = await takeS, list = await gunzip(await S(u32(await S(4)))).json(), rest = S(Infinity); rest.catch(() => {});
  const { tree, mats, geos, texs } = list;

  // ---------- textures: empty until their picture arrives ----------
  const roots = {}, first = key => roots[key] || (roots[key] = Object.assign(new T.Texture(), { flipY: false }));
  const byKey = {}, textures = texs.map(([key, srgb, wrap, rx, ry]) => { const t = first(key).clone(); if (srgb) t.colorSpace = T.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso; t.userData.key = key; (byKey[key] || (byKey[key] = [])).push(t); return t; });
  const loose = (key, o = {}) => { const t = first(key).clone(); Object.assign(t, o); (byKey[key] || (byKey[key] = [])).push(t); return t; };
  const show = (key, image) => { for (const t of byKey[key] || []){ t.source.data = image; t.needsUpdate = true; } ready(byKey[key] || []); };

  // ---------- materials ----------
  const mip = { minFilter: T.LinearMipmapLinearFilter }, water = W.surface(list.level, textures[list.ripple]);
  const special = { sky: () => skyMaterial(SUN), cloud: sd => cloudMaterial(loose('cloud_' + sd, mip), SUN, sd), flame: flameMat, water: () => water.mat, stream: () => water.streamMat(),
    woods: () => woodsMaterial(loose('woods', { ...mip, anisotropy: 4, colorSpace: T.SRGBColorSpace }), loose('woods_a', { ...mip, anisotropy: 4 }), SUN) };
  const materials = mats.map(d => { if (d.sp) return special[d.sp[0]](...d.sp.slice(1)); const m = new TYPES[d.t]();
    COLORS.forEach(k => { if (d[k]) m[k].fromArray(d[k]); }); PLAIN.forEach(k => { if (d[k] !== undefined) m[k] = d[k]; }); MAPS.forEach(k => { if (d[k] !== undefined) m[k] = textures[d[k]]; });
    if (d.ns) m.normalScale.fromArray(d.ns); if (d.def) d.def.forEach(k => { m.defines[k] = ''; }); if (d.gt) tune(m, d.gt[0], d.gt[1]); if (d.n) m.name = d.n;
    if (d.hook){ const [k, v] = d.hook; if (k === 'wind') addWind(m, v); else if (k === 'ground') W.groundMaterial(m, v); else W.wetStone(m); } return m; });

  // ---------- objects ----------
  const none = new Float32Array(0), geometries = geos.map(d => { const g = d.each ? new T.InstancedBufferGeometry() : new T.BufferGeometry(); if (d.each) return g; g.setAttribute('position', new T.BufferAttribute(none, 3)); g.setAttribute('normal', new T.BufferAttribute(none, 3)); g.setAttribute('uv', new T.BufferAttribute(none, 2)); if (d.a.color) g.setAttribute('color', new T.BufferAttribute(none, 3)); return g; });
  const insts = [], names = {}, make = d => { let o; const L = d.t && LIGHTS[d.t];
    if (L){ o = new T[d.t](); o.color.fromArray(d.c); o.intensity = d.k; if (d.g) o.groundColor.fromArray(d.g); if (d.r) [o.distance, o.decay] = d.r; if (d.sh){ const s = o.shadow, c = s.camera; [s.radius, s.bias, s.normalBias, c.left, c.right, c.top, c.bottom, c.near, c.far] = d.sh; c.updateProjectionMatrix(); } }
    else if (d.t === 'Sprite') o = new T.Sprite(materials[d.m]); else if (d.t === 'Points') o = new T.Points(geometries[d.g], materials[d.m]);
    else if (d.inst){ o = new T.InstancedMesh(geometries[d.g], materials[d.m], d.inst.n); if (d.inst.c) o.instanceColor = new T.InstancedBufferAttribute(new Float32Array(d.inst.n*3), 3); insts.push([o, d.inst]); }
    else if (d.t) o = new T.Mesh(geometries[d.g], materials[d.m]); else o = d === tree ? new T.Scene() : new T.Group();
    if (d.p) o.position.fromArray(d.p); else o.position.set(0, 0, 0); if (d.q) o.quaternion.fromArray(d.q); if (d.s) o.scale.fromArray(d.s); FLAGS.forEach(f => { if (d[f] !== undefined) o[f] = d[f]; });
    if (d.y) o.layers.mask = d.y; if (L) o.layers.enableAll(); if (d.n){ o.name = d.n; (names[d.n] || (names[d.n] = [])).push(o); } if (d.id) o.userData.id = d.id; if (d.flat) o.userData.flat = 1; if (d.nr) o.raycast = () => {}; if (d.sv) o.userData.sv = d.sv; if (d.sm) [o.userData.p, o.userData.r] = d.sm;
    if (d.ch) d.ch.forEach(k => o.add(make(k))); return o; };
  const scene = make(tree);

  // ---------- shapes: unpacked by js/scene-shapes.js, off the main thread ----------
  const jobsFor = late => { const done = new Set(), jobs = [], sets = insts.map(x => x[0]); // the order they were written in: down the tree, a mesh's shape before its instances
    scene.traverse(o => { if (!o.geometry || o.isSprite) return; const id = geometries.indexOf(o.geometry); if (id < 0 || !!geos[id].late !== late) return; if (!done.has(id)){ done.add(id); jobs.push({ g: id, d: geos[id] }); } const i = sets.indexOf(o); if (i >= 0) jobs.push({ i, d: insts[i][1] }); }); return jobs; };
  const here = async (zip, jobs) => unpack(await gunzip(zip).arrayBuffer(), jobs);
  const away = (zip, jobs) => new Promise((ok, no) => { const w = new Worker(new URL('./scene-shapes.js?v=3', import.meta.url), { type: 'module' }); w.onmessage = e => { w.terminate(); e.data.out ? ok(e.data.out) : no(new Error(e.data.error)); }; w.onerror = e => { w.terminate(); no(new Error(e.message || 'worker')); }; w.postMessage({ zip, jobs }); });
  const fill = out => { for (const r of out){ if (r.m){ const o = insts[r.i][0]; o.instanceMatrix.array.set(r.m); if (r.c) o.instanceColor.array.set(r.c); continue; }
    const d = geos[r.g], g = geometries[r.g]; for (const k in r.a){ const [v, n] = r.a[k]; g.setAttribute(k, d.each && k[0] === 'a' ? new T.InstancedBufferAttribute(v, n) : new T.BufferAttribute(v, n)); } if (d.each){ g.setIndex(d.ix); g.instanceCount = d.each; } else g.setIndex(new T.BufferAttribute(r.ix, 1)); } };
  const read = async (zip, late) => { const jobs = jobsFor(late); fill(await away(zip, jobs).catch(() => here(zip, jobs))); };
  const shapes = rest.then(zip => read(zip, false)), late = async () => { const res = await fetch(`${url}late-${set}.pack`); if (!res.ok) throw new Error('late pack ' + res.status); await read(await res.arrayBuffer(), true); };

  // ---------- pictures ----------
  const pictures = (async () => { const P = await takeT, index = await gunzip(await P(u32(await P(4)))).json(), jobs = [];
    for (const { k, n, raw } of index){ const blob = new Blob([await P(n)], { type: 'image/webp' }); jobs.push(raw ? bitmap(blob, false).then(im => { got[k] = im; }) : bitmap(blob).then(im => show(k, im))); } await Promise.all(jobs); return got; })(), got = {};
  pictures.catch(() => {}); shapes.catch(() => {});
  return { list, scene, names, water, textures, loose, shapes, pictures, late };
}
