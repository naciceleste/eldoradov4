/* El Dorado v4 */
(() => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const nav = $("#nav");
  const burger = $("#nav-burger");
  const links = $("#nav-links");
  const form = $("#contact-form");
  const formError = $("#form-error");

  /* ---- menú ---- */
  const closeMenu = () => {
    nav.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Abrir menú");
  };
  burger?.addEventListener("click", () => {
    const open = !nav.classList.contains("is-open");
    nav.classList.toggle("is-open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  });
  links?.addEventListener("click", (e) => {
    if (e.target.closest("a")) closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });

  /* ---- revelar al entrar ---- */
  const reveals = $$(".reveal");
  if (reduce) {
    reveals.forEach((el) => el.classList.add("is-in"));
  } else {
    reveals.forEach((el) => el.classList.add("is-waiting"));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e, i) => {
        if (!e.isIntersecting) return;
        const delay = (e.target.dataset.i || i) * 80;
        setTimeout(() => {
          e.target.classList.remove("is-waiting");
          e.target.classList.add("is-in");
        }, Math.min(delay, 400));
        io.unobserve(e.target);
      });
    }, { threshold: 0.16, rootMargin: "0px 0px -8% 0px" });
    reveals.forEach((el, i) => {
      el.dataset.i = String(i % 6);
      io.observe(el);
    });
  }

  /* ---- formulario → WhatsApp ---- */
  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const nombre = String(data.get("nombre") || "").trim();
    const telefono = String(data.get("telefono") || "").trim();
    const tipo = String(data.get("tipo") || "").trim();
    const mensaje = String(data.get("mensaje") || "").trim();
    const missing = [];
    const mark = (name, bad) => {
      const el = form.elements[name];
      if (!el) return;
      el.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad) el.setAttribute("aria-describedby", "form-error");
      else el.removeAttribute("aria-describedby");
    };
    mark("nombre", !nombre);
    mark("telefono", !telefono);
    mark("tipo", !tipo);
    mark("mensaje", !mensaje);
    if (!nombre) missing.push("nombre");
    if (!telefono) missing.push("teléfono");
    if (!tipo) missing.push("tipo de consulta");
    if (!mensaje) missing.push("mensaje");
    if (missing.length) {
      formError.hidden = false;
      formError.textContent = "Por favor complete: " + missing.join(", ") + ".";
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    formError.hidden = true;
    const text =
      `Hola, buen día. Mi nombre es ${nombre} y mi teléfono es ${telefono}.\n` +
      `Quisiera consultar sobre: ${tipo}.\n` +
      `Mi consulta: ${mensaje}\n` +
      `Gracias.`;
    const url = "https://wa.me/50685660110?text=" + encodeURIComponent(text);
    window.open(url, "_blank", "noopener");
  });

  /* year-less footer already static */
})();


/* ---- v4: menús desplegables de la pastilla y tarjetas de la portada ----
   Con mouse se abren al pasar el cursor (CSS); con teclado y toque se abren con clic/Enter. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const canHover = window.matchMedia("(hover: hover)").matches;

  const groups = [
    { items: $$(".nav-item"), trigger: ".nav-trigger" },
    { items: $$(".hero-card"), trigger: ".hero-card-btn" },
  ];

  const closeAll = (except, blur) => {
    groups.forEach(({ items, trigger }) => items.forEach((li) => {
      if (li === except) return;
      li.classList.remove("is-open");
      const b = li.querySelector(trigger);
      b?.setAttribute("aria-expanded", "false");
      if (blur && li.contains(document.activeElement)) document.activeElement.blur();
    }));
  };

  groups.forEach(({ items, trigger }) => items.forEach((li) => {
    const btn = li.querySelector(trigger);
    btn?.addEventListener("click", (e) => {
      // Con mouse el menú ya se abrió al pasar el cursor; el clic no debe cerrarlo.
      if (canHover && e.detail > 0) return;
      const open = !li.classList.contains("is-open");
      closeAll(li);
      li.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", String(open));
    });
    // Teclado: Tab fuera del grupo lo cierra.
    li.addEventListener("focusout", (e) => {
      if (!li.contains(e.relatedTarget)) {
        li.classList.remove("is-open");
        btn?.setAttribute("aria-expanded", "false");
      }
    });
    // Con mouse: aria-expanded sigue al cursor.
    if (canHover) {
      li.addEventListener("mouseenter", () => btn?.setAttribute("aria-expanded", "true"));
      li.addEventListener("mouseleave", () => btn?.setAttribute("aria-expanded", li.classList.contains("is-open") ? "true" : "false"));
    }
  }));

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".nav-item, .hero-card")) closeAll();
    else if (e.target.closest(".nav-drop a, .hero-panel a")) closeAll(null, false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAll(null, true);
  });
})();
