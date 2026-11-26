/* El Dorado v4 · Mascota: los ojos siguen al mouse.
   Con mouse y sin "reducir movimiento" aparecen unos ojos (SVG) sobre la ilustración y las pupilas se mueven
   dentro de ellos, de forma sutil. En pantallas táctiles o con "reducir movimiento" no se activa nada:
   se queda la ilustración original, con el guiño.
   Para conservar el guiño con el ojo izquierdo activo: data-wink="true" en .mascot-eyes (index.html). */
(() => {
  const root = document.querySelector("[data-mascot]");
  if (!root) return;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!fine || reduce) return;

  const svg = root.querySelector("svg");
  const eyes = [...root.querySelectorAll("[data-eye]")]
    .filter((g) => !(root.dataset.wink === "true" && g.classList.contains("m-eye--wink")))
    .map((g) => ({
      pupil: g.querySelector(".m-pupil"),
      cx: parseFloat(g.dataset.cx), cy: parseFloat(g.dataset.cy),
      mx: parseFloat(g.dataset.mx), my: parseFloat(g.dataset.my),
    }));
  root.classList.add("is-live");

  let px = null, py = null, visible = false, queued = false;
  const update = () => {
    queued = false;
    if (!visible) return;
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const k = r.width / 490;
    eyes.forEach((e) => {
      let ox = 0, oy = 0;
      if (px !== null) {
        const dx = px - (r.left + e.cx * k), dy = py - (r.top + e.cy * k);
        const d = Math.hypot(dx, dy) || 1;
        const f = Math.min(1, d / 180); // cerca del ojo mira menos; lejos, al máximo
        ox = (dx / d) * f * e.mx; oy = (dy / d) * f * e.my;
      }
      e.pupil.style.transform = `translate(${ox.toFixed(2)}px, ${oy.toFixed(2)}px)`;
    });
  };
  const schedule = () => { if (!queued && visible) { queued = true; requestAnimationFrame(update); } };

  window.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    px = ev.clientX; py = ev.clientY; schedule();
  }, { passive: true });
  window.addEventListener("scroll", schedule, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { px = null; py = null; schedule(); });
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; schedule(); }).observe(root);
  window.__mascotLook = (x, y) => { px = x; py = y; visible = true; update(); }; // para pruebas
})();
