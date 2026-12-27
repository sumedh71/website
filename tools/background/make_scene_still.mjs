// Renders the About me campsite and saves the stills the card shows while the live 3D scene loads:
//   assets/scene/campsite-still(-2x).webp    the tall card beside the text (over 900 px)
//   assets/scene/campsite-still-wide.webp    the full-width card on tablets
//   assets/scene/campsite-still-phone.webp   phones, in the lighter quality they get
// Each is at least as wide in shape as its card can be, and is cropped at the sides only, exactly as the live camera
// would crop: so the live scene fades in with nothing moving.
// Run with the site served on http://localhost:8000 (py -m http.server 8000), after bake_scene.mjs:
//   node tools/background/make_scene_still.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), SITE = process.argv[2] || 'http://localhost:8000/';
const STILLS = [['campsite-still', 640, 620, 'mid', .8, 1], ['campsite-still-2x', 640, 620, 'high', .62, 2], ['campsite-still-wide', 940, 460, 'high', .6, 2], ['campsite-still-phone', 520, 420, 'low', .6, 2]].filter(s => !process.argv[3] || s[0] === process.argv[3]);   // name, size on screen, quality tier, compression, pixel density

let browser;
try { browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=default', '--enable-gpu'] }); } catch { browser = await chromium.launch(); }
for (const [name, w, h, tier, q, dpr] of STILLS){
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: dpr });
  await page.addInitScript(css => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }), `#stage{width:${w}px!important;height:${h}px!important;min-height:0!important;flex:none!important;max-width:none!important}.hint,.tip{display:none!important}`);
  await page.goto(`${SITE}?quality=${tier}&dpr=${dpr}#about`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.sceneLive && !document.getElementById('load'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);   // let the first frames settle (fire, smoke, the pond's live reflection)
  // the scene keeps its pixels only until the frame is shown, so copy it straight after it draws
  const webp = await page.evaluate(q => new Promise(done => requestAnimationFrame(() => { const src = document.querySelector('#stage canvas'), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
    c.toBlob(async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); done({ data: btoa(s), w: c.width, h: c.height }); }, 'image/webp', q); })), q);
  await page.close();
  const out = path.join(ROOT, 'assets', 'scene', name + '.webp'); fs.writeFileSync(out, Buffer.from(webp.data, 'base64')); console.log(`${name}.webp ${webp.w}x${webp.h} ${(fs.statSync(out).size/1024).toFixed(1)} KB`);
}
await browser.close();
