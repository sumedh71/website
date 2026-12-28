// The town/farm background. The page paints a still poster first (img#farm-poster, with a tiny blurred copy behind it
// for the very first paint). Once the page has loaded, and the campsite with it on About me, the live SVG (assets/farm.svg) is downloaded; when the main
// thread is idle it is slipped in underneath the poster, and the poster crossfades away. The SVG has to be inline (not an <img>): the crumple animation
// measures points on the road with getScreenCTM, and the SVG's CSS animations are driven by the page stylesheet.
// Until it arrives, crumple's roadPt works the road point out from the poster's crop, so the button works from the start.
{
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });

const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 1)));
// Phones get the same movement in a lighter form (js/farm-phone.js): animating the whole SVG there makes scrolling choppy.
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
// On About me the campsite goes first; the background follows once the scene is live (or has taken too long).
const campsite = () => new Promise(r => { if (document.getElementById('about').hidden || window.sceneLive) return r(); document.addEventListener('scene-live', () => setTimeout(r, 600), { once: true }); addEventListener('hashchange', r, { once: true }); setTimeout(r, 15000); });
// Phones: a worker draws the moving picture on a canvas under the poster, and the poster fades once the first frame is up.
async function goLivePhone(){
  if (still || !window.Worker || !HTMLCanvasElement.prototype.transferControlToOffscreen) return;   // reduced motion or an old browser: the poster stays
  await campsite(); await idle();
  const poster = document.getElementById('farm-poster'), c = document.createElement('canvas'); c.id = 'farm-live'; c.setAttribute('aria-hidden', 'true'); poster.before(c);
  const size = () => ({ w: c.clientWidth, h: c.clientHeight, dpr: Math.min(devicePixelRatio || 1, 2) });
  const w = new Worker('js/farm-phone.js'), off = c.transferControlToOffscreen(); let was = size(), hold = false;
  const drop = () => { w.terminate(); c.remove(); };
  w.onerror = () => { if (poster.isConnected) drop(); };
  w.onmessage = async e => {
    if (e.data === 'failed') return drop();
    await frames(2); fade(poster);
  };
  w.postMessage({ canvas: off, size: was }, [off]);
  addEventListener('resize', () => { const n = size(); if (n.w === was.w && n.h === was.h) return; was = n; w.postMessage({ size: n }); });   // turned on its side
  new MutationObserver(() => { const h = document.body.classList.contains('papering'); if (h !== hold) w.postMessage({ hold: hold = h }); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });   // still while the paper is crumpled
}
function fade(poster){
  poster.classList.add('out');
  const done = () => { poster.remove(); };
  poster.addEventListener('transitionend', done, { once: true });
  setTimeout(done, still ? 0 : 700);   // in case no transition runs (reduced motion, hidden tab)
}
async function goLive(){
  if (phone) return goLivePhone();
  await campsite();
  const poster = document.getElementById('farm-poster');
  let text;
  try { const res = await fetch('assets/farm.svg'); if (!res.ok) return; text = await res.text(); } catch(e){ return; }   // the poster simply stays
  await idle();   // download right after load; insert when the main thread is free
  if (poster) poster.insertAdjacentHTML('beforebegin', text); else document.body.insertAdjacentHTML('afterbegin', text);
  const farm = document.getElementById('farm');
  if (still) farm.pauseAnimations();   // traffic, tractor, people and lights hold still
  document.querySelectorAll('#farm .rnd').forEach(el => {   // each wanderer gets its own speed, direction and pauses
    const base = +el.dataset.dur, dur = base*(0.75 + Math.random()*0.6);
    el.style.animationDuration = dur + 's'; el.style.animationDelay = (-Math.random()*dur) + 's';
    if (Math.random() < .5){ el.style.animationDirection = 'reverse'; el.querySelector('.dir').setAttribute('transform', 'scale(-1 1)'); }
    if (!still && Math.random() < .22){
      const pause = () => { el.style.animationPlayState = 'paused'; el.classList.add('idle');
        setTimeout(() => { el.style.animationPlayState = ''; el.classList.remove('idle'); setTimeout(pause, 8000 + Math.random()*20000); }, 4000 + Math.random()*9000); };
      setTimeout(pause, Math.random()*15000);
    }
  });
  if (!poster) return;
  await frames(2);   // the SVG has painted underneath before the poster starts to go
  fade(poster);
}

if (document.readyState === 'complete') goLive(); else addEventListener('load', goLive, { once: true });
}
