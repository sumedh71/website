// Saves the finished About me campsite to assets/scene/baked/, so that visitors load it instead of building it:
//   scene-hi.pack, scene-lo.pack   objects, materials, shapes and layouts (format: js/scene-pack.js)
//   late-hi.pack,  late-lo.pack    the watches and the chip: tiny in the opening view, so fetched after it
//   tex-hi.pack,   tex-lo.pack     the pictures the first frame needs: photographs at the size they are seen, generated
//                                  detail and noise maps, clouds, distant woods, contact shadows, the sky's light, and
//                                  small copies of the artwork
//   *.webp                         full-size pictures of the generated artwork (screens, watch dials), fetched when needed
// "lo" is for phones and weak graphics (the low quality tier); "hi" is for everything else.
// Run with the site served on http://localhost:8000 (py -m http.server 8000), after changing js/scene-build.js,
// js/scene-fx.js, js/scene-pack.js, js/sports-board.js or anything in assets/scene/:
//   node tools/background/bake_scene.mjs            then   node tools/background/make_scene_still.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = path.join(ROOT, 'assets', 'scene', 'baked');
const SITE = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
// photographs: the size each is kept at (the ground and the shelf wood are seen close; the rest never are)
const PHOTO = { hi: { ground: 1024, wood: 1024, fabric: 512, rock: 512, bark: 512 }, lo: { ground: 512, wood: 512, fabric: 256, rock: 256, bark: 256 } };
const QUALITY = { diff: .74, nor: .74, arm: .62 };

let browser;
try { browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=default', '--enable-gpu'] }); } catch { browser = await chromium.launch(); }
fs.mkdirSync(OUT, { recursive: true });
const gz = b => zlib.gzipSync(b, { level: 9 }), size = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const only = process.argv.find(a => a === 'hi' || a === 'lo');   // one of the two sets alone
for (const set of only ? [only] : ['hi', 'lo']){
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); page.on('pageerror', e => console.error('page:', e.message)); page.on('console', m => { if (m.type() === 'error') console.error('page:', m.text().slice(0, 400)); });
  await page.goto(`${SITE}?bake&quality=${set === 'hi' ? 'mid' : 'low'}#about`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.sceneLive, null, { timeout: 120000 });
  const got = await page.evaluate(async ({ PHOTO, QUALITY, lo }) => {
    const { renderer, packed, W, pond, sheets, scene, noise, T, Q, cam } = window.bake, out = [], full = {}, files = {}, { list, body, late, pics } = packed;
    const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const enc = async (c, q) => b64(new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/webp', q))).arrayBuffer()));
    const add = async (k, c, q, raw) => { out.push({ k, raw, data: await enc(c, q) }); };
    // halved until the next step would be smaller than m, averaging light the way the graphics card does for its own smaller copies
    const LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i/255; return v <= .04045 ? v/12.92 : ((v + .055)/1.055)**2.4; });
    const scaled = (im, m, light = true) => { let c = canvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0);
      while (Math.max(c.width, c.height) >= m*2){ const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, W = w >> 1, H = h >> 1, n = canvas(W, H), g = n.getContext('2d'), o = g.createImageData(W, H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const x0 = x*w/W, y0 = y*h/H, x1 = (x + 1)*w/W, y1 = (y + 1)*h/H, a = [0, 0, 0, 0]; let k = 0;
          for (let j = Math.floor(y0); j < Math.ceil(y1); j++) for (let i = Math.floor(x0); i < Math.ceil(x1); i++){ const f = (Math.min(x1, i + 1) - Math.max(x0, i))*(Math.min(y1, j + 1) - Math.max(y0, j)), p = (j*w + i)*4; k += f; for (let q = 0; q < 3; q++) a[q] += f*(light ? LIN[s[p + q]] : s[p + q]); a[3] += f*s[p + 3]; }
          const p = (y*W + x)*4; for (let q = 0; q < 3; q++) o.data[p + q] = Math.round(light ? srgb(a[q]/k) : a[q]/k); o.data[p + 3] = Math.round(a[3]/k); }
        g.putImageData(o, 0, 0); c = n; } return c; };
    const paint = (w, h, f) => { const c = canvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const i = (y*w + x)*4, v = f(x, y); d[i] = Math.round(v[0]); d[i + 1] = Math.round(v[1]); d[i + 2] = Math.round(v[2]); d[i + 3] = 255; } g.putImageData(im, 0, 0); return c; };
    // what the graphics card drew; its rows run from the bottom up
    const target = rt => { const w = rt.width, h = rt.height, half = rt.texture.type === T.HalfFloatType, a = half ? new Uint16Array(w*h*4) : new Uint8Array(w*h*4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, a); return { w, h, at: (x, y, c) => { const v = a[((h - 1 - y)*w + x)*4 + c]; return half ? T.DataUtils.fromHalfFloat(v) : v; } }; };
    const srgb = v => { v = Math.min(1, Math.max(0, v)); return 255*(v <= .0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - .055); };

    // the sky's light: a logarithmic scale, so that both the sun and the dusk fit in an ordinary picture
    const sky = scene.environment.image, half = sky.data instanceof Uint16Array, val = i => half ? T.DataUtils.fromHalfFloat(sky.data[i]) : sky.data[i]; let max = 0; for (let i = 0; i < sky.data.length; i++) if (i % 4 < 3) max = Math.max(max, val(i)); const fine = 16, top = Math.log(1 + max*fine);
    await add('env', paint(sky.width, sky.height, (x, y) => [0, 1, 2].map(c => 255*Math.log(1 + val((y*sky.width + x)*4 + c)*fine)/top)), .9, 1); list.sky = [max, fine];
    const N = noise.image.width, nd = noise.image.data; await add('ruffle', paint(N*2, N, (x, y) => { const i = (y*N + x % N)*4; return x < N ? [nd[i], nd[i + 1], nd[i + 2]] : [nd[i + 3], nd[i + 3], nd[i + 3]]; }), .97, 1);
    for (const [k, t] of pics){ if (k.endsWith('!') || k.length > 30 && !k.includes('/') && !/^[a-z]/.test(k) || typeof t === 'string') continue; const m = k.match(/^(ground|wood|fabric|rock|bark)_(diff|nor|arm)$/), im = t.image;
      if (m){ const c = scaled(im, PHOTO[m[1]], m[2] === 'diff'); if (m[2] === 'arm'){ const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4){ if (lo) d.data[i] = d.data[i + 1]; d.data[i + 2] = d.data[i + 1]; } g.putImageData(d, 0, 0); } await add(k, c, QUALITY[m[2]]); continue; }
      if (t.userData.file){ const s = /watching|board/.test(k) ? 320 : /poster_(no|tw|dj)/.test(k) ? 160 : /dial/.test(k) ? 64 : 128; await add(k, scaled(im, s), .86); full[k] = k; if (k.startsWith('baked/')) files[k.slice(6)] = await enc(im, .9); continue; }
      await add(k, im, .9); }
    for (const [i, sd] of [1, 2, 3, 5].entries()){ const r = target(sheets.clouds[i]); await add('cloud_' + sd, paint(r.w, r.h, (x, y) => [r.at(x, y, 0), r.at(x, y, 1), r.at(x, y, 2)]), .9); }
    let hot = 0; { const r = target(sheets.woods); await add('woods', paint(r.w, r.h, (x, y) => [0, 1, 2].map(c => { const v = r.at(x, y, c); hot = Math.max(hot, v); return srgb(v); })), .82); await add('woods_a', paint(r.w, r.h, (x, y) => { const v = Math.round(r.at(x, y, 3)*31)*255/31; return [v, v, v]; }), 1);   // without loss: hundreds of these cards overlap, and any speck in their empty parts would add up to haze
      }
    { const r = target(sheets.contact); await add('contact', paint(r.w, r.h, (x, y) => [r.at(x, y, 0), r.at(x, y, 1), r.at(x, y, 1)]), .9); }
    if (pond.rt){ const wide = new T.PerspectiveCamera(42, 2.2, .1, 900); wide.position.set(0, 1.55, 6.6); wide.lookAt(0, 1.05, 0); pond.rt.setSize(640, 292); pond.release(); pond.reflect(wide);   // release: forget the last view, or it would skip the drawing
      const r = target(pond.rt), k = 4; await add('reflect', paint(r.w, r.h, (x, y) => [0, 1, 2].map(c => srgb(r.at(x, y, c)/k))), .92); list.held = { k, m: pond.M.toArray() }; }
    list.full = full; return { list: JSON.stringify(list), body: b64(body), late: b64(late), out, files, hot };
  }, { PHOTO: PHOTO[set], QUALITY, lo: set === 'lo' });
  await page.close();
  const list = gz(Buffer.from(got.list)), body = gz(Buffer.from(got.body, 'base64')); fs.writeFileSync(path.join(OUT, `scene-${set}.pack`), Buffer.concat([size(list.length), list, body]));
  const pics = got.out.map(p => ({ ...p, data: Buffer.from(p.data, 'base64') })), index = gz(Buffer.from(JSON.stringify(pics.map(({ k, raw, data }) => ({ k, n: data.length, ...(raw ? { raw } : {}) })))));
  fs.writeFileSync(path.join(OUT, `tex-${set}.pack`), Buffer.concat([size(index.length), index, ...pics.map(p => p.data)]));
  fs.writeFileSync(path.join(OUT, `late-${set}.pack`), gz(Buffer.from(got.late, 'base64')));
  if (set === 'hi') for (const [f, d] of Object.entries(got.files)) fs.writeFileSync(path.join(OUT, f), Buffer.from(d, 'base64'));
  const kb = n => (n/1024).toFixed(0).padStart(5) + ' KB'; console.log(`${set}: list ${kb(list.length)}, shapes ${kb(body.length)}, pictures ${kb(pics.reduce((a, p) => a + p.data.length, 0))}; brightest woods ${got.hot.toFixed(2)}`);
  if (process.argv.includes('-v')) console.log(pics.map(p => `${p.k} ${(p.data.length/1024).toFixed(1)}`).join(', '));
}
await browser.close();
