// Loads the About me campsite (three.js + js/scene.js + its baked files). The still picture in the card shows at once; the
// live scene is fetched as soon as the card is on screen or getting near it, and takes over when its first frame is ready.
// Other pages never download three.js, except when the visitor reaches for the About me link.
const stage = document.getElementById('stage');
if (stage) {
  let begun = false;
  const begin = () => { if (begun) return; begun = true; io.disconnect(); window.sceneBegun = true;
    window.stillShown.then(() => import('./scene.js?v=3')).catch(() => { const n = document.getElementById('load-note'); if (n){ n.textContent = 'The 3D scene could not load here.'; n.parentElement.classList.add('off'); } }); };
  const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) begin(); }, { rootMargin: '900px 0px' });   // a hidden page (display:none) never intersects
  io.observe(stage);
  const link = document.querySelector('nav a[data-page=about]'); ['pointerenter', 'touchstart', 'focus'].forEach(e => link.addEventListener(e, () => window.preloadScene && window.preloadScene(), { once: true, passive: true }));
}
