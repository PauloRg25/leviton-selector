/* =====================================================
   1. CONFIGURACIÓN
===================================================== */
const CONFIG = {
  dataFiles: {
    models: "modelos.json",
    decisionMatrix: "matrizDecision.json"
  },
  locationMatrixColumns: {
    "Tablero Principal": "Tablero Principal",
    "Tablero Secundario": "Tablero Secundario",
    "Circuito Ramal": "Circuito Ramal"
  },
  uiIds: {
    searchInput: "searchInput",
    searchButton: "searchButton",
    locationSelect: "locationSelect",
    systemSelect: "systemSelect",
    voltageSelect: "voltageSelect",
    knowsImaxSelect: "knowsImaxSelect",
    imaxSelect: "imaxSelect",
    resultsCount: "resultsCount",
    modelList: "modelList",
    detailContent: "detailContent",
    filterSummary: "filterSummary",
    kpiTotal: "kpiTotal",
    kpiInventory: "kpiInventory",
    kpiFiltered: "kpiFiltered",
    kpiVoltage: "kpiVoltage",
    heroTitle: "heroTitle",
    heroSubtitle: "heroSubtitle",
    heroImage: "heroImage",
    heroFicha: "heroFicha",
    heroWhatsapp: "heroWhatsapp",
    initialState: "initialState"
  },
  placeholderImage: "assets/images/R2120-B.jpg"
};

/* =====================================================
   2. ESTADO GLOBAL
===================================================== */
const State = {
  models: [],
  rules: [],
  currentRule: null,
  currentModel: null,
  alternativeModels: [],
  filters: {
    electricalSystem: "",
    voltageLevel: "",
    installationLocation: "",
    knowsImax: "",
    requestedImax: ""
  },
  indexes: {
    modelsBySeriesAndElectrical: new Map(),
    imageByModel: new Map()
  },
  ui: {}
};

/* =====================================================
   3. CARGA DE DATOS
===================================================== */
async function loadModels() {
  const response = await fetch(CONFIG.dataFiles.models, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("No se pudo cargar modelos.json");
  }

  const models = await response.json();
  return Array.isArray(models) ? models : [];
}

async function loadDecisionMatrix() {
  const response = await fetch(CONFIG.dataFiles.decisionMatrix, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("No se pudo cargar matrizDecision.json");
  }

  const rawRules = await response.json();
  if (!Array.isArray(rawRules)) {
    return [];
  }

  return rawRules.map((rule) => {
    const normalizedRule = {};
    Object.keys(rule).forEach((key) => {
      normalizedRule[String(key).trim()] = rule[key];
    });
    return normalizedRule;
  });
}

async function loadData() {
  const [models, rules] = await Promise.all([
    loadModels(),
    loadDecisionMatrix()
  ]);

  State.models = models;
  State.rules = rules;
  buildModelIndexes();
}

/* =====================================================
   4. UTILIDADES
===================================================== */
function textOrDash(value) {
  return value === null || value === undefined || value === "" ? "-" : String(value);
}

function numericOrNull(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function normalizeDriveUrl(urlValue) {
  const urlText = String(urlValue || "");
  const fileMatch = urlText.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
  if (fileMatch) {
    return `https://drive.google.com/uc?export=view&id=${fileMatch[1]}`;
  }

  const idMatch = urlText.match(/[?&]id=([^&]+)/i);
  if (idMatch) {
    return `https://drive.google.com/uc?export=view&id=${idMatch[1]}`;
  }

  return urlText;
}

function getModelImageValue(modelRecord) {
  return modelRecord?.Imagen || modelRecord?.Imágen || modelRecord?.imagen || "";
}

function buildImageCandidates(modelRecord) {
  const candidates = [];
  const imageFieldValue = getModelImageValue(modelRecord);

  if (imageFieldValue) {
    candidates.push(normalizeDriveUrl(imageFieldValue));
    candidates.push(String(imageFieldValue));
  }

  const modelName = modelRecord?.Modelo;
  if (modelName) {
    candidates.push(`assets/images/${modelName}.jpg`);
    candidates.push(`assets/images/${modelName}.webp`);
    candidates.push(`assets/images/${modelName}.png`);
    candidates.push(`assets/images/${modelName}.jpeg`);
  }

  return [...new Set(candidates.filter(Boolean))];
}

function imageExists(url) {
  return new Promise((resolve) => {
    const tempImage = new Image();
    const finish = (exists) => {
      tempImage.onload = null;
      tempImage.onerror = null;
      resolve(exists);
    };

    tempImage.onload = () => finish(true);
    tempImage.onerror = () => finish(false);
    tempImage.src = url;
  });
}

async function resolveImageForModel(modelRecord) {
  if (!modelRecord) {
    return CONFIG.placeholderImage;
  }

  const modelKey = textOrDash(modelRecord.Modelo || modelRecord["COD. LMY"]);
  if (State.indexes.imageByModel.has(modelKey)) {
    return State.indexes.imageByModel.get(modelKey);
  }

  const imageCandidates = buildImageCandidates(modelRecord);
  for (const candidate of imageCandidates) {
    if (await imageExists(candidate)) {
      State.indexes.imageByModel.set(modelKey, candidate);
      return candidate;
    }
  }

  State.indexes.imageByModel.set(modelKey, CONFIG.placeholderImage);
  return CONFIG.placeholderImage;
}

function applyImageWithFallback(imgElement, modelRecord) {
  if (!imgElement) {
    return;
  }

  imgElement.src = CONFIG.placeholderImage;
  resolveImageForModel(modelRecord)
    .then((resolvedSource) => {
      imgElement.src = resolvedSource;
    })
    .catch(() => {
      imgElement.src = CONFIG.placeholderImage;
    });
}

function parseImaxValues(modelRecord) {
  return String(modelRecord?.["Imax - Corriente Máxima de Descarga (kA)"] || "")
    .replace(/,/g, ".")
    .match(/\d+(?:\.\d+)?/g)
    ?.map((item) => Number(item))
    .filter((item) => Number.isFinite(item)) || [];
}

function buildModelIndexes() {
  const groupedModels = new Map();

  State.models.forEach((modelRecord) => {
    const seriesCode = modelRecord.Serie;
    const electricalSystem = modelRecord.Sistema;
    const voltageLevel = modelRecord.Voltaje;
    const indexKey = `${seriesCode}|${electricalSystem}|${voltageLevel}`;

    if (!groupedModels.has(indexKey)) {
      groupedModels.set(indexKey, []);
    }

    groupedModels.get(indexKey).push(modelRecord);
  });

  State.indexes.modelsBySeriesAndElectrical = groupedModels;
  State.indexes.imageByModel = new Map();
}

function getUiRefs() {
  return {
    searchInput: document.getElementById(CONFIG.uiIds.searchInput),
    searchButton: document.getElementById(CONFIG.uiIds.searchButton),
    locationSelect: document.getElementById(CONFIG.uiIds.locationSelect),
    systemSelect: document.getElementById(CONFIG.uiIds.systemSelect),
    voltageSelect: document.getElementById(CONFIG.uiIds.voltageSelect),
    knowsImaxSelect: document.getElementById(CONFIG.uiIds.knowsImaxSelect),
    imaxSelect: document.getElementById(CONFIG.uiIds.imaxSelect),
    resultsCount: document.getElementById(CONFIG.uiIds.resultsCount),
    modelList: document.getElementById(CONFIG.uiIds.modelList),
    detailContent: document.getElementById(CONFIG.uiIds.detailContent),
    filterSummary: document.getElementById(CONFIG.uiIds.filterSummary),
    kpiTotal: document.getElementById(CONFIG.uiIds.kpiTotal),
    kpiInventory: document.getElementById(CONFIG.uiIds.kpiInventory),
    kpiFiltered: document.getElementById(CONFIG.uiIds.kpiFiltered),
    kpiVoltage: document.getElementById(CONFIG.uiIds.kpiVoltage),
    heroTitle: document.getElementById(CONFIG.uiIds.heroTitle),
    heroSubtitle: document.getElementById(CONFIG.uiIds.heroSubtitle),
    heroImage: document.getElementById(CONFIG.uiIds.heroImage),
    heroFicha: document.getElementById(CONFIG.uiIds.heroFicha),
    heroWhatsapp: document.getElementById(CONFIG.uiIds.heroWhatsapp),
    initialState: document.getElementById(CONFIG.uiIds.initialState)
  };
}

function setSelectOptions(selectElement, values, placeholderText) {
  const optionsMarkup = [`<option value="">${placeholderText}</option>`]
    .concat(values.map((value) => `<option value="${value}">${value}</option>`))
    .join("");

  selectElement.innerHTML = optionsMarkup;
}

function clearCurrentSelection() {
  State.currentRule = null;
  State.currentModel = null;
  State.alternativeModels = [];
}

/* =====================================================
   5. FILTROS
===================================================== */
function configureFilterLabels() {
  const filterLabelTexts = document.querySelectorAll(".filter-group label span");
  if (filterLabelTexts[0]) filterLabelTexts[0].textContent = "Ubicación";
  if (filterLabelTexts[1]) filterLabelTexts[1].textContent = "Sistema";
  if (filterLabelTexts[2]) filterLabelTexts[2].textContent = "Voltaje";
  if (filterLabelTexts[3]) filterLabelTexts[3].textContent = "¿Conoce Imax?";
  if (filterLabelTexts[4]) filterLabelTexts[4].textContent = "Imax solicitado";
}

function disableLegacySearchControls() {
  if (State.ui.searchInput) {
    State.ui.searchInput.value = "";
    State.ui.searchInput.disabled = true;
    State.ui.searchInput.placeholder = "Búsqueda deshabilitada en este flujo";
  }

  if (State.ui.searchButton) {
    State.ui.searchButton.disabled = true;
  }
}

function buildFilters() {
  configureFilterLabels();
  disableLegacySearchControls();

  setSelectOptions(
    State.ui.locationSelect,
    Object.keys(CONFIG.locationMatrixColumns),
    "Seleccione ubicación"
  );

  const electricalSystems = [...new Set(State.rules.map((rule) => rule.Sistema))]
    .filter(Boolean)
    .sort();

  setSelectOptions(
    State.ui.systemSelect,
    electricalSystems,
    "Seleccione sistema"
  );

  setSelectOptions(State.ui.voltageSelect, [], "Seleccione voltaje");
  setSelectOptions(State.ui.knowsImaxSelect, ["Sí", "No"], "¿Conoce Imax?");
  setSelectOptions(State.ui.imaxSelect, [], "Seleccione Imax");

  State.ui.voltageSelect.disabled = true;
  State.ui.knowsImaxSelect.disabled = true;
  State.ui.imaxSelect.disabled = true;
  State.ui.imaxSelect.closest("label").style.display = "none";
}

function refreshVoltageFilter() {
  const selectedSystem = State.filters.electricalSystem;
  const voltageOptions = [...new Set(
    State.rules
      .filter((rule) => !selectedSystem || rule.Sistema === selectedSystem)
      .map((rule) => rule.Voltaje)
  )]
    .filter(Boolean)
    .sort();

  setSelectOptions(State.ui.voltageSelect, voltageOptions, "Seleccione voltaje");
  State.ui.voltageSelect.disabled = !selectedSystem;
}

function refreshKnowsImaxFilterState() {
  const isReady =
    Boolean(State.filters.electricalSystem) &&
    Boolean(State.filters.voltageLevel) &&
    Boolean(State.filters.installationLocation);

  State.ui.knowsImaxSelect.disabled = !isReady;
  if (!isReady) {
    State.ui.knowsImaxSelect.value = "";
    State.filters.knowsImax = "";
  }
}

function refreshImaxFilter() {
  if (State.filters.knowsImax !== "Sí") {
    State.ui.imaxSelect.value = "";
    State.ui.imaxSelect.disabled = true;
    State.ui.imaxSelect.closest("label").style.display = "none";
    State.filters.requestedImax = "";
    return;
  }

  const selectedLocation = State.filters.installationLocation;
  const matrixColumn = CONFIG.locationMatrixColumns[selectedLocation] || "";

  const imaxOptions = [...new Set(
    State.rules
      .filter((rule) => {
        const locationFlag = numericOrNull(rule[matrixColumn]);
        return rule.Sistema === State.filters.electricalSystem &&
          rule.Voltaje === State.filters.voltageLevel &&
          rule["¿Conoce Imax?"] === "Sí" &&
          locationFlag === 1;
      })
      .map((rule) => String(rule["Imax solicitado"]))
      .filter((value) => value !== "null" && value !== "undefined")
  )].sort((a, b) => Number(a) - Number(b));

  setSelectOptions(State.ui.imaxSelect, imaxOptions, "Seleccione Imax");
  State.ui.imaxSelect.disabled = false;
  State.ui.imaxSelect.closest("label").style.display = "";
}

/* =====================================================
   6. MOTOR DE DECISIÓN
===================================================== */
function findMatchingRule() {
  const matrixColumn = CONFIG.locationMatrixColumns[State.filters.installationLocation] || "";
  if (!matrixColumn) {
    return null;
  }

  const requiredImax = State.filters.knowsImax === "Sí" ? State.filters.requestedImax : "";

  return State.rules.find((rule) => {
    const locationFlag = numericOrNull(rule[matrixColumn]);
    const sameScenario =
      rule.Sistema === State.filters.electricalSystem &&
      rule.Voltaje === State.filters.voltageLevel &&
      rule["¿Conoce Imax?"] === State.filters.knowsImax &&
      locationFlag === 1;

    if (!sameScenario) {
      return false;
    }

    if (State.filters.knowsImax === "Sí") {
      return String(rule["Imax solicitado"]) === String(requiredImax);
    }

    return true;
  }) || null;
}

function resolveModelForSeries(ruleRecord, seriesCode) {
  const indexKey = `${seriesCode}|${ruleRecord.Sistema}|${ruleRecord.Voltaje}`;
  const compatiblePool = State.indexes.modelsBySeriesAndElectrical.get(indexKey) || [];

  if (!compatiblePool.length) {
    return null;
  }

  if (ruleRecord["¿Conoce Imax?"] === "Sí") {
    const requestedImax = numericOrNull(ruleRecord["Imax solicitado"]);

    const exactMatch = compatiblePool.find((modelRecord) => {
      const imaxValues = parseImaxValues(modelRecord);
      return requestedImax !== null && imaxValues.some((value) => value === requestedImax);
    });

    if (exactMatch) {
      return exactMatch;
    }

    const nearestCompatible = compatiblePool.find((modelRecord) => {
      const imaxValues = parseImaxValues(modelRecord);
      const maxValue = imaxValues.length ? Math.max(...imaxValues) : null;
      return requestedImax !== null && maxValue !== null && requestedImax <= maxValue;
    });

    if (nearestCompatible) {
      return nearestCompatible;
    }
  }

  return compatiblePool[0];
}

function resolveAlternativeModels(ruleRecord) {
  const alternativeModels = [];

  Object.keys(ruleRecord)
    .filter((key) => /^[RPBMX]$/.test(String(key).trim()))
    .forEach((seriesCode) => {
      if (numericOrNull(ruleRecord[seriesCode]) === 1) {
        alternativeModels.push({
          seriesCode,
          modelRecord: resolveModelForSeries(ruleRecord, seriesCode)
        });
      }
    });

  return alternativeModels;
}

function executeDecisionFlow() {
  const hasBaseSelection =
    Boolean(State.filters.electricalSystem) &&
    Boolean(State.filters.voltageLevel) &&
    Boolean(State.filters.installationLocation) &&
    Boolean(State.filters.knowsImax);

  const requiresImax = State.filters.knowsImax === "Sí";

  if (!hasBaseSelection || (requiresImax && !State.filters.requestedImax)) {
    clearCurrentSelection();
    renderEmpty();
    return;
  }

  const ruleRecord = findMatchingRule();
  if (!ruleRecord) {
    clearCurrentSelection();
    renderNoResults();
    return;
  }

  const recommendedSeries = ruleRecord["Serie Recomendada"];
  const recommendedModel = resolveModelForSeries(ruleRecord, recommendedSeries);

  if (!recommendedModel) {
    clearCurrentSelection();
    renderNoResults();
    return;
  }

  State.currentRule = ruleRecord;
  State.currentModel = recommendedModel;
  State.alternativeModels = [];
  State.alternativeModels = resolveAlternativeModels(ruleRecord);

  renderRecommendation();
}

/* =====================================================
   7. RENDER
===================================================== */
function renderKPIs() {
  const activeModels = State.models.filter((modelRecord) =>
    String(modelRecord.Estado || "").toLowerCase() === "activo"
  ).length;

  State.ui.kpiTotal.textContent = String(State.models.length);
  State.ui.kpiInventory.textContent = String(activeModels);
  State.ui.kpiFiltered.textContent = State.currentModel ? "1" : "0";
  State.ui.kpiVoltage.textContent = State.currentModel ? textOrDash(State.currentModel.Voltaje) : "-";
}

function renderEmpty() {
  State.ui.initialState.style.display = "";
  State.ui.resultsCount.textContent = "0";
  State.ui.filterSummary.textContent = "Seleccione las características del sistema para visualizar el protector contra sobretensión recomendado.";

  State.ui.modelList.innerHTML = '<div class="empty-state"><h3>Sin recomendación</h3><p>Seleccione Sistema, Voltaje, Ubicación y condición de Imax para continuar.</p></div>';
  State.ui.detailContent.innerHTML = '<div class="empty-state"><h3>Sin selección</h3><p>Seleccione las características del sistema para encontrar el protector contra sobretensión recomendado.</p></div>';

  State.ui.heroTitle.textContent = "Sin selección";
  State.ui.heroSubtitle.textContent = "Seleccione las características del sistema para encontrar el protector contra sobretensión recomendado.";
  State.ui.heroImage.removeAttribute("src");
  State.ui.heroImage.style.display = "none";
  State.ui.heroFicha.style.display = "none";
  State.ui.heroWhatsapp.style.display = "none";

  renderKPIs();
}

function renderNoResults() {
  State.ui.initialState.style.display = "";
  State.ui.resultsCount.textContent = "0";
  State.ui.filterSummary.textContent = "No existe una recomendación en la Matriz de Decisión para la combinación seleccionada.";

  State.ui.modelList.innerHTML = '<div class="empty-state"><h3>Sin recomendación</h3><p>No existe una regla compatible en la Matriz de Decisión.</p></div>';
  State.ui.detailContent.innerHTML = '<div class="empty-state"><h3>Sin coincidencias</h3><p>No se encontró una configuración válida para esta combinación.</p></div>';

  State.ui.heroTitle.textContent = "Sin coincidencias";
  State.ui.heroSubtitle.textContent = "No existe recomendación fuera de la Matriz de Decisión.";
  State.ui.heroImage.removeAttribute("src");
  State.ui.heroImage.style.display = "none";
  State.ui.heroFicha.style.display = "none";
  State.ui.heroWhatsapp.style.display = "none";

  renderKPIs();
}

function renderAlternatives() {
  return State.alternativeModels.map((alternative, index) => `
      <div class="detail-card">
        <div class="detail-top">
          <img data-role="alternative-image" data-index="${index}" src="${CONFIG.placeholderImage}" alt="${textOrDash(alternative.modelRecord?.Modelo || `Serie ${alternative.seriesCode}`)}" />
          <div>
            <p class="hero-badge">Alternativa de serie ${textOrDash(alternative.seriesCode)}</p>
            <h3>${textOrDash(alternative.modelRecord?.Modelo || `Serie ${alternative.seriesCode} sin modelo disponible`)}</h3>
            <p>${textOrDash(alternative.modelRecord?.["COD. LMY"] || "Sin código")}</p>
            <div class="hero-actions">
              <button class="primary-btn" data-action="alternative-sheet" data-index="${index}" ${alternative.modelRecord?.["Ficha Técnica"] ? "" : "disabled"}>Ver ficha técnica</button>
            </div>
          </div>
        </div>
        <div class="detail-grid">
          <div class="detail-item"><span>Serie</span><strong>${textOrDash(alternative.seriesCode)}</strong></div>
          <div class="detail-item"><span>Modelo</span><strong>${textOrDash(alternative.modelRecord?.Modelo || "No disponible")}</strong></div>
          <div class="detail-item"><span>Imax</span><strong>${textOrDash(alternative.modelRecord?.["Imax - Corriente Máxima de Descarga (kA)"] || "No disponible")}</strong></div>
          <div class="detail-item"><span>MCOV</span><strong>${textOrDash(alternative.modelRecord?.MCOV || "No disponible")}</strong></div>
        </div>
      </div>
    `).join("");
}

function renderRecommendation() {
  const ruleRecord = State.currentRule;
  const modelRecord = State.currentModel;
  const alternativesMarkup = State.alternativeModels.length
    ? renderAlternatives()
    : '<div class="empty-state"><h3>Sin alternativas</h3></div>';
  const alternativeSeries = State.alternativeModels.map((item) => item.seriesCode);

  State.ui.initialState.style.display = "none";
  State.ui.resultsCount.textContent = String(State.alternativeModels.length);
  State.ui.filterSummary.textContent = `Regla ${textOrDash(ruleRecord.ID)} aplicada desde Matriz de Decisión.`;

  State.ui.modelList.innerHTML = `
    <article class="model-card active">
      <h4>Serie recomendada: ${textOrDash(ruleRecord["Serie Recomendada"])}</h4>
      <div class="model-meta">
        <span>ID Regla: ${textOrDash(ruleRecord.ID)}</span>
        <span>Alternativas: ${alternativeSeries.length ? alternativeSeries.join(", ") : "Sin alternativas"}</span>
        <span>Imax: ${ruleRecord["¿Conoce Imax?"] === "Sí" ? textOrDash(ruleRecord["Imax solicitado"]) : "No especificado"}</span>
      </div>
    </article>
  `;

  State.ui.heroTitle.textContent = textOrDash(modelRecord.Modelo);
  State.ui.heroSubtitle.textContent = `${textOrDash(modelRecord["COD. LMY"])} · ${textOrDash(modelRecord.Tipo)} · ${textOrDash(modelRecord.Voltaje)}`;
  State.ui.heroImage.src = CONFIG.placeholderImage;
  State.ui.heroImage.alt = textOrDash(modelRecord.Modelo);
  State.ui.heroImage.style.display = "";
  State.ui.heroFicha.style.display = "";
  State.ui.heroWhatsapp.style.display = "";

  State.ui.detailContent.innerHTML = `
    <div class="detail-card">
      <div class="detail-top">
        <img data-role="recommended-image" src="${CONFIG.placeholderImage}" alt="${textOrDash(modelRecord.Modelo)}" />
        <div>
          <p class="hero-badge">Producto recomendado</p>
          <h3>${textOrDash(modelRecord.Modelo)}</h3>
          <p>${textOrDash(modelRecord["COD. LMY"])}</p>
          <div class="hero-actions">
            <button class="primary-btn" data-action="recommended-sheet">Descargar ficha técnica</button>
            <button class="secondary-btn" data-action="recommended-whatsapp">Cotizar por WhatsApp</button>
          </div>
        </div>
      </div>
      <div class="detail-grid">
        <div class="detail-item"><span>Serie</span><strong>${textOrDash(modelRecord.Serie)}</strong></div>
        <div class="detail-item"><span>Modelo</span><strong>${textOrDash(modelRecord.Modelo)}</strong></div>
        <div class="detail-item"><span>Tipo UL</span><strong>${textOrDash(modelRecord.Tipo)}</strong></div>
        <div class="detail-item"><span>Aplicación Recomendada</span><strong>${textOrDash(modelRecord["Aplicación Recomendada"])}</strong></div>
        <div class="detail-item"><span>MCOV</span><strong>${textOrDash(modelRecord.MCOV)}</strong></div>
        <div class="detail-item"><span>VPR</span><strong>${textOrDash(modelRecord.VPR)}</strong></div>
        <div class="detail-item"><span>In</span><strong>${textOrDash(modelRecord["In - Corriente Nominal de Descarga (kA)"])}</strong></div>
        <div class="detail-item"><span>Imax</span><strong>${textOrDash(modelRecord["Imax - Corriente Máxima de Descarga (kA)"])}</strong></div>
        <div class="detail-item"><span>SCCR</span><strong>${textOrDash(modelRecord.SCCR)}</strong></div>
        <div class="detail-item"><span>Índice de Protección</span><strong>${textOrDash(modelRecord["Índice de protección"])}</strong></div>
        <div class="detail-item"><span>LED</span><strong>${textOrDash(modelRecord["LED de estado de protección"])}</strong></div>
        <div class="detail-item"><span>Alarma</span><strong>${textOrDash(modelRecord["Alarma audible"])}</strong></div>
        <div class="detail-item"><span>Contactos Secos</span><strong>${textOrDash(modelRecord["Contactos secos Forma C"])}</strong></div>
        <div class="detail-item"><span>EMI/RFI</span><strong>${textOrDash(modelRecord["Filtrado EMI/RFI (UL 1283)"])}</strong></div>
        <div class="detail-item"><span>Precio</span><strong>${textOrDash(modelRecord.PVP)}</strong></div>
        <div class="detail-item"><span>Alternativas</span><strong>${alternativeSeries.length ? alternativeSeries.join(", ") : "Sin alternativas"}</strong></div>
      </div>
      <div class="detail-grid">
        <div class="detail-item"><span>Justificación</span><strong>${textOrDash(ruleRecord.Justificación)}</strong></div>
        <div class="detail-item"><span>Observación</span><strong>${textOrDash(ruleRecord.Observación)}</strong></div>
      </div>
    </div>
    ${alternativesMarkup}
  `;

  State.ui.detailContent
    .querySelector('[data-action="recommended-sheet"]')
    .addEventListener("click", () => {
      const technicalSheetUrl = modelRecord["Ficha Técnica"];
      if (technicalSheetUrl) {
        window.open(technicalSheetUrl, "_blank", "noopener,noreferrer");
      }
    });

  State.ui.detailContent
    .querySelector('[data-action="recommended-whatsapp"]')
    .addEventListener("click", () => {
      const message = `Hola, necesito cotizar el modelo ${textOrDash(modelRecord.Modelo)} (${textOrDash(modelRecord["COD. LMY"])}).`;
      const url = `https://wa.me/593987750099?text=${encodeURIComponent(message)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    });

  State.ui.detailContent
    .querySelectorAll('[data-action="alternative-sheet"]')
    .forEach((button) => {
      button.addEventListener("click", () => {
        const index = Number(button.dataset.index);
        const alternative = State.alternativeModels[index];
        const technicalSheetUrl = alternative?.modelRecord?.["Ficha Técnica"];
        if (technicalSheetUrl) {
          window.open(technicalSheetUrl, "_blank", "noopener,noreferrer");
        }
      });
    });

  applyImageWithFallback(State.ui.heroImage, modelRecord);
  applyImageWithFallback(
    State.ui.detailContent.querySelector('[data-role="recommended-image"]'),
    modelRecord
  );

  State.ui.detailContent
    .querySelectorAll('[data-role="alternative-image"]')
    .forEach((imgElement) => {
      const index = Number(imgElement.dataset.index);
      const alternative = State.alternativeModels[index];
      applyImageWithFallback(imgElement, alternative?.modelRecord || null);
    });

  renderKPIs();
}

/* =====================================================
   8. EVENTOS
===================================================== */
function onSystemChange() {
  State.filters.electricalSystem = State.ui.systemSelect.value;
  State.filters.voltageLevel = "";
  State.filters.knowsImax = "";
  State.filters.requestedImax = "";

  State.ui.voltageSelect.value = "";
  State.ui.knowsImaxSelect.value = "";
  State.ui.imaxSelect.value = "";

  refreshVoltageFilter();
  refreshKnowsImaxFilterState();
  refreshImaxFilter();
  executeDecisionFlow();
}

function onVoltageChange() {
  State.filters.voltageLevel = State.ui.voltageSelect.value;
  State.filters.knowsImax = "";
  State.filters.requestedImax = "";

  State.ui.knowsImaxSelect.value = "";
  State.ui.imaxSelect.value = "";

  refreshKnowsImaxFilterState();
  refreshImaxFilter();
  executeDecisionFlow();
}

function onLocationChange() {
  State.filters.installationLocation = State.ui.locationSelect.value;
  State.filters.knowsImax = "";
  State.filters.requestedImax = "";

  State.ui.knowsImaxSelect.value = "";
  State.ui.imaxSelect.value = "";

  refreshKnowsImaxFilterState();
  refreshImaxFilter();
  executeDecisionFlow();
}

function onKnowsImaxChange() {
  State.filters.knowsImax = State.ui.knowsImaxSelect.value;
  State.filters.requestedImax = "";

  State.ui.imaxSelect.value = "";

  refreshImaxFilter();
  executeDecisionFlow();
}

function onImaxChange() {
  State.filters.requestedImax = State.ui.imaxSelect.value;
  executeDecisionFlow();
}

function registerEvents() {
  State.ui.systemSelect.addEventListener("change", onSystemChange);
  State.ui.voltageSelect.addEventListener("change", onVoltageChange);
  State.ui.locationSelect.addEventListener("change", onLocationChange);
  State.ui.knowsImaxSelect.addEventListener("change", onKnowsImaxChange);
  State.ui.imaxSelect.addEventListener("change", onImaxChange);

  State.ui.heroFicha.addEventListener("click", () => {
    if (!State.currentModel) {
      return;
    }

    const technicalSheetUrl = State.currentModel["Ficha Técnica"];
    if (technicalSheetUrl) {
      window.open(technicalSheetUrl, "_blank", "noopener,noreferrer");
    }
  });

  State.ui.heroWhatsapp.addEventListener("click", () => {
    if (!State.currentModel) {
      return;
    }

    const message = `Hola, necesito cotizar el modelo ${textOrDash(State.currentModel.Modelo)} (${textOrDash(State.currentModel["COD. LMY"])}).`;
    const url = `https://wa.me/593987750099?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  });
}

/* =====================================================
   9. INICIALIZACIÓN
===================================================== */
async function init() {
  try {
    // 1. Cargar JSON
    await loadData();

    // 2. Inicializar estado
    State.ui = getUiRefs();
    State.filters.electricalSystem = "";
    State.filters.voltageLevel = "";
    State.filters.installationLocation = "";
    State.filters.knowsImax = "";
    State.filters.requestedImax = "";
    clearCurrentSelection();

    // 3. Construir filtros
    buildFilters();

    // 4. Registrar eventos
    registerEvents();

    // 5. Mostrar pantalla inicial
    renderEmpty();
  } catch (error) {
    console.error(error);
    State.ui = getUiRefs();
    State.ui.modelList.innerHTML = '<div class="empty-state"><h3>Sin datos</h3><p>No se pudieron leer modelos.json y matrizDecision.json.</p></div>';
    State.ui.detailContent.innerHTML = '<div class="empty-state"><h3>Error de lectura</h3><p>Verifique que los archivos JSON estén disponibles y en formato válido.</p></div>';
  }
}

init();
