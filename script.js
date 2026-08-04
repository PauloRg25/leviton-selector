/* 1. Configuracion */
const LOCATION_COLUMNS = {
  "Tablero Principal": "Tablero Principal",
  "Tablero Secundario": "Tablero Secundario",
  "Circuito Ramal": "Circuito Ramal"
};

const ALT_SERIES = ["R", "P", "B", "M", "X"];

const IMAGE_PLACEHOLDER = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="620" viewBox="0 0 900 620"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#0f1e36"/><stop offset="1" stop-color="#1b2f52"/></linearGradient></defs><rect width="900" height="620" fill="url(#g)"/><rect x="70" y="70" width="760" height="480" rx="30" fill="#ffffff" opacity="0.08"/><text x="450" y="280" text-anchor="middle" fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="700">LEVITON</text><text x="450" y="340" text-anchor="middle" fill="#cfd8e3" font-family="Segoe UI, Arial, sans-serif" font-size="24">Imagen no disponible</text></svg>`)}`;

/* 2. Estado */
const state = {
  models: [],
  rules: [],
  modelsBySerie: new Map(),
  modelLookupCache: new Map(),
  selection: {
    sistema: "",
    voltaje: "",
    ubicacion: "",
    conoceImax: "",
    imax: ""
  }
};

const elements = {
  searchInput: document.getElementById("searchInput"),
  searchButton: document.getElementById("searchButton"),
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
  heroWhatsapp: document.getElementById("heroWhatsapp"),
  initialState: document.getElementById("initialState")
};

const imageResolutionCache = new Map();

let currentResult = null;

/* 3. Carga de datos */
async function loadJson(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`No se pudo cargar ${path}`);
  }
  return response.json();
}

function normalizeRules(rawRules) {
  return rawRules.map((rule) => {
    const normalized = {};
    Object.keys(rule).forEach((key) => {
      normalized[key.trim()] = rule[key];
    });
    return normalized;
  });
}

function buildModelIndexes() {
  const bySerie = new Map();
  state.models.forEach((model) => {
    const serie = model["Serie"];
    if (!bySerie.has(serie)) {
      bySerie.set(serie, []);
    }
    bySerie.get(serie).push(model);
  });

  state.modelsBySerie = bySerie;
  state.modelLookupCache = new Map();
}

/* 4. Utilidades */
function safeText(value) {
  return value === null || value === undefined || value === "" ? "-" : String(value);
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function getTrimmedRuleValue(rule, keyName) {
  const key = Object.keys(rule).find((k) => k.trim() === keyName);
  return key ? rule[key] : undefined;
}

function parseImaxNumbers(imaxText) {
  return String(imaxText || "")
    .replace(/,/g, ".")
    .match(/\d+(?:\.\d+)?/g)
    ?.map((n) => Number(n))
    .filter((n) => Number.isFinite(n)) || [];
}

function toDriveDirectUrl(value) {
  const fileMatch = String(value).match(/drive\.google\.com\/file\/d\/([^/]+)/i);
  if (fileMatch) {
    return `https://drive.google.com/uc?export=view&id=${fileMatch[1]}`;
  }

  const idMatch = String(value).match(/[?&]id=([^&]+)/i);
  if (idMatch) {
    return `https://drive.google.com/uc?export=view&id=${idMatch[1]}`;
  }

  return String(value);
}

function getImageColumnValue(model) {
  return model?.["Imagen"] || model?.["Imágen"] || model?.["imagen"] || "";
}

function buildImageCandidates(model) {
  const candidates = [];
  const imageValue = getImageColumnValue(model);

  if (imageValue) {
    candidates.push(toDriveDirectUrl(imageValue));
    candidates.push(String(imageValue));
  }

  const modelName = model?.["Modelo"];
  if (modelName) {
    candidates.push(`assets/images/${modelName}.jpg`);
    candidates.push(`assets/images/${modelName}.webp`);
    candidates.push(`assets/images/${modelName}.png`);
    candidates.push(`assets/images/${modelName}.jpeg`);
  }

  return [...new Set(candidates.filter(Boolean))];
}

function canLoadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    const done = (ok) => {
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };

    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = url;
  });
}

async function resolveImageUrl(model) {
  if (!model) return IMAGE_PLACEHOLDER;

  const cacheKey = safeText(model["Modelo"] || model["COD. LMY"]);
  if (imageResolutionCache.has(cacheKey)) {
    return imageResolutionCache.get(cacheKey);
  }

  const candidates = buildImageCandidates(model);
  for (const candidate of candidates) {
    // Validate image availability before assigning it to the final UI element.
    if (await canLoadImage(candidate)) {
      imageResolutionCache.set(cacheKey, candidate);
      return candidate;
    }
  }

  imageResolutionCache.set(cacheKey, IMAGE_PLACEHOLDER);
  return IMAGE_PLACEHOLDER;
}

function assignResolvedImage(target, model) {
  if (!target) return;
  target.src = IMAGE_PLACEHOLDER;
  resolveImageUrl(model).then((url) => {
    target.src = url;
  }).catch(() => {
    target.src = IMAGE_PLACEHOLDER;
  });
}

/* 5. Construccion de filtros */
function setSelectOptions(select, values, placeholder) {
  const options = [`<option value="">${placeholder}</option>`]
    .concat(values.map((value) => `<option value="${value}">${value}</option>`));
  select.innerHTML = options.join("");
}

function setupFlowLabels() {
  const labels = document.querySelectorAll(".filter-group label span");
  if (labels[0]) labels[0].textContent = "Ubicación";
  if (labels[1]) labels[1].textContent = "Sistema";
  if (labels[2]) labels[2].textContent = "Voltaje";
  if (labels[3]) labels[3].textContent = "¿Conoce Imax?";
  if (labels[4]) labels[4].textContent = "Imax solicitado";

  if (elements.searchInput) {
    elements.searchInput.value = "";
    elements.searchInput.disabled = true;
    elements.searchInput.placeholder = "Búsqueda deshabilitada en este flujo";
  }
  if (elements.searchButton) {
    elements.searchButton.disabled = true;
  }
}

function updateKpis() {
  elements.kpiTotal.textContent = state.models.length;
  elements.kpiInventory.textContent = state.models.filter((model) => String(model["Estado"]).toLowerCase() === "activo").length;
}

function updateKpiVoltage(model) {
  elements.kpiVoltage.textContent = safeText(model?.["Voltaje"]);
}

function buildFlowControls() {
  setSelectOptions(elements.tipo, Object.keys(LOCATION_COLUMNS), "Seleccione ubicación");
  setSelectOptions(elements.sistema, [...new Set(state.rules.map((r) => r["Sistema"]))].filter(Boolean).sort(), "Seleccione sistema");
  setSelectOptions(elements.voltaje, [], "Seleccione voltaje");
  setSelectOptions(elements.aplicacion, ["Sí", "No"], "¿Conoce Imax?");
  setSelectOptions(elements.serie, [], "Seleccione Imax");

  elements.voltaje.disabled = true;
  elements.aplicacion.disabled = true;
  elements.serie.disabled = true;
  elements.serie.closest("label").style.display = "none";
}

function updateVoltageOptions() {
  const { sistema } = state.selection;
  const voltajes = [...new Set(
    state.rules
      .filter((r) => !sistema || r["Sistema"] === sistema)
      .map((r) => r["Voltaje"])
  )].filter(Boolean).sort();

  setSelectOptions(elements.voltaje, voltajes, "Seleccione voltaje");
  elements.voltaje.disabled = !sistema;
}

function updateConoceImaxAvailability() {
  const ready = state.selection.sistema && state.selection.voltaje && state.selection.ubicacion;
  elements.aplicacion.disabled = !ready;
  if (!ready) {
    elements.aplicacion.value = "";
    state.selection.conoceImax = "";
  }
}

function updateImaxOptions() {
  if (state.selection.conoceImax !== "Sí") {
    elements.serie.value = "";
    state.selection.imax = "";
    elements.serie.disabled = true;
    elements.serie.closest("label").style.display = "none";
    return;
  }

  const locationColumn = getActiveLocationColumn();
  const imaxValues = [...new Set(
    state.rules
      .filter((rule) => {
        const ruleLocation = toNumber(getTrimmedRuleValue(rule, locationColumn));
        return rule["Sistema"] === state.selection.sistema &&
          rule["Voltaje"] === state.selection.voltaje &&
          rule["¿Conoce Imax?"] === "Sí" &&
          ruleLocation === 1;
      })
      .map((rule) => rule["Imax solicitado"])
      .filter((value) => value !== null && value !== undefined)
      .map((value) => String(value))
  )].sort((a, b) => Number(a) - Number(b));

  setSelectOptions(elements.serie, imaxValues, "Seleccione Imax");
  elements.serie.disabled = false;
  elements.serie.closest("label").style.display = "";
}

/* 6. Motor de decision */
function getActiveLocationColumn() {
  return LOCATION_COLUMNS[state.selection.ubicacion] || "";
}

function findRule() {
  const locationColumn = getActiveLocationColumn();
  if (!locationColumn) return null;

  const requiredImax = state.selection.conoceImax === "Sí" ? state.selection.imax : "";

  return state.rules.find((rule) => {
    const locationFlag = toNumber(getTrimmedRuleValue(rule, locationColumn));
    const sameBase =
      rule["Sistema"] === state.selection.sistema &&
      rule["Voltaje"] === state.selection.voltaje &&
      rule["¿Conoce Imax?"] === state.selection.conoceImax &&
      locationFlag === 1;

    if (!sameBase) return false;

    if (state.selection.conoceImax === "Sí") {
      return String(rule["Imax solicitado"]) === String(requiredImax);
    }

    return true;
  }) || null;
}

function pickCompatibleModel(rule) {
  return pickModelForSeries(rule, rule["Serie Recomendada"]);
}

function pickModelForSeries(rule, serie) {
  const cacheKey = [
    serie,
    rule["Sistema"],
    rule["Voltaje"],
    rule["¿Conoce Imax?"],
    String(rule["Imax solicitado"] ?? "")
  ].join("|");

  if (state.modelLookupCache.has(cacheKey)) {
    return state.modelLookupCache.get(cacheKey);
  }

  const serieModels = state.modelsBySerie.get(serie) || [];
  const sameElectrical = serieModels.filter((model) =>
    model["Serie"] === serie &&
    model["Sistema"] === rule["Sistema"] &&
    model["Voltaje"] === rule["Voltaje"]
  );

  if (!sameElectrical.length) {
    state.modelLookupCache.set(cacheKey, null);
    return null;
  }

  if (rule["¿Conoce Imax?"] === "Sí") {
    const requested = toNumber(rule["Imax solicitado"]);
    const exact = sameElectrical.find((model) => {
      const values = parseImaxNumbers(model["Imax - Corriente Máxima de Descarga (kA)"]);
      return requested !== null && values.some((v) => v === requested);
    });
    if (exact) {
      state.modelLookupCache.set(cacheKey, exact);
      return exact;
    }

    const compatible = sameElectrical.find((model) => {
      const values = parseImaxNumbers(model["Imax - Corriente Máxima de Descarga (kA)"]);
      const maxValue = values.length ? Math.max(...values) : null;
      return requested !== null && maxValue !== null && requested <= maxValue;
    });
    if (compatible) {
      state.modelLookupCache.set(cacheKey, compatible);
      return compatible;
    }
  }

  state.modelLookupCache.set(cacheKey, sameElectrical[0]);
  return sameElectrical[0];
}

function getAlternativeSeries(rule) {
  return ALT_SERIES.filter((serie) => toNumber(rule[serie]) === 1);
}

function evaluateSelection() {
  const hasBaseSelection = state.selection.sistema && state.selection.voltaje && state.selection.ubicacion && state.selection.conoceImax;
  const requiresImax = state.selection.conoceImax === "Sí";

  if (!hasBaseSelection || (requiresImax && !state.selection.imax)) {
    currentResult = null;
    renderEmptyState();
    return;
  }

  const rule = findRule();
  if (!rule) {
    currentResult = null;
    renderNoMatchState();
    return;
  }

  const model = pickCompatibleModel(rule);
  if (!model) {
    currentResult = null;
    renderNoMatchState();
    return;
  }

  renderRecommendation(rule, model);
}

/* 7. Render */
function renderEmptyState() {
  elements.initialState.style.display = "";
  elements.resultsCount.textContent = 0;
  elements.kpiFiltered.textContent = 0;
  elements.kpiVoltage.textContent = "-";
  elements.filterSummary.textContent = "Seleccione las características del sistema para visualizar el protector contra sobretensión recomendado.";

  elements.modelList.innerHTML = '<div class="empty-state"><h3>Sin recomendación</h3><p>Seleccione Sistema, Voltaje, Ubicación y condición de Imax para continuar.</p></div>';
  elements.detailContent.innerHTML = '<div class="empty-state"><h3>Sin selección</h3><p>Seleccione las características del sistema para encontrar el protector contra sobretensión recomendado.</p></div>';

  elements.heroTitle.textContent = "Sin selección";
  elements.heroSubtitle.textContent = "Seleccione las características del sistema para encontrar el protector contra sobretensión recomendado.";
  elements.heroImage.removeAttribute("src");
  elements.heroImage.style.display = "none";
  elements.heroFicha.style.display = "none";
  elements.heroWhatsapp.style.display = "none";
}

function renderNoMatchState() {
  elements.initialState.style.display = "";
  elements.resultsCount.textContent = 0;
  elements.kpiFiltered.textContent = 0;
  elements.kpiVoltage.textContent = "-";
  elements.filterSummary.textContent = "No existe una recomendación en la Matriz de Decisión para la combinación seleccionada.";

  elements.modelList.innerHTML = '<div class="empty-state"><h3>Sin recomendación</h3><p>No existe una regla compatible en la Matriz de Decisión.</p></div>';
  elements.detailContent.innerHTML = '<div class="empty-state"><h3>Sin coincidencias</h3><p>No se encontró una configuración válida para esta combinación.</p></div>';

  elements.heroTitle.textContent = "Sin coincidencias";
  elements.heroSubtitle.textContent = "No existe recomendación fuera de la Matriz de Decisión.";
  elements.heroImage.removeAttribute("src");
  elements.heroImage.style.display = "none";
  elements.heroFicha.style.display = "none";
  elements.heroWhatsapp.style.display = "none";
}

function openFicha(model) {
  const url = model && model["Ficha Técnica"];
  if (url) {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function openWhatsApp(model) {
  if (!model) return;
  const message = `Hola, necesito cotizar el modelo ${safeText(model["Modelo"])} (${safeText(model["COD. LMY"])}).`;
  const url = `https://wa.me/593987750099?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function renderRecommendation(rule, model) {
  const alternativeSeries = getAlternativeSeries(rule);
  const alternativeCards = alternativeSeries.map((serie) => {
    const altModel = pickModelForSeries(rule, serie);
    return {
      serie,
      model: altModel
    };
  });

  currentResult = { rule, model };
  elements.initialState.style.display = "none";
  elements.resultsCount.textContent = alternativeSeries.length;
  elements.kpiFiltered.textContent = 1;
  updateKpiVoltage(model);
  elements.filterSummary.textContent = `Regla ${safeText(rule["ID"])} aplicada desde Matriz de Decisión.`;

  elements.modelList.innerHTML = `
    <article class="model-card active">
      <h4>Serie recomendada: ${safeText(rule["Serie Recomendada"])}</h4>
      <div class="model-meta">
        <span>ID Regla: ${safeText(rule["ID"])}</span>
        <span>Alternativas: ${alternativeSeries.length ? alternativeSeries.join(", ") : "Sin alternativas"}</span>
        <span>Imax: ${rule["¿Conoce Imax?"] === "Sí" ? safeText(rule["Imax solicitado"]) : "No especificado"}</span>
      </div>
    </article>
  `;

  elements.heroTitle.textContent = safeText(model["Modelo"]);
  elements.heroSubtitle.textContent = `${safeText(model["COD. LMY"])} · ${safeText(model["Tipo"])} · ${safeText(model["Voltaje"])}`;
  elements.heroImage.src = IMAGE_PLACEHOLDER;
  elements.heroImage.alt = safeText(model["Modelo"]);
  elements.heroImage.style.display = "";
  elements.heroFicha.style.display = "";
  elements.heroWhatsapp.style.display = "";

  elements.detailContent.innerHTML = `
    <div class="detail-card">
      <div class="detail-top">
        <img data-role="recommended-image" src="${IMAGE_PLACEHOLDER}" alt="${safeText(model["Modelo"])}" />
        <div>
          <p class="hero-badge">Producto recomendado</p>
          <h3>${safeText(model["Modelo"])}</h3>
          <p>${safeText(model["COD. LMY"])}</p>
          <div class="hero-actions">
            <button class="primary-btn" data-action="ficha">Descargar ficha técnica</button>
            <button class="secondary-btn" data-action="whatsapp">Cotizar por WhatsApp</button>
          </div>
        </div>
      </div>
      <div class="detail-grid">
        <div class="detail-item"><span>Serie</span><strong>${safeText(model["Serie"])}</strong></div>
        <div class="detail-item"><span>Modelo</span><strong>${safeText(model["Modelo"])}</strong></div>
        <div class="detail-item"><span>Tipo UL</span><strong>${safeText(model["Tipo"])}</strong></div>
        <div class="detail-item"><span>Aplicación Recomendada</span><strong>${safeText(model["Aplicación Recomendada"])}</strong></div>
        <div class="detail-item"><span>MCOV</span><strong>${safeText(model["MCOV"])}</strong></div>
        <div class="detail-item"><span>VPR</span><strong>${safeText(model["VPR"])}</strong></div>
        <div class="detail-item"><span>In</span><strong>${safeText(model["In - Corriente Nominal de Descarga (kA)"])}</strong></div>
        <div class="detail-item"><span>Imax</span><strong>${safeText(model["Imax - Corriente Máxima de Descarga (kA)"])}</strong></div>
        <div class="detail-item"><span>SCCR</span><strong>${safeText(model["SCCR"])}</strong></div>
        <div class="detail-item"><span>Índice de Protección</span><strong>${safeText(model["Índice de protección"])}</strong></div>
        <div class="detail-item"><span>LED</span><strong>${safeText(model["LED de estado de protección"])}</strong></div>
        <div class="detail-item"><span>Alarma</span><strong>${safeText(model["Alarma audible"])}</strong></div>
        <div class="detail-item"><span>Contactos Secos</span><strong>${safeText(model["Contactos secos Forma C"])}</strong></div>
        <div class="detail-item"><span>EMI/RFI</span><strong>${safeText(model["Filtrado EMI/RFI (UL 1283)"])}</strong></div>
        <div class="detail-item"><span>Precio</span><strong>${safeText(model["PVP"])}</strong></div>
        <div class="detail-item"><span>Alternativas</span><strong>${alternativeSeries.length ? alternativeSeries.join(", ") : "Sin alternativas"}</strong></div>
      </div>
      <div class="detail-grid">
        <div class="detail-item"><span>Justificación</span><strong>${safeText(rule["Justificación"])}</strong></div>
        <div class="detail-item"><span>Observación</span><strong>${safeText(rule["Observación"])}</strong></div>
      </div>
    </div>
    ${alternativeCards.map((alt, index) => `
      <div class="detail-card">
        <div class="detail-top">
          <img data-role="alternative-image" data-alt-index="${index}" src="${IMAGE_PLACEHOLDER}" alt="${safeText(alt.model?.["Modelo"] || `Serie ${alt.serie}`)}" />
          <div>
            <p class="hero-badge">Alternativa de serie ${safeText(alt.serie)}</p>
            <h3>${safeText(alt.model?.["Modelo"] || `Serie ${alt.serie} sin modelo disponible`)}</h3>
            <p>${safeText(alt.model?.["COD. LMY"] || "Sin código")}</p>
            <div class="hero-actions">
              <button class="primary-btn" data-action="ficha-alt" data-alt-index="${index}" ${alt.model?.["Ficha Técnica"] ? "" : "disabled"}>Ver ficha técnica</button>
            </div>
          </div>
        </div>
        <div class="detail-grid">
          <div class="detail-item"><span>Serie</span><strong>${safeText(alt.serie)}</strong></div>
          <div class="detail-item"><span>Modelo</span><strong>${safeText(alt.model?.["Modelo"] || "No disponible")}</strong></div>
          <div class="detail-item"><span>Imax</span><strong>${safeText(alt.model?.["Imax - Corriente Máxima de Descarga (kA)"] || "No disponible")}</strong></div>
          <div class="detail-item"><span>MCOV</span><strong>${safeText(alt.model?.["MCOV"] || "No disponible")}</strong></div>
        </div>
      </div>
    `).join("")}
  `;

  const fichaBtn = elements.detailContent.querySelector('[data-action="ficha"]');
  const waBtn = elements.detailContent.querySelector('[data-action="whatsapp"]');
  fichaBtn.addEventListener("click", () => openFicha(model));
  waBtn.addEventListener("click", () => openWhatsApp(model));

  assignResolvedImage(elements.heroImage, model);
  assignResolvedImage(elements.detailContent.querySelector('[data-role="recommended-image"]'), model);

  elements.detailContent.querySelectorAll('[data-role="alternative-image"]').forEach((img) => {
    const index = Number(img.dataset.altIndex);
    const alt = alternativeCards[index];
    assignResolvedImage(img, alt?.model || null);
  });

  elements.detailContent.querySelectorAll('[data-action="ficha-alt"]').forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.altIndex);
      const alt = alternativeCards[index];
      if (alt?.model) {
        openFicha(alt.model);
      }
    });
  });
}

/* 8. Eventos */
function handleSystemChange() {
  state.selection.sistema = elements.sistema.value;
  state.selection.voltaje = "";
  state.selection.conoceImax = "";
  state.selection.imax = "";
  elements.voltaje.value = "";
  elements.aplicacion.value = "";
  elements.serie.value = "";

  updateVoltageOptions();
  updateConoceImaxAvailability();
  updateImaxOptions();
  evaluateSelection();
}

function handleVoltageChange() {
  state.selection.voltaje = elements.voltaje.value;
  state.selection.conoceImax = "";
  state.selection.imax = "";
  elements.aplicacion.value = "";
  elements.serie.value = "";

  updateConoceImaxAvailability();
  updateImaxOptions();
  evaluateSelection();
}

function handleLocationChange() {
  state.selection.ubicacion = elements.tipo.value;
  state.selection.conoceImax = "";
  state.selection.imax = "";
  elements.aplicacion.value = "";
  elements.serie.value = "";

  updateConoceImaxAvailability();
  updateImaxOptions();
  evaluateSelection();
}

function handleConoceImaxChange() {
  state.selection.conoceImax = elements.aplicacion.value;
  state.selection.imax = "";
  elements.serie.value = "";

  updateImaxOptions();
  evaluateSelection();
}

function handleImaxChange() {
  state.selection.imax = elements.serie.value;
  evaluateSelection();
}

function bindEvents() {
  elements.tipo.addEventListener("change", handleLocationChange);
  elements.sistema.addEventListener("change", handleSystemChange);
  elements.voltaje.addEventListener("change", handleVoltageChange);
  elements.aplicacion.addEventListener("change", handleConoceImaxChange);
  elements.serie.addEventListener("change", handleImaxChange);

  elements.heroFicha.addEventListener("click", () => {
    if (currentResult?.model) {
      openFicha(currentResult.model);
    }
  });

  elements.heroWhatsapp.addEventListener("click", () => {
    if (currentResult?.model) {
      openWhatsApp(currentResult.model);
    }
  });
}

/* 9. Inicializacion */
async function init() {
  try {
    const [modelsJson, rulesJson] = await Promise.all([
      loadJson("modelos.json"),
      loadJson("matrizDecision.json")
    ]);

    state.models = Array.isArray(modelsJson) ? modelsJson : [];
    state.rules = Array.isArray(rulesJson) ? normalizeRules(rulesJson) : [];
    buildModelIndexes();

    if (!state.models.length || !state.rules.length) {
      throw new Error("No se pudieron cargar los datos del configurador.");
    }

    setupFlowLabels();
    buildFlowControls();
    updateKpis();
    bindEvents();
    renderEmptyState();
  } catch (error) {
    console.error(error);
    elements.modelList.innerHTML = '<div class="empty-state"><h3>Sin datos</h3><p>No se pudieron leer modelos.json y matrizDecision.json.</p></div>';
    elements.detailContent.innerHTML = '<div class="empty-state"><h3>Error de lectura</h3><p>Verifique que los archivos JSON estén disponibles y en formato válido.</p></div>';
  }
}

init();
