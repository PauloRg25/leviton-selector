const state = {
  models: Array.isArray(window.LEVITON_MODELS) ? window.LEVITON_MODELS : [],
  filtered: [],
  selectedId: null,
  filters: {}
};

const elements = {
  searchInput: document.getElementById("searchInput"),
  tipo: document.getElementById("tipoFilter"),
  sistema: document.getElementById("sistemaFilter"),
  voltaje: document.getElementById("voltajeFilter"),
  aplicacion: document.getElementById("aplicacionFilter"),
  serie: document.getElementById("serieFilter"),
  resultsCount: document.getElementById("resultsCount"),
  modelList: document.getElementById("modelList"),
  detailContent: document.getElementById("detailContent"),
  filterSummary: document.getElementById("filterSummary"),
  kpiTotal: document.getElementById("kpiTotal"),
  kpiInventory: document.getElementById("kpiInventory"),
  kpiFiltered: document.getElementById("kpiFiltered"),
  kpiVoltage: document.getElementById("kpiVoltage"),
  heroTitle: document.getElementById("heroTitle"),
  heroSubtitle: document.getElementById("heroSubtitle"),
  heroImage: document.getElementById("heroImage"),
  heroFicha: document.getElementById("heroFicha"),
  heroWhatsapp: document.getElementById("heroWhatsapp")
};

function getActiveFilters() {
  return {
    search: elements.searchInput.value.trim().toLowerCase(),
    tipo: elements.tipo.value,
    sistema: elements.sistema.value,
    voltaje: elements.voltaje.value,
    aplicacion: elements.aplicacion.value,
    serie: elements.serie.value
  };
}

function buildFilterOptions() {
  const values = {
    tipo: [...new Set(state.models.map((item) => item.tipo))].filter(Boolean).sort(),
    sistema: [...new Set(state.models.map((item) => item.sistema))].filter(Boolean).sort(),
    voltaje: [...new Set(state.models.map((item) => item.voltaje))].filter(Boolean).sort(),
    aplicacion: [...new Set(state.models.map((item) => item.aplicacion))].filter(Boolean).sort(),
    serie: [...new Set(state.models.map((item) => item.serie))].filter(Boolean).sort()
  };

  Object.entries(values).forEach(([key, options]) => {
    const select = elements[key];
    select.innerHTML = `<option value="">Todos</option>` + options.map((value) => `<option value="${value}">${value}</option>`).join("");
  });
}

function filteredModels() {
  const active = getActiveFilters();
  return state.models.filter((model) => {
    const query = active.search;
    const hayTexto = !query || [model.modelo, model.codigo, model.tipo, model.sistema, model.voltaje, model.aplicacion, model.serie].some((value) => String(value).toLowerCase().includes(query));
    return hayTexto &&
      (!active.tipo || model.tipo === active.tipo) &&
      (!active.sistema || model.sistema === active.sistema) &&
      (!active.voltaje || model.voltaje === active.voltaje) &&
      (!active.aplicacion || model.aplicacion === active.aplicacion) &&
      (!active.serie || model.serie === active.serie);
  });
}

function ensureSelection(items) {
  if (!items.length) {
    state.selectedId = null;
    return;
  }
  if (!state.selectedId || !items.some((item) => item.id === state.selectedId)) {
    state.selectedId = items[0].id;
  }
}

function sameVariantFamily(baseModel, candidate) {
  if (!baseModel || !candidate) return false;
  return baseModel.tipo === candidate.tipo &&
    baseModel.sistema === candidate.sistema &&
    baseModel.voltaje === candidate.voltaje &&
    baseModel.aplicacion === candidate.aplicacion;
}

function renderModelList() {
  state.filtered = filteredModels();
  ensureSelection(state.filtered);

  elements.resultsCount.textContent = 0;
  elements.kpiFiltered.textContent = 0;
  elements.filterSummary.textContent = state.filtered.length ? "0 variantes disponibles" : "Sin resultados";

  if (!state.filtered.length) {
    elements.modelList.innerHTML = '<div class="empty-state"><h3>No hay resultados</h3><p>Ajusta los filtros para ver otros modelos.</p></div>';
    elements.detailContent.innerHTML = '<div class="empty-state"><h3>Sin coincidencias</h3><p>No existe un producto compatible con los filtros actuales.</p></div>';
    return;
  }

  const recommended = state.filtered.find((item) => item.id === state.selectedId) || state.filtered[0];
  const variants = state.filtered.filter((item) => sameVariantFamily(recommended, item));

  elements.resultsCount.textContent = variants.length;
  elements.kpiFiltered.textContent = variants.length;
  elements.filterSummary.textContent = `${variants.length} variante${variants.length === 1 ? "" : "s"} disponible${variants.length === 1 ? "" : "s"}`;

  elements.modelList.innerHTML = variants.map((model) => `
    <article class="model-card ${model.id === state.selectedId ? "active" : ""}" data-id="${model.id}">
      <h4>${model.modelo}</h4>
      <div class="model-meta">
        <span>${model.codigo}</span>
        <span>${model.tipo}</span>
        <span>${model.voltaje}</span>
      </div>
    </article>
  `).join("");

  document.querySelectorAll(".model-card").forEach((card) => {
    card.addEventListener("click", () => {
      state.selectedId = Number(card.dataset.id);
      renderModelList();
      renderDetail();
    });
  });

  renderDetail();
}

function resolveImageUrl(model) {
  const value = model?.imagen || "";
  if (!value) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="100%" height="100%" rx="28" fill="#121a29"/><rect x="36" y="46" width="168" height="148" rx="24" fill="#ff2745"/><text x="120" y="122" text-anchor="middle" fill="white" font-size="22" font-family="Arial">${model.modelo}</text></svg>`)}`;
  }

  if (value.startsWith("http")) {
    const match = value.match(/drive\.google\.com\/(?:file\/d\/|uc\?export=download\?*|uc\?export=view\?*).*?id=([^&]+)/i);
    if (match) {
      return `https://drive.google.com/uc?export=view&id=${match[1]}`;
    }
    return value;
  }

  if (value.startsWith("assets/")) {
    return value;
  }

  return value;
}

function formatImage(model) {
  return resolveImageUrl(model);
}

function renderDetail() {
  const model = state.filtered.find((item) => item.id === state.selectedId) || state.filtered[0];
  if (!model) {
    elements.detailContent.innerHTML = '<div class="empty-state"><h3>Sin coincidencias</h3><p>Elige otros filtros para comenzar.</p></div>';
    return;
  }

  elements.heroTitle.textContent = `${model.modelo}`;
  elements.heroSubtitle.textContent = `${model.codigo} · ${model.tipo} · ${model.voltaje}`;
  elements.heroImage.src = formatImage(model);
  elements.heroImage.alt = model.modelo;

  elements.detailContent.innerHTML = `
    <div class="detail-card">
      <div class="detail-top">
        <img src="${formatImage(model)}" alt="${model.modelo}" />
        <div>
          <p class="hero-badge">Modelo destacado</p>
          <h3>${model.modelo}</h3>
          <p>${model.codigo}</p>
          <div class="hero-actions">
            <button class="primary-btn" data-action="ficha">Ver ficha técnica</button>
            <button class="secondary-btn" data-action="whatsapp">Cotizar por WhatsApp</button>
          </div>
        </div>
      </div>
      <div class="detail-grid">
        <div class="detail-item"><span>Tipo</span><strong>${model.tipo}</strong></div>
        <div class="detail-item"><span>Sistema</span><strong>${model.sistema}</strong></div>
        <div class="detail-item"><span>Voltaje</span><strong>${model.voltaje}</strong></div>
        <div class="detail-item"><span>MCOV</span><strong>${model.mcov}</strong></div>
        <div class="detail-item"><span>VPR</span><strong>${model.vpr}</strong></div>
        <div class="detail-item"><span>SCCR</span><strong>${model.sccr}</strong></div>
        <div class="detail-item"><span>kA</span><strong>${model.ka}</strong></div>
        <div class="detail-item"><span>NEMA</span><strong>${model.nema}</strong></div>
        <div class="detail-item"><span>Precio</span><strong>${model.precio}</strong></div>
        <div class="detail-item"><span>Inventario</span><strong>${model.inventario}</strong></div>
      </div>
    </div>
  `;

  elements.detailContent.querySelector('[data-action="ficha"]').addEventListener("click", () => openFicha(model));
  elements.detailContent.querySelector('[data-action="whatsapp"]').addEventListener("click", () => openWhatsApp(model));
}

function updateKpis() {
  elements.kpiTotal.textContent = state.models.length;
  elements.kpiInventory.textContent = state.models.filter((model) => String(model.inventario).toLowerCase().includes("stock")).length;
  const voltages = [...new Set(state.models.map((item) => item.voltaje))].filter(Boolean);
  elements.kpiVoltage.textContent = voltages.length ? `${voltages[0]}` : "-";
}

function openFicha(model) {
  if (model.ficha) {
    window.open(model.ficha, "_blank", "noopener,noreferrer");
  }
}

function openWhatsApp(model) {
  const message = `Hola, necesito cotizar el modelo ${model.modelo} (${model.codigo}).`;
  const url = `https://wa.me/593987750099?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function bindEvents() {
  [elements.searchInput, elements.tipo, elements.sistema, elements.voltaje, elements.aplicacion, elements.serie].forEach((control) => {
    control.addEventListener("input", renderModelList);
    control.addEventListener("change", renderModelList);
  });

  elements.heroFicha.addEventListener("click", () => {
    const model = state.filtered.find((item) => item.id === state.selectedId) || state.filtered[0];
    if (model) openFicha(model);
  });

  elements.heroWhatsapp.addEventListener("click", () => {
    const model = state.filtered.find((item) => item.id === state.selectedId) || state.filtered[0];
    if (model) openWhatsApp(model);
  });
}

function init() {
  if (!state.models.length) {
    elements.detailContent.innerHTML = '<div class="empty-state"><h3>Sin datos</h3><p>No se cargaron modelos desde modelos.json.</p></div>';
    elements.modelList.innerHTML = '<div class="empty-state"><h3>Sin datos</h3><p>El archivo modelos.json no está disponible.</p></div>';
    return;
  }

  buildFilterOptions();
  updateKpis();
  bindEvents();
  renderModelList();
}

init();
