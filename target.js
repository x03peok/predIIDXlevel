"use strict";

const targetDatabaseName = "cpi-next-clear-status";
const targetPlatform = window.cpiPersonalPlatform;
const targetPlatformKey = name => targetPlatform?.key(name) ?? name;

const targetStoreName = "chart-statuses";
const targetManualMemoStoreName = "manual-targets";
const targetDailyTargetsStoreName = "daily-targets";
const targetUpdateHistoryStoreName = "status-update-events";
const targetPageSize = 100;
const targetFeatureNone = "特徴なし";
const targetRecommendationFeatureLevels = ["なし", "あり", "+", "++"];
const targetUnlockEventStorageKey = "cpi-next-target-unlocked-event-sent";
const targetFeatureNames = [
  "同時押し",
  "単鍵ラッシュ",
  "物量",
  "連打",
  "連皿",
  "皿複合",
  "チャージノート",
  "BPM変化",
  "ラスト難",
];
const targetNotClearStatuses = new Set(["failed", "assisted", "easy"]);
const targetClearStatuses = new Set(["clear", "hard"]);
const targetPredModes = {
  easy: { key: "easy_pred_skill", label: "イージーPred" },
  normal: { key: "calibrated_pred_skill", label: "ノマゲPred" },
  hard: { key: "hard_pred_skill", label: "ハードPred" },
};
function targetGetPredValue(row, mode = "normal") {
  return row[targetPredModes[mode]?.key ?? targetPredModes.normal.key] ?? null;
}

function targetGetPredModeForGoal(goal) {
  if (goal === "easy") return "easy";
  if (goal === "hard") return "hard";
  return "normal";
}
const targetStatuses = [
  { value: "unregistered", label: "未登録" },
  { value: "unowned", label: "未所持・未解禁" },
  { value: "no-play", label: "NO PLAY" },
  { value: "failed", label: "FAILED" },
  { value: "assisted", label: "ASSISTED" },
  { value: "easy", label: "EASY" },
  { value: "clear", label: "CLEAR" },
  { value: "hard", label: "HARD以上" },
];
const targetGoalStatuses = [
  { value: "easy", label: "EASY" },
  { value: "clear", label: "CLEAR" },
  { value: "hard", label: "HARD" },
];
const targetStatusValues = new Set(targetStatuses.map(({ value }) => value));
const targetRecommendationLockedStatusValues = new Set(["hard"]);
const targetDefaultStatusFilter = targetStatuses
  .filter(({ value }) => !["unowned", "clear", "hard"].includes(value))
  .map(({ value }) => value);
const targetDefaultRecommendationStatusFilter = targetStatuses
  .filter(({ value }) => !["unowned", "hard"].includes(value))
  .map(({ value }) => value);
const targetRecommendationSettingsKey = targetPlatformKey("cpi-next-target-recommendation-statuses");
const targetRecommendationPredDifferencesVisibleKey = targetPlatformKey("cpi-next-target-recommendation-pred-differences-visible");
const targetEmptyTargetGoalsConfirmedKey = targetPlatformKey("cpi-next-target-recommendation-empty-target-goals-confirmed");
const targetAutoRecommendationNoticeStorageKey = "cpi-next-target-auto-recommendation-notice-dismissed-v2";
const targetRecommendationLevelValues = [8, 9, 10, 11, 12];
const targetRecommendationCountMin = 1;
const targetRecommendationCountMax = 20;
const targetRecommendationReasonWeights = [
  { key: "opportunity", weight: 1 },
  { key: "slight-opportunity", weight: 2 },
  { key: "appropriate", weight: 4 },
  { key: "slight-challenge", weight: 2 },
  { key: "challenge", weight: 1 },
];
const targetRecommendationReasonLabels = {
  opportunity: "狙い目",
  "slight-opportunity": "やや狙い目",
  appropriate: "適正",
  "slight-challenge": "やや挑戦",
  challenge: "挑戦",
};
const targetRecommendationFeatureLabels = {
  favorable: "得意",
  "slight-favorable": "やや得意",
  balanced: "普通",
  "slight-unfavorable": "やや苦手",
  unfavorable: "苦手",
};const targetRecommendationDifficultyValues = Object.keys(targetRecommendationReasonLabels);
const targetRecommendationFeatureReasonValues = Object.keys(targetRecommendationFeatureLabels);
const targetDefaultRecommendationSettings = {
  difficultyReasons: ["slight-opportunity", "appropriate", "slight-challenge"],
  featureReasons: [...targetRecommendationFeatureReasonValues],
  features: [targetFeatureNone, ...targetFeatureNames],
  featureFilters: targetGetDefaultRecommendationFeatureFilters(),
  count: 10,
  // Keep these defaults for the existing candidate scope and old saved settings.
  levels: [...targetRecommendationLevelValues],
  statuses: [...targetDefaultRecommendationStatusFilter],
  targetGoals: targetGoalStatuses.map(({ value }) => value),
};
const targetRecommendationPresets = [
  {
    id: "warmup",
    difficultyReasons: ["opportunity", "slight-opportunity"],
    featureReasons: [...targetRecommendationFeatureReasonValues],
    targetGoals: ["hard"],
  },
  {
    id: "new-easy",
    difficultyReasons: ["opportunity", "slight-opportunity", "appropriate"],
    featureReasons: [...targetRecommendationFeatureReasonValues],
    targetGoals: ["easy"],
  },
  {
    id: "appropriate",
    difficultyReasons: ["appropriate"],
    featureReasons: [...targetRecommendationFeatureReasonValues],
    targetGoals: null,
  },
  {
    id: "weakness",
    difficultyReasons: ["appropriate"],
    featureReasons: ["slight-unfavorable", "unfavorable"],
    targetGoals: null,
  },
];
const targetDifficultyOrder = ["N", "H", "A", "L"];
const targetDifficultyLabels = {
  N: "[N] NORMAL",
  H: "[H] HYPER",
  A: "[A] ANOTHER",
  L: "[L] LEGGENDARIA",
};
const targetDifficultyClasses = {
  N: "difficulty--normal",
  H: "difficulty--hyper",
  A: "difficulty--another",
  L: "difficulty--leggendaria",
};

const targetEntityDecoder = document.createElement("textarea");

const targetState = {
  rows: [],
  rowsByChartId: new Map(),
  records: new Map(),
  manualMemoIds: new Set(),
  optionMemos: new Map(),
  optionMemosError: "",
  searchQuery: "",
  statusFilter: new Set(targetDefaultStatusFilter),
  recommendationSettings: targetGetDefaultRecommendationSettings(),
  recommendationPredDifferencesVisible: false,
  autoRecommendationIds: [],
  autoRecommendationCandidateCount: 0,
  autoRecommendationMetaById: new Map(),
  autoRecommendationsInitialized: false,
  levelFilter: new Set(),
  difficultyFilter: new Set(),
  featureFilter: new Map(),
  bpmMinFilter: 0,
  bpmMaxFilter: 999,
  predMinFilter: 0,
  predMaxFilter: 999,
  predDataMin: 0,
  predDataMax: 999,
  adjustedPredMinFilter: 0,
  adjustedPredMaxFilter: 999,
  adjustedPredDataMin: 0,
  adjustedPredDataMax: 999,
  sortKey: "adjusted_pred",
  sortDirection: "asc",
  visibleLimit: targetPageSize,
  renderTimer: null,
  db: null,
  model: null,
  modelsByMode: { easy: null, normal: null, hard: null },
  deltas: new Array(targetFeatureNames.length).fill(0),
  adjustedPredById: new Map(),
  goalById: new Map(),
  expectedProbabilityById: new Map(),
  targetWasAvailable: false,
  analyticsStateTracked: false,
};

const targetElements = {};
let targetRecommendationDraft = null;
let targetRecommendationPredDifferencesVisibleDraft = null;
let targetRecommendationSettingsSaveTimer = null;
let targetPresetInfoReturnFocus = null;

function targetReadAutoRecommendationNoticeDismissed() {
  try {
    return window.localStorage.getItem(targetAutoRecommendationNoticeStorageKey) === "1";
  } catch {
    return false;
  }
}
function targetDismissAutoRecommendationNotice() {
  try {
    window.localStorage.setItem(targetAutoRecommendationNoticeStorageKey, "1");
  } catch {
    // Continue hiding the notice even when storage is unavailable.
  }
  if (targetElements.autoNotice) targetElements.autoNotice.hidden = true;
}
function targetReadRecommendationPredDifferencesVisible() {
  try {
    return window.localStorage?.getItem(targetRecommendationPredDifferencesVisibleKey) === "1";
  } catch {
    return false;
  }
}

function targetEscapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function targetDecodeHtmlEntities(value) {
  targetEntityDecoder.innerHTML = String(value ?? "");
  return targetEntityDecoder.value || targetEntityDecoder.textContent || "";
}

function targetStripHtmlTags(value) {
  return String(value ?? "").replace(/<[^>]*>/g, "");
}

function targetNormalizeTitle(value) {
  return targetDecodeHtmlEntities(targetStripHtmlTags(value))
    .replace(/\s+/g, " ")
    .trim();
}

function targetParseCsv(text) {
  const source = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    const nextCharacter = source[index + 1];
    if (inQuotes) {
      if (character === '"' && nextCharacter === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        inQuotes = false;
      } else {
        cell += character;
      }
    } else if (character === '"') {
      inQuotes = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && nextCharacter === "\n") {
        index += 1;
      }
      row.push(cell);
      if (row.some((value) => value !== "")) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value !== "")) {
      rows.push(row);
    }
  }

  if (rows.length === 0) {
    return [];
  }

  const headers = rows[0].map((header) => String(header).trim());
  return rows.slice(1).map((values, index) => {
    const parsed = { __order: index };
    headers.forEach((header, headerIndex) => {
      parsed[header] = values[headerIndex] ?? "";
    });
    return parsed;
  });
}

function targetGetNumericValue(value) {
  const number = Number.parseFloat(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(number) ? number : null;
}

function targetNormalizeDifficulty(value) {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (normalized === "NORMAL" || normalized === "N") {
    return "N";
  }
  if (normalized === "HYPER" || normalized === "H") {
    return "H";
  }
  if (normalized === "ANOTHER" || normalized === "A") {
    return "A";
  }
  if (normalized === "LEGGENDARIA" || normalized === "L") {
    return "L";
  }
  return normalized;
}

function targetNormalizeRows(parsedRows) {
  return (targetPlatform?.filterCharts(parsedRows) ?? parsedRows)
    .map((source, index) => {
      const chartId = String(source.chart_id ?? "").trim();
      const title = targetNormalizeTitle(source.title);
      const difficulty = targetNormalizeDifficulty(source.difficulty);
      const originalLevel = targetGetNumericValue(source.original_level);
      const easyPred = targetGetNumericValue(source.easy_pred_skill);
      const calibratedPred = targetGetNumericValue(source.calibrated_pred_skill);
      const hardPred = targetGetNumericValue(source.hard_pred_skill);
      const bpmMin = targetGetNumericValue(source.bpm_min);
      const bpmMax = targetGetNumericValue(source.bpm_max);
      const features = targetDecodeHtmlEntities(targetStripHtmlTags(source.features ?? "")).trim();
      if (!/^\d+$/.test(chartId) || !title || originalLevel === null) {
        return null;
      }
      return {
        chart_id: chartId,
        title,
        difficulty,
        original_level: originalLevel,
        easy_pred_skill: easyPred,
        calibrated_pred_skill: calibratedPred,
        hard_pred_skill: hardPred,
        bpm_min: bpmMin,
        bpm_max: bpmMax,
        features,
        platforms: source.platforms,
        __order: Number.isFinite(source.__order) ? source.__order : index,
        __search: (title + " " + difficulty).toLocaleLowerCase("ja"),
      };
    })
    .filter(Boolean);
}

function targetFormatPredValue(value) {
  const numeric = targetGetNumericValue(value);
  return numeric === null ? "—" : numeric.toFixed(1);
}

function targetFormatPredDifference(value) {
  const numeric = targetGetNumericValue(value);
  if (numeric === null) {
    return "";
  }
  const rounded = Number(numeric.toFixed(1));
  return (rounded >= 0 ? "+" : "") + rounded.toFixed(1);
}

function targetFormatBpmPart(value) {
  const numeric = targetGetNumericValue(value);
  return numeric === null ? String(value ?? "").trim() : String(numeric);
}

function targetFormatBpmCell(row) {
  const minText = targetFormatBpmPart(row.bpm_min);
  const maxText = targetFormatBpmPart(row.bpm_max);
  if (!minText && !maxText) {
    return "";
  }
  if (minText === maxText || !maxText) {
    return targetEscapeHtml(minText);
  }
  return '<span class="bpm-range"><span class="bpm-range__min">' + targetEscapeHtml(minText) + '~</span><span class="bpm-range__max">' + targetEscapeHtml(maxText) + "</span></span>";
}

function targetGetRawRowFeatures(row) {
  return String(row.features ?? "")
    .split("、")
    .map((feature) => feature.trim())
    .filter(Boolean);
}

function targetGetFeatureDetails(row) {
  const rawFeatures = targetGetRawRowFeatures(row);
  if (rawFeatures.length === 0 || (rawFeatures.length === 1 && rawFeatures[0] === targetFeatureNone)) {
    return [];
  }
  return rawFeatures
    .map((feature) => {
      const plusMatch = feature.match(/\++$/);
      const plusCount = plusMatch ? plusMatch[0].length : 0;
      const name = feature.replace(/\++$/, "").trim();
      return name ? { name, plusCount } : null;
    })
    .filter(Boolean);
}

function targetGetRowFeatures(row) {
  const names = targetGetFeatureDetails(row).map((feature) => feature.name);
  return names.length > 0 ? names : [targetFeatureNone];
}

function targetGetFeatureOptions() {
  const available = new Set([targetFeatureNone]);
  targetState.rows.forEach((row) => {
    targetGetFeatureDetails(row).forEach((feature) => available.add(feature.name));
  });
  return [
    ...targetFeatureNames.filter((feature) => available.has(feature)),
    ...Array.from(available).filter((feature) => feature !== targetFeatureNone && !targetFeatureNames.includes(feature)),
    targetFeatureNone,
  ];
}

function targetGetDifficultyOptions() {
  const available = new Set(targetState.rows.map((row) => row.difficulty));
  return targetDifficultyOrder.filter((difficulty) => available.has(difficulty));
}

function targetGetLevelOptions() {
  return Array.from(new Set(targetState.rows.map((row) => row.original_level)))
    .sort((left, right) => left - right);
}

function targetBuildCheckbox(id, label, checked, className, dataAttributes) {
  const attributes = Object.entries(dataAttributes ?? {})
    .map(([key, value]) => 'data-' + key + '="' + targetEscapeHtml(value) + '"')
    .join(" ");
  return '<label class="multi-filter__option ' + (className ?? "") + '"><input id="' + id + '" type="checkbox" ' + (checked ? "checked" : "") + " " + attributes + '><span>' + targetEscapeHtml(label) + "</span></label>";
}

function targetUpdateMultiFilterSummary(summary, selectedValues, values, formatLabel) {
  if (!summary) {
    return;
  }
  if (selectedValues.size === values.length && values.every((value) => selectedValues.has(value))) {
    summary.textContent = "all";
    summary.title = "";
    return;
  }
  if (selectedValues.size === 0) {
    summary.textContent = "none";
    summary.title = "";
    return;
  }
  const labels = values
    .filter((value) => selectedValues.has(value))
    .map(formatLabel);
  summary.textContent = labels.length === 1 ? labels[0] : labels.length + " selected";
  summary.title = labels.join(", ");
}

function targetFillMultiFilterOptions(container, values, stateKey, formatLabel, summary) {
  const allId = "target-" + stateKey + "-all";
  const selectedValues = targetState[stateKey];
  const getStoredValue = (value) => typeof values[0] === "number" ? Number(value) : value;
  container.innerHTML = [
    targetBuildCheckbox(allId, "all", selectedValues.size === values.length, "multi-filter__all", { filter: "all" }),
    ...values.map((value, index) => targetBuildCheckbox(
      "target-" + stateKey + "-" + index,
      formatLabel(value),
      selectedValues.has(value),
      "",
      { filter: "value", value },
    )),
  ].join("");

  container.querySelectorAll('input[data-filter="value"]').forEach((input) => {
    input.addEventListener("change", () => {
      const value = getStoredValue(input.dataset.value);
      if (input.checked) {
        selectedValues.add(value);
      } else {
        selectedValues.delete(value);
      }
      const allInput = container.querySelector('input[data-filter="all"]');
      if (allInput) {
        allInput.checked = selectedValues.size === values.length;
      }
      targetUpdateMultiFilterSummary(summary, selectedValues, values, formatLabel);
      targetState.visibleLimit = targetPageSize;
      targetScheduleRender();
    });
  });

  const allInput = container.querySelector('input[data-filter="all"]');
  if (allInput) {
    allInput.addEventListener("change", () => {
      selectedValues.clear();
      if (allInput.checked) {
        values.forEach((value) => selectedValues.add(value));
      }
      container.querySelectorAll('input[data-filter="value"]').forEach((input) => {
        input.checked = allInput.checked;
      });
      targetUpdateMultiFilterSummary(summary, selectedValues, values, formatLabel);
      targetState.visibleLimit = targetPageSize;
      targetScheduleRender();
    });
  }
  targetUpdateMultiFilterSummary(summary, selectedValues, values, formatLabel);
}

function targetFillFeatureFilterOptions(container) {
  const values = targetGetFeatureOptions();
  targetState.featureFilter = new Map(values.map((feature) => [feature, { include: true, exclude: true }]));
  container.innerHTML = [
    '<label class="multi-filter__option multi-filter__option--all"><input type="checkbox" data-feature-all checked><span>all</span></label>',
    ...values.map((feature, index) => '<div class="multi-filter__option feature-filter__option"><span class="feature-filter__name">' + targetEscapeHtml(feature) + '</span><label class="feature-filter__mode"><input type="checkbox" data-feature-index="' + index + '" data-feature-mode="include" checked><span>含む</span></label><label class="feature-filter__mode"><input type="checkbox" data-feature-index="' + index + '" data-feature-mode="exclude" checked><span>含まない</span></label></div>'),
  ].join("");

  const updateFeatureMode = (input) => {
    const index = Number(input.dataset.featureIndex);
    const feature = values[index];
    const setting = targetState.featureFilter.get(feature);
    if (!setting) {
      return;
    }
    setting[input.dataset.featureMode] = input.checked;
    const allInput = container.querySelector("input[data-feature-all]");
    if (allInput) {
      allInput.checked = targetAreAllFeatureModesSelected(values);
    }
    targetUpdateFeatureFilterSummary(targetElements.featureSummary, values);
    targetState.visibleLimit = targetPageSize;
    targetScheduleRender();
  };

  container.querySelectorAll("input[data-feature-index]").forEach((input) => {
    input.addEventListener("change", () => updateFeatureMode(input));
  });

  const allInput = container.querySelector("input[data-feature-all]");
  if (allInput) {
    allInput.addEventListener("change", () => {
      values.forEach((feature) => {
        const setting = targetState.featureFilter.get(feature);
        if (setting) {
          setting.include = allInput.checked;
          setting.exclude = allInput.checked;
        }
      });
      container.querySelectorAll("input[data-feature-mode]").forEach((input) => {
        input.checked = allInput.checked;
      });
      targetUpdateFeatureFilterSummary(targetElements.featureSummary, values);
      targetState.visibleLimit = targetPageSize;
      targetScheduleRender();
    });
  }
  targetUpdateFeatureFilterSummary(targetElements.featureSummary, values);
}

function targetAreAllFeatureModesSelected(values) {
  return values.every((feature) => {
    const setting = targetState.featureFilter.get(feature);
    return setting?.include === true && setting?.exclude === true;
  });
}

function targetUpdateFeatureFilterSummary(summary, values) {
  if (!summary) {
    return;
  }
  if (values.every((feature) => {
    const setting = targetState.featureFilter.get(feature);
    return !setting || setting.include === setting.exclude;
  })) {
    summary.textContent = "all";
    summary.title = "";
    return;
  }
  const selectedModes = values.map((feature) => {
    const setting = targetState.featureFilter.get(feature);
    if (!setting || setting.include === setting.exclude) {
      return "";
    }
    return feature + ":" + (setting.include ? "含む" : "含まない");
  }).filter(Boolean);
  summary.textContent = selectedModes.join(", ");
  summary.title = summary.textContent;
}

function targetClampNumber(value, fallback, minimum, maximum) {
  const numeric = targetGetNumericValue(value);
  if (numeric === null) {
    return fallback;
  }
  return Math.min(maximum, Math.max(minimum, numeric));
}

function targetUpdateAdvancedSummary() {
  const isDefault = targetState.bpmMinFilter === 0
    && targetState.bpmMaxFilter === 999
    && targetState.predMinFilter === targetState.predDataMin
    && targetState.predMaxFilter === targetState.predDataMax
    && targetState.adjustedPredMinFilter === targetState.adjustedPredDataMin
    && targetState.adjustedPredMaxFilter === targetState.adjustedPredDataMax;
  targetElements.advancedSummary.textContent = isDefault
    ? "詳細絞り込み"
    : "BPM:" + targetState.bpmMinFilter + "~" + targetState.bpmMaxFilter
      + " / Pred:" + targetFormatPredValue(targetState.predMinFilter) + "~" + targetFormatPredValue(targetState.predMaxFilter)
      + " / 補正Pred:" + targetFormatPredValue(targetState.adjustedPredMinFilter) + "~" + targetFormatPredValue(targetState.adjustedPredMaxFilter);
}

function targetCommitBpmFilters() {
  targetState.bpmMinFilter = targetClampNumber(targetElements.bpmMinInput.value, 0, 0, 999);
  targetState.bpmMaxFilter = targetClampNumber(targetElements.bpmMaxInput.value, 999, 0, 999);
  targetElements.bpmMinInput.value = String(targetState.bpmMinFilter);
  targetElements.bpmMaxInput.value = String(targetState.bpmMaxFilter);
  targetState.visibleLimit = targetPageSize;
  targetUpdateAdvancedSummary();
  targetRender();
}

function targetCommitPredFilters() {
  targetState.predMinFilter = targetClampNumber(targetElements.predMinInput.value, targetState.predDataMin, targetState.predDataMin, targetState.predDataMax);
  targetState.predMaxFilter = targetClampNumber(targetElements.predMaxInput.value, targetState.predDataMax, targetState.predDataMin, targetState.predDataMax);
  targetElements.predMinInput.value = targetFormatPredValue(targetState.predMinFilter);
  targetElements.predMaxInput.value = targetFormatPredValue(targetState.predMaxFilter);
  targetState.visibleLimit = targetPageSize;
  targetUpdateAdvancedSummary();
  targetRender();
}

function targetUpdateBpmFilters() {
  targetState.bpmMinFilter = targetClampNumber(targetElements.bpmMinInput.value, 0, 0, 999);
  targetState.bpmMaxFilter = targetClampNumber(targetElements.bpmMaxInput.value, 999, 0, 999);
  targetState.visibleLimit = targetPageSize;
  targetUpdateAdvancedSummary();
  targetScheduleRender();
}

function targetUpdatePredFilters() {
  targetState.predMinFilter = targetClampNumber(targetElements.predMinInput.value, targetState.predDataMin, targetState.predDataMin, targetState.predDataMax);
  targetState.predMaxFilter = targetClampNumber(targetElements.predMaxInput.value, targetState.predDataMax, targetState.predDataMin, targetState.predDataMax);
  targetState.visibleLimit = targetPageSize;
  targetUpdateAdvancedSummary();
  targetScheduleRender();
}

function targetCommitAdjustedPredFilters() {
  targetState.adjustedPredMinFilter = targetClampNumber(targetElements.adjustedPredMinInput.value, targetState.adjustedPredDataMin, targetState.adjustedPredDataMin, targetState.adjustedPredDataMax);
  targetState.adjustedPredMaxFilter = targetClampNumber(targetElements.adjustedPredMaxInput.value, targetState.adjustedPredDataMax, targetState.adjustedPredDataMin, targetState.adjustedPredDataMax);
  targetElements.adjustedPredMinInput.value = targetFormatPredValue(targetState.adjustedPredMinFilter);
  targetElements.adjustedPredMaxInput.value = targetFormatPredValue(targetState.adjustedPredMaxFilter);
  targetState.visibleLimit = targetPageSize;
  targetUpdateAdvancedSummary();
  targetRender();
}

function targetUpdateAdjustedPredFilters() {
  targetState.adjustedPredMinFilter = targetClampNumber(targetElements.adjustedPredMinInput.value, targetState.adjustedPredDataMin, targetState.adjustedPredDataMin, targetState.adjustedPredDataMax);
  targetState.adjustedPredMaxFilter = targetClampNumber(targetElements.adjustedPredMaxInput.value, targetState.adjustedPredDataMax, targetState.adjustedPredDataMin, targetState.adjustedPredDataMax);
  targetState.visibleLimit = targetPageSize;
  targetUpdateAdvancedSummary();
  targetScheduleRender();
}

function targetFeatureFilterMatches(row) {
  if (targetState.featureFilter.size === 0) {
    return true;
  }
  const rowFeatures = new Set(targetGetRowFeatures(row));
  return Array.from(targetState.featureFilter.entries()).every(([feature, setting]) => {
    if (setting.include === setting.exclude) {
      return true;
    }
    const hasFeature = rowFeatures.has(feature);
    return setting.include ? hasFeature : !hasFeature;
  });
}

function targetMatchesFilters(row) {
  if (targetState.searchQuery && !row.__search.includes(targetState.searchQuery)) {
    return false;
  }
  if (!targetState.statusFilter.has(targetGetStatus(row))) {
    return false;
  }
  const targetGoal = targetGetGoal(row);
  if (!targetGoal || !targetState.recommendationSettings.targetGoals.includes(targetGoal)) {
    return false;
  }
  if (!targetState.levelFilter.has(row.original_level)) {
    return false;
  }
  if (!targetState.difficultyFilter.has(row.difficulty)) {
    return false;
  }
  if (!targetFeatureFilterMatches(row)) {
    return false;
  }
  const bpmMin = targetGetNumericValue(row.bpm_min);
  const bpmMax = targetGetNumericValue(row.bpm_max);
  if (bpmMin !== null && bpmMin < targetState.bpmMinFilter) {
    return false;
  }
  if (bpmMax !== null && bpmMax > targetState.bpmMaxFilter) {
    return false;
  }
  const predMode = targetGetPredModeForGoal(targetGoal);
  const rawPred = targetGetPredValue(row, predMode);
  if (Number.isFinite(rawPred)
    ? rawPred < targetState.predMinFilter || rawPred > targetState.predMaxFilter
    : targetState.predMinFilter !== targetState.predDataMin || targetState.predMaxFilter !== targetState.predDataMax) {
    return false;
  }
  const adjustedPred = targetGetAdjustedPred(row, predMode);
  if (Number.isFinite(adjustedPred)
    ? adjustedPred < targetState.adjustedPredMinFilter || adjustedPred > targetState.adjustedPredMaxFilter
    : targetState.adjustedPredMinFilter !== targetState.adjustedPredDataMin || targetState.adjustedPredMaxFilter !== targetState.adjustedPredDataMax) {
    return false;
  }
  return true;
}

function targetCompareNumeric(left, right) {
  const leftNumber = targetGetNumericValue(left);
  const rightNumber = targetGetNumericValue(right);
  if (leftNumber === null && rightNumber === null) {
    return 0;
  }
  if (leftNumber === null) {
    return 1;
  }
  if (rightNumber === null) {
    return -1;
  }
  return leftNumber - rightNumber;
}

function targetCompareRows(left, right) {
  let comparison = 0;
  if (["adjusted_pred", "calibrated_pred_skill"].includes(targetState.sortKey)) {
    const leftMode = targetGetPredModeForGoal(targetGetGoal(left));
    const rightMode = targetGetPredModeForGoal(targetGetGoal(right));
    const getPred = targetState.sortKey === "adjusted_pred" ? targetGetAdjustedPred : targetGetPredValue;
    const leftPred = targetGetNumericValue(getPred(left, leftMode));
    const rightPred = targetGetNumericValue(getPred(right, rightMode));
    if (leftPred === null || rightPred === null) {
      return leftPred === rightPred
        ? (left.__order ?? 0) - (right.__order ?? 0) : leftPred === null ? 1 : -1;
    }
    comparison = targetCompareNumeric(leftPred, rightPred);
  } else if (targetState.sortKey === "bpm") {
    const key = targetState.sortDirection === "desc" ? "bpm_max" : "bpm_min";
    comparison = targetCompareNumeric(left[key], right[key]);
  } else if (targetState.sortKey === "status") {
    const leftIndex = targetStatuses.findIndex(({ value }) => value === targetGetStatus(left));
    const rightIndex = targetStatuses.findIndex(({ value }) => value === targetGetStatus(right));
    comparison = leftIndex - rightIndex;
  } else if (targetState.sortKey === "original_level") {
    comparison = targetCompareNumeric(left[targetState.sortKey], right[targetState.sortKey]);
  } else {
    comparison = String(left[targetState.sortKey] ?? "").localeCompare(String(right[targetState.sortKey] ?? ""), "ja");
  }
  if (comparison === 0) {
    comparison = left.__order - right.__order;
  }
  return targetState.sortDirection === "desc" ? -comparison : comparison;
}
function targetGetFilteredRows() {
  return targetState.rows.filter(targetMatchesFilters).sort(targetCompareRows);
}

function targetGetChartHref(row) {
  const href = "chart-pages/" + encodeURIComponent(row.chart_id) + ".html";
  return targetPlatform?.chartHref(href) ?? href;
}

function targetGetDifficultyClass(difficulty) {
  return targetDifficultyClasses[difficulty] ?? "";
}

function targetRenderFeatureChips(row, features = targetGetRawRowFeatures(row)) {
  if (features.length === 0) {
    return "";
  }
  const chips = features.map((feature) => {
    const plusMatch = feature.match(/\++$/);
    const plusCount = plusMatch ? plusMatch[0].length : 0;
    const baseName = feature.replace(/\++$/, "").trim();
    const className = baseName === targetFeatureNone
      ? "feature-chip feature-chip--none"
      : "feature-chip feature-chip--plus-" + Math.min(plusCount, 2);
    return '<span class="' + className + '">' + targetEscapeHtml(feature) + "</span>";
  }).join("");
  return '<div class="feature-chips">' + chips + "</div>";
}

function targetHslToRgbString(hue, saturation, lightness) {
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const segment = hue / 60;
  const x = chroma * (1 - Math.abs((segment % 2) - 1));
  let red = 0;
  let green = 0;
  let blue = 0;
  if (segment < 1) {
    red = chroma;
    green = x;
  } else if (segment < 2) {
    red = x;
    green = chroma;
  } else if (segment < 3) {
    green = chroma;
    blue = x;
  } else if (segment < 4) {
    green = x;
    blue = chroma;
  } else if (segment < 5) {
    red = x;
    blue = chroma;
  } else {
    red = chroma;
    blue = x;
  }
  const match = l - chroma / 2;
  return "rgb(" + Math.round((red + match) * 255) + ", " + Math.round((green + match) * 255) + ", " + Math.round((blue + match) * 255) + ")";
}

function targetClampUnit(value) {
  return Math.min(1, Math.max(0, value));
}

function targetGetNumericColor(value, minimum, maximum) {
  const numeric = targetGetNumericValue(value);
  if (!Number.isFinite(numeric)) {
    return "";
  }

  const stops = [
    { value: 8, color: [37, 99, 235] },
    { value: 9, color: [249, 115, 22] },
    { value: 10, color: [22, 163, 74] },
    { value: 11, color: [220, 38, 38] },
    { value: 12, color: [147, 51, 234] },
    { value: 13, color: [109, 40, 217] },
    { value: 14, color: [76, 29, 149] },
  ];
  const clamped = Math.min(stops[stops.length - 1].value, Math.max(stops[0].value, numeric));
  let start = stops[0];
  let end = stops[stops.length - 1];
  for (let index = 1; index < stops.length; index += 1) {
    if (clamped <= stops[index].value) {
      start = stops[index - 1];
      end = stops[index];
      break;
    }
  }
  const ratio = end.value > start.value
    ? (clamped - start.value) / (end.value - start.value)
    : 0;
  const channels = start.color.map((channel, index) => Math.round(
    channel + (end.color[index] - channel) * ratio,
  ));
  return "rgb(" + channels.join(", ") + ")";
}

function targetGetNumericColorStyle(value) {
  return ' style="--numeric-color:' + targetGetNumericColor(value, targetState.predDataMin, targetState.predDataMax) + '"';
}

function targetRenderMemoCheckbox(row) {
  const chartId = targetEscapeHtml(row.chart_id);
  const title = targetEscapeHtml(row.title ?? "");
  const checked = targetState.manualMemoIds.has(String(row.chart_id));
  const action = checked ? "手動メモから削除" : "手動メモに登録";
  return '<input class="memo-checkbox target-memo-checkbox" type="checkbox" data-chart-id="'
    + chartId + '"' + (checked ? " checked" : "")
    + ' aria-label="' + title + "を" + action + '" title="' + action + '">';
}

function targetRenderPredStack(row, adjusted = false, mode = null) {
  const entries = mode && targetPredModes[mode]
    ? [[mode, targetPredModes[mode]]]
    : Object.entries(targetPredModes);
  const values = entries.map(([predMode, definition]) => {
    const raw = targetGetPredValue(row, predMode);
    const value = adjusted ? targetGetAdjustedPred(row, predMode) : raw;
    const difference = adjusted && Number.isFinite(value) && Number.isFinite(raw)
      ? targetFormatPredDifference(value - raw) : "";
    const differenceText = difference ? " (" + difference + ")" : "";
    const label = mode ? "" : '<span>' + definition.label + '</span>';
    return '<span class="target-pred-stack__item target-pred-stack__item--' + predMode + '">' + label + '<strong class="numeric-value numeric-value--pred"' + targetGetNumericColorStyle(value) + '>' + targetEscapeHtml(targetFormatPredValue(value)) + '</strong>' + (differenceText ? '<small>' + targetEscapeHtml(differenceText) + '</small>' : "") + '</span>';
  }).join("");
  return '<div class="target-pred-stack">' + values + '</div>';
}

function targetRenderTableRow(row, tableType = "default") {
  const levelText = "☆" + targetFormatPredValue(row.original_level).replace(".0", "");
  const difficulty = targetNormalizeDifficulty(row.difficulty);
  const predMode = targetGetPredModeForGoal(targetGetGoal(row));
  const cells = [
    '<td class="memo-cell">' + targetRenderMemoCheckbox(row) + "</td>",
    '<td class="mono numeric-value numeric-value--level">' + targetEscapeHtml(levelText) + "</td>",
    '<td class="chart-title-cell"><a class="chart-link ' + targetGetDifficultyClass(difficulty) + '" href="' + targetEscapeHtml(targetGetChartHref(row)) + '"><span class="chart-title-cell__name">' + targetEscapeHtml(row.title) + '</span> <span class="chart-title-cell__difficulty">[' + targetEscapeHtml(difficulty) + "]</span></a></td>",
    '<td class="target-status-cell">' + targetRenderStatusSelect(row) + "</td>",
    '<td class="target-goal-cell">' + targetRenderGoalSelect(row, true) + "</td>",
    '<td class="mono target-adjusted-pred">' + targetRenderPredStack(row, true, predMode) + "</td>",
    '<td class="mono target-raw-pred">' + targetRenderPredStack(row, false, predMode) + "</td>",
    "<td>" + targetFormatBpmCell(row) + "</td>",
    '<td class="feature-cell">' + targetRenderFeatureChips(row) + "</td>",
  ];
  return "<tr>" + cells.join("") + "</tr>";
}

function targetUpdateSortIndicators() {
  document.querySelectorAll(".target-table thead button[data-sort-key]").forEach((button) => {
    const isActive = button.dataset.sortKey === targetState.sortKey;
    const mark = button.querySelector(".sort-mark");
    button.classList.toggle("is-sorted", isActive);
    button.dataset.sortDirection = isActive ? targetState.sortDirection : "";
    button.setAttribute("aria-sort", isActive ? (targetState.sortDirection === "asc" ? "ascending" : "descending") : "none");
    if (mark) {
      mark.textContent = isActive ? (targetState.sortDirection === "asc" ? "▲" : "▼") : "";
    }
  });
}

function targetUpdateTableOverflow() {
  [targetElements.manualTableShell, targetElements.tableShell]
    .filter(Boolean)
    .forEach((shell) => {
      shell.classList.toggle("is-overflowing", shell.scrollWidth > shell.clientWidth + 1);
    });
}


function targetGetStatusRank(status) {
  return targetStatuses.findIndex(({ value }) => value === status);
}

function targetGetGoalOptions(status) {
  const currentRank = targetGetStatusRank(status);
  const targetGoals = targetState.recommendationSettings.targetGoals;
  return targetGoalStatuses.filter(({ value }) => (
    targetGetStatusRank(value) > currentRank && targetGoals.includes(value)
  ));
}

function targetGetGoal(row) {
  const status = targetGetStatus(row);
  const options = targetGetGoalOptions(status);
  const stored = targetState.goalById.get(String(row.chart_id));
  if (stored && options.some(({ value }) => value === stored)) {
    return stored;
  }
  return options[0]?.value ?? null;
}

function targetRenderGoalSelect(row, disabled = false) {
  const status = targetGetStatus(row);
  const options = targetGetGoalOptions(status);
  if (options.length === 0) {
    return '<span class="target-goal-empty">ー</span>';
  }
  const selected = targetGetGoal(row);
  return '<select class="target-status-select target-goal-select" data-status="' + targetEscapeHtml(selected ?? "")
    + '" data-target-goal-chart-id="' + targetEscapeHtml(row.chart_id)
    + '" aria-label="' + targetEscapeHtml(row.title) + "の目標ランプ" + (disabled ? '" disabled' : '"') + '>'
    + options.map(({ value, label }) => '<option value="' + value + '"' + (value === selected ? ' selected' : '') + '>' + label + '</option>').join("")
    + '</select>';
}

function targetGetDefaultGoalForStatus(status) {
  return targetGetGoalOptions(status)[0]?.value ?? null;
}

function targetGetRecommendationProbabilityBand(probabilityPercent) {
  if (probabilityPercent > 75) {
    return "opportunity";
  }
  if (probabilityPercent >= 60) {
    return "slight-opportunity";
  }
  if (probabilityPercent >= 40) {
    return "appropriate";
  }
  if (probabilityPercent >= 25) {
    return "slight-challenge";
  }
  return "challenge";
}

function targetGetRecommendationFeatureBand(delta) {
  const numericDelta = targetGetNumericValue(delta);
  if (numericDelta === null) {
    return "balanced";
  }
  if (numericDelta < -0.2) {
    return "favorable";
  }
  if (numericDelta < -0.1) {
    return "slight-favorable";
  }
  if (numericDelta <= 0.1) {
    return "balanced";
  }
  if (numericDelta <= 0.2) {
    return "slight-unfavorable";
  }
  return "unfavorable";
}

function targetRecommendationFeatureMatches(row, featureFilters) {
  if (featureFilters && typeof featureFilters === "object" && !Array.isArray(featureFilters)) {
    const details = targetGetFeatureDetails(row);
    const noneSetting = featureFilters[targetFeatureNone] ?? { include: true, exclude: true };
    if (details.length === 0 ? !noneSetting.include : !noneSetting.exclude) return false;
    const strengths = new Map(details.map(({ name, plusCount }) => [name, Math.min(3, plusCount + 1)]));
    return Object.entries(featureFilters).every(([feature, setting]) => {
      if (feature === targetFeatureNone || !setting || !Number.isInteger(setting.min) || !Number.isInteger(setting.max)) {
        return true;
      }
      if (setting.min > setting.max) return false;
      const strength = strengths.get(feature) ?? 0;
      return strength >= setting.min && strength <= setting.max;
    });
  }

  const rowFeatures = new Set(targetGetRowFeatures(row));
  const selected = new Set(Array.isArray(featureFilters) ? featureFilters : []);
  if (selected.size === 0) {
    return false;
  }
  return [...rowFeatures].some((feature) => selected.has(feature));
}
function targetGetAutoCandidateDetails() {
  if (!targetState.model) {
    return [];
  }
  const settings = targetState.recommendationSettings;
  const difficultyReasons = Array.isArray(settings.difficultyReasons)
    ? settings.difficultyReasons
    : targetDefaultRecommendationSettings.difficultyReasons;
  const featureReasons = Array.isArray(settings.featureReasons)
    ? settings.featureReasons
    : targetDefaultRecommendationSettings.featureReasons;
  return targetState.rows.flatMap((row) => {
    const status = targetGetStatus(row);
    if (targetRecommendationLockedStatusValues.has(status) || !settings.statuses.includes(status) || !settings.levels.includes(row.original_level)) {
      return [];
    }
    if (!targetRecommendationFeatureMatches(row, settings.featureFilters ?? settings.features)) {
      return [];
    }
    const goals = targetGetGoalOptions(status);
    return goals.map(({ value: goal }) => {
      const predMode = targetGetPredModeForGoal(goal);
      const rawPred = targetGetNumericValue(targetGetPredValue(row, predMode));
      const adjustedPred = targetGetNumericValue(targetGetAdjustedPred(row, predMode));
      const probability = targetGetExpectedClearProbability(row, predMode, adjustedPred);
      const probabilityPercent = probability === null ? null : probability * 100;
      if (!Number.isFinite(probabilityPercent) || rawPred === null || adjustedPred === null) {
        return null;
      }
      const appropriatePred = targetGetRecommendationAppropriatePred(predMode);
      const appropriateDifference = appropriatePred === null ? null : adjustedPred - appropriatePred;
      const correctionDifference = adjustedPred - rawPred;
      const probabilityReason = targetGetRecommendationProbabilityBand(probabilityPercent);
      const featureReason = targetGetRecommendationFeatureBand(correctionDifference);
      if (!difficultyReasons.includes(probabilityReason) || !featureReasons.includes(featureReason)) {
        return null;
      }
      return {
        row,
        goal,
        predMode,
        probability,
        probabilityPercent,
        probabilityReason,
        featureReason,
        rawPred,
        adjustedPred,
        appropriateDifference,
        correctionDifference,
      };
    }).filter(Boolean);
  });
}

function targetRenderRecommendationReasonTag(axis, value) {
  const isFeature = axis === "feature";
  const labels = isFeature ? targetRecommendationFeatureLabels : targetRecommendationReasonLabels;
  const label = labels[value] ?? (isFeature ? "普通" : "適正");
  const prefix = isFeature ? "譜面傾向: " : "難易度: ";
  return '<span class="target-recommendation-reason target-recommendation-reason--'
    + targetEscapeHtml(value)
    + '">'
    + targetEscapeHtml(prefix + label)
    + '</span>';
}
function targetRenderRecommendationCard(row, candidate) {
  const difficulty = targetNormalizeDifficulty(row.difficulty);
  const levelText = "☆" + targetFormatPredValue(row.original_level).replace(".0", "");
  const goal = candidate.goal ?? targetGetGoal(row);
  const predMode = targetGetPredModeForGoal(goal);
  const goalDefinition = targetGoalStatuses.find(({ value }) => value === goal);
  const goalLabel = goalDefinition?.value === "hard"
    ? "HARD"
    : (goalDefinition?.label ?? "ー");
  const adjustedPred = targetGetNumericValue(candidate.adjustedPred ?? targetGetAdjustedPred(row, predMode));
  const appropriateDifference = targetGetNumericValue(candidate.appropriateDifference);
  const correctionDifference = targetGetNumericValue(candidate.correctionDifference);
  const predDifferenceMarkup = targetState.recommendationPredDifferencesVisible
    && Number.isFinite(appropriateDifference)
    && Number.isFinite(correctionDifference)
    ? '<div class="target-recommendation-card__pred-differences">'
      + '<span>適正' + targetEscapeHtml(targetFormatPredDifference(appropriateDifference)) + '</span>'
      + '<span aria-hidden="true"> / </span>'
      + '<span>補正' + targetEscapeHtml(targetFormatPredDifference(correctionDifference)) + '</span>'
      + '</div>'
    : "";
  const features = targetGetRawRowFeatures(row).filter(feature => feature !== targetFeatureNone);
  const featureMarkup = features.length
    ? '<div class="target-recommendation-card__feature">' + targetRenderFeatureChips(row, features) + '</div>'
    : "";
  return '<article class="target-recommendation-card" data-chart-id="'
    + targetEscapeHtml(row.chart_id) + '">'
    + '<div class="target-recommendation-card__content">'
    + '<div class="target-recommendation-card__headline">'
    + '<a class="target-recommendation-card__title chart-link ' + targetGetDifficultyClass(difficulty) + '" href="'
    + targetEscapeHtml(targetGetChartHref(row)) + '">'
    + '<span class="target-recommendation-card__name">' + targetEscapeHtml(row.title) + '</span> '
    + '<span class="target-recommendation-card__difficulty">[' + targetEscapeHtml(difficulty) + ']</span>'
    + '</a>'
    + '<span class="target-recommendation-card__level mono numeric-value numeric-value--level"'
    + targetGetNumericColorStyle(row.original_level) + '>' + targetEscapeHtml(levelText) + '</span>'
    + '</div>'
    + '<div class="target-recommendation-card__metrics">'
    + '<div class="target-recommendation-card__pred-group">'
    + '<span class="target-recommendation-card__pred-value"><span>補正Pred</span> '
    + '<strong class="mono numeric-value numeric-value--pred"'
    + targetGetNumericColorStyle(adjustedPred) + '>' + targetEscapeHtml(targetFormatPredValue(adjustedPred))
    + '</strong>'
    + '</span>'
    + predDifferenceMarkup
    + '</div>'
    + featureMarkup
    + '</div>'
    + '<div class="target-recommendation-card__stage">'
    + targetRenderRecommendationReasonTag("probability", candidate.probabilityReason)
    + '<span class="target-recommendation-card__stage-separator" aria-hidden="true"></span>'
    + targetRenderRecommendationReasonTag("feature", candidate.featureReason)
    + '</div>'
    + '<div class="target-recommendation-card__status-flow">'
    + '<div class="target-recommendation-card__status-block">'
    + targetRenderStatusSelect(row)
    + '</div>'
    + '<div class="target-recommendation-card__status-block target-recommendation-card__status-block--goal">'
    + '<span class="target-recommendation-card__status-arrow" aria-hidden="true">→</span>'
    + '<span class="target-recommendation-card__status-label">目標</span>'
    + '<span class="target-recommendation-status target-recommendation-status--goal target-recommendation-status--'
    + targetEscapeHtml(goal) + '">' + targetEscapeHtml(goalLabel) + '</span>'
    + '</div>'
    + '</div>'
    + '</div>'
    + '</article>';
}
function targetGenerateAutoRecommendations() {
  targetSyncRecommendationSettings();
  const candidates = targetGetAutoCandidateDetails();
  const count = targetNormalizeRecommendationCount(targetState.recommendationSettings.count);
  const selected = targetShuffleRows(candidates)
    .slice(0, count)
    .sort((left, right) => {
      const comparison = targetCompareNumeric(left.adjustedPred, right.adjustedPred);
      if (comparison !== 0) {
        return comparison;
      }
      return (left.row.__order ?? 0) - (right.row.__order ?? 0);
    });
  const getCandidateKey = (candidate) => String(candidate.row.chart_id) + "::" + candidate.goal;

  targetState.autoRecommendationCandidateCount = candidates.length;
  targetState.autoRecommendationIds = selected.map(getCandidateKey);
  targetState.autoRecommendationMetaById = new Map(
    selected.map((candidate) => [getCandidateKey(candidate), candidate]),
  );
  targetState.autoRecommendationsInitialized = true;
  if (!targetReportSettings) window.cpiRecommendationCache?.write(
    targetState.recommendationSettings,
    selected.map(candidate => ({ chartId: String(candidate.row.chart_id), goal: candidate.goal })),
    candidates.length,
    targetPlatform?.platform,
  );
}

function targetGetRetainedRecommendationCandidate(row, goal) {
  const predMode = targetGetPredModeForGoal(goal);
  const rawPred = targetGetPredValue(row, predMode);
  const adjustedPred = targetGetAdjustedPred(row, predMode);
  const probability = targetGetExpectedClearProbability(row, predMode, adjustedPred);
  const appropriatePred = targetGetRecommendationAppropriatePred(predMode);
  const correctionDifference = Number.isFinite(adjustedPred) && Number.isFinite(rawPred)
    ? adjustedPred - rawPred : null;
  return {
    row, goal, predMode, rawPred, adjustedPred, probability,
    appropriateDifference: Number.isFinite(adjustedPred) && Number.isFinite(appropriatePred)
      ? adjustedPred - appropriatePred : null,
    correctionDifference,
    probabilityReason: probability === null ? null : targetGetRecommendationProbabilityBand(probability * 100),
    featureReason: correctionDifference === null ? null : targetGetRecommendationFeatureBand(correctionDifference),
  };
}

function targetRestoreAutoRecommendations() {
  if (targetReportSettings) return false;
  const cache = window.cpiRecommendationCache?.read(targetState.recommendationSettings, targetPlatform?.platform);
  if (!cache) return false;
  const candidates = cache.items.flatMap(({ chartId, goal }) => {
    const row = targetState.rowsByChartId.get(chartId);
    return row ? [targetGetRetainedRecommendationCandidate(row, goal)] : [];
  });
  targetState.autoRecommendationIds = candidates.map(candidate => String(candidate.row.chart_id) + "::" + candidate.goal);
  targetState.autoRecommendationMetaById = new Map(candidates.map((candidate, index) => [targetState.autoRecommendationIds[index], candidate]));
  targetState.autoRecommendationCandidateCount = cache.candidateCount;
  targetState.autoRecommendationsInitialized = true;
  return true;
}

function targetRenderAutoRecommendations() {
  targetUpdateRecommendationPresetButtons();
  const recommendedRows = targetState.autoRecommendationIds
    .map((candidateKey) => {
      const candidate = targetState.autoRecommendationMetaById.get(candidateKey);
      return {
        row: candidate?.row,
        candidate: candidate?.row ? targetGetRetainedRecommendationCandidate(candidate.row, candidate.goal) : candidate,
      };
    })
    .filter(({ row, candidate }) => row && candidate);
  targetElements.autoRowCount.textContent = recommendedRows.length.toLocaleString()
    + "件表示 / " + targetState.autoRecommendationCandidateCount.toLocaleString() + "件中";
  targetElements.autoCards.innerHTML = recommendedRows
    .map(({ row, candidate }) => targetRenderRecommendationCard(row, candidate))
    .join("");
  targetElements.autoCards.hidden = recommendedRows.length === 0;
  targetElements.autoEmpty.hidden = recommendedRows.length > 0;
}

function targetCaptureRecommendationCardScrollAnchor(select) {
  const card = select.closest?.(".target-recommendation-card");
  const chartId = String(card?.dataset.chartId ?? "");
  const top = card?.getBoundingClientRect?.().top;
  return chartId && Number.isFinite(top) ? { chartId, top } : null;
}

function targetRestoreRecommendationCardScrollAnchor(anchor) {
  if (!anchor?.chartId || !Number.isFinite(anchor.top)
    || typeof window.requestAnimationFrame !== "function") return;

  window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
    if (targetElements.autoRecommendations?.hidden) return;
    const cards = targetElements.autoCards?.querySelectorAll?.(".target-recommendation-card");
    const card = Array.from(cards ?? []).find(item => item.dataset.chartId === anchor.chartId);
    if (!card) return;

    const scrollY = Number(window.scrollY);
    const offset = card.getBoundingClientRect().top - anchor.top;
    if (!Number.isFinite(scrollY) || Math.abs(offset) < 1) return;
    window.scrollTo(Number(window.scrollX) || 0, Math.max(0, scrollY + offset));
  }));
}

function targetRenderManualMemos() {
  const memoRows = targetState.rows
    .filter((row) => targetState.manualMemoIds.has(String(row.chart_id)))
    .filter((row) => {
      const targetGoal = targetGetGoal(row);
      return targetGoal && targetState.recommendationSettings.targetGoals.includes(targetGoal);
    })
    .sort(targetCompareRows);
  targetElements.manualRowCount.textContent = memoRows.length.toLocaleString() + "件";
  targetElements.manualTableBody.innerHTML = memoRows.map((row) => targetRenderTableRow(row)).join("");
  targetElements.manualTableShell.hidden = memoRows.length === 0;
  targetElements.manualEmpty.hidden = memoRows.length > 0;
}

function targetRenderOptionMemos() {
  if (!targetElements.optionMemoTableBody) return;
  const definitions = window.cpiChartOptions?.definitions ?? [];
  const rows = targetState.rows
    .filter(row => targetState.optionMemos.has(String(row.chart_id)))
    .sort((left, right) => String(left.title).localeCompare(String(right.title), "ja", { numeric: true })
      || left.__order - right.__order);
  targetElements.optionMemoCount.textContent = rows.length.toLocaleString() + "件";
  targetElements.optionMemoTableBody.innerHTML = rows.map(row => {
    const difficulty = targetNormalizeDifficulty(row.difficulty);
    const selected = new Set(targetState.optionMemos.get(String(row.chart_id)));
    const chips = definitions.filter(item => selected.has(item.value)).map(item =>
      '<span class="feature-chip target-option-chip">' + targetEscapeHtml(item.label) + '</span>').join("");
    return '<tr><td class="mono">☆' + targetEscapeHtml(String(row.original_level).replace(/\.0$/, "")) + '</td>'
      + '<td class="chart-title-cell"><a class="chart-link ' + targetGetDifficultyClass(difficulty)
      + '" href="' + targetEscapeHtml(targetGetChartHref(row)) + '"><span class="chart-title-cell__name">'
      + targetEscapeHtml(row.title) + '</span> <span class="chart-title-cell__difficulty">['
      + targetEscapeHtml(difficulty) + ']</span></a></td>'
      + '<td><div class="feature-chips target-option-chips">' + chips + '</div></td></tr>';
  }).join("");
  targetElements.optionMemoTableShell.hidden = rows.length === 0;
  targetElements.optionMemoMessage.hidden = rows.length > 0 && !targetState.optionMemosError;
  targetElements.optionMemoMessage.textContent = targetState.optionMemosError
    || "譜面詳細ページでオプションメモを登録した譜面を表示します。";
}

function targetRenderMainTable() {
  const filteredRows = targetGetFilteredRows();
  const visibleRows = filteredRows.slice(0, targetState.visibleLimit);
  targetElements.rowCount.textContent = visibleRows.length.toLocaleString()
    + "件表示 / " + filteredRows.length.toLocaleString() + "件中";
  targetElements.tableBody.innerHTML = visibleRows.map((row) => targetRenderTableRow(row)).join("");
  targetElements.loadMore.hidden = visibleRows.length >= filteredRows.length;
  targetUpdateSortIndicators();
}

function targetRender() {
  if (!targetState.autoRecommendationsInitialized && targetCanShowContent()) {
    if (!targetRestoreAutoRecommendations()) targetGenerateAutoRecommendations();
  }
  targetRenderAutoRecommendations();
  targetRenderManualMemos();
  targetRenderOptionMemos();
  targetRenderMainTable();
  requestAnimationFrame(targetUpdateTableOverflow);
}
function targetScheduleRender() {
  if (targetState.renderTimer !== null) {
    window.clearTimeout(targetState.renderTimer);
  }
  targetState.renderTimer = window.setTimeout(() => {
    targetState.renderTimer = null;
    targetRender();
  }, 60);
}

function targetSetSort(key) {
  if (targetState.sortKey === key) {
    targetState.sortDirection = targetState.sortDirection === "asc" ? "desc" : "asc";
  } else {
    targetState.sortKey = key;
    targetState.sortDirection = "asc";
  }
  targetState.visibleLimit = targetPageSize;
  targetRender();
}

function targetStatusOptions(selected) {
  return targetStatuses.map(({ value, label }) => (
    '<option value="' + value + '"' + (value === selected ? ' selected' : '') + ">" + label + "</option>"
  )).join("");
}

function targetRenderStatusSelect(row, disabled = false) {
  const status = targetGetStatus(row);
  return '<select class="target-status-select" data-status="' + targetEscapeHtml(status)
    + '" data-chart-id="' + targetEscapeHtml(row.chart_id)
    + '" aria-label="' + targetEscapeHtml(row.title) + "の目標ランプ" + (disabled ? '" disabled' : '"') + '>'
    + targetStatusOptions(status) + "</select>";
}

function targetUpdateStatusSelect(select) {
  select.dataset.status = select.value;
}

function targetGetStatus(row) {
  const status = String(targetState.records.get(String(row.chart_id))?.status ?? "").toLowerCase();
  return targetStatusValues.has(status) ? status : "unregistered";
}

function targetGetRecommendationFeatureValues() {
  return [...targetFeatureNames, targetFeatureNone];
}

function targetGetDefaultRecommendationFeatureFilters() {
  return Object.fromEntries(targetGetRecommendationFeatureValues().map((feature) => [
    feature,
    feature === targetFeatureNone
      ? { include: true, exclude: true }
      : { min: 0, max: 3 },
  ]));
}

function targetNormalizeRecommendationFeatureFilters(values, fallback = targetGetDefaultRecommendationFeatureFilters()) {
  const source = values && typeof values === "object" && !Array.isArray(values) ? values : {};
  const keys = new Set([
    ...targetGetRecommendationFeatureValues(),
    ...Object.keys(fallback ?? {}),
    ...Object.keys(source),
  ]);
  return Object.fromEntries([...keys].map((feature) => {
    const setting = source[feature] ?? fallback?.[feature];
    if (feature === targetFeatureNone) {
      return [feature, {
        include: typeof setting?.include === "boolean" ? setting.include : fallback?.[feature]?.include === true,
        exclude: typeof setting?.exclude === "boolean" ? setting.exclude : fallback?.[feature]?.exclude === true,
      }];
    }
    if (Number.isInteger(setting?.min) && Number.isInteger(setting?.max)
      && setting.min >= 0 && setting.min <= 3 && setting.max >= 0 && setting.max <= 3
      && (setting.min <= setting.max || (setting.min === 1 && setting.max === 0))) {
      return [feature, { min: setting.min, max: setting.max }];
    }
    if (typeof setting?.include === "boolean" && typeof setting?.exclude === "boolean") {
      if (setting.include === setting.exclude) return [feature, { min: 0, max: 3 }];
      return [feature, setting.include ? { min: 1, max: 3 } : { min: 0, max: 0 }];
    }
    return [feature, fallback?.[feature] ?? { min: 0, max: 3 }];
  }));
}

function targetCloneRecommendationFeatureFilters(values) {
  return targetNormalizeRecommendationFeatureFilters(values);
}
function targetGetDefaultRecommendationSettings() {
  return {
    difficultyReasons: [...targetDefaultRecommendationSettings.difficultyReasons],
    featureReasons: [...targetDefaultRecommendationSettings.featureReasons],
    features: [...targetDefaultRecommendationSettings.features],
    featureFilters: targetCloneRecommendationFeatureFilters(targetDefaultRecommendationSettings.featureFilters),
    count: targetDefaultRecommendationSettings.count,
    levels: [...targetDefaultRecommendationSettings.levels],
    statuses: [...targetDefaultRecommendationSettings.statuses],
    targetGoals: [...targetDefaultRecommendationSettings.targetGoals],
  };
}

function targetRecommendationPresetSelectionKey(values) {
  return [...new Set(Array.isArray(values) ? values : [])].sort().join("|");
}

function targetGetActiveRecommendationPresetId(settings = targetState.recommendationSettings) {
  const difficultyKey = targetRecommendationPresetSelectionKey(settings?.difficultyReasons);
  const featureKey = targetRecommendationPresetSelectionKey(settings?.featureReasons);
  const goalKey = targetRecommendationPresetSelectionKey(settings?.targetGoals);
  return targetRecommendationPresets.find((preset) => (
    targetRecommendationPresetSelectionKey(preset.difficultyReasons) === difficultyKey
    && targetRecommendationPresetSelectionKey(preset.featureReasons) === featureKey
    && (preset.targetGoals === null
      || targetRecommendationPresetSelectionKey(preset.targetGoals) === goalKey)
  ))?.id ?? null;
}

function targetApplyRecommendationPresetToSettings(settings, presetId) {
  const preset = targetRecommendationPresets.find(({ id }) => id === presetId);
  if (!preset) return null;
  const nextSettings = {
    ...targetCloneRecommendationSettings(settings),
    difficultyReasons: [...preset.difficultyReasons],
    featureReasons: [...preset.featureReasons],
  };
  if (preset.targetGoals !== null) nextSettings.targetGoals = [...preset.targetGoals];
  return nextSettings;
}

function targetUpdateRecommendationPresetButtons(settings = targetState.recommendationSettings) {
  const container = targetElements.recommendationPresets;
  if (!container) return;
  const activePresetId = targetGetActiveRecommendationPresetId(settings);
  container.querySelectorAll("[data-recommendation-preset]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.recommendationPreset === activePresetId));
  });
}

function targetApplyRecommendationPreset(presetId) {
  targetFlushRecommendationSettingsSave();
  const nextSettings = targetApplyRecommendationPresetToSettings(targetState.recommendationSettings, presetId);
  if (!nextSettings) return;
  targetRecommendationDraft = nextSettings;
  targetRecommendationPredDifferencesVisibleDraft = targetState.recommendationPredDifferencesVisible;
  targetUpdateRecommendationPresetButtons(nextSettings);
  targetSaveRecommendationSettings();
}

function targetNormalizeRecommendationProbability(value, fallback) {
  const numeric = Number(value);
  return Number.isInteger(numeric)
    ? Math.min(100, Math.max(0, numeric))
    : fallback;
}

function targetNormalizeRecommendationSelection(values, options, fallback) {
  if (!Array.isArray(values)) {
    return [...fallback];
  }
  return [...new Set(values)].filter((value) => options.includes(value));
}

function targetNormalizeRecommendationFeatures(values, fallback) {
  if (!Array.isArray(values)) {
    return [...fallback];
  }
  return [...new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean))];
}

function targetGetRecommendationReasonsFromProbabilityRange(min, max) {
  const numericMin = Number.isFinite(min) ? min : 40;
  const numericMax = Number.isFinite(max) ? max : 60;
  if (numericMin === numericMax) {
    return [targetGetRecommendationProbabilityBand(numericMin)];
  }
  const ranges = [
    { key: "challenge", min: 0, max: 25 },
    { key: "slight-challenge", min: 25, max: 40 },
    { key: "appropriate", min: 40, max: 60 },
    { key: "slight-opportunity", min: 60, max: 75 },
    { key: "opportunity", min: 75, max: 100 },
  ];
  const selected = ranges
    .filter(({ min: rangeMin, max: rangeMax }) => numericMax > rangeMin && numericMin < rangeMax)
    .map(({ key }) => key);
  return selected.length > 0 ? selected : ["appropriate"];
}

function targetNormalizeRecommendationCount(value) {
  const numeric = Number(value);
  return Number.isInteger(numeric)
    && numeric >= targetRecommendationCountMin
    && numeric <= targetRecommendationCountMax
    ? numeric
    : 10;
}

function targetSettingsFromReport(saved) {
  const params = new URLSearchParams(window.location.search);
  const goal = params.get("reportGoal");
  const bands = (params.get("bands") || "").split(",").filter(b => targetRecommendationDifficultyValues.includes(b));
  if (!targetGoalStatuses.some(g => g.value === goal) || !bands.length) return null;
  const settings = targetGetDefaultRecommendationSettings();
  settings.count = saved.count;
  settings.targetGoals = [goal];
  settings.difficultyReasons = bands;
  const levels = (params.get("levels") || "").split(",").map(Number);
  if (levels.length && levels.every(n => targetRecommendationLevelValues.includes(n))) settings.levels = levels;
  const order = ["unregistered","no-play","failed","assisted","easy","clear","hard"];
  settings.statuses = order.slice(0, params.get("fresh") === "1" ? 2 : order.indexOf(goal));
  const feature = params.get("feature");
  if (targetFeatureNames.includes(feature)) settings.featureFilters[feature].min = 1;
  return settings;
}

let targetReportSettings = null;
function targetReadRecommendationSettings() {
  const fallback = targetGetDefaultRecommendationSettings();
  try {
    const parsed = JSON.parse(window.localStorage?.getItem(targetRecommendationSettingsKey) ?? "null");
    if (Array.isArray(parsed)) {
      return {
        ...fallback,
        statuses: [...new Set(parsed.filter((value) => targetStatusValues.has(value) && !targetRecommendationLockedStatusValues.has(value)))],
      };
    }
    if (!parsed || typeof parsed !== "object") {
      return fallback;
    }

    const legacyMin = targetNormalizeRecommendationProbability(parsed.probabilityMin, 40);
    const legacyMax = targetNormalizeRecommendationProbability(parsed.probabilityMax, 60);
    const difficultyReasons = Array.isArray(parsed.difficultyReasons)
      ? targetNormalizeRecommendationSelection(
        parsed.difficultyReasons,
        targetRecommendationDifficultyValues,
        fallback.difficultyReasons,
      )
      : targetGetRecommendationReasonsFromProbabilityRange(legacyMin, legacyMax);
    const featureReasons = Array.isArray(parsed.featureReasons)
      ? targetNormalizeRecommendationSelection(
        parsed.featureReasons,
        targetRecommendationFeatureReasonValues,
        fallback.featureReasons,
      )
      : [...fallback.featureReasons];
    const features = targetNormalizeRecommendationFeatures(parsed.features, fallback.features);
    const featureFilters = targetNormalizeRecommendationFeatureFilters(parsed.featureFilters, fallback.featureFilters);
    const count = targetNormalizeRecommendationCount(parsed.count);
    const levels = Array.isArray(parsed.levels)
      ? [...new Set(parsed.levels
        .map((value) => Number(value))
        .filter((value) => targetRecommendationLevelValues.includes(value)))]
      : [...fallback.levels];
    const statuses = Array.isArray(parsed.statuses)
      ? [...new Set(parsed.statuses.filter((value) => targetStatusValues.has(value) && !targetRecommendationLockedStatusValues.has(value)))]
      : [...fallback.statuses];
    const targetGoals = Array.isArray(parsed.targetGoals)
      ? [...new Set(parsed.targetGoals.filter((value) => targetGoalStatuses.some((goal) => goal.value === value)))]
      : [...fallback.targetGoals];
    const emptyGoalsConfirmed = window.localStorage?.getItem(targetEmptyTargetGoalsConfirmedKey) === "1";
    const effectiveTargetGoals = targetGoals.length === 0 && !emptyGoalsConfirmed
      ? [...fallback.targetGoals]
      : targetGoals;
    return {
      difficultyReasons,
      featureReasons,
      features,
      featureFilters,
      count,
      levels,
      statuses,
      targetGoals: effectiveTargetGoals,
    };
  } catch (error) {
    // Fall back to the default when local storage is unavailable or invalid.
  }
  return fallback;
}

function targetCloneRecommendationSettings(settings) {
  const source = settings ?? targetGetDefaultRecommendationSettings();
  return {
    difficultyReasons: [...(source.difficultyReasons ?? targetDefaultRecommendationSettings.difficultyReasons)],
    featureReasons: [...(source.featureReasons ?? targetDefaultRecommendationSettings.featureReasons)],
    features: [...(source.features ?? targetDefaultRecommendationSettings.features)],
    featureFilters: targetCloneRecommendationFeatureFilters(source.featureFilters ?? targetDefaultRecommendationSettings.featureFilters),
    count: targetNormalizeRecommendationCount(source.count),
    levels: [...(source.levels ?? targetDefaultRecommendationSettings.levels)],
    statuses: [...new Set((source.statuses ?? targetDefaultRecommendationSettings.statuses).filter((value) => targetStatusValues.has(value) && !targetRecommendationLockedStatusValues.has(value)))],
    targetGoals: [...(source.targetGoals ?? targetDefaultRecommendationSettings.targetGoals)],
  };
}
function targetSetRecommendationSettingsMessage(message, isError = false) {
  if (!targetElements.autoSettingsMessage) {
    return;
  }
  targetElements.autoSettingsMessage.textContent = message;
  targetElements.autoSettingsMessage.dataset.state = isError ? "error" : "ok";
}

function targetAreAllRecommendationValuesSelected(selectedValues, options) {
  return selectedValues.size === options.length
    && options.every(({ value }) => selectedValues.has(value));
}

function targetUpdateRecommendationSummary(summary, selectedValues, options) {
  if (!summary) {
    return;
  }
  if (targetAreAllRecommendationValuesSelected(selectedValues, options)) {
    summary.textContent = "all";
    summary.title = "";
    return;
  }
  if (selectedValues.size === 0) {
    summary.textContent = "none";
    summary.title = "";
    return;
  }
  const labels = options
    .filter(({ value }) => selectedValues.has(value))
    .map(({ label }) => label);
  summary.textContent = labels.length === 1 ? labels[0] : labels.length + " selected";
  summary.title = labels.join(", ");
}

function targetRenderRecommendationFilter({ container, summary, options, settingKey, includeAll = true, disabledValues = [] }) {
  if (!container || !targetRecommendationDraft) {
    return;
  }
  const values = options.map(({ value }) => value);
  const disabledSet = new Set(disabledValues);
  const selectedValues = new Set(targetRecommendationDraft[settingKey]);
  disabledSet.forEach((value) => selectedValues.delete(value));
  targetRecommendationDraft[settingKey] = [...selectedValues];
  const convertValue = (value) => typeof values[0] === "number" ? Number(value) : value;

  const syncCheckboxes = () => {
    const allInput = container.querySelector("input[data-filter-all]");
    if (allInput) {
      allInput.checked = targetAreAllRecommendationValuesSelected(selectedValues, options);
    }
    container.querySelectorAll("input[data-filter-option]").forEach((input) => {
      input.checked = selectedValues.has(convertValue(input.value));
    });
    targetUpdateRecommendationSummary(summary, selectedValues, options);
  };

  const fragment = document.createDocumentFragment();
  let allInput = null;
  if (includeAll) {
    const allLabel = document.createElement("label");
    allLabel.className = "multi-filter__option multi-filter__option--all";
    allInput = document.createElement("input");
    allInput.type = "checkbox";
    allInput.dataset.filterAll = "true";
    const allText = document.createElement("span");
    allText.textContent = "all";
    allLabel.append(allInput, allText);
    fragment.append(allLabel);
  }

  for (const option of options) {
    const label = document.createElement("label");
    label.className = "multi-filter__option";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset.filterOption = "true";
    input.value = String(option.value);
    const isDisabled = disabledSet.has(option.value);
    input.disabled = isDisabled;
    if (isDisabled) {
      label.classList.add("multi-filter__option--disabled");
      label.title = "この項目は自動リコメンドの対象外です";
    }
    const text = document.createElement("span");
    text.textContent = option.label;
    label.append(input, text);
    fragment.append(label);
  }
  container.replaceChildren(fragment);
  syncCheckboxes();

  if (allInput) {
    allInput.addEventListener("change", () => {
      selectedValues.clear();
      if (allInput.checked) {
        values.forEach((value) => selectedValues.add(value));
      }
      targetRecommendationDraft[settingKey] = [...selectedValues];
      syncCheckboxes();
      targetScheduleRecommendationSettingsSave();
    });
  }
  container.querySelectorAll("input[data-filter-option]").forEach((input) => {
    input.addEventListener("change", () => {
      selectedValues.clear();
      container.querySelectorAll("input[data-filter-option]:checked").forEach((checkedInput) => {
        selectedValues.add(convertValue(checkedInput.value));
      });
      targetRecommendationDraft[settingKey] = [...selectedValues];
      syncCheckboxes();
      targetScheduleRecommendationSettingsSave();
    });
  });
}
function targetNextRecommendationFeatureRange(range, value) {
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

function targetFindRecommendationFeatureRangeValue(group, clientX) {
  let nearestValue = 0;
  let nearestDistance = Infinity;
  group.querySelectorAll("[data-recommendation-feature-range-value]").forEach((button) => {
    const rect = button.getBoundingClientRect();
    const distance = Math.abs(clientX - (rect.left + rect.width / 2));
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestValue = Number(button.dataset.recommendationFeatureRangeValue);
    }
  });
  return nearestValue;
}

function targetUpdateRecommendationFeatureRange(group, range) {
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
    : `${group.dataset.featureName}: ${targetRecommendationFeatureLevels[min]}～${targetRecommendationFeatureLevels[max]}`);
  group.querySelectorAll("[data-recommendation-feature-range-value]").forEach((button) => {
    const value = Number(button.dataset.recommendationFeatureRangeValue);
    const selected = !empty && value >= min && value <= max;
    button.classList.toggle("is-selected", selected);
    button.classList.toggle("is-boundary", selected && (value === min || value === max));
    button.setAttribute("aria-pressed", String(selected));
  });
}

function targetUpdateRecommendationNoneFeatureGroup(group, settings) {
  group.classList.toggle("is-connection-selected", Boolean(settings.include && settings.exclude));
  for (const mode of ["include", "exclude"]) {
    const selected = Boolean(settings[mode]);
    group.dataset[mode] = String(selected);
    const button = group.querySelector(`[data-recommendation-feature-mode="${mode}"]`);
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
}

function targetRenderRecommendationFeatureFilter() {
  const container = targetElements.recommendationFeatureOptions;
  if (!container || !targetRecommendationDraft) return;
  const available = targetGetFeatureOptions();
  const values = [
    ...targetFeatureNames,
    ...available.filter((feature) => feature !== targetFeatureNone && !targetFeatureNames.includes(feature)),
    targetFeatureNone,
  ];
  const featureFilters = targetNormalizeRecommendationFeatureFilters(targetRecommendationDraft.featureFilters);
  values.forEach((feature) => {
    if (!featureFilters[feature]) {
      featureFilters[feature] = feature === targetFeatureNone
        ? { include: true, exclude: true }
        : { min: 0, max: 3 };
    }
  });
  targetRecommendationDraft.featureFilters = featureFilters;

  const fragment = document.createDocumentFragment();
  const allLabel = document.createElement("label");
  allLabel.className = "multi-filter__option multi-filter__option--all";
  const allInput = document.createElement("input");
  allInput.type = "checkbox";
  allInput.dataset.recommendationFeatureAll = "true";
  allInput.setAttribute("aria-label", "Featureをすべて選択・解除");
  const allText = document.createElement("span");
  allText.textContent = "all";
  allLabel.append(allInput, allText);
  fragment.append(allLabel);

  const legend = document.createElement("div");
  legend.className = "target-recommendation-feature-legend";
  const legendSpacer = document.createElement("span");
  legendSpacer.setAttribute("aria-hidden", "true");
  const legendValues = document.createElement("div");
  targetRecommendationFeatureLevels.forEach((labelText) => {
    const label = document.createElement("span");
    label.textContent = labelText;
    legendValues.append(label);
  });
  legend.append(legendSpacer, legendValues);
  fragment.append(legend);

  for (const feature of values) {
    const row = document.createElement("div");
    row.className = "multi-filter__option target-recommendation-feature-row";
    const name = document.createElement("span");
    name.className = "target-recommendation-feature-name";
    name.textContent = feature;
    row.append(name);

    if (feature === targetFeatureNone) {
      const group = document.createElement("div");
      group.className = "target-recommendation-feature-range target-recommendation-feature-range--none";
      group.dataset.recommendationFeatureNoneGroup = "true";
      group.dataset.featureName = feature;
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", "特徴なしの譜面と特徴がある譜面の表示設定");
      for (const mode of ["include", "exclude"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "target-recommendation-feature-dot";
        button.dataset.recommendationFeatureMode = mode;
        button.setAttribute("aria-label", mode === "include" ? "特徴なしの譜面を含む" : "特徴がある譜面を含む");
        button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => {
          featureFilters[feature][mode] = !featureFilters[feature][mode];
          targetUpdateRecommendationNoneFeatureGroup(group, featureFilters[feature]);
          syncAll();
          targetScheduleRecommendationSettingsSave();
        });
        group.append(button);
      }
      for (let slot = 2; slot < 4; slot += 1) {
        const placeholder = document.createElement("span");
        placeholder.className = "target-recommendation-feature-dot-placeholder";
        placeholder.setAttribute("aria-hidden", "true");
        group.append(placeholder);
      }
      targetUpdateRecommendationNoneFeatureGroup(group, featureFilters[feature]);
      row.append(group);
    } else {
      const group = document.createElement("div");
      group.className = "target-recommendation-feature-range";
      group.dataset.recommendationFeatureRangeGroup = "true";
      group.dataset.featureName = feature;
      group.setAttribute("role", "group");
      let pointerDrag = null;
      let pendingPointerClickValue = null;
      let suppressNextClick = false;
      for (let value = 0; value < targetRecommendationFeatureLevels.length; value += 1) {
        const button = document.createElement("button");
        const labelText = targetRecommendationFeatureLevels[value];
        button.type = "button";
        button.className = "target-recommendation-feature-dot";
        button.dataset.recommendationFeatureRangeValue = String(value);
        button.setAttribute("aria-label", feature + "：" + (value === 0 ? "含まない" : "含む（" + labelText + "）"));
        button.setAttribute("aria-pressed", "false");
        group.append(button);
      }
      targetUpdateRecommendationFeatureRange(group, featureFilters[feature]);
      group.addEventListener("pointerdown", (event) => {
        const button = event.target.closest("[data-recommendation-feature-range-value]");
        if (!button || (event.pointerType === "mouse" && event.button !== 0)) return;
        const startValue = Number(button.dataset.recommendationFeatureRangeValue);
        const min = Number(group.dataset.min);
        const max = Number(group.dataset.max);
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
        group.classList.add("is-dragging");
        try { group.setPointerCapture(event.pointerId); } catch { /* Pointer capture may be unavailable. */ }
      });
      group.addEventListener("pointermove", (event) => {
        if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
        const value = targetFindRecommendationFeatureRangeValue(group, event.clientX);
        if (value === pointerDrag.lastValue) return;
        pointerDrag.moved = true;
        pointerDrag.lastValue = value;
        let range;
        if (pointerDrag.edge === "min") {
          range = { min: Math.min(value, pointerDrag.max), max: pointerDrag.max };
        } else if (pointerDrag.edge === "max") {
          range = { min: pointerDrag.min, max: Math.max(value, pointerDrag.min) };
        } else {
          range = { min: Math.min(pointerDrag.startValue, value), max: Math.max(pointerDrag.startValue, value) };
        }
        featureFilters[feature] = range;
        targetUpdateRecommendationFeatureRange(group, range);
        syncAll();
      });
      const finishPointerDrag = (event) => {
        if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
        const moved = pointerDrag.moved;
        if (moved) {
          suppressNextClick = true;
          window.setTimeout(() => { suppressNextClick = false; }, 0);
        } else {
          pendingPointerClickValue = pointerDrag.startValue;
        }
        pointerDrag = null;
        group.classList.remove("is-dragging");
        if (moved) targetScheduleRecommendationSettingsSave();
      };
      group.addEventListener("pointerup", finishPointerDrag);
      group.addEventListener("pointercancel", (event) => {
        finishPointerDrag(event);
        pendingPointerClickValue = null;
      });
      group.addEventListener("click", (event) => {
        if (suppressNextClick) {
          suppressNextClick = false;
          pendingPointerClickValue = null;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const button = event.target.closest("[data-recommendation-feature-range-value]");
        const value = button ? Number(button.dataset.recommendationFeatureRangeValue) : pendingPointerClickValue;
        pendingPointerClickValue = null;
        if (value === null || value === undefined) return;
        const range = targetNextRecommendationFeatureRange(featureFilters[feature], value);
        featureFilters[feature] = range;
        targetUpdateRecommendationFeatureRange(group, range);
        syncAll();
        targetScheduleRecommendationSettingsSave();
      });
      row.append(group);
    }
    fragment.append(row);
  }

  container.replaceChildren(fragment);
  const rangeGroups = [...container.querySelectorAll("[data-recommendation-feature-range-group]")];
  const noneGroup = container.querySelector("[data-recommendation-feature-none-group]");
  const syncAll = () => {
    const allRanges = rangeGroups.every((group) => group.dataset.min === "0" && group.dataset.max === "3");
    const noneSelected = noneGroup.dataset.include === "true" && noneGroup.dataset.exclude === "true";
    const allOff = rangeGroups.every((group) => Number(group.dataset.min) > Number(group.dataset.max))
      && noneGroup.dataset.include !== "true" && noneGroup.dataset.exclude !== "true";
    allInput.checked = allRanges && noneSelected;
    allInput.indeterminate = !allInput.checked && !allOff;
  };
  syncAll();
  allInput.addEventListener("change", () => {
    rangeGroups.forEach((group) => {
      const range = allInput.checked ? { min: 0, max: 3 } : { min: 1, max: 0 };
      featureFilters[group.dataset.featureName] = range;
      targetUpdateRecommendationFeatureRange(group, range);
    });
    const noneSettings = { include: allInput.checked, exclude: allInput.checked };
    featureFilters[targetFeatureNone] = noneSettings;
    targetUpdateRecommendationNoneFeatureGroup(noneGroup, noneSettings);
    syncAll();
    targetScheduleRecommendationSettingsSave();
  });
}
function targetUpdateRecommendationInputs() {
  if (!targetRecommendationDraft) {
    return;
  }
  targetElements.recommendationCount.value = String(targetRecommendationDraft.count);
  const showPredDifferences = targetRecommendationPredDifferencesVisibleDraft
    ?? targetState.recommendationPredDifferencesVisible;
  if (targetElements.recommendationPredDifferenceToggle) {
    targetElements.recommendationPredDifferenceToggle.setAttribute("aria-checked", String(showPredDifferences));
  }
}

function targetRenderRecommendationSettings() {
  if (!targetRecommendationDraft) {
    targetRecommendationDraft = targetCloneRecommendationSettings(targetState.recommendationSettings);
  }
  targetUpdateRecommendationInputs();
  targetRenderRecommendationFilter({
    container: targetElements.recommendationDifficultyOptions,
    summary: targetElements.recommendationDifficultySummary,
    options: targetRecommendationDifficultyValues.map((value) => ({
      value,
      label: targetRecommendationReasonLabels[value],
    })),
    settingKey: "difficultyReasons",
    includeAll: false,
  });
  targetRenderRecommendationFilter({
    container: targetElements.recommendationFeatureReasonOptions,
    summary: targetElements.recommendationFeatureReasonSummary,
    options: targetRecommendationFeatureReasonValues.map((value) => ({
      value,
      label: targetRecommendationFeatureLabels[value],
    })),
    settingKey: "featureReasons",
    includeAll: false,
  });
  targetRenderRecommendationFilter({
    container: targetElements.recommendationLevelOptions,
    summary: null,
    options: targetRecommendationLevelValues.map((value) => ({
      value,
      label: "☆" + value,
    })),
    settingKey: "levels",
    includeAll: false,
  });
  targetRenderRecommendationFilter({
    container: targetElements.recommendationStatusOptions,
    summary: null,
    options: targetStatuses,
    settingKey: "statuses",
    disabledValues: ["hard"],
    includeAll: false,
  });
  targetRenderRecommendationFeatureFilter();
  targetRenderRecommendationFilter({
    container: targetElements.recommendationGoalOptions,
    summary: null,
    options: targetGoalStatuses,
    settingKey: "targetGoals",
    includeAll: false,
  });

}

function targetCommitRecommendationCount() {
  if (!targetRecommendationDraft) {
    return;
  }
  targetRecommendationDraft.count = targetNormalizeRecommendationCount(
    targetElements.recommendationCount.value,
  );
  targetUpdateRecommendationInputs();
  targetScheduleRecommendationSettingsSave();
}
function targetToggleRecommendationPredDifferences() {
  if (targetRecommendationPredDifferencesVisibleDraft === null) {
    return;
  }
  targetRecommendationPredDifferencesVisibleDraft = !targetRecommendationPredDifferencesVisibleDraft;
  targetUpdateRecommendationInputs();
  targetScheduleRecommendationSettingsSave();
}
function targetScheduleRecommendationSettingsSave() {
  if (targetRecommendationSettingsSaveTimer !== null) {
    window.clearTimeout(targetRecommendationSettingsSaveTimer);
  }
  targetRecommendationSettingsSaveTimer = window.setTimeout(() => {
    targetRecommendationSettingsSaveTimer = null;
    targetSaveRecommendationSettings();
  }, 220);
}
function targetFlushRecommendationSettingsSave() {
  if (targetRecommendationSettingsSaveTimer === null) return;
  window.clearTimeout(targetRecommendationSettingsSaveTimer);
  targetRecommendationSettingsSaveTimer = null;
  targetSaveRecommendationSettings();
}
function targetOpenRecommendationSettings() {
  targetFlushRecommendationSettingsSave();
  if (targetSyncRecommendationSettings()) targetRender();
  targetRecommendationDraft = targetCloneRecommendationSettings(targetState.recommendationSettings);
  targetRecommendationPredDifferencesVisibleDraft = targetState.recommendationPredDifferencesVisible;
  targetRenderRecommendationSettings();
  targetElements.autoSettingsOverlay.hidden = false;
  targetElements.autoSettingsPanel.hidden = false;
  document.body.classList.add("target-settings-modal-open");
  targetElements.autoSettingsButton?.setAttribute("aria-expanded", "true");
  targetSetRecommendationSettingsMessage("");
}

function targetOpenRecommendationPresetInfo() {
  const overlay = targetElements.presetInfoOverlay;
  if (!overlay) return;
  targetPresetInfoReturnFocus = document.activeElement;
  overlay.hidden = false;
  targetElements.presetInfoButton?.setAttribute("aria-expanded", "true");
  document.body.classList.add("target-settings-modal-open");
  targetElements.presetInfoCloseButton?.focus();
}

function targetCloseRecommendationPresetInfo() {
  const overlay = targetElements.presetInfoOverlay;
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  targetElements.presetInfoButton?.setAttribute("aria-expanded", "false");
  if (targetElements.autoSettingsOverlay?.hidden !== false) {
    document.body.classList.remove("target-settings-modal-open");
  }
  const returnFocus = targetPresetInfoReturnFocus;
  targetPresetInfoReturnFocus = null;
  returnFocus?.focus?.();
}

function targetCloseRecommendationSettings() {
  targetFlushRecommendationSettingsSave();
  targetElements.autoSettingsOverlay.hidden = true;
  targetElements.autoSettingsPanel.hidden = true;
  document.body.classList.remove("target-settings-modal-open");
  targetElements.autoSettingsButton?.setAttribute("aria-expanded", "false");
  targetRecommendationDraft = null;
  targetRecommendationPredDifferencesVisibleDraft = null;
}

function targetSaveRecommendationSettings() {
  if (targetRecommendationSettingsSaveTimer !== null) {
    window.clearTimeout(targetRecommendationSettingsSaveTimer);
    targetRecommendationSettingsSaveTimer = null;
  }
  const draft = targetRecommendationDraft
    ? targetCloneRecommendationSettings(targetRecommendationDraft)
    : targetCloneRecommendationSettings(targetState.recommendationSettings);
  draft.count = targetNormalizeRecommendationCount(targetElements.recommendationCount.value);
  const showPredDifferences = targetRecommendationPredDifferencesVisibleDraft
    ?? targetState.recommendationPredDifferencesVisible;
  const targetGoalsChanged = JSON.stringify(draft.targetGoals) !== JSON.stringify(targetState.recommendationSettings.targetGoals);
  if (draft.targetGoals.length === 0 && targetGoalsChanged
    && !window.confirm("マイターゲットに曲が表示されなくなります。よろしいですか？")) {
    if (targetRecommendationDraft) {
      targetRecommendationDraft.targetGoals = [...targetState.recommendationSettings.targetGoals];
      targetRenderRecommendationSettings();
    }
    targetSetRecommendationSettingsMessage("目標ランプをすべて外す設定は保存されませんでした。", true);
    return;
  }
  try {
    const settingsChanged = JSON.stringify(draft) !== JSON.stringify(targetState.recommendationSettings);
    const predDifferencesChanged = showPredDifferences !== targetState.recommendationPredDifferencesVisible;
    if (!settingsChanged && !predDifferencesChanged) return;
    if (targetReportSettings && settingsChanged) {
      targetReportSettings = null;
      const url = new URL(location.href);
      for (const key of ["reportGoal","bands","levels","fresh","feature"]) url.searchParams.delete(key);
      history.replaceState(history.state, "", url);
    }
    if (settingsChanged) {
      window.localStorage?.setItem(targetEmptyTargetGoalsConfirmedKey, draft.targetGoals.length === 0 ? "1" : "0");
      window.localStorage?.setItem(targetRecommendationSettingsKey, JSON.stringify(draft));
    }
    window.localStorage?.setItem(targetRecommendationPredDifferencesVisibleKey, showPredDifferences ? "1" : "0");
    targetState.recommendationSettings = targetCloneRecommendationSettings(draft);
    targetState.recommendationPredDifferencesVisible = showPredDifferences;
    targetRecommendationDraft = targetCloneRecommendationSettings(draft);
    targetRecommendationPredDifferencesVisibleDraft = showPredDifferences;
    targetUpdateRecommendationInputs();
    if (settingsChanged) targetState.autoRecommendationsInitialized = false;
    targetRender();
    if (settingsChanged) {
      window.dispatchEvent(new Event("cpi:recommendation-settings-changed"));
    }
    targetSetRecommendationSettingsMessage("設定を自動保存しました。");
  } catch (error) {
    targetSetRecommendationSettingsMessage("自動リコメンド設定を保存できませんでした。", true);
  }
}

function targetResetRecommendationSettings() {
  targetRecommendationDraft = targetGetDefaultRecommendationSettings();
  targetRecommendationPredDifferencesVisibleDraft = false;
  targetRenderRecommendationSettings();
  targetSaveRecommendationSettings();
}

function targetShuffleRows(rows) {
  const shuffled = [...rows];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}














function targetGetFeatureVector(row, mode = "normal") {
  return window.cpiPrediction.featureVector(row, mode, targetFeatureNames);
}





function targetGetAdjustedPred(row, mode = "normal") {
  return window.cpiPrediction.adjustPred(targetGetPredValue(row, mode), targetGetFeatureVector(row, mode), targetState.deltas);
}


function targetGetRecommendationModel(mode = "normal") {
  return window.cpiPrediction.modelForMode(targetState.modelsByMode, targetState.model, mode);
}

function targetGetRecommendationAppropriatePred(mode = "normal") {
  const model = targetGetRecommendationModel(mode);
  if (!model
    || !Number.isFinite(model.center)
    || !Number.isFinite(model.scale)
    || !Number.isFinite(model.intercept)
    || !Number.isFinite(model.slope)
    || model.slope === 0) {
    return null;
  }
  return model.center + (-model.intercept / model.slope) * model.scale;
}

function targetGetExpectedClearProbability(row, mode = "normal", adjustedPredOverride = null) {
  const model = targetGetRecommendationModel(mode);
  const adjustedPred = adjustedPredOverride ?? targetGetAdjustedPred(row, mode);
  return window.cpiPrediction.probability(model, adjustedPred);
}
let targetAnalysisEngine = null;
let targetAnalysisRows = null;
function targetGetAnalysis(records) {
  if (!targetAnalysisEngine || targetAnalysisRows !== targetState.rows) {
    targetAnalysisRows = targetState.rows;
    targetAnalysisEngine = window.cpiCreateTargetAnalysis({
      rows: targetState.rows, predModes: targetPredModes,
      featureNames: targetFeatureNames, featureVector: targetGetFeatureVector,
      number: targetGetNumericValue,
    });
  }
  return targetAnalysisEngine(records);
}
function targetRecalculateModel() {
  Object.assign(targetState, targetGetAnalysis(targetState.records));
  targetState.expectedProbabilityById = new Map();
  targetState.rows.forEach((row) => {
    const adjustedPred = targetState.adjustedPredById.get(String(row.chart_id));
    targetState.adjustedPredById.set(String(row.chart_id), adjustedPred);
    const probability = window.cpiPrediction.probability(targetState.model, adjustedPred);
    if (probability !== null) targetState.expectedProbabilityById.set(String(row.chart_id), probability);
  });
  targetSetAdjustedPredBounds();
}
function targetGetAvailability() {
  // Unlocking is based on saved registrations, not only rows still present in
  // the current chart data. Missing chart data is reported separately.
  const registeredRecords = [...targetState.records.entries()]
    .map(([chartId, record]) => ({
      chartId: String(chartId ?? "").trim(),
      status: String(record?.status ?? "").trim().toLowerCase(),
    }))
    .filter(({ status }) => targetClearStatuses.has(status) || targetNotClearStatuses.has(status));
  const chartCount = registeredRecords.length;
  const clearCount = registeredRecords.filter(({ status }) => targetClearStatuses.has(status)).length;
  const notClearCount = registeredRecords.filter(({ status }) => targetNotClearStatuses.has(status)).length;
  return {
    available: chartCount >= 10 && clearCount >= 3 && notClearCount >= 3,
    observationCount: chartCount,
    clearCount,
    notClearCount,
    clearShortage: Math.max(0, 3 - clearCount),
    notClearShortage: Math.max(0, 3 - notClearCount),
    totalShortage: Math.max(0, 10 - chartCount),
  };
}
function targetGetMissingSavedIds() {
  const missingIds = new Set();
  [...targetState.records.keys(), ...targetState.manualMemoIds].forEach((chartId) => {
    const normalizedChartId = String(chartId ?? "").trim();
    if (normalizedChartId && !targetState.rowsByChartId.has(normalizedChartId)) {
      missingIds.add(normalizedChartId);
    }
  });
  return missingIds;
}

function targetUpdateMissingDataMessage() {
  const message = targetElements.missingDataMessage;
  if (!message) return;
  const count = targetGetMissingSavedIds().size;
  message.hidden = count === 0;
  message.textContent = count === 0
    ? ""
     : "未登録データ " + count.toLocaleString() + "件が見つかりません。保存されたクリアランプ・手動メモは保持されていますが、現在の譜面データがないため、表・Pred判定・リコメンドの対象外です。";
}

function targetCanShowContent() {
  return targetGetAvailability().available;
}

function targetTrackUnlockEvent(availability) {
  if (typeof window.cpiAnalytics?.track !== "function") {
    return;
  }
  try {
    if (window.localStorage.getItem(targetUnlockEventStorageKey) === "1") {
      return;
    }
    window.localStorage.setItem(targetUnlockEventStorageKey, "1");
  } catch (error) {
    return;
  }
  window.cpiAnalytics.track("target_unlocked", {
    observation_count: availability.observationCount,
    clear_count: availability.clearCount,
    not_clear_count: availability.notClearCount,
  });
}

function targetTrackStateEvent() {
  if (targetState.analyticsStateTracked || typeof window.cpiAnalytics?.track !== "function") {
    return;
  }
  const availability = targetGetAvailability();
  window.cpiAnalytics.track("target_state", {
    state: availability.available ? "ready" : "locked",
    registered_count: availability.observationCount,
    clear_count: availability.clearCount,
    not_clear_count: availability.notClearCount,
  });
  targetState.analyticsStateTracked = true;
}
function targetUpdateAvailability() {
  const availability = targetGetAvailability();
  targetUpdateMissingDataMessage();
  const available = availability.available;
  if (!available) {
    if (targetElements.autoSettingsOverlay && !targetElements.autoSettingsOverlay.hidden) targetCloseRecommendationSettings();
    targetElements.insufficientMessageText.textContent = "あとクリア" + availability.clearShortage.toLocaleString() + "件、未クリア" + availability.notClearShortage.toLocaleString() + "件、合計" + availability.totalShortage.toLocaleString() + "件登録で、自動リコメンドが利用可能になります。";
  }
  targetElements.content.hidden = false;
  targetElements.autoRecommendations.hidden = !available;
  targetElements.insufficientMessage.hidden = available;
  if (available && !targetState.targetWasAvailable) {
    targetTrackUnlockEvent(availability);
  }
  targetState.targetWasAvailable = available;
}





function targetOpenDatabase() {
  return window.cpiStorage.open(targetPlatform?.platform);
}
window.addEventListener(targetPlatform?.event("cpi:storage-versionchange") ?? "cpi:storage-versionchange", () => {
  if (targetState.db) {
    targetOpenDatabase().then(database => { targetState.db = database; }).catch(error => console.warn(error));
  }
});

function targetReadAllRecords() {
  return new Promise((resolve, reject) => {
    const transaction = targetState.db.transaction(targetStoreName, "readonly");
    const request = transaction.objectStore(targetStoreName).getAll();
    request.onsuccess = () => resolve(targetPlatform?.filterRecords(request.result ?? []) ?? request.result ?? []);
    request.onerror = () => reject(request.error ?? new Error("Unable to read records"));
  });
}

function targetApplyRecords(records) {
  targetState.records = new Map();
  records.forEach((record) => {
    const chartId = String(record?.chartId ?? record?.chart_id ?? "").trim();
    const status = String(record?.status ?? record?.clearType ?? "").trim().toLowerCase();
    if (/^\d+$/.test(chartId) && targetStatusValues.has(status)) {
      targetState.records.set(chartId, { ...(record ?? {}), chartId, status });
    }
  });
}

function targetReadAllManualMemos() {
  return new Promise((resolve, reject) => {
    const transaction = targetState.db.transaction(targetManualMemoStoreName, "readonly");
    const request = transaction.objectStore(targetManualMemoStoreName).getAll();
    request.onsuccess = () => resolve(targetPlatform?.filterRecords(request.result ?? []) ?? request.result ?? []);
    request.onerror = () => reject(request.error ?? new Error("Unable to read manual memos"));
  });
}

function targetApplyManualMemos(memos) {
  targetState.manualMemoIds = new Set(
    memos
      .map((memo) => String(memo?.chartId ?? "").trim())
      .filter((chartId) => /^\d+$/.test(chartId)),
  );
}

async function targetLoadOptionMemos() {
  const previousError = targetState.optionMemosError;
  try {
    if (!window.cpiChartOptions) throw new Error("オプションメモを読み込めませんでした。再読み込みしてください。");
    const database = await window.cpiStorage.open("ac");
    const memos = await window.cpiChartOptions.readAll(database);
    const changed = memos.length !== targetState.optionMemos.size || memos.some(memo =>
      JSON.stringify(memo.options) !== JSON.stringify(targetState.optionMemos.get(memo.chartId)));
    targetState.optionMemos = new Map(memos.map(memo => [memo.chartId, memo.options]));
    targetState.optionMemosError = "";
    return changed || Boolean(previousError);
  } catch (error) {
    targetState.optionMemosError = error.message || "オプションメモを読み込めませんでした。";
    return previousError !== targetState.optionMemosError;
  }
}

function targetSyncRecommendationSettings() {
  if (targetReportSettings) return false;
  const next = targetReadRecommendationSettings();
  if (JSON.stringify(next) === JSON.stringify(targetState.recommendationSettings)) return false;
  targetState.recommendationSettings = next;
  targetState.autoRecommendationsInitialized = false;
  // A settings change in another tab must not discard an open, unsaved draft.
  if (targetElements.autoSettingsOverlay?.hidden !== false) {
    targetRecommendationDraft = targetCloneRecommendationSettings(next);
    targetRenderRecommendationSettings();
  }
  window.dispatchEvent(new Event("cpi:recommendation-settings-changed"));
  return true;
}

let targetRefreshPromise = null;
let targetRefreshAgain = false;
let targetStorageReady = false;
async function targetRefreshFromExternalDataChange() {
  if (!targetStorageReady) return;
  if (targetRefreshPromise) { targetRefreshAgain = true; return targetRefreshPromise; }
  targetRefreshPromise = (async () => {
    let optionsChanged = false;
    do {
      targetRefreshAgain = false;
      targetState.db = await targetOpenDatabase();
      const [records, memos, optionMemosChanged] = await Promise.all([
        targetReadAllRecords(), targetReadAllManualMemos(), targetLoadOptionMemos(),
      ]);
      optionsChanged ||= optionMemosChanged;
      if (targetRefreshAgain) continue;
      const settingsChanged = targetSyncRecommendationSettings();
      const changed = records.length !== targetState.records.size || records.some(record => targetState.records.get(String(record.chartId))?.status !== record.status);
      const memoIds = new Set(memos.map(memo => String(memo.chartId)));
      const memosChanged = memoIds.size !== targetState.manualMemoIds.size || [...memoIds].some(id => !targetState.manualMemoIds.has(id));
      targetApplyRecords(records);
      targetApplyManualMemos(memos);
      if (changed || memosChanged || optionsChanged || settingsChanged || !targetState.autoRecommendationsInitialized) {
        if (changed) targetRecalculateModel();
        targetUpdateAvailability();
        targetRender();
        optionsChanged = false;
      }
    } while (targetRefreshAgain);
  })().catch(error => targetShowError(error.message || "記録を読み込めませんでした。"))
    .finally(() => { targetRefreshPromise = null; });
  return targetRefreshPromise;
}
window.addEventListener("cpi:status-changed", targetRefreshFromExternalDataChange);
window.addEventListener("cpi:manual-memo-changed", targetRefreshFromExternalDataChange);
window.addEventListener(targetPlatform?.event("cpi:storage-changed") ?? "cpi:storage-changed", targetRefreshFromExternalDataChange);
if (targetPlatform?.platform === "inf") {
  window.addEventListener("cpi:storage-changed", targetRefreshFromExternalDataChange);
}
window.addEventListener("pageshow", targetRefreshFromExternalDataChange);
window.addEventListener("focus", targetRefreshFromExternalDataChange);
window.addEventListener("storage", event => {
  if (event.key === targetPlatformKey(window.cpiRecommendationCache?.key) || event.key === null) {
    targetState.autoRecommendationsInitialized = false;
    void targetRefreshFromExternalDataChange();
    return;
  }
  if (event.key === null || [targetRecommendationSettingsKey, targetEmptyTargetGoalsConfirmedKey].includes(event.key)) {
    void targetRefreshFromExternalDataChange();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") targetRefreshFromExternalDataChange();
});
function targetWriteManualMemo(chartId, registered) {
  return new Promise((resolve, reject) => {
    if (!targetState.db) {
       reject(new Error("ローカル保存を開けませんでした。"));
      return;
    }
    const transaction = targetState.db.transaction(targetManualMemoStoreName, "readwrite");
    const store = transaction.objectStore(targetManualMemoStoreName);
    if (registered) {
      store.put({ chartId, updatedAt: new Date().toISOString() });
    } else {
      store.delete(chartId);
    }
    transaction.oncomplete = () => {
      resolve();
      window.dispatchEvent(new CustomEvent("cpi:manual-memo-changed", {
        detail: { source: "target", chartId, registered },
      }));
    };
    transaction.onerror = () => reject(
       transaction.error ?? new Error("手動メモを保存できませんでした。"),
    );
  });
}

function targetWriteStatus(chartId, status, beforeStatus = null) {
  return new Promise((resolve, reject) => {
    if (!targetState.db) {
      reject(new Error("ローカル保存を開けませんでした。"));
      return;
    }
    const normalizedChartId = String(chartId ?? "").trim();
    const previousStatus = beforeStatus
      ?? targetState.records.get(normalizedChartId)?.status
      ?? "unregistered";
    const now = new Date();
    const hasHistory = Boolean(
      window.cpiUpdateHistory
      && targetState.db.objectStoreNames.contains(targetUpdateHistoryStoreName),
    );
    const stores = hasHistory
      ? [targetStoreName, targetUpdateHistoryStoreName]
      : [targetStoreName];
    const transaction = targetState.db.transaction(stores, "readwrite");
    const store = transaction.objectStore(targetStoreName);
    window.cpiStorage.guardStatus(transaction, store, normalizedChartId, previousStatus, reject);
    if (status === "unregistered") {
      store.delete(normalizedChartId);
    } else {
      store.put({ chartId: normalizedChartId, status, updatedAt: now.toISOString() });
    }
    if (hasHistory) {
      window.cpiUpdateHistory.appendToTransaction(transaction, [{
        chartId: normalizedChartId,
        beforeStatus: previousStatus,
        afterStatus: status,
        snapshot: targetState.rowsByChartId.get(normalizedChartId),
      }], { source: "target", changedAt: now, reconcileReverts: true });
    }
    transaction.oncomplete = () => {
      resolve();
      window.dispatchEvent(new CustomEvent("cpi:status-changed", {
        detail: { source: "target", chartId: normalizedChartId, status },
      }));
    };
    transaction.onerror = () => reject(
      transaction.error ?? new Error("記録を保存できませんでした。"),
    );
    transaction.onabort = () => reject(
      transaction.error ?? new Error("記録を保存できませんでした。"),
    );
  });
}

async function targetHandleStatusChange(event) {
  const select = event.target.closest?.(".target-status-select");
  if (!select || select.classList.contains("target-goal-select") || !targetStatusValues.has(select.value)) {
    return;
  }

  const chartId = String(select.dataset.chartId ?? "").trim();
  const row = targetState.rowsByChartId.get(chartId);
  if (!row) {
    return;
  }
  const previousStatus = targetGetStatus(row);
  const previousGoal = targetState.goalById.get(chartId);
  const status = select.value;
  select.disabled = true;
  try {
    await targetWriteStatus(chartId, status);
    if (status === "unregistered") {
      targetState.records.delete(chartId);
      targetState.goalById.delete(chartId);
    } else {
      targetState.records.set(chartId, {
        chartId,
        status,
        updatedAt: new Date().toISOString(),
      });
    }
    targetRecalculateModel();
    targetUpdateAvailability();
    targetState.visibleLimit = targetPageSize;
    const recommendationScrollAnchor = targetCaptureRecommendationCardScrollAnchor(select);
    targetRender();
    targetRestoreRecommendationCardScrollAnchor(recommendationScrollAnchor);
    targetShowError("");
    window.cpiStatusToast?.show({
      onUndo: async () => {
        await targetWriteStatus(chartId, previousStatus, status);
        if (previousStatus === "unregistered") {
          targetState.records.delete(chartId);
        } else {
          targetState.records.set(chartId, {
            chartId,
            status: previousStatus,
            updatedAt: new Date().toISOString(),
          });
        }
        if (previousGoal === undefined) {
          targetState.goalById.delete(chartId);
        } else {
          targetState.goalById.set(chartId, previousGoal);
        }
        targetRecalculateModel();
        targetUpdateAvailability();
        targetState.visibleLimit = targetPageSize;
        targetRender();
        targetShowError("");
      },
    });
  } catch (error) {
    select.value = previousStatus;
    targetUpdateStatusSelect(select);
     targetShowError(error.message || "データを保存できませんでした。");
  } finally {
    select.disabled = false;
  }
}


function targetHandleGoalChange(event) {
  const select = event.target.closest?.(".target-goal-select");
  if (!select) {
    return;
  }
  const chartId = String(select.dataset.targetGoalChartId ?? "").trim();
  const row = targetState.rowsByChartId.get(chartId);
  if (!row) {
    return;
  }
  const allowed = targetGetGoalOptions(targetGetStatus(row)).some(({ value }) => value === select.value);
  if (!allowed) {
    targetRender();
    return;
  }
  targetState.goalById.set(chartId, select.value);
  targetRender();
}

async function targetHandleManualMemoChange(event) {
  const checkbox = event.target.closest?.(".target-memo-checkbox");
  if (!checkbox) {
    return;
  }

  const chartId = String(checkbox.dataset.chartId ?? "").trim();
  const row = targetState.rowsByChartId.get(chartId);
  if (!row || !targetState.db) {
    checkbox.checked = false;
    return;
  }

  const previousValue = targetState.manualMemoIds.has(chartId);
  const nextValue = checkbox.checked;
  checkbox.disabled = true;
  try {
    await targetWriteManualMemo(chartId, nextValue);
    if (nextValue) {
      targetState.manualMemoIds.add(chartId);
    } else {
      targetState.manualMemoIds.delete(chartId);
    }
    targetRender();
    targetShowError("");
  } catch (error) {
    checkbox.checked = previousValue;
     targetShowError(error.message || "データを保存できませんでした。");
  } finally {
    checkbox.disabled = false;
  }
}

function targetInitializeElements() {
  targetElements.autoNotice = document.getElementById("targetAutoNotice");
  targetElements.autoNoticeClose = document.getElementById("targetAutoNoticeClose");
  targetElements.autoNoticeSettings = document.getElementById("targetAutoNoticeSettings");
  targetElements.autoSettingsButton = document.getElementById("targetAutoSettingsButton");
  targetElements.autoSettingsOverlay = document.getElementById("targetAutoSettingsOverlay");
  targetElements.autoSettingsPanel = document.getElementById("targetAutoSettingsPanel");
  targetElements.autoSettingsClose = document.getElementById("targetAutoSettingsCloseButton");
  targetElements.autoSettingsMessage = document.getElementById("targetAutoSettingsMessage");
  targetElements.presetInfoButton = document.getElementById("targetRecommendationPresetInfoButton");
  targetElements.presetInfoOverlay = document.getElementById("targetPresetInfoOverlay");
  targetElements.presetInfoCloseButton = document.getElementById("targetPresetInfoCloseButton");
  // Keep the fixed modal outside the filtered page panel so it is positioned against the viewport.
  if (targetElements.autoSettingsOverlay && targetElements.autoSettingsOverlay.parentElement !== document.body) {
    document.body.appendChild(targetElements.autoSettingsOverlay);
  }
  if (targetElements.presetInfoOverlay && targetElements.presetInfoOverlay.parentElement !== document.body) {
    document.body.appendChild(targetElements.presetInfoOverlay);
  }
  targetElements.recommendationDifficultyOptions = document.getElementById("targetRecommendationDifficultyOptions");
  targetElements.recommendationDifficultySummary = document.getElementById("targetRecommendationDifficultySummary");
  targetElements.recommendationFeatureReasonOptions = document.getElementById("targetRecommendationFeatureReasonOptions");
  targetElements.recommendationFeatureReasonSummary = document.getElementById("targetRecommendationFeatureReasonSummary");
  targetElements.recommendationLevelOptions = document.getElementById("targetRecommendationLevelOptions");
  targetElements.recommendationStatusOptions = document.getElementById("targetRecommendationStatusOptions");
  targetElements.recommendationFeatureOptions = document.getElementById("targetRecommendationFeatureOptions");
  targetElements.recommendationGoalOptions = document.getElementById("targetRecommendationGoalOptions");
  targetElements.recommendationFeatureSummary = document.getElementById("targetRecommendationFeatureSummary");
  targetElements.recommendationCount = document.getElementById("targetRecommendationCount");
  targetElements.recommendationPredDifferenceToggle = document.getElementById("targetRecommendationPredDifferenceToggle");
  targetElements.recommendationReset = document.getElementById("targetRecommendationResetButton");
  targetElements.recommendationPresets = document.getElementById("targetRecommendationPresets");
  targetElements.autoEmpty = document.getElementById("targetAutoEmpty");
  targetElements.autoRowCount = document.getElementById("targetAutoRowCount");
  targetElements.autoRegenerate = document.getElementById("targetAutoRegenerateButton");
  targetElements.autoCards = document.getElementById("targetAutoCards");




  targetElements.searchInput = document.getElementById("targetSearchInput");
  targetElements.statusMenu = document.getElementById("targetStatusFilterMenu");
  targetElements.statusSummary = document.getElementById("targetStatusFilterSummary");
  targetElements.levelMenu = document.getElementById("targetLevelFilterMenu");
  targetElements.levelSummary = document.getElementById("targetLevelFilterSummary");
  targetElements.difficultyMenu = document.getElementById("targetDifficultyFilterMenu");
  targetElements.difficultySummary = document.getElementById("targetDifficultyFilterSummary");
  targetElements.featureMenu = document.getElementById("targetFeatureFilterMenu");
  targetElements.featureSummary = document.getElementById("targetFeatureFilterSummary");
  targetElements.content = document.getElementById("targetContent");
  targetElements.autoRecommendations = document.getElementById("targetAutoRecommendations");
  targetElements.insufficientMessage = document.getElementById("targetInsufficientMessage");
  targetElements.insufficientMessageText = document.getElementById("targetInsufficientMessageText");
  targetElements.missingDataMessage = document.getElementById("targetMissingDataMessage");
  targetElements.advancedSummary = document.getElementById("targetAdvancedFilterSummary");
  targetElements.bpmMinInput = document.getElementById("targetBpmMinInput");
  targetElements.bpmMaxInput = document.getElementById("targetBpmMaxInput");
  targetElements.predMinInput = document.getElementById("targetPredMinInput");
  targetElements.predMaxInput = document.getElementById("targetPredMaxInput");
  targetElements.adjustedPredMinInput = document.getElementById("targetAdjustedPredMinInput");
  targetElements.adjustedPredMaxInput = document.getElementById("targetAdjustedPredMaxInput");
  targetElements.error = document.getElementById("targetError");
  targetElements.rowCount = document.getElementById("targetRowCount");
  targetElements.tableShell = document.getElementById("targetTableShell");
  targetElements.table = targetElements.tableShell.querySelector("table");
  targetElements.tableBody = document.getElementById("targetTableBody");
  targetElements.loadMore = document.getElementById("targetLoadMoreButton");
  targetElements.manualEmpty = document.getElementById("targetManualEmpty");
  targetElements.manualRowCount = document.getElementById("targetManualRowCount");
  targetElements.manualTableShell = document.getElementById("targetManualTableShell");
  targetElements.manualTableBody = document.getElementById("targetManualTableBody");
  targetElements.optionMemoCount = document.getElementById("targetOptionMemoCount");
  targetElements.optionMemoMessage = document.getElementById("targetOptionMemoMessage");
  targetElements.optionMemoTableShell = document.getElementById("targetOptionMemoTableShell");
  targetElements.optionMemoTableBody = document.getElementById("targetOptionMemoTableBody");
  targetElements.scrollTop = document.getElementById("targetScrollTopButton");
}
function targetPopulateFilters() {
  const levels = targetGetLevelOptions();
  const difficulties = targetGetDifficultyOptions();
  targetState.levelFilter = new Set(levels);
  targetState.difficultyFilter = new Set(difficulties);
   targetFillMultiFilterOptions(targetElements.levelMenu, levels, "levelFilter", (value) => "☆" + value, targetElements.levelSummary);
  targetFillMultiFilterOptions(targetElements.difficultyMenu, difficulties, "difficultyFilter", (value) => targetDifficultyLabels[value] ?? value, targetElements.difficultySummary);
  targetFillMultiFilterOptions(
    targetElements.statusMenu,
    targetStatuses.map(({ value }) => value),
    "statusFilter",
    (value) => targetStatuses.find((status) => status.value === value)?.label ?? value,
    targetElements.statusSummary,
  );
  targetFillFeatureFilterOptions(targetElements.featureMenu);
}

function targetSetupFilterDetails() {
  document.querySelectorAll(".target-filter-details").forEach((detail) => {
    detail.addEventListener("toggle", () => {
      if (!detail.open) {
        return;
      }
      document.querySelectorAll(".target-filter-details").forEach((otherDetail) => {
        if (otherDetail !== detail) {
          otherDetail.open = false;
        }
      });
    });
  });
}

function targetBindEvents() {
  if (targetElements.autoNoticeClose) {
    targetElements.autoNoticeClose.addEventListener("click", targetDismissAutoRecommendationNotice);
  }
  if (targetElements.autoNoticeSettings) {
    targetElements.autoNoticeSettings.addEventListener("click", (event) => {
      event.preventDefault();
      targetOpenRecommendationSettings();
    });
  }
  if (targetElements.autoSettingsOverlay) {
    document.addEventListener("click", (event) => {
      const settingsButton = event.target.closest?.("#targetAutoSettingsButton");
      if (!settingsButton) {
        return;
      }
      targetElements.autoSettingsButton = settingsButton;
      if (targetElements.autoSettingsOverlay.hidden) {
        targetOpenRecommendationSettings();
      } else {
        targetCloseRecommendationSettings();
      }
    });
  }
  if (targetElements.autoSettingsClose) {
    targetElements.autoSettingsClose.addEventListener("click", targetCloseRecommendationSettings);
  }
  targetElements.presetInfoButton?.addEventListener("click", targetOpenRecommendationPresetInfo);
  targetElements.presetInfoCloseButton?.addEventListener("click", targetCloseRecommendationPresetInfo);
  targetElements.presetInfoOverlay?.addEventListener("click", (event) => {
    if (event.target === targetElements.presetInfoOverlay) targetCloseRecommendationPresetInfo();
  });
  if (targetElements.autoNoticeSettings) {
    targetElements.autoNoticeSettings.addEventListener("click", (event) => {
      event.preventDefault();
      targetOpenRecommendationSettings();
    });
  }
  if (targetElements.autoSettingsOverlay) {
    targetElements.autoSettingsOverlay.addEventListener("click", (event) => {
      if (event.target === targetElements.autoSettingsOverlay) {
        targetCloseRecommendationSettings();
      }
    });
  }
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (targetElements.presetInfoOverlay && !targetElements.presetInfoOverlay.hidden) {
      targetCloseRecommendationPresetInfo();
    } else if (targetElements.autoSettingsOverlay && !targetElements.autoSettingsOverlay.hidden) {
      targetCloseRecommendationSettings();
    }
  });
  if (targetElements.recommendationReset) {
    targetElements.recommendationReset.addEventListener("click", targetResetRecommendationSettings);
  }
  targetElements.recommendationPresets?.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-recommendation-preset]");
    if (!button || !targetElements.recommendationPresets.contains(button)) return;
    targetApplyRecommendationPreset(button.dataset.recommendationPreset);
  });


  if (targetElements.recommendationCount) {
    targetElements.recommendationCount.addEventListener("change", targetCommitRecommendationCount);
  }
  targetElements.recommendationPredDifferenceToggle?.addEventListener("click", targetToggleRecommendationPredDifferences);
  targetElements.autoRegenerate.addEventListener("click", () => {
    targetGenerateAutoRecommendations();
    targetRender();
    targetElements.autoCards?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  targetElements.searchInput.addEventListener("input", () => {
    targetState.searchQuery = targetElements.searchInput.value.trim().toLocaleLowerCase("ja");
    targetState.visibleLimit = targetPageSize;
    targetScheduleRender();
  });
  targetElements.bpmMinInput.addEventListener("input", targetUpdateBpmFilters);
  targetElements.bpmMaxInput.addEventListener("input", targetUpdateBpmFilters);
  targetElements.bpmMinInput.addEventListener("blur", targetCommitBpmFilters);
  targetElements.bpmMaxInput.addEventListener("blur", targetCommitBpmFilters);
  targetElements.predMinInput.addEventListener("input", targetUpdatePredFilters);
  targetElements.predMaxInput.addEventListener("input", targetUpdatePredFilters);
  targetElements.predMinInput.addEventListener("blur", targetCommitPredFilters);
  targetElements.predMaxInput.addEventListener("blur", targetCommitPredFilters);
  targetElements.adjustedPredMinInput.addEventListener("input", targetUpdateAdjustedPredFilters);
  targetElements.adjustedPredMaxInput.addEventListener("input", targetUpdateAdjustedPredFilters);
  targetElements.adjustedPredMinInput.addEventListener("blur", targetCommitAdjustedPredFilters);
  targetElements.adjustedPredMaxInput.addEventListener("blur", targetCommitAdjustedPredFilters);
  document.querySelectorAll(".target-table thead button[data-sort-key]").forEach((button) => {
    button.addEventListener("click", () => targetSetSort(button.dataset.sortKey));
  });
  if (targetElements.autoCards) {

    targetElements.autoCards.addEventListener("change", targetHandleStatusChange);
  }
  targetElements.tableBody.addEventListener("change", targetHandleGoalChange);
  targetElements.manualTableBody.addEventListener("change", targetHandleGoalChange);
  targetElements.tableBody.addEventListener("change", targetHandleStatusChange);
  targetElements.tableBody.addEventListener("change", targetHandleManualMemoChange);
  targetElements.manualTableBody.addEventListener("change", targetHandleStatusChange);
  targetElements.manualTableBody.addEventListener("change", targetHandleManualMemoChange);
  targetElements.loadMore.addEventListener("click", () => {
    targetState.visibleLimit += targetPageSize;
    targetRender();
  });
  if (targetElements.scrollTop) {
    targetElements.scrollTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => {
      targetElements.scrollTop.hidden = window.scrollY < 360;
    }, { passive: true });
  }
  window.addEventListener("resize", targetUpdateTableOverflow);
}
function targetSetPredBounds() {
  const values = targetState.rows.flatMap(row => Object.keys(targetPredModes).map(mode => targetGetPredValue(row, mode))).filter(Number.isFinite);
  targetState.predDataMin = values.length > 0 ? Math.min(...values) : 0;
  targetState.predDataMax = values.length > 0 ? Math.max(...values) : 999;
  targetState.predMinFilter = targetState.predDataMin;
  targetState.predMaxFilter = targetState.predDataMax;
  targetElements.predMinInput.min = String(targetState.predDataMin);
  targetElements.predMinInput.max = String(targetState.predDataMax);
  targetElements.predMaxInput.min = String(targetState.predDataMin);
  targetElements.predMaxInput.max = String(targetState.predDataMax);
  targetElements.predMinInput.value = targetFormatPredValue(targetState.predMinFilter);
  targetElements.predMaxInput.value = targetFormatPredValue(targetState.predMaxFilter);
  targetUpdateAdvancedSummary();
}

function targetSetAdjustedPredBounds() {
  const values = targetState.rows.flatMap(row => Object.keys(targetPredModes).map(mode => targetGetAdjustedPred(row, mode))).filter(Number.isFinite);
  const nextMin = values.length > 0 ? Math.min(...values) : 0;
  const nextMax = values.length > 0 ? Math.max(...values) : 999;
  const isDefault = targetState.adjustedPredMinFilter === targetState.adjustedPredDataMin
    && targetState.adjustedPredMaxFilter === targetState.adjustedPredDataMax;
  targetState.adjustedPredDataMin = nextMin;
  targetState.adjustedPredDataMax = nextMax;
  if (isDefault) {
    targetState.adjustedPredMinFilter = nextMin;
    targetState.adjustedPredMaxFilter = nextMax;
  }
  targetElements.adjustedPredMinInput.min = String(nextMin);
  targetElements.adjustedPredMinInput.max = String(nextMax);
  targetElements.adjustedPredMaxInput.min = String(nextMin);
  targetElements.adjustedPredMaxInput.max = String(nextMax);
  targetElements.adjustedPredMinInput.value = targetFormatPredValue(targetState.adjustedPredMinFilter);
  targetElements.adjustedPredMaxInput.value = targetFormatPredValue(targetState.adjustedPredMaxFilter);
  targetUpdateAdvancedSummary();
}

function targetShowError(message) {
  targetElements.error.textContent = message;
  targetElements.error.hidden = !message;
}

async function targetInitialize() {
  targetInitializeElements();
  if (targetElements.autoNotice) {
    targetElements.autoNotice.hidden = targetReadAutoRecommendationNoticeDismissed();
  }
  targetState.recommendationSettings = targetReadRecommendationSettings();
  targetReportSettings = targetSettingsFromReport(targetState.recommendationSettings);
  if (targetReportSettings) targetState.recommendationSettings = targetReportSettings;
  targetState.recommendationPredDifferencesVisible = targetReadRecommendationPredDifferencesVisible();
  targetRecommendationDraft = targetCloneRecommendationSettings(targetState.recommendationSettings);
  targetRecommendationPredDifferencesVisibleDraft = targetState.recommendationPredDifferencesVisible;
  targetRenderRecommendationSettings();
  targetState.statusFilter = new Set(targetDefaultStatusFilter);
  targetSetupFilterDetails();
  try {
    if (typeof window.__CSV_BUNDLE__ !== "string") {
       throw new Error("データを読み込めませんでした。");
    }
    targetState.rows = targetNormalizeRows(targetParseCsv(window.__CSV_BUNDLE__));
    targetState.rowsByChartId = new Map(targetState.rows.map((row) => [String(row.chart_id), row]));
    targetSetPredBounds();
    targetPopulateFilters();
    targetRenderRecommendationSettings();
    targetBindEvents();
  } catch (error) {
    window.cpiPageLoading?.fail(error instanceof Error ? error.message : "データを読み込めませんでした。");
    return;
  }

  try {
    targetState.db = await targetOpenDatabase();
    window.dispatchEvent(new Event("cpi:target-storage-ready"));
    const [records, memos] = await Promise.all([targetReadAllRecords(), targetReadAllManualMemos(), targetLoadOptionMemos()]);
    targetApplyRecords(records);
    targetApplyManualMemos(memos);
  } catch (error) {
    window.cpiPageLoading?.fail(error instanceof Error ? error.message : "記録を読み込めませんでした。");
    return;
  }

  try {
    targetRecalculateModel();
    targetUpdateAvailability();
    targetRender();
    targetStorageReady = true;
    window.cpiPageLoading?.ready();
    targetTrackStateEvent();
  } catch (error) {
    console.error("マイターゲットの表示更新に失敗しました。", error);
    window.cpiPageLoading?.fail(error instanceof Error ? error.message : "マイターゲットを表示できませんでした。");
  }
}

document.addEventListener("DOMContentLoaded", targetInitialize);
