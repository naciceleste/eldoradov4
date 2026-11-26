/* El Dorado v4 · Portada
   - 4 fotos con zoom lento (Ken Burns) y fundido entre una y otra.
   - Capa desenfocada encima: al mover el mouse (o arrastrar el dedo) se revelan cuadros nítidos
     que vuelven a desenfocarse en ~1 s. Anillo con punto como cursor, solo dentro de la portada.
   - Todo se dibuja en <canvas>. Con "reducir movimiento" no hay zoom, ni cuadros, ni anillo.

   CÓMO APAGAR EL EFECTO (queda la presentación con zoom, sin desenfoque ni anillo):
     · en index.html: <section id="inicio" class="hero" data-fx="off">
     · o, para probar, agregue ?fx=off a la dirección (y ?fx=on para forzarlo).
   Para apagar también el zoom y el fundido: ?fx=static. */
(() => {
  const hero = document.getElementById("inicio");
  if (!hero) return;

  const slideEls = [...hero.querySelectorAll(".hero-slide")];
  const dots = [...hero.querySelectorAll(".hero-dots button")];
  const blurC = hero.querySelector(".hero-blur");
  const revC = hero.querySelector(".hero-reveal");
  const ring = hero.querySelector(".hero-ring");
  const dotEl = hero.querySelector(".hero-dot");
  const imgs = slideEls.map((el) => el.querySelector("img"));
  const n = slideEls.length;

  const params = new URLSearchParams(location.search);
  const fxParam = params.get("fx");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const CFG = {
    slideMs: 6500,     // tiempo de cada foto
    fadeMs: 1400,      // fundido entre fotos
    zoom: 0.11,        // zoom total de cada foto (11 %)
    trailMs: 1000,     // los cuadros vuelven a desenfocarse en ~1 s
    cellDesktop: 48,   // tamaño del cuadro (px)
    cellMobile: 40,
    blurDesktop: 8,    // desenfoque (px CSS) en escritorio
    blurMobile: 4,     // y en celular
    blurDiv: 4,        // la capa desenfocada se dibuja a 1/4 del tamaño (más barata) y encima se aplica el blur CSS
    margin: 40,        // margen extra de la capa desenfocada (evita bordes)
  };

  let fxOn = hero.dataset.fx !== "off";
  if (fxParam === "off") fxOn = false;
  if (fxParam === "on") fxOn = true;
  const staticMode = reduce || fxParam === "static";

  /* ---------- modo estático: sin canvas (reducir movimiento) ---------- */
  let current = 0;
  const setDots = (i) => dots.forEach((d, k) => d.setAttribute("aria-current", String(k === i)));
  const showStatic = (i) => {
    current = (i + n) % n;
    slideEls.forEach((el, k) => el.classList.toggle("is-on", k === current));
    setDots(current);
  };
  if (staticMode) {
    dots.forEach((d, k) => d.addEventListener("click", () => showStatic(k)));
    return;
  }

  /* ---------- modo canvas ---------- */
  const bctx = blurC.getContext("2d");
  const rctx = revC.getContext("2d");
  if (!bctx || !rctx) return;

  const focal = slideEls.map((el) => ({
    px: parseFloat(el.dataset.px ?? 50) / 100,
    py: parseFloat(el.dataset.py ?? 50) / 100,
    ox: parseFloat(el.dataset.ox ?? 50) / 100,
    oy: parseFloat(el.dataset.oy ?? 50) / 100,
    panx: parseFloat(el.dataset.panx ?? 0),
    pany: parseFloat(el.dataset.pany ?? 0),
  }));
  const loaded = imgs.map(() => false);
  imgs.forEach((im, k) => {
    const done = () => { loaded[k] = true; };
    if (im.complete && im.naturalWidth) { done(); return; }
    (im.decode ? im.decode() : new Promise((res, rej) => { im.onload = res; im.onerror = rej; })).then(done).catch(() => {});
  });

  let W = 0, H = 0, R = 1, bw = 0, bh = 0, bR = 1, cell = CFG.cellDesktop;
  const m = CFG.margin;

  const resize = () => {
    W = hero.clientWidth; H = hero.clientHeight;
    if (!W || !H) return;
    R = Math.min(window.devicePixelRatio || 1, 1.5);
    while (W * H * R * R > 2.4e6 && R > 1) R -= 0.25;
    revC.width = Math.round(W * R); revC.height = Math.round(H * R);
    bw = Math.ceil((W + 2 * m) / CFG.blurDiv); bh = Math.ceil((H + 2 * m) / CFG.blurDiv);
    blurC.width = bw; blurC.height = bh;
    bR = bw / (W + 2 * m);
    cell = W < 600 ? CFG.cellMobile : CFG.cellDesktop;
    hero.style.setProperty("--hero-blur", (W < 600 ? CFG.blurMobile : CFG.blurDesktop) + "px");
  };

  // Geometría de una foto: cubre [-m, W+m] x [-m, H+m], zoom y desplazamiento según su edad.
  const life = () => CFG.slideMs + CFG.fadeMs;
  const rectOf = (i, age) => {
    const im = imgs[i], f = focal[i];
    const iw = im.naturalWidth, ih = im.naturalHeight;
    const cw = W + 2 * m, ch = H + 2 * m;
    const base = Math.max(cw / iw, ch / ih);
    let dw = iw * base, dh = ih * base;
    const p = Math.min(1, Math.max(0, age / life()));
    const s = 1 + CFG.zoom * p;
    let dx = -m + (cw - dw) * f.px, dy = -m + (ch - dh) * f.py;
    const ox = W * f.ox, oy = H * f.oy;
    dx = ox + (dx - ox) * s; dy = oy + (dy - oy) * s;
    dw *= s; dh *= s;
    dx += f.panx * p * W * 0.02; dy += f.pany * p * H * 0.02;
    dx = Math.min(-m, Math.max(W + m - dw, dx));
    dy = Math.min(-m, Math.max(H + m - dh, dy));
    return [dx, dy, dw, dh];
  };

  /* ---------- línea de tiempo de las fotos ---------- */
  const st = { cur: 0, curAge: 0, trans: null };
  const ease = (x) => x * x * (3 - 2 * x);
  const layers = () => {
    // devuelve [{i, age, a}] de abajo hacia arriba
    if (!st.trans) return [{ i: st.cur, age: st.curAge, a: 1 }];
    const t = st.trans, f = ease(Math.min(1, t.t / CFG.fadeMs));
    return [{ i: t.from, age: t.fromAge, a: 1 }, { i: t.to, age: t.toAge, a: f }];
  };
  const startTransition = (to) => {
    if (st.trans || to === st.cur || !loaded[to]) return false;
    st.trans = { from: st.cur, to, t: 0, fromAge: st.curAge, toAge: 0 };
    return true;
  };
  const nextLoaded = () => {
    for (let k = 1; k <= n; k++) { const c = (st.cur + k) % n; if (loaded[c] && c !== st.cur) return c; }
    return st.cur;
  };
  const advance = (dt) => {
    if (st.trans) {
      const t = st.trans;
      t.t += dt; t.fromAge += dt; t.toAge += dt;
      if (t.t >= CFG.fadeMs) { st.cur = t.to; st.curAge = t.toAge; st.trans = null; setDots(st.cur); }
    } else {
      st.curAge += dt;
      if (st.curAge >= CFG.slideMs) startTransition(nextLoaded());
    }
    const shown = st.trans && st.trans.t > CFG.fadeMs * 0.5 ? st.trans.to : st.cur;
    if (shown !== current) { current = shown; setDots(current); }
  };

  /* ---------- cuadros revelados ---------- */
  const squares = new Map(); // "cx,cy" -> {cx, cy, t0, peak}
  let lastCell = null, lastPt = null;
  const addSquare = (cx, cy, peak, now) => {
    if (cx < -1 || cy < -1 || cx * cell > W || cy * cell > H) return;
    const key = cx + "," + cy;
    const s = squares.get(key);
    if (s) {
      const a = squareAlpha(s, now);
      if (a < peak) { s.t0 = now; s.peak = peak; }
    } else squares.set(key, { cx, cy, t0: now, peak });
    if (squares.size > 260) squares.delete(squares.keys().next().value);
  };
  const squareAlpha = (s, now) => {
    const u = (now - s.t0) / CFG.trailMs;
    if (u >= 1) return 0;
    const hold = 0.08;
    return s.peak * (u < hold ? 1 : Math.pow(1 - (u - hold) / (1 - hold), 1.5));
  };
  const hit = (x, y) => {
    if (!fxOn) return;
    const now = performance.now();
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    const changed = !lastCell || lastCell[0] !== cx || lastCell[1] !== cy;
    if (lastPt) { // rellena el camino para que no queden huecos si el mouse va rápido
      const dx = x - lastPt[0], dy = y - lastPt[1], d = Math.hypot(dx, dy);
      const steps = Math.min(40, Math.floor(d / (cell * 0.6)));
      for (let k = 1; k <= steps; k++) addSquare(Math.floor((lastPt[0] + dx * k / (steps + 1)) / cell), Math.floor((lastPt[1] + dy * k / (steps + 1)) / cell), 0.85, now);
    }
    addSquare(cx, cy, 1, now);
    if (changed) {
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if ((i || j) && Math.random() < 0.38) addSquare(cx + i, cy + j, 0.45 + Math.random() * 0.3, now);
      }
    }
    lastCell = [cx, cy]; lastPt = [x, y];
  };
  const endTrail = () => { lastCell = null; lastPt = null; };

  /* ---------- dibujo ---------- */
  const drawBlur = (ls) => {
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, bw, bh);
    bctx.setTransform(bR, 0, 0, bR, m * bR, m * bR);
    bctx.globalAlpha = 1;
    ls.forEach((L, k) => {
      bctx.globalAlpha = k === 0 ? 1 : L.a;
      const [dx, dy, dw, dh] = rectOf(L.i, L.age);
      bctx.drawImage(imgs[L.i], dx, dy, dw, dh);
    });
    bctx.globalAlpha = 1;
  };
  const drawReveal = (ls, now) => {
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.clearRect(0, 0, revC.width, revC.height);
    rctx.setTransform(R, 0, 0, R, 0, 0);
    const rects = ls.map((L) => rectOf(L.i, L.age));
    if (!fxOn) { // sin efecto: la foto nítida completa
      ls.forEach((L, k) => {
        rctx.globalAlpha = k === 0 ? 1 : L.a;
        const [dx, dy, dw, dh] = rects[k];
        rctx.drawImage(imgs[L.i], dx, dy, dw, dh);
      });
      rctx.globalAlpha = 1;
      return;
    }
    for (const [key, s] of squares) {
      const a = squareAlpha(s, now);
      if (a <= 0.004) { squares.delete(key); continue; }
      const x = s.cx * cell, y = s.cy * cell;
      ls.forEach((L, k) => {
        const [dx, dy, dw, dh] = rects[k], im = imgs[L.i];
        const iw = im.naturalWidth, ih = im.naturalHeight;
        rctx.globalAlpha = a * (k === 0 ? 1 : L.a);
        rctx.drawImage(im, (x - dx) / dw * iw, (y - dy) / dh * ih, cell / dw * iw, cell / dh * ih, x, y, cell, cell);
      });
      rctx.globalAlpha = a * 0.45;
      rctx.strokeStyle = "#F7EDD9";
      rctx.lineWidth = 1;
      rctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
    rctx.globalAlpha = 1;
  };

  /* ---------- anillo ---------- */
  let tx = 0, ty = 0, rx = 0, ry = 0, ringHas = false;
  const placeDot = () => { dotEl.style.transform = `translate3d(${tx}px,${ty}px,0)`; };
  const placeRing = () => { ring.style.transform = `translate3d(${rx}px,${ry}px,0)`; };

  /* ---------- bucle ---------- */
  let raf = 0, last = 0, ready = false, visible = true, auto = null;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(now - last, 100); last = now;
    advance(dt);
    const ls = layers();
    if (fxOn) drawBlur(ls);
    if (auto) {
      const u = (now - auto.t0) / auto.dur;
      if (u >= 1) { auto = null; endTrail(); }
      else {
        const e = ease(u);
        hit(W * (0.1 + 0.8 * e), H * (0.28 + 0.34 * e + 0.12 * Math.sin(e * Math.PI * 2.4)));
      }
    }
    drawReveal(ls, now);
    if (ringHas) {
      const k = 1 - Math.exp(-dt / 70);
      rx += (tx - rx) * k; ry += (ty - ry) * k; placeRing();
    }
  };
  const run = () => { if (!raf && ready && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const halt = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };

  /* ---------- entradas ---------- */
  const rel = (e) => { const r = hero.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const interactive = (el) => el && el.closest && el.closest("a, button, .hero-panel, .hero-card");
  const applyFx = () => {
    hero.classList.toggle("fx-blur", fxOn);
    if (!fxOn) { hero.classList.remove("ring-live"); squares.clear(); }
  };

  if (finePointer) {
    hero.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const [x, y] = rel(e);
      tx = x; ty = y;
      if (!ringHas) { rx = x; ry = y; ringHas = true; }
      placeDot();
      hero.classList.toggle("ring-live", fxOn && !interactive(e.target));
      hit(x, y);
    });
    hero.addEventListener("pointerleave", () => { hero.classList.remove("ring-live"); ringHas = false; endTrail(); });
  }
  // Toque: arrastrar el dedo revela cuadros (el desplazamiento de la página sigue funcionando).
  hero.addEventListener("touchmove", (e) => {
    auto = null;
    const t = e.touches[0]; if (!t) return;
    const [x, y] = rel(t);
    hit(x, y);
  }, { passive: true });
  hero.addEventListener("touchend", endTrail, { passive: true });
  hero.addEventListener("touchstart", (e) => { const t = e.touches[0]; if (t) { endTrail(); const [x, y] = rel(t); hit(x, y); } }, { passive: true });

  dots.forEach((d, k) => d.addEventListener("click", () => {
    if (k === st.cur && !st.trans) return;
    if (st.trans) { st.cur = st.trans.to; st.curAge = st.trans.toAge; st.trans = null; }
    startTransition(k);
  }));

  const autoPath = () => { auto = { t0: performance.now(), dur: 2400 }; endTrail(); };

  new ResizeObserver(() => { resize(); }).observe(hero);
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; visible ? run() : halt(); }).observe(hero);
  document.addEventListener("visibilitychange", () => (document.hidden ? halt() : run()));

  /* API mínima para pruebas y ajustes */
  window.heroFx = {
    cfg: CFG,
    reveal: (x, y) => hit(x, y),
    autoPath,
    goTo: (k) => { if (st.trans) { st.cur = st.trans.to; st.curAge = st.trans.toAge; st.trans = null; } startTransition(k); },
    setFx: (on) => { fxOn = !!on; applyFx(); },
    get state() { return { cur: st.cur, curAge: st.curAge, trans: !!st.trans, fxOn, squares: squares.size }; },
  };

  // Cuando la primera foto esté lista, se dibuja el primer cuadro y se esconden las fotos del DOM.
  const boot = () => {
    if (!loaded[0]) { setTimeout(boot, 60); return; }
    resize();
    if (!W) { setTimeout(boot, 60); return; }
    ready = true;
    applyFx();
    const ls = layers();
    if (fxOn) drawBlur(ls);
    drawReveal(ls, performance.now());
    hero.classList.add("fx-ready");
    run();
    if (fxOn && !finePointer) setTimeout(autoPath, 1400); // en pantallas táctiles: un recorrido corto, una sola vez
  };
  boot();
})();
