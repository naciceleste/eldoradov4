(() => {
  const WA = "https://wa.me/50685660110";
  const KEY = "eldorado-v4-pedido";
  const MAX = 99;

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  const load = () => {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  };
  const save = (items) => {
    localStorage.setItem(KEY, JSON.stringify(items));
  };

  const clamp = (n) => {
    const x = Number.parseInt(String(n), 10);
    if (!Number.isFinite(x) || x < 1) return 1;
    return Math.min(MAX, x);
  };

  const keyOf = (nombre, pres) => `${nombre}|${pres}`;

  const presentationsOf = (nombre) => {
    const seen = [];
    $$(".product-card").forEach((card) => {
      const n = $("h2", card)?.textContent.trim();
      const p = $(".product-pres", card)?.textContent.trim();
      if (n === nombre && p && !seen.includes(p)) seen.push(p);
    });
    return seen;
  };

  /* v4: precio por presentacion */
  /* Instantánea al cargar, tomada de cada ficha (precio de la hoja).
     Así, al cambiar el selector no se pierde el monto original de otra talla. */
  const porPresentacion = {};
  $$(".product-card").forEach((card) => {
    const nombre = $("h2", card)?.textContent.trim();
    const pres = $(".product-pres", card)?.textContent.trim();
    if (!nombre || !pres) return;
    const priceEl = $(".product-price", card);
    const wa = $("a.btn-wa", card);
    porPresentacion[nombre] ??= {};
    porPresentacion[nombre][pres] = {
      precio: priceEl ? priceEl.textContent.trim() : "",
      consult: !!(priceEl && priceEl.classList.contains("is-consult")),
      waHref: wa ? wa.getAttribute("href") : "",
    };
  });

  const applyPresentacion = (card, pres) => {
    const nombre = $("h2", card)?.textContent.trim();
    const data = nombre && porPresentacion[nombre] && porPresentacion[nombre][pres];
    if (!data) return;
    const priceEl = $(".product-price", card);
    if (priceEl && data.precio) {
      priceEl.textContent = data.precio;
      priceEl.classList.toggle("is-consult", data.consult);
    }
    const presEl = $(".product-pres", card);
    if (presEl) presEl.textContent = pres;
    const wa = $("a.btn-wa", card);
    if (wa && data.waHref) wa.setAttribute("href", data.waHref);
  };

  let items = load();
  let toastTimer = 0;
  let lastFocus = null;

  const fab = $("#pedido-fab");
  const panel = $("#pedido-panel");
  const backdrop = $("#pedido-backdrop");
  const lista = $("#pedido-lista");
  const vacio = $("#pedido-vacio");
  const vaciar = $("#pedido-vaciar");
  const countEl = $("#pedido-fab-count");
  const form = $("#pedido-form");
  const errorEl = $("#pedido-error");
  const toast = $("#pedido-toast");
  if (!fab || !panel) return;

  const totalQty = () => items.reduce((s, it) => s + it.qty, 0);

  const renderCount = () => {
    const n = totalQty();
    countEl.textContent = String(n);
    countEl.hidden = n === 0;
    fab.setAttribute("aria-label", n ? `Mi pedido, ${n} ${n === 1 ? "producto" : "productos"}` : "Mi pedido");
  };

  const renderList = () => {
    lista.innerHTML = "";
    vacio.hidden = items.length !== 0;
    vaciar.hidden = items.length === 0;
    items.forEach((it, i) => {
      const li = document.createElement("li");
      li.className = "pedido-item";
      li.innerHTML = `
        <div class="pedido-item-foto"></div>
        <div class="pedido-item-info">
          <p class="pedido-item-nombre"></p>
          <p class="pedido-item-pres"></p>
        </div>
        <div class="pedido-item-ops">
          <div class="pedido-cant" role="group" aria-label="Cantidad">
            <button type="button" class="pedido-step" data-dir="-1" data-i="${i}" aria-label="Quitar uno">−</button>
            <input class="pedido-qty" type="number" value="${it.qty}" min="1" max="${MAX}" inputmode="numeric" data-i="${i}" aria-label="Cantidad">
            <button type="button" class="pedido-step" data-dir="1" data-i="${i}" aria-label="Agregar uno">+</button>
          </div>
          <button type="button" class="pedido-quitar" data-i="${i}">Quitar</button>
        </div>`;
      const foto = String(it.foto || "");
      if (/^(\.\.?\/)?assets\//.test(foto) || foto.startsWith("../assets/")) {
        const img = document.createElement("img");
        img.src = foto;
        img.alt = "";
        $(".pedido-item-foto", li).replaceWith(img);
      }
      $(".pedido-item-nombre", li).textContent = it.nombre;
      $(".pedido-item-pres", li).textContent = it.presentacion;
      lista.append(li);
    });
    renderCount();
  };

  const addItem = ({ nombre, presentacion, qty, foto }) => {
    const id = keyOf(nombre, presentacion);
    const found = items.find((it) => it.id === id);
    if (found) found.qty = clamp(found.qty + qty);
    else items.push({ id, nombre, presentacion, qty: clamp(qty), foto: foto || "" });
    save(items);
    renderList();
  };

  const setQty = (i, qty) => {
    if (!items[i]) return;
    items[i].qty = clamp(qty);
    save(items);
    renderList();
  };

  const removeAt = (i) => {
    items.splice(i, 1);
    save(items);
    renderList();
  };

  const clearAll = () => {
    items = [];
    save(items);
    renderList();
  };

  const showToast = () => {
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3200);
  };

  const openPanel = () => {
    toast.hidden = true;
    lastFocus = document.activeElement;
    panel.hidden = false;
    backdrop.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    document.body.classList.add("pedido-open");
    $(".pedido-cerrar", panel)?.focus();
  };

  const closePanel = () => {
    panel.hidden = true;
    backdrop.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    document.body.classList.remove("pedido-open");
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  };

  const isOpen = () => !panel.hidden;

  const mensaje = (tipo, nombre, telefono, notas) => {
    const intro =
      tipo === "Cotización"
        ? "Buen día. Quisiera una cotización de lo siguiente, en Distribuidora El Dorado, Venecia de San Carlos."
        : "Buen día. Quisiera hacer un pedido en Distribuidora El Dorado, Venecia de San Carlos.";
    const lineas = items.map(
      (it) => `• ${it.nombre} — ${it.presentacion} × ${it.qty}`
    );
    const partes = [intro, "", ...lineas, "", `Nombre: ${nombre}`];
    if (telefono) partes.push(`Teléfono: ${telefono}`);
    if (notas) partes.push("", `Notas: ${notas}`);
    return partes.join("\n");
  };

  const waUrl = (texto) => `${WA}?text=${encodeURIComponent(texto)}`;

  /* Expone el armado del mensaje para las capturas / pruebas locales. */
  window.eldoradoPedidoMensaje = (datos) => {
    const tipo = datos?.tipo || "Pedido";
    const texto = mensaje(tipo, datos?.nombre || "", datos?.telefono || "", datos?.notas || "");
    return { texto, url: waUrl(texto) };
  };

  const enhanceCards = () => {
    $$(".product-card").forEach((card) => {
      const nombre = $("h2", card)?.textContent.trim();
      const presEl = $(".product-pres", card);
      const wrap = $(".pedido-pres-wrap", card);
      const sel = $(".pedido-pres-sel", card);
      if (!nombre || !presEl || !wrap || !sel) return;
      const opciones = presentationsOf(nombre);
      if (opciones.length > 1) {
        sel.innerHTML = "";
        opciones.forEach((p) => {
          const opt = document.createElement("option");
          opt.value = p;
          opt.textContent = p;
          if (p === presEl.textContent.trim()) opt.selected = true;
          sel.append(opt);
        });
        wrap.hidden = false;
        sel.addEventListener("change", () => applyPresentacion(card, sel.value));
      }
    });
  };

  $$(".pedido-acciones").forEach((box) => {
    const card = box.closest(".product-card");
    box.addEventListener("click", (ev) => {
      const step = ev.target.closest(".pedido-step");
      if (!step || !box.contains(step)) return;
      const input = $(".pedido-qty", box);
      const dir = Number(step.dataset.dir);
      input.value = String(clamp(Number(input.value || 1) + dir));
    });
    $(".pedido-qty", box)?.addEventListener("change", (ev) => {
      ev.target.value = String(clamp(ev.target.value));
    });
    $(".btn-pedido", box)?.addEventListener("click", () => {
      if (!card) return;
      const nombre = $("h2", card).textContent.trim();
      const sel = $(".pedido-pres-sel", box);
      const presentacion = (sel && !sel.closest(".pedido-pres-wrap")?.hidden)
        ? sel.value
        : $(".product-pres", card).textContent.trim();
      const qty = clamp($(".pedido-qty", box)?.value || 1);
      const foto = $("img", card)?.getAttribute("src") || "";
      addItem({ nombre, presentacion, qty, foto });
      const btn = $(".btn-pedido", box);
      btn.classList.add("is-added");
      const prev = btn.textContent;
      btn.textContent = "Agregado";
      setTimeout(() => {
        btn.classList.remove("is-added");
        btn.textContent = prev;
      }, 1200);
      showToast();
    });
  });

  lista.addEventListener("click", (ev) => {
    const quitar = ev.target.closest(".pedido-quitar");
    const step = ev.target.closest(".pedido-step");
    if (quitar) removeAt(Number(quitar.dataset.i));
    else if (step) {
      const i = Number(step.dataset.i);
      if (!items[i]) return;
      const next = items[i].qty + Number(step.dataset.dir);
      if (next < 1) removeAt(i);
      else setQty(i, next);
    }
  });
  lista.addEventListener("change", (ev) => {
    const input = ev.target.closest(".pedido-qty");
    if (!input) return;
    setQty(Number(input.dataset.i), input.value);
  });

  vaciar.addEventListener("click", () => {
    if (items.length && confirm("¿Desea vaciar toda la lista?")) clearAll();
  });

  fab.addEventListener("click", () => (isOpen() ? closePanel() : openPanel()));
  backdrop.addEventListener("click", closePanel);
  $(".pedido-cerrar", panel)?.addEventListener("click", closePanel);
  $("#pedido-toast-ver")?.addEventListener("click", () => {
    toast.hidden = true;
    openPanel();
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && isOpen()) closePanel();
  });

  if (location.hash === "#mi-pedido" || location.hash === "#pedido") {
    openPanel();
  }
  window.addEventListener("hashchange", () => {
    if (location.hash === "#mi-pedido" || location.hash === "#pedido") openPanel();
  });

  form?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    errorEl.hidden = true;
    errorEl.textContent = "";
    if (!items.length) {
      errorEl.textContent = "Agregue al menos un producto para enviar la solicitud.";
      errorEl.hidden = false;
      return;
    }
    const fd = new FormData(form);
    const nombre = String(fd.get("nombre") || "").trim();
    const telefono = String(fd.get("telefono") || "").trim();
    const tipo = String(fd.get("tipo") || "").trim();
    const notas = String(fd.get("notas") || "").trim();
    if (!nombre) {
      errorEl.textContent = "Por favor, escriba su nombre.";
      errorEl.hidden = false;
      $('[name="nombre"]', form)?.focus();
      return;
    }
    if (tipo !== "Pedido" && tipo !== "Cotización") {
      errorEl.textContent = "Por favor, elija si desea un pedido o una cotización.";
      errorEl.hidden = false;
      return;
    }
    const texto = mensaje(tipo, nombre, telefono, notas);
    window.open(waUrl(texto), "_blank", "noopener");
  });

  enhanceCards();
  renderList();
})();
