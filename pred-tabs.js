"use strict";

const predSummarySortStorageKey = "cpi-next-pred-summary-sort-direction";
const predSummarySelectionStorageKey = "cpi-next-pred-summary-selection-v1";
const predSummarySettingsStorageKey = "cpi-next-pred-summary-settings-v2";
const predSummaryLegacySettingsStorageKey = "cpi-next-pred-summary-settings-v1";
const predSummaryFeatureNames = ["同時押し", "単鍵ラッシュ", "物量", "連打", "連皿", "皿複合", "チャージノート", "BPM変化", "ラスト難", "特徴なし"];
const predSummaryRegularFeatures = predSummaryFeatureNames.filter(name => name !== FEATURE_NONE);
const predSummaryFeatureLevels = ["含まない", "無印", "+", "++"];
const predSummaryFeatureLegend = ["なし", "あり", "+", "++"];
const predSummaryDifficulties = ["N", "H", "A", "L"];
const predSummaryModes = {
  easy: { key: "easy_pred_skill" },
  normal: { key: "calibrated_pred_skill" },
  hard: { key: "hard_pred_skill" },
};
const predSummaryStatusTypes = new Map([
  ["unregistered", { mark: "未", label: "未登録" }],
  ["unowned", { mark: "×", label: "未所持・未解禁" }],
  ["no-play", { mark: "N", label: "NO PLAY" }],
  ["failed", { mark: "F", label: "FAILED" }],
  ["assisted", { mark: "A", label: "ASSISTED" }],
  ["easy", { mark: "E", label: "EASY" }],
  ["clear", { mark: "C", label: "CLEAR" }],
  ["hard", { mark: "H", label: "HARD以上" }],
]);
let predSummarySelectedStatuses = new Set([...predSummaryStatusTypes.keys()].filter(status => status !== "unowned"));
let predSummaryStatusRecords = null;
let predSummaryHasRegisteredStatuses = false;
let predSummaryStatusMessage = "";

function predSummaryGetCurrentStatus(row) {
  const status = String(predSummaryStatusRecords?.get(String(row.chart_id))?.status ?? "").toLowerCase();
  return predSummaryStatusTypes.has(status) ? status : "unregistered";
}

function predSummaryMatchesCurrentStatus(row) {
  return predSummaryStatusRecords === null || predSummarySelectedStatuses.has(predSummaryGetCurrentStatus(row));
}

function predSummaryGetStrongFeatures(row) {
  return window.CpiDifficultyPagesCore?.getStrongFeatures(row?.features) ?? [];
}

function predSummaryCreateStatusChip(status) {
  const chip = document.createElement("span");
  chip.className = "pred-summary__lamp-chip";
  chip.dataset.status = status;
  chip.textContent = predSummaryStatusTypes.get(status).mark;
  chip.setAttribute("aria-hidden", "true");
  return chip;
}

function predSummaryInitializeCurrentStatus() {
  const choices = document.getElementById("predSummaryCurrentStatusChoices");
  if (!choices) return;
  const platform = window.cpiPersonalPlatform?.platform ?? "ac";
  const storageKey = "cpi-next-pred-summary-current-status-v1:" + platform;
  try {
    const raw = window.localStorage.getItem(storageKey);
    const saved = raw && raw.length <= 512 ? JSON.parse(raw) : null;
    if (Array.isArray(saved) && saved.every(status => predSummaryStatusTypes.has(status))) {
      predSummarySelectedStatuses = new Set(saved);
    }
  } catch { /* Keep the initial selection when storage is unavailable. */ }
  for (const [status, { label }] of predSummaryStatusTypes) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pred-summary__status-choice";
    button.setAttribute("aria-pressed", String(predSummarySelectedStatuses.has(status)));
    const caption = document.createElement("span");
    caption.textContent = label;
    button.append(predSummaryCreateStatusChip(status), caption);
    choices.append(button);
    button.addEventListener("click", () => {
      if (predSummarySelectedStatuses.has(status)) predSummarySelectedStatuses.delete(status);
      else predSummarySelectedStatuses.add(status);
      button.setAttribute("aria-pressed", String(predSummarySelectedStatuses.has(status)));
      try {
        window.localStorage.setItem(storageKey, JSON.stringify([...predSummarySelectedStatuses]));
      } catch { /* Filtering still works when saving is unavailable. */ }
      predSummaryRender();
    });
  }
}

function predSummaryDefaultSettings() {
  return {
    adjustedPred: false,
    difficulties: [...predSummaryDifficulties],
    features: Object.fromEntries(predSummaryFeatureNames.map(name => [
      name,
      name === FEATURE_NONE ? { include: true, exclude: true } : { min: 0, max: 3 },
    ])),
  };
}

function predSummaryReadSettings() {
  const defaults = predSummaryDefaultSettings();
  try {
    const raw = window.localStorage.getItem(predSummarySettingsStorageKey)
      ?? window.localStorage.getItem(predSummaryLegacySettingsStorageKey);
    const saved = raw && raw.length <= 8000 ? JSON.parse(raw) : null;
    if (![1, 2].includes(saved?.version) || !Array.isArray(saved.difficulties)
      || saved.difficulties.length > 4 || saved.difficulties.some(value => !predSummaryDifficulties.includes(value))) return defaults;
    defaults.difficulties = [...new Set(saved.difficulties)];
    defaults.adjustedPred = saved.adjustedPred === true;
    for (const name of predSummaryFeatureNames) {
      const value = saved.features?.[name];
      if (name === FEATURE_NONE) {
        for (const mode of ["include", "exclude"]) {
          if (typeof value?.[mode] === "boolean") defaults.features[name][mode] = value[mode];
        }
      } else if (saved.version === 2) {
        if (Number.isInteger(value?.min) && Number.isInteger(value?.max)
          && value.min >= 0 && value.min <= 3 && value.max >= 0 && value.max <= 3
          && (value.min <= value.max || (value.min === 1 && value.max === 0))) {
          defaults.features[name] = { min: value.min, max: value.max };
        }
      } else if (typeof value?.include === "boolean" && typeof value?.exclude === "boolean") {
        defaults.features[name] = value.include && value.exclude
          ? { min: 0, max: 3 }
          : value.include
            ? { min: 1, max: 3 }
            : value.exclude
              ? { min: 0, max: 0 }
              : { min: 1, max: 0 };
      }
    }
  } catch { /* Invalid or unavailable storage uses unrestricted filters. */ }
  return defaults;
}

let predSummarySettings = predSummaryReadSettings();
let predSummaryAnalysis;
let predSummaryDeltas = null;
let predSummaryRequest = 0;
let predSummaryCorrectionMessage = "";
let predSummaryFeatureLoad;

function predSummaryLoadFeatures() {
  const id = window.__FEATURE_DATA_ID__;
  if (id && window.__FEATURE_DATA__?.id === id) return Promise.resolve();
  if (!id) return Promise.reject(new Error("Missing Feature dataset ID"));
  predSummaryFeatureLoad ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "feature-data.js?v=" + encodeURIComponent(id);
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      predSummaryFeatureLoad = null;
      reject(new Error("Could not load Feature dataset"));
    };
    document.head.append(script);
  });
  return predSummaryFeatureLoad;
}

function predSummaryFeatureVector(row, mode) {
  return window.cpiPrediction.featureVector(row, mode, predSummaryRegularFeatures);
}

async function predSummaryRefreshCorrection() {
  const enabled = predSummarySettings.adjustedPred && Boolean(document.getElementById("predSummaryAdjustedPred"));
  const statusFilter = document.getElementById("predSummaryCurrentStatus");
  const request = ++predSummaryRequest;
  predSummaryDeltas = null;
  predSummaryCorrectionMessage = enabled ? "補正Predを計算中です。" : "";
  predSummaryRender();
  if (!enabled && !statusFilter) return;
  let recordsById;
  try {
    const database = await window.cpiStorage.open(window.cpiPersonalPlatform?.platform ?? "ac");
    const records = await new Promise((resolve, reject) => {
      const read = database.transaction("chart-statuses").objectStore("chart-statuses").getAll();
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
    if (request !== predSummaryRequest) return;
    recordsById = new Map(records.map(record => [String(record.chartId), record]));
    if (statusFilter) {
      predSummaryStatusRecords = recordsById;
      predSummaryHasRegisteredStatuses = state.rows.some(row => predSummaryGetCurrentStatus(row) !== "unregistered");
      predSummaryStatusMessage = "";
    }
  } catch {
    if (request !== predSummaryRequest) return;
    predSummaryStatusRecords = null;
    predSummaryHasRegisteredStatuses = false;
    predSummaryStatusMessage = "現在Statusを読み込めなかったため、ランプ表示と絞り込みを適用していません。";
    predSummaryCorrectionMessage = enabled ? "通常のPredを表示しています。" : "";
    predSummaryRender();
    return;
  }
  if (statusFilter) predSummaryRender();
  if (!enabled) return;
  try {
    let result;
    if (recordsById.size) {
      await predSummaryLoadFeatures();
      if (request !== predSummaryRequest) return;
      predSummaryAnalysis ??= window.cpiCreateTargetAnalysis({
        rows: state.rows, predModes: predSummaryModes, featureNames: predSummaryRegularFeatures,
        featureVector: predSummaryFeatureVector, number: getNumericValue,
      });
      result = predSummaryAnalysis(recordsById);
    }
    predSummaryDeltas = result?.model ? result.deltas : null;
    predSummaryCorrectionMessage = predSummaryDeltas
      ? ""
      : "補正Predを推定できるだけのクリアランプ記録がないため、通常のPredを表示しています。";
  } catch {
    if (request !== predSummaryRequest) return;
    predSummaryCorrectionMessage = "補正Predを読み込めなかったため、通常のPredを表示しています。";
  }
  predSummaryRender();
}

function predSummaryMatchesSettings(row) {
  const difficulty = difficultyLabels[normalizeDifficulty(row.difficulty)];
  if (!predSummarySettings.difficulties.includes(difficulty)) return false;
  const features = new Map();
  for (const feature of getRawRowFeatures(row)) {
    const name = normalizeFeature(feature);
    if (!name || name === FEATURE_NONE) continue;
    const plusCount = (String(feature).match(/\+/g) ?? []).length;
    features.set(name, Math.min(3, plusCount + 1));
  }
  const noneSettings = predSummarySettings.features[FEATURE_NONE];
  if (!noneSettings[features.size === 0 ? "include" : "exclude"]) return false;
  return predSummaryRegularFeatures.every(name => {
    const range = predSummarySettings.features[name];
    if (range.min > range.max) return false;
    const strength = features.get(name) ?? 0;
    return strength >= range.min && strength <= range.max;
  });
}
let predSummarySortDirection = "asc";
try {
  if (window.localStorage.getItem(predSummarySortStorageKey) === "desc") predSummarySortDirection = "desc";
} catch { /* Use ascending order when browser storage is unavailable. */ }

function predSummaryGetBin(value) {
  const text = String(value ?? "").trim();
  const numeric = getNumericValue(text);
  if (numeric === null) return null;
  // Read decimal digits directly so binary rounding cannot put 8.2 in 8.1.
  const decimal = text.match(/^(\d+)(?:\.(\d*))?$/);
  return decimal
    ? Number(decimal[1]) * 10 + Number((decimal[2] || "0")[0])
    : Math.floor(numeric * 10);
}

function predSummaryBuildGroups(rows, levels, mode, direction = "asc", deltas = null) {
  const key = (predSummaryModes[mode] ?? predSummaryModes.normal).key;
  const groups = new Map();
  const collator = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });
  for (const row of rows) {
    if (!levels.has(getNumericValue(row.original_level))) continue;
    const raw = getNumericValue(row[key]);
    const value = deltas && raw !== null
      ? window.cpiPrediction.adjustPred(raw, predSummaryFeatureVector(row, mode), deltas)
      : row[key];
    const bin = predSummaryGetBin(deltas && Number.isFinite(value) ? value.toFixed(10) : value);
    if (!groups.has(bin)) groups.set(bin, []);
    groups.get(bin).push(row);
  }
  return [...groups].sort(([left], [right]) => {
    if (left === null) return right === null ? 0 : 1;
    if (right === null) return -1;
    return direction === "desc" ? right - left : left - right;
  }).map(([bin, charts]) => ({
    bin,
    charts: charts.sort((left, right) => collator.compare(left.title, right.title)
      || difficultyOrder.indexOf(normalizeDifficulty(left.difficulty)) - difficultyOrder.indexOf(normalizeDifficulty(right.difficulty))
      || collator.compare(String(left.chart_id), String(right.chart_id))),
  }));
}

function predSummaryRenderSongList(charts) {
  const list = document.createElement("ul");
  list.className = "pred-summary__songs";
  charts.forEach(row => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    const difficulty = normalizeDifficulty(row.difficulty);
    link.className = "pred-summary__song chart-link " + (difficultyClasses[difficulty] ?? "");
    link.href = getChartPageHref(row.chart_id);
    link.textContent = row.title;
    let accessibleLabel = row.title + " [" + (difficultyLabels[difficulty] ?? difficulty) + "]";
    link.dataset.chartId = row.chart_id;
    item.append(link);
    const strongFeatures = predSummaryGetStrongFeatures(row);
    const showFeatureWarnings = document.body?.dataset?.showFeatureWarnings === "true";
    if (strongFeatures.length && showFeatureWarnings) {
      const tooltipText = strongFeatures.join(" | ");
      const tooltipId = "difficultyFeatureTooltip" + row.chart_id;
      const warning = document.createElement("button");
      warning.type = "button";
      warning.className = "difficulty-page__feature-warning";
      warning.dataset.featureWarning = "";
      warning.textContent = "⚠️";
      warning.setAttribute("aria-label", "Feature: " + tooltipText);
      warning.setAttribute("aria-controls", tooltipId);
      warning.setAttribute("aria-expanded", "false");
      const tooltip = document.createElement("span");
      tooltip.id = tooltipId;
      tooltip.className = "difficulty-page__feature-tooltip";
      tooltip.setAttribute("role", "tooltip");
      tooltip.textContent = tooltipText;
      item.append(warning, tooltip);
    }
    if (predSummaryHasRegisteredStatuses) {
      const status = predSummaryGetCurrentStatus(row);
      item.className = "pred-summary__song-item--with-status";
      item.append(predSummaryCreateStatusChip(status));
      accessibleLabel += "、現在Status: " + predSummaryStatusTypes.get(status).label;
    }
    link.setAttribute("aria-label", accessibleLabel);
    list.append(item);
  });
  return list;
}

function predSummaryRender() {
  const container = document.getElementById("predSummaryGroups");
  const message = document.getElementById("predSummaryEmpty");
  if (!container || !message) return;
  const levels = new Set([...document.querySelectorAll('input[name="predSummaryLevel"]:checked')].map(input => Number(input.value)));
  const mode = document.querySelector('input[name="predSummaryLamp"]:checked')?.value ?? "normal";
  const individualChartsInput = document.getElementById("predSummaryIndividualCharts");
  const includeIndividualCharts = individualChartsInput?.checked ?? true;
  const rowsAtSelectedLevels = state.rows.filter(row => levels.has(getNumericValue(row.original_level)));
  const groups = predSummaryBuildGroups(rowsAtSelectedLevels.filter(row => predSummaryMatchesSettings(row)
    && predSummaryMatchesCurrentStatus(row)
    && (includeIndividualCharts || predSummaryGetStrongFeatures(row).length === 0)), levels, mode, predSummarySortDirection, predSummaryDeltas);
  const statusFilter = document.getElementById("predSummaryCurrentStatus");
  if (statusFilter) statusFilter.disabled = predSummaryStatusRecords === null;
  const statusMessage = document.getElementById("predSummaryCurrentStatusMessage");
  if (statusMessage) {
    statusMessage.hidden = !predSummaryStatusMessage;
    statusMessage.textContent = predSummaryStatusMessage;
  }
  const correctionStatus = document.getElementById("predSummaryCorrectionStatus");
  if (correctionStatus) {
    correctionStatus.textContent = predSummaryCorrectionMessage;
    correctionStatus.hidden = !predSummaryCorrectionMessage;
  }
  const sortButton = document.getElementById("predSummarySort");
  if (sortButton) {
    const descending = predSummarySortDirection === "desc";
    const label = predSummaryDeltas ? "補正Pred" : "Pred";
    sortButton.textContent = label + (descending ? " 降順↓" : " 昇順↑");
    sortButton.setAttribute("aria-pressed", String(descending));
    sortButton.setAttribute("aria-label", label + "の並び順を" + (descending ? "昇順" : "降順") + "に切り替える");
  }
  const displayed = groups.reduce((total, group) => total + group.charts.length, 0);
  const total = rowsAtSelectedLevels.length;
  const count = document.getElementById("predSummaryCount");
  if (count) count.textContent = displayed.toLocaleString() + "件表示 / " + total.toLocaleString() + "件中";
  const fragment = document.createDocumentFragment();
  groups.forEach(({ bin, charts }, index) => {
    const section = document.createElement("section");
    section.className = "pred-summary__group";
    const heading = document.createElement("h2");
    heading.className = "pred-summary__heading";
    heading.id = "predSummaryGroup" + index;
    heading.textContent = bin === null ? "未算出" : (bin / 10).toFixed(1);
    if (bin !== null) {
      heading.style.setProperty("--numeric-color", getNumericScaleColor(bin / 10, state.predDataMin, state.predDataMax));
    }
    section.setAttribute("aria-labelledby", heading.id);
    const binLabel = document.createElement("div");
    binLabel.className = "pred-summary__bin-label";
    const binCount = document.createElement("span");
    binCount.className = "pred-summary__bin-count";
    binCount.textContent = charts.length.toLocaleString() + "譜面";
    binLabel.append(heading, binCount);
    section.append(binLabel);
    if (levels.size > 1) {
      const levelGroups = document.createElement("div");
      levelGroups.className = "pred-summary__level-groups";
      [...levels].sort((left, right) => left - right).forEach(level => {
        const levelCharts = charts.filter(row => getNumericValue(row.original_level) === level);
        if (!levelCharts.length) return;
        const levelGroup = document.createElement("section");
        levelGroup.className = "pred-summary__level-group";
        levelGroup.dataset.level = String(level);
        const levelHeading = document.createElement("h3");
        levelHeading.className = "pred-summary__level-heading";
        levelHeading.textContent = "☆" + level;
        levelGroup.append(levelHeading, predSummaryRenderSongList(levelCharts));
        levelGroups.append(levelGroup);
      });
      section.append(levelGroups);
    } else {
      section.append(predSummaryRenderSongList(charts));
    }
    fragment.append(section);
  });
  container.replaceChildren(fragment);
  message.hidden = groups.length > 0;
  message.textContent = levels.size ? "該当する譜面はありません。" : "Levelを選択してください。";
}

function predSummaryNextFeatureRange(range, value) {
  const { min, max } = range;
  if (min > max) return { min: value, max: value };
  if (value < min) return { min: value, max };
  if (value > max) return { min, max: value };
  if (value === min && min < max) return { min: min + 1, max };
  if (value === max && max > min) return { min, max: max - 1 };
  return value - min < max - value
    ? { min: value, max }
    : { min, max: value };
}

function predSummaryFindFeatureRangeValue(group, clientX) {
  let nearestValue = 0;
  let nearestDistance = Infinity;
  group.querySelectorAll("[data-range-value]").forEach(button => {
    const rect = button.getBoundingClientRect();
    const distance = Math.abs(clientX - (rect.left + rect.width / 2));
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestValue = Number(button.dataset.rangeValue);
    }
  });
  return nearestValue;
}

function predSummaryUpdateFeatureRange(group, range) {
  const min = Number(range.min);
  const max = Number(range.max);
  const empty = min > max;
  group.dataset.min = String(min);
  group.dataset.max = String(max);
  group.classList.toggle("is-empty", empty);
  group.style.setProperty("--range-start", `${min / 3 * 100}%`);
  group.style.setProperty("--range-end", `${max / 3 * 100}%`);
  group.setAttribute("aria-label", empty
    ? `${group.dataset.featureName}: 対象なし`
    : `${group.dataset.featureName}: ${predSummaryFeatureLevels[min]}～${predSummaryFeatureLevels[max]}`);
  group.querySelectorAll("[data-range-value]").forEach(button => {
    const value = Number(button.dataset.rangeValue);
    const selected = !empty && value >= min && value <= max;
    button.classList.toggle("is-selected", selected);
    button.classList.toggle("is-boundary", selected && (value === min || value === max));
    button.setAttribute("aria-pressed", String(selected));
  });
}

function predSummaryUpdateNoneFeatureGroup(group, settings) {
  const bothSelected = Boolean(settings.include && settings.exclude);
  group.classList.toggle("is-connection-selected", bothSelected);
  for (const mode of ["include", "exclude"]) {
    const selected = Boolean(settings[mode]);
    group.dataset[mode] = String(selected);
    const button = group.querySelector(`[data-feature-mode="${mode}"]`);
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
}

function predSummaryInitializeSettings() {
  const opener = document.getElementById("predSummarySettingsButton");
  if (!opener) return;
  const dialog = document.createElement("dialog");
  dialog.id = "predSummarySettings";
  dialog.className = "pred-summary-settings";
  dialog.setAttribute("aria-labelledby", "predSummarySettingsTitle");
  dialog.innerHTML = '<div class="pred-summary-settings__header"><h2 id="predSummarySettingsTitle">難易度表の設定</h2>'
    + '<button type="button" data-settings-close aria-label="設定を閉じる">×</button></div>'
    + '<fieldset class="pred-summary-settings__features"><legend>Feature</legend><div id="predSummaryFeatureOptions"></div></fieldset>'
    + '<fieldset class="pred-summary-settings__difficulty"><legend>難易度</legend><div id="predSummaryDifficultyOptions"></div></fieldset>'
    + '<p id="predSummarySettingsMessage" role="status" hidden></p>'
    + '<div class="pred-summary-settings__actions"><button type="button" data-settings-save>保存</button>'
    + '<button type="button" data-settings-reset>デフォルトに戻す</button></div>';
  document.body.append(dialog);
  const difficultyContainer = dialog.querySelector("#predSummaryDifficultyOptions");
  for (const code of predSummaryDifficulties) {
    const label = document.createElement("label");
    label.className = "multi-filter__option";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset.predDifficulty = code;
    label.append(input, document.createTextNode(code));
    difficultyContainer.append(label);
  }
  const featureContainer = dialog.querySelector("#predSummaryFeatureOptions");
  const allLabel = document.createElement("label");
  allLabel.className = "multi-filter__option pred-summary-settings__all";
  const allInput = document.createElement("input");
  allInput.type = "checkbox";
  allInput.dataset.predFeatureAll = "true";
  allInput.setAttribute("aria-label", "Featureをすべて選択・解除");
  allLabel.append(allInput, document.createTextNode("all"));
  featureContainer.append(allLabel);
  const legend = document.createElement("div");
  legend.className = "pred-summary-settings__feature-legend";
  const legendSpacer = document.createElement("span");
  legendSpacer.setAttribute("aria-hidden", "true");
  const legendValues = document.createElement("div");
  for (const labelText of predSummaryFeatureLegend) {
    const label = document.createElement("span");
    label.textContent = labelText;
    legendValues.append(label);
  }
  legend.append(legendSpacer, legendValues);
  featureContainer.append(legend);
  for (const name of predSummaryFeatureNames) {
    const row = document.createElement("div");
    row.className = "pred-summary-settings__feature-row multi-filter__option feature-filter__option";
    const title = document.createElement("span");
    title.className = "feature-filter__name";
    title.textContent = name;
    row.append(title);
    if (name === FEATURE_NONE) {
      row.classList.add("pred-summary-settings__feature-row--none");
      const rangeGroup = document.createElement("div");
      rangeGroup.className = "pred-summary-settings__feature-range pred-summary-settings__feature-range--none";
      rangeGroup.dataset.predFeatureNoneGroup = "true";
      rangeGroup.dataset.featureName = name;
      rangeGroup.setAttribute("role", "group");
      rangeGroup.setAttribute("aria-label", "特徴なしの譜面と特徴がある譜面の表示設定");
      for (const mode of ["include", "exclude"]) {
        const button = document.createElement("button");
        const labelText = mode === "include" ? "特徴なしの譜面を含む" : "特徴がある譜面を含む";
        button.type = "button";
        button.className = "pred-summary-settings__feature-dot";
        button.dataset.featureMode = mode;
        button.setAttribute("aria-label", labelText);
        button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => {
          const selected = rangeGroup.dataset[mode] !== "true";
          const settings = {
            include: rangeGroup.dataset.include === "true",
            exclude: rangeGroup.dataset.exclude === "true",
          };
          settings[mode] = selected;
          predSummaryUpdateNoneFeatureGroup(rangeGroup, settings);
          syncAll();
        });
        rangeGroup.append(button);
      }
      for (let slot = 2; slot < 4; slot += 1) {
        const placeholder = document.createElement("span");
        placeholder.className = "pred-summary-settings__feature-dot-placeholder";
        placeholder.setAttribute("aria-hidden", "true");
        rangeGroup.append(placeholder);
      }
      row.append(rangeGroup);
    } else {
      const rangeGroup = document.createElement("div");
      rangeGroup.className = "pred-summary-settings__feature-range";
      rangeGroup.dataset.predFeatureRangeGroup = "true";
      rangeGroup.dataset.featureName = name;
      rangeGroup.setAttribute("role", "group");
      let pointerDrag = null;
      let pendingPointerClickValue = null;
      let suppressNextClick = false;
      for (let value = 0; value < predSummaryFeatureLevels.length; value += 1) {
        const button = document.createElement("button");
        const labelText = predSummaryFeatureLevels[value];
        button.type = "button";
        button.className = "pred-summary-settings__feature-dot";
        button.dataset.rangeValue = String(value);
        button.setAttribute("aria-label", name + "：" + (value === 0 ? "含まない" : "含む（" + labelText + "）"));
        button.setAttribute("aria-pressed", "false");
        button.append(document.createElement("span"));
        rangeGroup.append(button);
      }
      rangeGroup.addEventListener("pointerdown", event => {
        const button = event.target.closest("[data-range-value]");
        if (!button || (event.pointerType === "mouse" && event.button !== 0)) return;
        const startValue = Number(button.dataset.rangeValue);
        const min = Number(rangeGroup.dataset.min);
        const max = Number(rangeGroup.dataset.max);
        const empty = min > max;
        const edge = empty || min === max
          ? "anchor"
          : startValue === min
            ? "min"
            : startValue === max
              ? "max"
              : startValue - min <= max - startValue ? "min" : "max";
        pointerDrag = { pointerId: event.pointerId, startValue, lastValue: startValue, min, max, edge, moved: false };
        pendingPointerClickValue = startValue;
        rangeGroup.classList.add("is-dragging");
        try { rangeGroup.setPointerCapture(event.pointerId); } catch { /* Pointer capture may be unavailable. */ }
      });
      rangeGroup.addEventListener("pointermove", event => {
        if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
        const value = predSummaryFindFeatureRangeValue(rangeGroup, event.clientX);
        if (value === pointerDrag.lastValue) return;
        pointerDrag.moved = true;
        pointerDrag.lastValue = value;
        let range;
        if (pointerDrag.edge === "min") {
          range = { min: Math.min(value, pointerDrag.max), max: pointerDrag.max };
        } else if (pointerDrag.edge === "max") {
          range = { min: pointerDrag.min, max: Math.max(value, pointerDrag.min) };
        } else {
          range = {
            min: Math.min(pointerDrag.startValue, value),
            max: Math.max(pointerDrag.startValue, value),
          };
        }
        predSummaryUpdateFeatureRange(rangeGroup, range);
        syncAll();
      });
      const finishPointerDrag = event => {
        if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
        if (pointerDrag.moved) {
          suppressNextClick = true;
          window.setTimeout(() => { suppressNextClick = false; }, 0);
        } else {
          pendingPointerClickValue = pointerDrag.startValue;
        }
        pointerDrag = null;
        rangeGroup.classList.remove("is-dragging");
      };
      rangeGroup.addEventListener("pointerup", finishPointerDrag);
      rangeGroup.addEventListener("pointercancel", event => {
        finishPointerDrag(event);
        pendingPointerClickValue = null;
      });
      rangeGroup.addEventListener("click", event => {
        if (suppressNextClick) {
          suppressNextClick = false;
          pendingPointerClickValue = null;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const button = event.target.closest("[data-range-value]");
        const value = button ? Number(button.dataset.rangeValue) : pendingPointerClickValue;
        pendingPointerClickValue = null;
        if (value === null || value === undefined) return;
        const range = predSummaryNextFeatureRange(
          { min: Number(rangeGroup.dataset.min), max: Number(rangeGroup.dataset.max) },
          value,
        );
        predSummaryUpdateFeatureRange(rangeGroup, range);
        syncAll();
      });
      row.append(rangeGroup);
    }
    featureContainer.append(row);
  }
  const rangeGroups = [...dialog.querySelectorAll("[data-pred-feature-range-group]")];
  const noneGroup = dialog.querySelector("[data-pred-feature-none-group]");
  const syncAll = () => {
    const allRanges = rangeGroups.every(group => group.dataset.min === "0" && group.dataset.max === "3");
    const noneSelected = noneGroup.dataset.include === "true" && noneGroup.dataset.exclude === "true";
    const allOff = rangeGroups.every(group => Number(group.dataset.min) > Number(group.dataset.max))
      && noneGroup.dataset.include !== "true" && noneGroup.dataset.exclude !== "true";
    allInput.checked = allRanges && noneSelected;
    allInput.indeterminate = !allInput.checked && !allOff;
  };
  allInput.addEventListener("change", () => {
    rangeGroups.forEach(group => predSummaryUpdateFeatureRange(group, allInput.checked
      ? { min: 0, max: 3 }
      : { min: 1, max: 0 }));
    predSummaryUpdateNoneFeatureGroup(noneGroup, { include: allInput.checked, exclude: allInput.checked });
    syncAll();
  });
  const fill = (settings) => {
    dialog.querySelectorAll("input[data-pred-difficulty]").forEach(input => { input.checked = settings.difficulties.includes(input.dataset.predDifficulty); });
    rangeGroups.forEach(group => predSummaryUpdateFeatureRange(group, settings.features[group.dataset.featureName]));
    predSummaryUpdateNoneFeatureGroup(noneGroup, settings.features[FEATURE_NONE]);
    syncAll();
  };
  opener.addEventListener("click", () => {
    fill(predSummarySettings);
    dialog.querySelector("#predSummarySettingsMessage").hidden = true;
    dialog.showModal();
    opener.setAttribute("aria-expanded", "true");
  });
  dialog.addEventListener("close", () => { opener.setAttribute("aria-expanded", "false"); });
  dialog.querySelector("[data-settings-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.querySelector("[data-settings-reset]").addEventListener("click", () => fill(predSummaryDefaultSettings()));
  dialog.querySelector("[data-settings-save]").addEventListener("click", () => {
    const next = predSummaryDefaultSettings();
    next.adjustedPred = predSummarySettings.adjustedPred;
    next.difficulties = [...dialog.querySelectorAll("input[data-pred-difficulty]:checked")].map(input => input.dataset.predDifficulty);
    rangeGroups.forEach(group => {
      next.features[group.dataset.featureName] = { min: Number(group.dataset.min), max: Number(group.dataset.max) };
    });
    next.features[FEATURE_NONE] = {
      include: noneGroup.dataset.include === "true",
      exclude: noneGroup.dataset.exclude === "true",
    };
    predSummarySettings = next;
    try {
      window.localStorage.setItem(predSummarySettingsStorageKey, JSON.stringify({ version: 2, ...next }));
    } catch {
      predSummaryRender();
      const message = dialog.querySelector("#predSummarySettingsMessage");
      message.textContent = "この画面には適用しましたが、ブラウザに設定を保存できませんでした。";
      message.hidden = false;
      return;
    }
    predSummaryRender();
    dialog.close();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  predSummaryInitializeSettings();
  predSummaryInitializeCurrentStatus();
  const adjustedPredInput = document.getElementById("predSummaryAdjustedPred");
  if (adjustedPredInput) {
    adjustedPredInput.checked = predSummarySettings.adjustedPred;
    adjustedPredInput.addEventListener("change", () => {
      predSummarySettings.adjustedPred = adjustedPredInput.checked;
      try {
        window.localStorage.setItem(predSummarySettingsStorageKey, JSON.stringify({ version: 2, ...predSummarySettings }));
      } catch { /* The selection still works for this page. */ }
      predSummaryRefreshCorrection();
    });
  }
  const levelInputs = [...document.querySelectorAll('input[name="predSummaryLevel"]')];
  const lampInputs = [...document.querySelectorAll('input[name="predSummaryLamp"]')];
  document.getElementById("predSummaryIndividualCharts")?.addEventListener("change", predSummaryRender);
  try {
    const raw = window.localStorage.getItem(predSummarySelectionStorageKey);
    const selection = raw && raw.length <= 512 ? JSON.parse(raw) : null;
    if (selection?.version === 1 && Array.isArray(selection.levels)
      && selection.levels.length <= 5
      && selection.levels.every(level => [8, 9, 10, 11, 12].includes(level))
      && ["easy", "normal", "hard"].includes(selection.lamp)) {
      levelInputs.forEach(input => { input.checked = selection.levels.includes(Number(input.value)); });
      lampInputs.forEach(input => { input.checked = input.value === selection.lamp; });
    }
  } catch { /* Keep the default selection when storage is unavailable or invalid. */ }
  if (typeof URLSearchParams === "function") {
    const reportParams = new URLSearchParams(window.location.search);
    const reportLamp = reportParams.get("reportLamp");
    if (lampInputs.some(input => input.value === reportLamp)) {
      const requestedLevels = (reportParams.get("levels") || "").split(",");
      lampInputs.forEach(input => { input.checked = input.value === reportLamp; });
      if (levelInputs.some(input => requestedLevels.includes(input.value))) {
        levelInputs.forEach(input => { input.checked = requestedLevels.includes(input.value); });
      }
    }
  }
  const sortButton = document.getElementById("predSummarySort");
  sortButton?.addEventListener("click", () => {
    predSummarySortDirection = predSummarySortDirection === "asc" ? "desc" : "asc";
    try {
      window.localStorage.setItem(predSummarySortStorageKey, predSummarySortDirection);
    } catch { /* Keep the selected order for this page even if saving fails. */ }
    predSummaryRender();
  });
  [...levelInputs, ...lampInputs].forEach(input => {
    input.addEventListener("change", () => {
      try {
        window.localStorage.setItem(predSummarySelectionStorageKey, JSON.stringify({
          version: 1,
          levels: levelInputs.filter(input => input.checked).map(input => Number(input.value)),
          lamp: lampInputs.find(input => input.checked)?.value ?? "normal",
        }));
      } catch { /* Filtering still works when saving is unavailable. */ }
      predSummaryRender();
    });
  });
  const tabs = [...document.querySelectorAll(".pred-tab[role='tab']")];
  const requestedDetailTab = new URLSearchParams(window.location.search).get("tab") === "detail";
  const hasDetailTab = tabs.some(tab => tab.id === "predDetailTab");
  if (requestedDetailTab && hasDetailTab) predSummaryRender();
  else predSummaryRefreshCorrection();
  if (document.getElementById("predSummaryCurrentStatus") || adjustedPredInput) {
    const refreshVisibleSummary = () => {
      if (!document.getElementById("predSummaryPanel")?.hidden) predSummaryRefreshCorrection();
    };
    window.addEventListener(window.cpiPersonalPlatform?.event("cpi:storage-changed") ?? "cpi:storage-changed", refreshVisibleSummary);
    window.addEventListener("pageshow", event => { if (event.persisted) refreshVisibleSummary(); });
  }
  const activate = (selected, { updateUrl = true } = {}) => {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      tab.classList.toggle("is-active", active);
      const panel = document.getElementById(tab.getAttribute("aria-controls"));
      if (panel) panel.hidden = !active;
    }
    const detailSelected = selected.id === "predDetailTab";
    if (updateUrl) {
      const url = new URL(window.location.href);
      if (detailSelected) url.searchParams.set("tab", "detail");
      else url.searchParams.delete("tab");
      if (url.href !== window.location.href) {
        try { window.history.replaceState(window.history.state, "", url.href); } catch { /* The tab still works without URL updates. */ }
      }
    }
    if (detailSelected) {
      renderPredDetailIfNeeded();
      requestAnimationFrame(() => {
        if (typeof updateTableOverflowState === "function") updateTableOverflowState();
      });
    } else {
      predSummaryRefreshCorrection();
    }
  };
  if (requestedDetailTab) {
    const detailTab = tabs.find(tab => tab.id === "predDetailTab");
    if (detailTab) activate(detailTab, { updateUrl: false });
    else {
      const url = new URL(window.location.href);
      url.searchParams.delete("tab");
      try { window.history.replaceState(window.history.state, "", url.href); } catch { /* Ignore the obsolete tab parameter. */ }
    }
  }
  function alignFeatureTooltip(button) {
    const item = button.closest("li");
    if (!item) return;
    item.dataset.featureTooltipAlign = button.getBoundingClientRect().left > window.innerWidth / 2 ? "right" : "left";
  }
  document.addEventListener("pointerover", event => {
    const trigger = event.target?.closest?.("[data-feature-warning]");
    if (trigger) alignFeatureTooltip(trigger);
  });
  document.addEventListener("click", event => {
    const trigger = event.target?.closest?.("[data-feature-warning]") ?? null;
    const opening = trigger && trigger.getAttribute("aria-expanded") !== "true";
    document.querySelectorAll("[data-feature-warning]").forEach(button => {
      button.setAttribute("aria-expanded", String(button === trigger && opening));
      if (button === trigger && opening) alignFeatureTooltip(button);
      else button.closest("li")?.removeAttribute("data-feature-tooltip-align");
    });
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    document.querySelectorAll('[data-feature-warning][aria-expanded="true"]').forEach(button => {
      button.setAttribute("aria-expanded", "false");
      button.blur();
    });
  });
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activate(tab));
    tab.addEventListener("keydown", (event) => {
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      else return;
      event.preventDefault();
      activate(tabs[next]);
      tabs[next].focus();
    });
  });
});
