"use strict";

const mypageDatabaseName = "cpi-next-clear-status";
const mypagePlatform = window.cpiPersonalPlatform;

const mypageStoreName = "chart-statuses";
const mypageManualMemoStoreName = "manual-targets";
const mypageDailyTargetsStoreName = "daily-targets";
const mypageUpdateHistoryStoreName = "status-update-events";
const mypagePageSize = 100;
const mypageFeatureNone = "特徴なし";
const mypageFeatureNames = [
  "BPM変化",
  "チャージノート",
  "ラスト難",
  "皿複合",
  "単鍵ラッシュ",
  "同時押し",
  "物量",
  "連皿",
  "連打",
];
const mypageFeatureDescriptions = {
  "BPM変化": "激しいBPM変化と、変化周辺の難しい配置が特徴です。",
  "チャージノート": "CN/HCN/BSS/HBSS/MSSと、同時に来る難しい配置が特徴です。",
  "ラスト難": "ラスト数十秒の難易度がそれ以前の平均と比べて高いことが特徴です。",
  "皿複合": "スクラッチと同時に来る鍵盤の難しい配置が特徴です。",
  "単鍵ラッシュ": "1個～2個押し主体の細かい配置が特徴です。",
  "同時押し": "3個以上の横に広い同時押し主体の配置が特徴です。",
  "物量": "曲全体を平均した1秒あたりのノーツ数の多さが特徴です。",
  "連皿": "短い時間に連続するスクラッチの難しさが特徴です。",
  "連打": "同じ鍵盤に連続して降ってくるノーツの難しさが特徴です。",
};
const mypageFeatureNoneDescription = "既定の譜面特徴に強く当てはまらない譜面です。";
const mypagePredNotClearStatuses = new Set(["failed", "assisted", "easy"]);
const mypagePredClearStatuses = new Set(["clear", "hard"]);
const mypagePredModes = {
  easy: { key: "easy_pred_skill", label: "イージーPred", clear: new Set(["easy", "clear", "hard"]), notClear: new Set(["failed", "assisted"]) },
  normal: { key: "calibrated_pred_skill", label: "ノマゲPred", clear: new Set(["clear", "hard"]), notClear: new Set(["failed", "assisted", "easy"]) },
  hard: { key: "hard_pred_skill", label: "ハードPred", clear: new Set(["hard"]), notClear: new Set(["failed", "assisted", "easy", "clear"]) },
};
const mypageDifficultyValues = {
  N: "NORMAL",
  H: "HYPER",
  A: "ANOTHER",
  L: "LEGGENDARIA",
};
const mypageDifficultyLabels = {
  NORMAL: "N",
  HYPER: "H",
  ANOTHER: "A",
  LEGGENDARIA: "L",
};
const mypageDifficultyClasses = {
  NORMAL: "difficulty--normal",
  HYPER: "difficulty--hyper",
  ANOTHER: "difficulty--another",
  LEGGENDARIA: "difficulty--leggendaria",
};
const mypageDifficultyFilterValues = ["N", "H", "A", "L"];
const mypageStatuses = [
  { value: "unregistered", label: "未登録" },
  { value: "unowned", label: "未所持・未解禁" },
  { value: "no-play", label: "NO PLAY" },
  { value: "failed", label: "FAILED" },
  { value: "assisted", label: "ASSISTED" },
  { value: "easy", label: "EASY" },
  { value: "clear", label: "CLEAR" },
  { value: "hard", label: "HARD以上" },
];
const mypageStatusValues = new Set(mypageStatuses.map(({ value }) => value));
const mypageStoredStatusValues = new Set([...mypageStatusValues, "failed"]);
const mypageRecommendationPageSize = 3;
const mypageUpdateTargetPreviewCount = 5;
const mypageHistoryPageSize = 10;
const mypageHistoryImageOutputWidth = 720;
const mypageHistoryImageRenderScale = 2;
const mypageHistoryImageWidth = mypageHistoryImageOutputWidth / mypageHistoryImageRenderScale;
const mypageHistoryImagePageSize = 10;
const mypageHistoryImageRendererUrls = Object.freeze([
  Object.freeze({
    url: "https://cdnjs.cloudflare.com/ajax/libs/html2canvas-next/1.8.0/html2canvas.min.js",
    integrity: "sha384-T/R/lZsOoaNaJJS8KIwNe8pa9zv1S1p/aw2xMRp38xgDqPWxECCj4F3PHw1xVosb",
  }),
  Object.freeze({
    url: "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js",
    integrity: "sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H",
  }),
]);
let mypageHistoryImageRendererPromise = null;
const mypageHistoryImageShareState = {
  blob: null,
  file: null,
  objectUrl: "",
  fileName: "",
  shareText: "",
  details: null,
  dateKey: "",
  dateLabel: "",
  events: [],
  bestClearUpdateEvent: null,
  xShareHref: "",
  pageIndex: 0,
  pageCount: 0,
  isRendering: false,
};
const mypageUpdateTargetByStatus = Object.freeze({
  failed: { mode: "easy", label: "EASY" },
  assisted: { mode: "easy", label: "EASY" },
  easy: { mode: "normal", label: "CLEAR" },
  clear: { mode: "hard", label: "HARD以上" },
});

const mypageState = {
  rows: [],
  records: new Map(),
  manualMemoIds: new Set(),
  query: "",
  statusFilter: mypageStatuses
    .filter(({ value }) => value !== "unregistered" && value !== "unowned")
    .map(({ value }) => value),
  levelFilter: null,
  difficultyFilter: null,
  featureFilter: null,
  bpmMinFilter: 0,
  bpmMaxFilter: 999,
  predDataMin: 0,
  predDataMax: 999,
  includeUnregistered: false,
  includeUnowned: false,
  rowsByChartId: new Map(),
  sortKey: "original_level",
  sortDir: "asc",
  visibleLimit: mypagePageSize,
  renderTimer: null,
  db: null,
  activeTab: "summary",
  highPredVisibleLimit: 3,
  analysis: null,
  analysisDirty: true,
  storageRefreshPromise: null,
  analyticsStateTracked: false,
  updateHistoryEvents: [],
  updateHistoryRawEvents: [],
  historyVisibleLimits: new Map(),
  historyGrowthTieSeeds: new Map(),
};

const mypageElements = {};

function mypageEscapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[character]));
}

function mypageGetNumericValue(value) {
  const text = String(value ?? "").trim();
  if (!text) {
    return null;
  }
  const numeric = Number(text);
  return Number.isFinite(numeric) ? numeric : null;
}

function mypageFormatPredValue(value) {
  const numeric = mypageGetNumericValue(value);
  return numeric === null ? null : (Math.round(numeric * 10) / 10).toFixed(1);
}

function mypageNormalizeFeature(value) {
  return String(value ?? "").trim().replace(/\++$/, "");
}

function mypageGetRowFeatures(row) {
  const features = String(row.features ?? "")
    .split("、")
    .map(mypageNormalizeFeature)
    .filter(Boolean);
  return features.length > 0 ? features : [mypageFeatureNone];
}

function mypageGetRawRowFeatures(row) {
  return String(row.features ?? "")
    .split("、")
    .map((feature) => feature.trim())
    .filter(Boolean);
}

function mypageGetFeatureDetails(row) {
  const raw = String(row.features ?? "").trim();
  if (!raw || raw === mypageFeatureNone) {
    return [];
  }

  return raw
    .split("、")
    .map((feature) => {
      const trimmed = feature.trim();
      const plusMatch = trimmed.match(/\++$/);
      const plusCount = plusMatch ? plusMatch[0].length : 0;
      const name = trimmed.replace(/\++$/, "").trim();
      return name ? { name, plusCount } : null;
    })
    .filter(Boolean);
}
function mypageGetFeatureOptions() {
  const values = new Set([mypageFeatureNone]);
  for (const row of mypageState.rows) {
    for (const feature of mypageGetRowFeatures(row)) {
      values.add(feature);
    }
  }
  return [
    mypageFeatureNone,
    ...[...values]
      .filter((feature) => feature !== mypageFeatureNone)
      .sort((left, right) => left.localeCompare(right, "ja")),
  ];
}

function mypageGetLevelOptions() {
  const levels = new Set();
  for (const row of mypageState.rows) {
    const level = mypageGetNumericValue(row.original_level);
    if (level !== null) {
      levels.add(level);
    }
  }
  return [...levels]
    .sort((left, right) => left - right)
    .map((level) => ({ value: String(level), label: "☆" + level }));
}

function mypageGetDifficultyOptions() {
  return mypageDifficultyFilterValues.map((value) => ({
    value,
    label: "[" + value + "] " + mypageDifficultyValues[value],
  }));
}

function mypageAreAllValuesSelected(selected, options) {
  const values = options.map((option) => option.value);
  return selected.length === values.length
    && values.every((value) => selected.includes(value));
}

function mypageUpdateValueFilterSummary(summary, selected, options) {
  if (mypageAreAllValuesSelected(selected, options)) {
    summary.textContent = "all";
    summary.title = "";
    return;
  }
  if (selected.length === 0) {
    summary.textContent = "none";
    summary.title = "";
    return;
  }

  const labels = selected.map((value) => {
    const option = options.find((item) => item.value === value);
    return option?.label ?? value;
  });
  summary.textContent = labels.length === 1 ? labels[0] : labels.length + " selected";
  summary.title = labels.join(", ");
}

function mypageFillValueFilter(stateKey, options, summary, container) {
  const values = options.map((option) => option.value);
  const current = Array.isArray(mypageState[stateKey])
    ? mypageState[stateKey]
    : values;
  mypageState[stateKey] = values.filter((value) => current.includes(value));

  const syncCheckboxes = () => {
    const selectedValues = new Set(mypageState[stateKey]);
    const allCheckbox = container.querySelector("input[data-filter-all]");
    if (allCheckbox) {
      allCheckbox.checked = mypageAreAllValuesSelected(mypageState[stateKey], options);
    }
    container.querySelectorAll("input[data-filter-option]").forEach((checkbox) => {
      checkbox.checked = selectedValues.has(checkbox.value);
    });
  };

  const notifyChange = () => {
    mypageUpdateValueFilterSummary(summary, mypageState[stateKey], options);
    mypageScheduleRender();
  };

  const fragment = document.createDocumentFragment();
  const allLabel = document.createElement("label");
  allLabel.className = "multi-filter__option multi-filter__option--all";
  const allCheckbox = document.createElement("input");
  allCheckbox.type = "checkbox";
  allCheckbox.dataset.filterAll = "true";
  const allText = document.createElement("span");
  allText.textContent = "all";
  allLabel.append(allCheckbox, allText);
  allCheckbox.addEventListener("change", () => {
    mypageState[stateKey] = allCheckbox.checked ? [...values] : [];
    syncCheckboxes();
    notifyChange();
  });
  fragment.append(allLabel);

  for (const option of options) {
    const label = document.createElement("label");
    label.className = "multi-filter__option";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.filterOption = "true";
    checkbox.value = option.value;
    const text = document.createElement("span");
    text.textContent = option.label;
    label.append(checkbox, text);
    checkbox.addEventListener("change", () => {
      mypageState[stateKey] = [...container.querySelectorAll("input[data-filter-option]:checked")]
        .map((input) => input.value);
      syncCheckboxes();
      notifyChange();
    });
    fragment.append(label);
  }

  container.replaceChildren(fragment);
  syncCheckboxes();
  mypageUpdateValueFilterSummary(summary, mypageState[stateKey], options);
}

function mypageAreAllFeatureModesSelected(options) {
  return options.every((value) => {
    const modes = mypageState.featureFilter?.[value];
    return modes?.include === true && modes?.exclude === true;
  });
}

function mypageHasNoFeatureFilters(options) {
  return options.every((value) => {
    const modes = mypageState.featureFilter?.[value];
    return !modes || modes.include === modes.exclude;
  });
}

function mypageUpdateFeatureSummary(summary, options) {
  if (mypageHasNoFeatureFilters(options)) {
    summary.textContent = "all";
    summary.title = "";
    return;
  }

  const selectedModes = [];
  for (const value of options) {
    const modes = mypageState.featureFilter?.[value];
    if (modes?.include !== modes?.exclude) {
      selectedModes.push(value + ":" + (modes.include ? "含む" : "含まない"));
    }
  }
  const summaryText = selectedModes.join(", ");
  summary.textContent = summaryText;
  summary.title = summaryText;
}

function mypageFillFeatureFilter() {
  const options = mypageGetFeatureOptions();
  const previous = mypageState.featureFilter;
  const next = Object.create(null);
  for (const value of options) {
    const modes = previous?.[value];
    next[value] = {
      include: modes ? modes.include === true : true,
      exclude: modes ? modes.exclude === true : true,
    };
  }
  mypageState.featureFilter = next;

  const syncCheckboxes = () => {
    const allCheckbox = mypageElements.featureFilterOptions.querySelector("input[data-feature-all]");
    if (allCheckbox) {
      allCheckbox.checked = mypageAreAllFeatureModesSelected(options);
    }
    mypageElements.featureFilterOptions.querySelectorAll("input[data-feature-mode]")
      .forEach((checkbox) => {
        const modes = mypageState.featureFilter[checkbox.dataset.featureValue];
        checkbox.checked = Boolean(modes?.[checkbox.dataset.featureMode]);
      });
  };

  const notifyChange = () => {
    mypageUpdateFeatureSummary(mypageElements.featureFilterSummary, options);
    mypageScheduleRender();
  };

  const fragment = document.createDocumentFragment();
  const allLabel = document.createElement("label");
  allLabel.className = "multi-filter__option multi-filter__option--all";
  const allCheckbox = document.createElement("input");
  allCheckbox.type = "checkbox";
  allCheckbox.dataset.featureAll = "true";
  const allText = document.createElement("span");
  allText.textContent = "all";
  allLabel.append(allCheckbox, allText);
  allCheckbox.addEventListener("change", () => {
    for (const value of options) {
      mypageState.featureFilter[value] = {
        include: allCheckbox.checked,
        exclude: allCheckbox.checked,
      };
    }
    syncCheckboxes();
    notifyChange();
  });
  fragment.append(allLabel);

  for (const value of options) {
    const row = document.createElement("div");
    row.className = "multi-filter__option feature-filter__option";
    const name = document.createElement("span");
    name.className = "feature-filter__name";
    name.textContent = value;
    row.append(name);

    for (const [mode, labelText] of [["include", "含む"], ["exclude", "含まない"]]) {
      const label = document.createElement("label");
      label.className = "feature-filter__mode";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.dataset.featureMode = mode;
      checkbox.dataset.featureValue = value;
      const text = document.createElement("span");
      text.textContent = labelText;
      label.append(checkbox, text);
      row.append(label);
      checkbox.addEventListener("change", () => {
        mypageState.featureFilter[value][mode] = checkbox.checked;
        syncCheckboxes();
        notifyChange();
      });
    }
    fragment.append(row);
  }

  mypageElements.featureFilterOptions.replaceChildren(fragment);
  syncCheckboxes();
  mypageUpdateFeatureSummary(mypageElements.featureFilterSummary, options);
}

function mypageGetStatus(row) {
  const status = String(mypageState.records.get(String(row.chart_id))?.status ?? "")
    .trim()
    .toLowerCase();
  return mypageStatusValues.has(status) ? status : "unregistered";
}

function mypageBuildStatusDistributionCounts() {
  const distributions = new Map();
  for (const row of mypageState.rows) {
    const level = mypageGetNumericValue(row.original_level);
    if (level === null) {
      continue;
    }
    if (!distributions.has(level)) {
      distributions.set(level, new Map(mypageStatuses.map(({ value }) => [value, 0])));
    }
    const statusCounts = distributions.get(level);
    const status = mypageGetStatus(row);
    if (statusCounts.has(status)) {
      statusCounts.set(status, statusCounts.get(status) + 1);
    }
  }
  return distributions;
}

function mypageRenderStatusDistributionDetails() {
  const shell = mypageElements.statusDistributionTableShell;
  if (!shell) {
    return;
  }

  const distributions = mypageBuildStatusDistributionCounts();
  const levels = [8, 9, 10, 11, 12];
  const table = document.createElement("table");
  table.className = "mypage-status-dialog__table";
  table.setAttribute("aria-label", "Status別・レベル別の譜面数");

  const colgroup = document.createElement("colgroup");
  const statusColumn = document.createElement("col");
  statusColumn.className = "mypage-status-dialog__status-column";
  colgroup.append(statusColumn);
  for (const level of levels) {
    const column = document.createElement("col");
    column.className = "mypage-status-dialog__level-column";
    colgroup.append(column);
  }
  table.append(colgroup);

  const thead = document.createElement("thead");
  const headingRow = document.createElement("tr");
  const statusHeading = document.createElement("th");
  statusHeading.scope = "col";
  statusHeading.textContent = "Status";
  headingRow.append(statusHeading);
  for (const level of levels) {
    const heading = document.createElement("th");
    heading.scope = "col";
    heading.textContent = "☆" + level;
    headingRow.append(heading);
  }
  thead.append(headingRow);
  table.append(thead);

  const tbody = document.createElement("tbody");
  for (const { value, label } of mypageStatuses) {
    const row = document.createElement("tr");
    const statusCell = document.createElement("th");
    statusCell.scope = "row";
    const statusLabel = document.createElement("span");
    statusLabel.className = "mypage-status-dialog__status-label";
    const swatch = document.createElement("span");
    swatch.className = "mypage-status-distribution__swatch";
    swatch.dataset.status = value;
    swatch.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    if (value === "unowned") {
      text.append(document.createTextNode("未所持・"), document.createElement("br"), document.createTextNode("未解禁"));
      statusCell.setAttribute("aria-label", label);
    } else {
      text.textContent = label;
    }
    statusLabel.append(swatch, text);
    statusCell.append(statusLabel);
    row.append(statusCell);

    for (const level of levels) {
      const cell = document.createElement("td");
      cell.textContent = String(distributions.get(level)?.get(value) ?? 0);
      row.append(cell);
    }
    tbody.append(row);
  }
  table.append(tbody);
  shell.replaceChildren(table);
}

function mypageRenderStatusDistribution() {
  const chart = mypageElements.statusDistributionChart;
  const legend = mypageElements.statusDistributionLegend;
  if (!chart || !legend) {
    return;
  }

  const distributions = mypageBuildStatusDistributionCounts();

  chart.replaceChildren();
  legend.replaceChildren();
  const displayStatuses = mypageStatuses.filter(({ value }) => (
    (value !== "unregistered" || mypageState.includeUnregistered)
    && (value !== "unowned" || mypageState.includeUnowned)
  ));
  const levels = new Set([8, 9, 10, 11, 12]);
  for (const level of distributions.keys()) {
    levels.add(level);
  }

  const chartFragment = document.createDocumentFragment();
  for (const level of [...levels].sort((left, right) => left - right)) {
    const statusCounts = distributions.get(level);
    const total = displayStatuses.reduce((sum, { value }) => sum + (statusCounts?.get(value) ?? 0), 0);

    const group = document.createElement("div");
    group.className = "mypage-status-distribution__bar-group";
    group.setAttribute("role", "listitem");

    const levelLabel = document.createElement("span");
    levelLabel.className = "mypage-status-distribution__label";
    levelLabel.textContent = "☆" + level;
    group.append(levelLabel);

    if (!total) {
      const noData = document.createElement("span");
      noData.className = "mypage-status-distribution__no-data";

      noData.title = "このレベルに表示できる譜面がありません";
      noData.setAttribute("aria-label", "データなし");
      const noDataText = document.createElement("span");
      noDataText.className = "mypage-status-distribution__no-data-text";
      noDataText.textContent = "NO DATA";
      noData.append(noDataText);
      group.append(noData);
      chartFragment.append(group);
      continue;
    }

    const bar = document.createElement("div");
    bar.className = "mypage-status-distribution__bar";
    bar.setAttribute("role", "img");
    const summary = [];
    for (const { value, label } of displayStatuses) {
      const count = statusCounts.get(value) ?? 0;
      if (count <= 0) {
        continue;
      }
      const percentage = count / total * 100;
      const segment = document.createElement("span");
      segment.className = "mypage-status-distribution__segment";
      segment.dataset.status = value;
      segment.style.height = percentage + "%";
      segment.title = label + " " + count + "譜面 (" + (Math.round(percentage * 10) / 10).toFixed(1) + "%)";
      bar.append(segment);
      summary.push(label + " " + count + "譜面");
    }
    bar.setAttribute("aria-label", "Level ☆" + level + "のStatus分布: " + summary.join("、"));
    group.append(bar);
    chartFragment.append(group);
  }
  chart.append(chartFragment);

  const legendFragment = document.createDocumentFragment();
  for (const { value, label } of displayStatuses) {
    const item = document.createElement("span");
    item.className = "mypage-status-distribution__legend-item";
    item.setAttribute("role", "listitem");
    const swatch = document.createElement("span");
    swatch.className = "mypage-status-distribution__swatch";
    swatch.dataset.status = value;
    swatch.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.textContent = label;
    item.append(swatch, text);
    legendFragment.append(item);
  }
  legend.append(legendFragment);
}
function mypageStatusOptions(selected) {
  return mypageStatuses.map(({ value, label }) => (
    '<option value="' + value + '"' + (value === selected ? ' selected' : '') + ">" + label + "</option>"
  )).join("");
}

function mypageStatusOption(selected) {
  const status = mypageStatuses.find(({ value }) => value === selected) ?? mypageStatuses[0];
  return '<option value="' + status.value + '" selected>' + status.label + "</option>";
}

function mypagePrepareStatusSelect(select) {
  if (!select || select.options.length > 1) {
    return;
  }
  const status = mypageStatusValues.has(select.value) ? select.value : "unregistered";
  select.innerHTML = mypageStatusOptions(status);
}

function mypageCompactStatusSelect(select) {
  if (!select || select.options.length <= 1) {
    return;
  }
  const status = mypageStatusValues.has(select.value) ? select.value : "unregistered";
  select.innerHTML = mypageStatusOption(status);
}

function mypageUpdateStatusSelect(select) {
  select.dataset.status = select.value;
}
function mypageCompareNumericValues(leftValue, rightValue) {
  const left = mypageGetNumericValue(leftValue);
  const right = mypageGetNumericValue(rightValue);
  if (left !== null && right !== null && left !== right) {
    return left - right;
  }
  if ((left !== null) !== (right !== null)) {
    return left !== null ? -1 : 1;
  }
  return 0;
}

function mypageGetCurrentPredValue(row) {
  const mode = mypageGetCurrentPredMode(mypageGetStatus(row));
  return mode ? mypageGetNumericValue(row[mypagePredModes[mode].key]) : null;
}

function mypageCompareValues(left, right, key) {
  if (key === "status") {
    const leftIndex = mypageStatuses.findIndex(({ value }) => value === mypageGetStatus(left));
    const rightIndex = mypageStatuses.findIndex(({ value }) => value === mypageGetStatus(right));
    return leftIndex - rightIndex;
  }
  if (key === "current_pred") {
    return mypageCompareNumericValues(mypageGetCurrentPredValue(left), mypageGetCurrentPredValue(right));
  }
  if (key === "bpm") {
    const bpmKey = mypageState.sortDir === "desc" ? "bpm_max" : "bpm_min";
    return mypageCompareNumericValues(left[bpmKey], right[bpmKey]);
  }
  if (key === "original_level") {
    const numericResult = mypageCompareNumericValues(left[key], right[key]);
    if (numericResult !== 0) {
      return numericResult;
    }
  }
  return String(left[key] ?? "").localeCompare(String(right[key] ?? ""), "en", {
    numeric: true,
    sensitivity: "base",
  });
}

function mypageGetVisibleRows() {
  const query = mypageState.query.trim().toLowerCase();
  let rows = mypageState.rows;

  if (query) {
    rows = rows.filter((row) => String(row.title ?? "").toLowerCase().includes(query));
  }

  const selectedStatuses = mypageState.statusFilter ?? [];
  if (selectedStatuses.length === 0) {
    return [];
  }
  if (!mypageAreAllValuesSelected(selectedStatuses, mypageStatuses)) {
    const selectedStatusSet = new Set(selectedStatuses);
    rows = rows.filter((row) => selectedStatusSet.has(mypageGetStatus(row)));
  }

  const difficultyOptions = mypageGetDifficultyOptions();
  const selectedDifficulties = mypageState.difficultyFilter ?? [];
  if (selectedDifficulties.length === 0) {
    return [];
  }
  if (!mypageAreAllValuesSelected(selectedDifficulties, difficultyOptions)) {
    const selectedSet = new Set(selectedDifficulties);
    rows = rows.filter((row) => {
      const value = Object.entries(mypageDifficultyValues)
        .find(([, difficulty]) => difficulty === String(row.difficulty ?? "").toUpperCase())?.[0];
      return selectedSet.has(value);
    });
  }

  const levelOptions = mypageGetLevelOptions();
  const selectedLevels = mypageState.levelFilter ?? [];
  if (selectedLevels.length === 0) {
    return [];
  }
  if (!mypageAreAllValuesSelected(selectedLevels, levelOptions)) {
    const selectedSet = new Set(selectedLevels);
    rows = rows.filter((row) => {
      const level = mypageGetNumericValue(row.original_level);
      return level !== null && selectedSet.has(String(level));
    });
  }

  rows = rows.filter((row) => {
    const rowMin = mypageGetNumericValue(row.bpm_min);
    const rowMax = mypageGetNumericValue(row.bpm_max);
    return (rowMin === null ? mypageState.bpmMinFilter === 0 : rowMin >= mypageState.bpmMinFilter)
      && (rowMax === null ? mypageState.bpmMaxFilter === 999 : rowMax <= mypageState.bpmMaxFilter);
  });


  const featureOptions = mypageGetFeatureOptions();
  if (mypageState.featureFilter && !mypageHasNoFeatureFilters(featureOptions)) {
    rows = rows.filter((row) => {
      const rowFeatures = new Set(mypageGetRowFeatures(row));
      return featureOptions.every((feature) => {
        const modes = mypageState.featureFilter[feature];
        if (!modes?.include && !modes?.exclude) {
          return true;
        }
        if (modes.include && !modes.exclude) {
          return rowFeatures.has(feature);
        }
        if (!modes.include && modes.exclude) {
          return !rowFeatures.has(feature);
        }
        return true;
      });
    });
  }

  return rows.slice().sort((left, right) => {
    if (mypageState.sortKey === "current_pred") {
      const leftMissing = mypageGetCurrentPredValue(left) === null;
      const rightMissing = mypageGetCurrentPredValue(right) === null;
      if (leftMissing || rightMissing) {
        return leftMissing === rightMissing
          ? (left.__order ?? 0) - (right.__order ?? 0) : leftMissing ? 1 : -1;
      }
    }
    const result = mypageCompareValues(left, right, mypageState.sortKey);
    if (result !== 0) {
      return mypageState.sortDir === "asc" ? result : -result;
    }
    return (left.__order ?? 0) - (right.__order ?? 0);
  });
}

function mypageFormatBpm(minValue, maxValue) {
  const minText = String(minValue ?? "").trim();
  const maxText = String(maxValue ?? "").trim();
  const min = mypageGetNumericValue(minText);
  const max = mypageGetNumericValue(maxText);
  if (min === null && max === null) {
    return "";
  }
  if (min === null) {
    return maxText;
  }
  if (max === null || min === max) {
    return minText;
  }
  return minText + "~" + maxText;
}

function mypageFormatBpmCell(minValue, maxValue) {
  const text = mypageFormatBpm(minValue, maxValue);
  if (!text.includes("~")) {
    return mypageEscapeHtml(text);
  }
  const parts = text.split("~", 2);
  return [
    '<span class="bpm-range">',
    '<span class="bpm-range__min">', mypageEscapeHtml(parts[0]), "~</span>",
    '<span class="bpm-range__max">', mypageEscapeHtml(parts[1]), "</span>",
    "</span>",
  ].join("");
}

function mypageRenderFeatureChips(row) {
  const features = mypageGetRawRowFeatures(row);
  if (features.length === 0) {
    const tooltip = ' data-tooltip="' + mypageEscapeHtml(mypageFeatureNoneDescription) + '"'
      + ' tabindex="0" role="button" aria-label="特徴の説明"';
    return '<div class="feature-chips"><span class="feature-chip feature-chip--none"' + tooltip + '>特徴なし</span></div>';
  }
  return '<div class="feature-chips">' + features.map((feature) => {
    const plusCount = (feature.match(/\+/g) ?? []).length;
    const colorLevel = Math.min(3, plusCount);
    const featureName = feature.replace(/\+{1,2}$/, "");
    const description = mypageFeatureDescriptions[featureName] ?? "";
    const tooltip = description
      ? ' data-tooltip="' + mypageEscapeHtml(description) + '"'
        + ' tabindex="0" role="button" aria-label="' + mypageEscapeHtml(feature + "の説明") + '"'
      : "";
    return '<span class="feature-chip feature-chip--plus-' + colorLevel + '"' + tooltip + '>'
      + mypageEscapeHtml(feature) + "</span>";
  }).join("") + "</div>";
}
function mypageGetChartPageHref(chartId) {
  const href = "chart-pages/" + encodeURIComponent(String(chartId ?? "").trim()) + ".html";
  return mypagePlatform?.chartHref(href) ?? href;
}

function mypageRenderMemoCheckbox(row) {
  const chartId = mypageEscapeHtml(row.chart_id);
  const title = mypageEscapeHtml(row.title ?? "");
  const checked = mypageState.manualMemoIds.has(String(row.chart_id));
  const action = checked ? "手動メモから削除" : "手動メモに登録";
  return '<input class="memo-checkbox mypage-memo-checkbox" type="checkbox" data-chart-id="'
    + chartId + '"' + (checked ? " checked" : "")
    + ' aria-label="' + title + "を" + action + '" title="' + action + '">';
}

function mypageRenderPredStack(row) {
  const bounds = mypageGetPredBounds("overall");
  return `<div class="mypage-pred-stack">${Object.entries(mypagePredModes).map(([mode, definition]) => {
    const value = row[definition.key];
    const formatted = mypageFormatPredValue(value) ?? value ?? "";
    const color = getNumericColorStyle(value, bounds.min, bounds.max);
    return `<span class="mypage-pred-stack__item mypage-pred-stack__item--${mode}"><span>${definition.label}</span><strong class="numeric-value numeric-value--pred"${color}>${mypageEscapeHtml(formatted)}</strong></span>`;
  }).join("")}</div>`;
}


function mypageGetCurrentPredMode(status) {
  if (status === "easy") return "easy";
  if (status === "clear") return "normal";
  if (status === "hard") return "hard";
  return null;
}
function mypageRenderCurrentPredCell(row, status) {
  const mode = mypageGetCurrentPredMode(status);
  const value = mode ? mypageGetNumericValue(row[mypagePredModes[mode].key]) : null;
  const text = value === null ? "ー" : (mypageFormatPredValue(value) ?? "ー");
  const color = value === null
    ? ""
    : getNumericColorStyle(value, mypageState.predDataMin - 0.5, mypageState.predDataMax + 1.0);
  return '<td class="mono numeric-value numeric-value--pred mypage-current-pred"' + color + ">" + mypageEscapeHtml(text) + "</td>";
}
function mypageRenderTableRow(row) {
  const difficulty = String(row.difficulty ?? "").toUpperCase();
  const difficultyClass = mypageDifficultyClasses[difficulty] ?? "";
  const difficultyText = mypageDifficultyLabels[difficulty] ?? difficulty;
  const originalText = "☆" + (row.original_level ?? "");
  const status = mypageGetStatus(row);
  const levelColorStyle = getNumericColorStyle(row.original_level, mypageState.predDataMin, mypageState.predDataMax);
  const titleHref = mypageGetChartPageHref(row.chart_id);
  const chartId = mypageEscapeHtml(row.chart_id);

  return [
    "<tr>",
    '<td class="memo-cell">', mypageRenderMemoCheckbox(row), "</td>",
    '<td class="mono numeric-value numeric-value--level"', levelColorStyle, ">",
    mypageEscapeHtml(originalText), "</td>",
    '<td class="chart-title-cell"><a class="chart-link ', difficultyClass,
    '" href="', titleHref, '"><span class="chart-title-cell__name">',
    mypageEscapeHtml(row.title ?? ""),
    '</span> <span class="chart-title-cell__difficulty">[','',
    mypageEscapeHtml(difficultyText), "]</span></a></td>",
    '<td><select class="mypage-status-select" data-status="', mypageEscapeHtml(status),
    '" data-chart-id="', chartId,
    '" aria-label="', mypageEscapeHtml(row.title ?? ""), 'のクリア状況">',
    mypageStatusOption(status), "</select></td>",
    mypageRenderCurrentPredCell(row, status),
    '<td class="mono">', mypageFormatBpmCell(row.bpm_min, row.bpm_max), "</td>",
    "<td>", mypageRenderFeatureChips(row), "</td>",
    "</tr>",
  ].join("");
}

function mypageRenderTable(rows) {
  mypageElements.tableBody.innerHTML = rows.map(mypageRenderTableRow).join("");
}
function mypageGetNumericExtremes(rows, key, fallbackMin, fallbackMax) {
  let min = null;
  let max = null;
  for (const row of rows) {
    const value = mypageGetNumericValue(row[key]);
    if (value === null) {
      continue;
    }
    min = min === null ? value : Math.min(min, value);
    max = max === null ? value : Math.max(max, value);
  }
  return {
    min: min ?? fallbackMin,
    max: max ?? fallbackMax,
  };
}

function mypageUpdateAdvancedSummary() {
  const activeValues = [];
  if (mypageState.bpmMinFilter !== 0 || mypageState.bpmMaxFilter !== 999) {
    activeValues.push("BPM:" + mypageState.bpmMinFilter + "~" + mypageState.bpmMaxFilter);
  }
  const text = activeValues.length > 0 ? activeValues.join(" / ") : "詳細絞り込み";
  mypageElements.advancedFilterSummary.textContent = text;
  mypageElements.advancedFilterSummary.title = text;
}
function mypageUpdateRowCount(visibleCount) {
  mypageElements.rowCount.textContent =
    visibleCount.toLocaleString() + "件表示 / " + mypageState.rows.length.toLocaleString() + "件中";
}

function mypageUpdateTableOverflowState() {
  const shell = mypageElements.tableShell;
  shell.classList.toggle("is-overflowing", shell.scrollWidth > shell.clientWidth);
}

function mypageFormatPredRange(lower, upper) {
  const lowerText = mypageFormatPredValue(lower);
  const upperText = mypageFormatPredValue(upper);
  return lowerText === upperText ? lowerText : lowerText + "-" + upperText;
}

function mypageBuildPredInsufficientResult(observations, counts, message) {
  return {
    range: "ー",
    rangeLower: null,
    rangeUpper: null,
    rangePrefix: "",
    rangeQualifier: "",
    message,
    model: null,
    usedLogistic: false,
    observations,
    counts,
  };
}

function mypageBuildPredProvisionalResult(observations, counts) {
  const highestClearPred = observations
    .filter(({ outcome }) => outcome === 1)
    .reduce((maximum, { pred }) => Math.max(maximum, pred), -Infinity);
  if (!Number.isFinite(highestClearPred)) {
    return mypageBuildPredInsufficientResult(
      observations,
      counts,
      "有効回答が増えると詳細推定に切り替わります",
    );
  }
  return {
    range: "暫定" + mypageFormatPredValue(highestClearPred),
    rangeLower: highestClearPred,
    rangeUpper: null,
    rangePrefix: "暫定",
    rangeQualifier: "",
    message: "有効回答が増えると詳細推定に切り替わります",
    model: null,
    usedLogistic: false,
    observations,
    counts,
  };
}
function mypageGetPredBounds(mode = "normal") {
  const keys = mode === "overall"
    ? Object.values(mypagePredModes).map((definition) => definition.key)
    : [mypagePredModes[mode]?.key ?? mypagePredModes.normal.key];
  const values = mypageState.rows
    .flatMap((row) => keys.map((key) => mypageGetNumericValue(row[key])))
    .filter((value) => value !== null);
  return {
    min: values.length ? Math.min(...values) : mypageState.predDataMin,
    max: values.length ? Math.max(...values) : mypageState.predDataMax,
  };
}

function mypageFitPredRegression(mode = "normal", analysis = mypageGetPredictionAnalysis()) {
  const observations = analysis.observationsByMode[mode];
  const counts = {
    total: observations.length,
    clear: observations.filter(({ outcome }) => outcome === 1).length,
    notClear: observations.filter(({ outcome }) => outcome === 0).length,
  };
  const observedChartCount = new Set(observations.map(({ row }) => String(row.chart_id ?? ""))).size;
  if (observedChartCount < 5) {
    return mypageBuildPredInsufficientResult(
      observations,
      counts,
      "プレイした譜面を5件以上登録すると推定されます",
    );
  }

  const bounds = analysis.boundsByMode[mode];
  if (counts.clear === 0) {
    return {
      range: mypageFormatPredValue(bounds.min) + "未満",
      rangeLower: bounds.min,
      rangeQualifier: "未満",
      message: "クリア曲数不足により推定できませんでした",
      model: null,
      usedLogistic: false,
      observations,
      counts,
    };
  }
  if (counts.notClear === 0) {
    return {
      range: mypageFormatPredValue(bounds.max) + "以上",
      rangeLower: bounds.max,
      rangeQualifier: "以上",
      message: "未クリア曲数不足により推定できませんでした。ノマゲ以下の未登録譜面があれば登録してください",
      model: null,
      usedLogistic: false,
      observations,
      counts,
    };
  }

  const model = mode === "overall" ? analysis.model : analysis.modelsByMode[mode];
  if (!model) {
    return mypageBuildPredProvisionalResult(observations, counts);
  }
  const predictedRange = window.cpiPrediction.probabilityRange(model, bounds);
  if (!predictedRange) {
    return mypageBuildPredProvisionalResult(observations, counts);
  }
  const { min: lower, max: upper } = predictedRange;
  return {
    range: mypageFormatPredRange(lower, upper),
    rangeLower: lower,
    rangeUpper: upper,
    rangePrefix: "",
    rangeQualifier: "",
    message: "",
    model,
    usedLogistic: true,
    observations,
    counts,
  };
}

function mypageGetFeatureVector(row, mode = "normal") {
  return window.cpiPrediction.featureVector(row, mode, mypageFeatureNames);
}

function mypageGetFeatureScores(observations, featureDeltas = null) {
  const deltas = Array.isArray(featureDeltas)
    ? featureDeltas
    : mypageGetPredictionAnalysis().deltas;
  const vectors = observations.map(observation => mypageGetFeatureVector(observation.row, observation.mode));
  return mypageFeatureNames.map((feature, index) => {
    const known = vectors.reduce((count, vector) => count + (vector[index] !== 0 ? 1 : 0), 0);
    const delta = Number.isFinite(deltas[index]) ? deltas[index] : 0;
    const score = Math.max(0, Math.min(100, 50 - delta * 100));
    return { name: feature, score, delta, known };
  });
}
function mypageRenderFeatureResult(predResult, precomputedScores = null) {
  const section = mypageElements.featureResult;
  const bars = mypageElements.featureBars;
  if (!section || !bars) {
    return;
  }

  if (predResult?.usedLogistic !== true) {
    bars.replaceChildren();
    section.hidden = true;
    return;
  }
  const observations = Array.isArray(predResult?.observations)
    ? predResult.observations
    : [];
  if (observations.length < 5) {
    bars.replaceChildren();
    section.hidden = true;
    return;
  }

  const scores = (Array.isArray(precomputedScores)
    ? precomputedScores
    : mypageGetFeatureScores(observations))
    .map((score, order) => ({ ...score, order }))
    .sort((left, right) => right.score - left.score || left.order - right.order);
  const scale = [
    '<div class="mypage-feature-bars__scale" aria-hidden="true">',
    '  <span></span>',
    '  <div class="mypage-feature-bars__scale-track"><span>不得意</span><span>得意</span></div>',
    '</div>',
  ].join("");

  const rows = scores.map((score) => {
    const description = mypageFeatureDescriptions[score.name] ?? "";
    const tooltip = description
      ? ' data-tooltip="' + mypageEscapeHtml(description) + '"'
        + ' tabindex="0" role="button" aria-label="' + mypageEscapeHtml(score.name + "の説明") + '"'
      : "";
    const chip = '<span class="feature-chip feature-chip--plus-0"' + tooltip + '>' +
      mypageEscapeHtml(score.name) + "</span>";
    const leftWidth = score.score < 50 ? Math.min(100, (50 - score.score) * 2) : 0;
    const rightWidth = score.score > 50 ? Math.min(100, (score.score - 50) * 2) : 0;
    const status = score.known === 0
      ? "データ不足"
      : score.score >= 55
        ? "得意寄り"
        : score.score <= 45
          ? "不得意寄り"
          : "標準";
    const ariaLabel = score.name + "、" + status;

    return [
      '<div class="mypage-feature-bar-row">',
      '  <div class="mypage-feature-bar-row__label">' + chip + '</div>',
      '  <div class="mypage-feature-bar" role="img" aria-label="' + mypageEscapeHtml(ariaLabel) + '">',
      '    <span class="mypage-feature-bar__track">',
      '      <span class="mypage-feature-bar__half mypage-feature-bar__half--left"><span class="mypage-feature-bar__fill mypage-feature-bar__fill--left" style="width:' + leftWidth.toFixed(1) + '%"></span></span>',
      '      <span class="mypage-feature-bar__half mypage-feature-bar__half--right"><span class="mypage-feature-bar__fill mypage-feature-bar__fill--right" style="width:' + rightWidth.toFixed(1) + '%"></span></span>',
      '      <span class="mypage-feature-bar__center"></span>',
      '    </span>',
      '  </div>',
      '</div>',
    ].join("");
  }).join("");

  bars.innerHTML = scale + rows;
  section.hidden = false;
}


function mypageGetFeatureShareTendencies(scores) {
  const strong = scores
    .filter(({ score }) => score >= 55)
    .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name, "ja"))
    .map(({ name }) => name);
  const weak = scores
    .filter(({ score }) => score <= 45)
    .sort((left, right) => left.score - right.score || left.name.localeCompare(right.name, "ja"))
    .map(({ name }) => name);
  return { strong: strong.slice(0, 3), weak: weak.slice(0, 3) };
}
function mypageGetPublicUrl() {
  return "https://cpi-next.com/mypage.html?utm_source=x&utm_medium=share&utm_campaign=mypage_result";
}

function mypageBuildOverviewShareUrl(result, scores, lampResults = {}) {
  const featureCodes = {
    "BPM変化": "b",
    "チャージノート": "c",
    "ラスト難": "l",
    "皿複合": "s",
    "単鍵ラッシュ": "k",
    "同時押し": "d",
    "物量": "m",
    "連皿": "r",
    "連打": "j",
  };
  const featurePayload = {};
  for (const score of Array.isArray(scores) ? scores : []) {
    const code = featureCodes[score?.name];
    const value = Number(score?.score);
    if (code && Number.isFinite(value)) {
      featurePayload[code] = Math.round(value * 100) / 100;
    }
  }
  const bestClear = mypageGetHighPredCandidates()[0] ?? null;
  const bestPayload = bestClear
    ? {
      i: String(bestClear.row?.chart_id ?? ""),
      s: String(bestClear.status ?? ""),
      p: Number.isFinite(bestClear.pred) ? Math.round(bestClear.pred * 100) / 100 : null,
    }
    : null;
  const payload = {
    p: {
      o: String(result?.range ?? "ー"),
      e: String(lampResults.easy?.range ?? "ー"),
      n: String(lampResults.normal?.range ?? "ー"),
      h: String(lampResults.hard?.range ?? "ー"),
    },
    f: featurePayload,
    b: bestPayload,
  };
  try {
    return window.cpiSharePayload?.buildUrl?.("overview", payload) ?? mypageGetPublicUrl();
  } catch (_error) {
    return mypageGetPublicUrl();
  }
}
function mypageBuildShareText(result, scores, lampResults = {}, shareUrl = mypageBuildOverviewShareUrl(result, scores, lampResults)) {
  const tendencies = mypageGetFeatureShareTendencies(scores);
  const bestClear = mypageGetHighPredCandidates()[0] ?? null;
  const lines = [
    "推定適正Pred",
    "   総合: " + (result.range || "ー"),
  ];

  for (const [mode, definition] of Object.entries(mypagePredModes)) {
    lines.push("   " + definition.label + ": " + (lampResults[mode]?.range || "ー"));
  }

  const tendencyLines = [];
  if (tendencies.strong.length) {
    tendencyLines.push("得意傾向: " + tendencies.strong.join("、"));
  }
  if (tendencies.weak.length) {
    tendencyLines.push("不得意傾向: " + tendencies.weak.join("、"));
  }

  if (tendencyLines.length) {
    lines.push("", ...tendencyLines);
  }

  if (bestClear) {
    const difficulty = mypageDifficultyLabels[String(bestClear.row.difficulty ?? "").toUpperCase()]
      ?? String(bestClear.row.difficulty ?? "");
    const marker = bestClear.status === "hard"
      ? "🟥"
      : bestClear.status === "clear"
        ? "🟦"
        : "🟩";
    const predText = Number.isFinite(bestClear.pred) ? bestClear.pred.toFixed(2) : "ー";
    lines.push(
      "",
      "ベストクリア: " + marker + " " + window.cpiShareText.formatTitle(bestClear.row.title) + " [" + difficulty + "]",
      "   適正Pred: " + predText,
    );
  }

  lines.push("", shareUrl.replace("https://", "").replace("http://", ""));
  return lines.join("\n");
}
function mypageUpdateShare(shareText) {
  const buttons = [mypageElements.shareButton, mypageElements.shareButtonTop].filter(Boolean);
  if (!buttons.length) {
    return;
  }
  if (!shareText) {
    buttons.forEach((button) => {
      button.hidden = true;
      button.removeAttribute("href");
    });
    return;
  }

  const href = "https://x.com/intent/tweet?"
    + new URLSearchParams({ text: shareText }).toString();
  buttons.forEach((button) => {
    button.href = href;
    button.hidden = false;
  });
}
function mypageRenderPredResult(element, result, scaleMin, scaleMax) {
  element.replaceChildren();
  if (!Number.isFinite(result.rangeLower)) {
    element.textContent = result.range || "ー";
    return;
  }
  const appendValue = (value) => {
    const valueElement = document.createElement("span");
    valueElement.className = "mypage-pred-estimate__value-part";
    valueElement.textContent = mypageFormatPredValue(value);
    const color = getNumericScaleColor(value, scaleMin, scaleMax);
    if (color) valueElement.style.setProperty("--numeric-color", color);
    element.append(valueElement);
  };
  if (result.rangePrefix) element.append(document.createTextNode(result.rangePrefix));
  appendValue(result.rangeLower);
  if (Number.isFinite(result.rangeUpper) && result.rangeUpper !== result.rangeLower) {
    const separator = document.createElement("span");
    separator.className = "mypage-pred-estimate__separator";
    separator.textContent = "-";
    element.append(separator);
    appendValue(result.rangeUpper);
  }
  if (result.rangeQualifier) element.append(document.createTextNode(result.rangeQualifier));
}

function mypageGetStatusLabel(status) {
  return mypageStatuses.find(({ value }) => value === status)?.label ?? "未登録";
}

function mypageGetRecommendationAdjustedPred(row, mode) {
  const definition = mypagePredModes[mode];
  const rawPred = definition ? mypageGetNumericValue(row?.[definition.key]) : null;
  return window.cpiPrediction.adjustPred(rawPred, mypageGetFeatureVector(row, mode), mypageGetPredictionAnalysis().deltas);
}

function mypageGetRecommendationProbability(row, mode) {
  const analysis = mypageGetPredictionAnalysis();
  const model = window.cpiPrediction.modelForMode(analysis.modelsByMode, analysis.model, mode);
  return window.cpiPrediction.probability(model, mypageGetRecommendationAdjustedPred(row, mode));
}

function mypageGetHighPredCandidates() {
  return mypageState.rows
    .map((row) => {
      const status = mypageGetStatus(row);
      const mode = mypageGetCurrentPredMode(status);
      const pred = mode ? mypageGetNumericValue(row[mypagePredModes[mode].key]) : null;
      return mode && pred !== null ? { row, status, mode, pred } : null;
    })
    .filter(Boolean)
    .sort((left, right) => right.pred - left.pred || left.row.__order - right.row.__order);
}

function mypageGetUpdateTargetCandidates(overallResult) {
  if (overallResult?.usedLogistic !== true) {
    return [];
  }

  return mypageState.rows
    .map((row) => {
      const status = mypageGetStatus(row);
      const target = mypageUpdateTargetByStatus[status];
      if (!target) {
        return null;
      }
      const probability = mypageGetRecommendationProbability(row, target.mode);
      const adjustedPred = mypageGetRecommendationAdjustedPred(row, target.mode);
      return probability === null || adjustedPred === null
        ? null
        : { row, status, target, probability, adjustedPred };
    })
    .filter(Boolean)
    .sort((left, right) => (
      right.probability - left.probability
      || right.adjustedPred - left.adjustedPred
      || left.row.__order - right.row.__order
    ));
}

function mypageGetUpdateTargetQualityMessage(updateTargetCandidates) {
  const playedStatuses = new Set(["failed", "assisted", "easy", "clear", "hard"]);
  const playedCount = mypageState.rows.reduce(
    (count, row) => count + (playedStatuses.has(mypageGetStatus(row)) ? 1 : 0),
    0,
  );
  const highProbabilityCount = updateTargetCandidates.filter(({ probability }) => (
    Number.isFinite(probability) && probability >= 0.95
  )).length;
  return highProbabilityCount > Math.min(10, playedCount / 10)
    ? "プレイ済み譜面を埋め直すと、現在の実力を推測する精度が上がる可能性があります"
    : "";
}
function mypageGetRecommendationTitleHtml(row) {
  const difficulty = String(row.difficulty ?? "").toUpperCase();
  const difficultyClass = mypageDifficultyClasses[difficulty] ?? "";
  const difficultyText = mypageDifficultyLabels[difficulty] ?? difficulty;
  const href = mypageEscapeHtml(mypageGetChartPageHref(row.chart_id));
  return '<a class="chart-link ' + difficultyClass + ' mypage-recommendation-card__title" href="' + href + '">'
    + '<span class="chart-title-cell__name">' + mypageEscapeHtml(row.title ?? "") + '</span>'
    + ' <span class="chart-title-cell__difficulty">[' + mypageEscapeHtml(difficultyText) + ']</span>'
    + '</a>';
}

function mypageRenderHighPredStatusLabel(status) {
  const label = mypageGetStatusLabel(status);
  if (status === "hard" && label === "HARD以上") {
    return '<span>HARD</span><span class="target-recommendation-status__suffix">以上</span>';
  }
  return mypageEscapeHtml(label);
}
function mypageRenderHighPredCard(candidate) {
  const row = candidate.row;
  const predText = Number.isFinite(candidate.pred)
    ? candidate.pred.toFixed(1)
    : String(candidate.pred);
  const predColor = getNumericColorStyle(
    candidate.pred,
    mypageGetPredBounds(candidate.mode).min,
    mypageGetPredBounds(candidate.mode).max,
  );
  return [
    '<article class="mypage-recommendation-card mypage-recommendation-card--high-pred mypage-recommendation-card--summary">',
    '  <div class="mypage-recommendation-card__header" data-status="' + mypageEscapeHtml(candidate.status) + '" aria-label="クリアランプ"><div class="mypage-recommendation-card__status-line"><span class="target-recommendation-status target-recommendation-status--' + mypageEscapeHtml(candidate.status) + '">' + mypageRenderHighPredStatusLabel(candidate.status) + '</span></div></div>',
    '  ' + mypageGetRecommendationTitleHtml(row),
    '  <div class="mypage-recommendation-card__level-pred"><span class="mypage-recommendation-card__level">☆' + mypageEscapeHtml(row.original_level ?? "") + '</span><span class="mypage-recommendation-card__pred-label">Pred</span><strong class="numeric-value numeric-value--pred"' + predColor + '>' + mypageEscapeHtml(predText) + '</strong></div>',
    '  ' + mypageRenderFeatureChips(row),
    '</article>',
  ].join("");
}

function mypageRenderUpdateTargetCard(candidate) {
  const row = candidate.row;
  const targetLabel = candidate.target.mode === "hard" ? "HARD" : candidate.target.label;
  return [
    '<article class="mypage-recommendation-card mypage-recommendation-card--update mypage-recommendation-card--summary">',
    '  <div class="mypage-recommendation-card__header mypage-recommendation-card__header--combined" aria-label="現在と目標">',
    '    <span class="mypage-recommendation-card__header-status" data-status="' + mypageEscapeHtml(candidate.status) + '"><span class="mypage-recommendation-card__header-status-label">現在：</span><strong class="mypage-recommendation-card__header-status-value">' + mypageRenderHighPredStatusLabel(candidate.status) + '</strong></span>',
    '    <span class="mypage-recommendation-card__header-arrow" aria-hidden="true">→</span>',
    '    <span class="mypage-recommendation-card__header-status" data-status="' + mypageEscapeHtml(candidate.target.mode) + '"><span class="mypage-recommendation-card__header-status-label">目標：</span><strong class="mypage-recommendation-card__header-status-value">' + mypageEscapeHtml(targetLabel) + '</strong></span>',
    '  </div>',
    '  ' + mypageGetRecommendationTitleHtml(row),
    '  <div class="mypage-recommendation-card__level-pred mypage-recommendation-card__level-features"><span class="mypage-recommendation-card__level">' + mypageEscapeHtml("☆" + (row.original_level ?? "")) + '</span>' + mypageRenderFeatureChips(row) + '</div>',
    '</article>',
  ].join("");
}

let mypagePredictionEngine = null;
let mypagePredictionRows = null;
let mypagePredictionRecords = null;
let mypagePredictionResult = null;
function mypageGetPredictionAnalysis() {
  if (!mypagePredictionEngine || mypagePredictionRows !== mypageState.rows) {
    mypagePredictionRows = mypageState.rows;
    mypagePredictionResult = null;
    mypagePredictionEngine = window.cpiCreateTargetAnalysis({
      rows: mypageState.rows, predModes: mypagePredModes, outcomes: mypagePredModes,
      featureNames: mypageFeatureNames, featureVector: mypageGetFeatureVector, number: mypageGetNumericValue,
    });
  }
  if (!mypagePredictionResult || mypagePredictionRecords !== mypageState.records) {
    mypagePredictionRecords = mypageState.records;
    mypagePredictionResult = mypagePredictionEngine(mypageState.records);
  }
  return mypagePredictionResult;
}

function mypageInvalidateAnalysis() {
  mypageState.analysisDirty = true;
  mypagePredictionResult = null;
}

function mypageBuildAnalysis() {
  const prediction = mypageGetPredictionAnalysis();
  const overallResult = mypageFitPredRegression("overall", prediction);
  const lampResults = {};
  for (const mode of Object.keys(mypagePredModes)) {
    lampResults[mode] = mypageFitPredRegression(mode, prediction);
  }
  const featureDeltas = overallResult.usedLogistic === true
    && Array.isArray(overallResult.observations)
    ? prediction.deltas
    : null;
  const featureScores = overallResult.usedLogistic === true
    && Array.isArray(overallResult.observations)
    && overallResult.observations.length >= 5
    ? mypageGetFeatureScores(overallResult.observations, featureDeltas)
    : [];
  const highPredCandidates = mypageGetHighPredCandidates();
  const updateTargetCandidates = mypageGetUpdateTargetCandidates(overallResult);
  const updateTargetQualityMessage = mypageGetUpdateTargetQualityMessage(updateTargetCandidates);
  return {
    overallResult,
    lampResults,
    featureDeltas,
    featureScores,
    highPredCandidates,
    updateTargetCandidates,
    updateTargetQualityMessage,
  };
}

function mypageGetAnalysis() {
  if (!mypageState.analysis || mypageState.analysisDirty) {
    mypageState.analysis = mypageBuildAnalysis();
    mypageState.analysisDirty = false;
  }
  return mypageState.analysis;
}
function mypageRenderRecommendationLists(analysis) {
  const { overallResult } = analysis;
  const highCards = mypageElements.highPredCards;
  const highMore = mypageElements.highPredMore;
  const highMessage = mypageElements.highPredMessage;
  const highCandidates = analysis.highPredCandidates;
  if (highCards && highMore && highMessage) {
    const highVisible = highCandidates.slice(0, mypageState.highPredVisibleLimit);
    highCards.innerHTML = highVisible.map(mypageRenderHighPredCard).join("");
    highMore.hidden = highCandidates.length <= mypageState.highPredVisibleLimit;
    highMessage.hidden = highCandidates.length > 0;
    highMessage.textContent = highCandidates.length > 0
      ? ""
      : "EASY以上のクリアランプを登録すると表示されます。";
  }

  const updateCards = mypageElements.updateTargetCards;
  const updateMessage = mypageElements.updateTargetMessage;
  if (!updateCards || !updateMessage) {
    return;
  }
  const updateCandidates = analysis.updateTargetCandidates;
  const calculationUnavailable = overallResult?.usedLogistic !== true;
  if (calculationUnavailable) {
    updateCards.replaceChildren();
    updateMessage.hidden = false;
    updateMessage.textContent = "クリア確率を計算できるデータがありません。クリアランプ登録が増えると表示されます。";
    return;
  }
  const updateVisible = updateCandidates.slice(0, mypageUpdateTargetPreviewCount);
  updateCards.innerHTML = updateVisible.map(mypageRenderUpdateTargetCard).join("");
  updateMessage.hidden = updateCandidates.length > 0;
  updateMessage.textContent = updateCandidates.length > 0
    ? ""
    : "次のランプ更新を狙えるプレイ済み譜面がありません。";
}
function mypageRenderPredEstimate() {
  const analysis = mypageGetAnalysis();
  const { overallResult, lampResults } = analysis;
  mypageRenderPredResult(
    mypageElements.predEstimate,
    overallResult,
    mypageGetPredBounds("overall").min,
    mypageGetPredBounds("overall").max,
  );
  const note = mypageElements.predEstimateNote;
  const message = analysis.updateTargetQualityMessage || overallResult.message;
  note.replaceChildren();
  if (message) {
    note.append(document.createTextNode(message));
    if (mypageState.records.size === 0) {
      const link = document.createElement("a");
      link.href = mypagePlatform?.href("record.html") ?? "record.html";
      link.textContent = "クリアランプ登録";
      note.append(document.createElement("br"), link, document.createTextNode("を行ってください"));
    }
  }
  note.hidden = !message;
  if (mypageElements.predLampEstimates) {
    mypageElements.predLampEstimates.replaceChildren();
    for (const [mode, definition] of Object.entries(mypagePredModes)) {
      const row = document.createElement("div");
      row.className = "mypage-pred-lamp-row mypage-pred-lamp-row--" + mode;
      const label = document.createElement("span");
      label.className = "mypage-pred-lamp-row__label";
      label.textContent = definition.label.replace(/Pred$/, "");
      const value = document.createElement("span");
      value.className = "mypage-pred-lamp-row__value";
      mypageRenderPredResult(
        value,
        lampResults[mode],
        mypageGetPredBounds(mode).min,
        mypageGetPredBounds(mode).max,
      );
      row.append(label, value);
      mypageElements.predLampEstimates.append(row);
    }
  }
  mypageRenderRecommendationLists(analysis);
  mypageUpdateShare(
    overallResult.usedLogistic === true
      ? mypageBuildShareText(overallResult, analysis.featureScores, lampResults)
      : "",
  );
  mypageRenderStatusDistribution();
  mypageRenderFeatureResult(overallResult, analysis.featureScores);
}
function mypageUpdateSortMarks() {
  mypageElements.table.querySelectorAll("thead button[data-sort-key]").forEach((button) => {
    const mark = button.querySelector(".sort-mark");
    if (!mark) {
      return;
    }
    if (mypageState.sortKey !== button.dataset.sortKey) {
      mark.textContent = "";
      return;
    }
    mark.textContent = mypageState.sortDir === "asc" ? "▲" : "▼";
  });
}

function mypageStatusMatchesFilter(status) {
  const selectedStatuses = mypageState.statusFilter ?? [];
  if (selectedStatuses.length === 0) {
    return false;
  }
  return mypageAreAllValuesSelected(selectedStatuses, mypageStatuses)
    || selectedStatuses.includes(status);
}
function mypageGetMissingSavedIds() {
  const missingIds = new Set();
  [...mypageState.records.keys(), ...mypageState.manualMemoIds].forEach((chartId) => {
    const normalizedChartId = String(chartId ?? "").trim();
    if (normalizedChartId && !mypageState.rowsByChartId.has(normalizedChartId)) {
      missingIds.add(normalizedChartId);
    }
  });
  return missingIds;
}

function mypageUpdateMissingDataMessage() {
  const message = mypageElements.missingDataMessage;
  if (!message) return;
  const count = mypageGetMissingSavedIds().size;
  message.hidden = count === 0;
  message.textContent = count === 0
    ? ""
    : "譜面データなし: " + count.toLocaleString() + "譜面。保存されたクリアランプ・手動メモは保持されていますが、現在の譜面データがないため、表・Pred推定・リコメンドの対象外です。";
}

function mypageApplyUpdateHistory(events) {
  const sourceEvents = Array.isArray(events) ? events : [];
  const statusRanks = window.cpiUpdateHistory?.statusRanks ?? {};
  const displayStatuses = new Set(["assisted", "easy", "clear", "hard"]);
  const mappedEvents = sourceEvents
    .map((event) => {
      const chartId = String(event?.chartId ?? "").trim();
      const row = mypageState.rowsByChartId.get(chartId);
      const record = mypageState.records.get(chartId);
      // Older backup-import events were timestamped at import time. When the
      // current record still matches that event, recover the source timestamp.
      const legacyImportedEvent = event?.source === "backup-import"
        && !event?.updatedAt
        && record?.status === event?.afterStatus;
      const historyTimestamp = legacyImportedEvent
        ? (record?.updatedAt ?? record?.updatedat ?? record?.updated_at)
        : (event?.updatedAt ?? event?.changedAt);
      const eventDate = new Date(historyTimestamp);
      const fallbackDate = new Date(record?.updatedAt);
      const changedAt = Number.isFinite(eventDate.getTime())
        ? historyTimestamp
        : Number.isFinite(fallbackDate.getTime())
          ? record.updatedAt
          : "";
      const changedDate = new Date(changedAt);
      const cycleKey = Number.isFinite(changedDate.getTime())
        ? window.cpiUpdateHistory?.getCycleKey?.(changedDate)
        : String(event?.cycleKey ?? "").trim();
      const afterStatus = String(event?.afterStatus ?? "").trim().toLowerCase();
      return {
        ...event,
        changedAt,
        cycleKey,
        afterStatus,
        beforeStatus: String(event?.beforeStatus ?? "").trim().toLowerCase(),
        pred: row
          ? mypageGetHistoryPred(row, afterStatus)
          : mypageGetNumericValue(event?.pred),
        title: String(event?.title ?? "").trim() || String(row?.title ?? "").trim(),
        difficulty: String(event?.difficulty ?? "").trim() || String(row?.difficulty ?? "").trim(),
        level: String(event?.level ?? event?.original_level ?? "").trim()
          || String(row?.original_level ?? "").trim(),
      };
    });

  mypageState.updateHistoryEvents = mypageMergeUpdateHistoryEvents(
    mappedEvents,
    statusRanks,
    displayStatuses,
  );
  mypageState.updateHistoryRawEvents = mappedEvents;
}

function mypageMergeUpdateHistoryEvents(events, statusRanks, displayStatuses) {
  const orderedEvents = events.slice().sort((left, right) => {
    const leftTime = new Date(left?.changedAt).getTime();
    const rightTime = new Date(right?.changedAt).getTime();
    const leftValid = Number.isFinite(leftTime);
    const rightValid = Number.isFinite(rightTime);
    if (leftValid && rightValid && leftTime !== rightTime) return leftTime - rightTime;
    if (leftValid !== rightValid) return leftValid ? -1 : 1;
    return Number(left?.id ?? 0) - Number(right?.id ?? 0);
  });
  const merged = new Map();

  for (const event of orderedEvents) {
    const key = String(event?.cycleKey ?? "") + "|" + String(event?.chartId ?? "");
    const previous = merged.get(key);
    if (!previous) {
      merged.set(key, { ...event });
      continue;
    }
    merged.set(key, {
      ...previous,
      ...event,
      beforeStatus: previous.beforeStatus,
    });
  }

  return [...merged.values()].filter((event) => (
    displayStatuses.has(event.afterStatus)
      && (statusRanks[event.afterStatus] ?? 0) > (statusRanks[event.beforeStatus] ?? 0)
  ));
}
function mypageRenderUpdateHistory() {
  const container = mypageElements.historyEvents;
  const message = mypageElements.historyMessage;
  if (!container || !message) return;

  const events = (mypagePlatform?.filterRecords(mypageState.updateHistoryEvents) ?? mypageState.updateHistoryEvents)
    .filter((event) => /^\d{4}-\d{2}-\d{2}$/.test(String(event?.cycleKey ?? "").trim()))
    .slice();
  const dailyGrowth = mypageBuildDailyHistoryGrowth();

  const groups = [];
  const groupsByDate = new Map();
  for (const event of events) {
    const dateKey = String(event.cycleKey);
    let group = groupsByDate.get(dateKey);
    if (!group) {
      group = { dateKey, events: [] };
      groupsByDate.set(dateKey, group);
      groups.push(group);
    }
    group.events.push(event);
  }

  groups.sort((left, right) => right.dateKey.localeCompare(left.dateKey));
  for (const group of groups) {
    group.events.sort(mypageCompareUpdateHistoryEvents);
  }
  const bestHistoryEvent = events.slice().sort(mypageCompareUpdateHistoryEvents)[0] ?? null;
  const bestHighPredCandidate = mypageGetAnalysis().highPredCandidates?.[0] ?? null;
  const bestClearUpdateEvent = bestHistoryEvent
    && bestHighPredCandidate
    && String(bestHistoryEvent.chartId) === String(bestHighPredCandidate.row?.chart_id)
    ? bestHistoryEvent
    : null;

  container.replaceChildren(...groups.map((group, index) => {
    const currentLimit = mypageState.historyVisibleLimits.get(group.dateKey) ?? mypageHistoryPageSize;
    const visibleLimit = Math.min(group.events.length, Math.max(mypageHistoryPageSize, currentLimit));
    mypageState.historyVisibleLimits.set(group.dateKey, visibleLimit);
    return mypageRenderUpdateHistoryDay(
      group.dateKey,
      group.events,
      group.events.slice(0, visibleLimit),
      index === 0,
      bestClearUpdateEvent,
      dailyGrowth.get(group.dateKey) ?? [],
    );
  }));

  const isDemo = new URLSearchParams(window.location.search).get("demo") === "update-history";
  message.hidden = events.length > 0;
  message.textContent = isDemo && events.length === 0
    ? "ダミー更新履歴を表示できませんでした。"
    : "過去30日間に更新履歴はありません。";
}

function mypageGetHistoryGrowthTieSeed(dateKey) {
  const platform = mypagePlatform?.platform === "inf" ? "inf" : "ac";
  const prefix = "cpi-mypage-history-growth-order-v1:" + platform + ":";
  const storageKey = prefix + dateKey;
  const cached = mypageState.historyGrowthTieSeeds.get(storageKey);
  if (cached) return cached;

  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved) {
      mypageState.historyGrowthTieSeeds.set(storageKey, saved);
      return saved;
    }
  } catch (_error) {
    // Use the in-memory seed if persistent storage is unavailable.
  }

  const randomValues = new Uint32Array(4);
  try {
    window.crypto?.getRandomValues?.(randomValues);
  } catch (_error) {
    // The fallback below still keeps ties stable for this page session.
  }
  const seed = [...randomValues].some((value) => value !== 0)
    ? [...randomValues].map((value) => value.toString(16).padStart(8, "0")).join("")
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
  mypageState.historyGrowthTieSeeds.set(storageKey, seed);
  try {
    window.localStorage.setItem(storageKey, seed);
    const cutoff = window.cpiUpdateHistory?.getRetentionCutoffKey?.(new Date());
    if (cutoff) {
      for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
        const key = window.localStorage.key(index);
        if (key?.startsWith(prefix) && key.slice(prefix.length) < cutoff) {
          window.localStorage.removeItem(key);
        }
      }
    }
  } catch (_error) {
    // Random ordering remains stable for the current page session.
  }
  return seed;
}

function mypageBuildDailyHistoryGrowth() {
  const api = window.cpiGrowthAchievements;
  if (!api?.buildDailyAchievements) return new Map();
  const events = mypagePlatform?.filterRecords(mypageState.updateHistoryRawEvents)
    ?? mypageState.updateHistoryRawEvents;
  if (!events.length) return new Map();
  return api.buildDailyAchievements({
    rows: mypageState.rows,
    records: [...mypageState.records.values()],
    events,
    featureNone: mypageFeatureNone,
    randomRank: (dateKey, family, categoryKey) => api.hashTieRank(
      mypageGetHistoryGrowthTieSeed(dateKey),
      family + "|" + categoryKey,
    ),
  });
}

function mypageGetVisibleHistoryGrowthItems(achievements, hasBestClearUpdate = false) {
  const items = Array.isArray(achievements) ? achievements : [];
  const displayItems = window.cpiGrowthAchievements?.selectDailyAchievements
    ? window.cpiGrowthAchievements.selectDailyAchievements(items, hasBestClearUpdate ? 1 : 0)
    : items;
  return [
    ...(hasBestClearUpdate
      ? [{ type: "best-clear", importance: "major", label: "ベストクリア更新！" }]
      : []),
    ...displayItems.map((achievement) => ({
      type: "achievement",
      importance: achievement.milestone.kind,
      label: achievement.label,
      value: achievement.milestone.value,
    })),
  ];
}

function mypageRenderHistoryGrowth(items) {
  if (!Array.isArray(items) || !items.length) return null;

  const panel = document.createElement("section");
  panel.className = "mypage-history__growth";
  panel.setAttribute("aria-label", "この日のランプ更新による進捗");

  const list = document.createElement("div");
  list.className = "mypage-history__growth-list";
  for (const item of items) {
    list.append(item.type === "best-clear"
      ? mypageRenderHistoryBestClearItem()
      : mypageRenderHistoryGrowthItem(item));
  }
  panel.append(list);
  return panel;
}

function mypageRenderHistoryBestClearItem() {
  const item = document.createElement("article");
  item.className = "mypage-history__growth-item mypage-history__growth-item--best-clear";
  item.dataset.importance = "major";

  const label = document.createElement("strong");
  label.className = "mypage-history__growth-label";
  label.textContent = "ベストクリア更新！";
  item.append(label);
  return item;
}

function mypageRenderHistoryGrowthItem(achievement) {
  const item = document.createElement("article");
  item.className = "mypage-history__growth-item";
  item.dataset.importance = achievement.importance;

  const label = document.createElement("strong");
  label.className = "mypage-history__growth-label";
  label.textContent = achievement.label;
  item.append(label);

  const result = document.createElement("p");
  result.className = "mypage-history__growth-result";
  result.textContent = achievement.value === 1
    ? "初クリア！"
    : achievement.value.toLocaleString("ja-JP") + "譜面達成！";
  item.append(result);
  return item;
}

function mypageGetHistoryPred(row, afterStatus) {
  const predKey = {
    easy: "easy_pred_skill",
    clear: "calibrated_pred_skill",
    hard: "hard_pred_skill",
  }[String(afterStatus ?? "").trim().toLowerCase()];
  return predKey ? mypageGetNumericValue(row?.[predKey]) : null;
}

function mypageGetHistoryEventPred(event) {
  const directPred = mypageGetNumericValue(event?.pred);
  if (directPred !== null) return directPred;
  const chartId = String(event?.chartId ?? "").trim();
  const row = mypageState.rowsByChartId.get(chartId);
  return row ? mypageGetHistoryPred(row, event?.afterStatus) : null;
}

function mypageCompareUpdateHistoryEvents(left, right) {
  const leftPred = mypageGetHistoryEventPred(left);
  const rightPred = mypageGetHistoryEventPred(right);
  if (leftPred === null && rightPred !== null) return 1;
  if (leftPred !== null && rightPred === null) return -1;
  if (leftPred !== null && rightPred !== null && leftPred !== rightPred) {
    return rightPred - leftPred;
  }

  const leftLevel = mypageGetNumericValue(left?.level);
  const rightLevel = mypageGetNumericValue(right?.level);
  if (leftLevel === null && rightLevel !== null) return 1;
  if (leftLevel !== null && rightLevel === null) return -1;
  if (leftLevel !== null && rightLevel !== null && leftLevel !== rightLevel) {
    return rightLevel - leftLevel;
  }

  return String(right?.changedAt ?? "").localeCompare(String(left?.changedAt ?? ""));
}

function mypageGetHistoryShareMarker(status) {
  return status === "hard"
    ? "🟥"
    : status === "clear"
      ? "🟦"
      : status === "easy"
        ? "🟩"
        : status === "assisted"
          ? "🟪"
          : "";
}

function mypageBuildHistoryShareUrl(dateKey, events, bestClearUpdateEvent, growthCards = []) {
  const statusCodes = { assisted: "a", easy: "e", clear: "c", hard: "h" };
  const counts = {};
  for (const event of Array.isArray(events) ? events : []) {
    const code = statusCodes[String(event?.afterStatus ?? "").trim().toLowerCase()];
    if (code) counts[code] = (counts[code] ?? 0) + 1;
  }
  const sorted = (Array.isArray(events) ? events : []).slice().sort(mypageCompareUpdateHistoryEvents);
  const bestEvent = sorted[0] ?? null;
  const toPayload = (event) => {
    const pred = mypageGetHistoryEventPred(event);
    return {
      i: String(event.chartId ?? ""),
      b: String(event.beforeStatus ?? "").trim().toLowerCase(),
      s: String(event.afterStatus ?? "").trim().toLowerCase(),
      p: pred === null ? null : Math.round(pred * 100) / 100,
    };
  };
  const history = window.cpiSharePayload?.history;
  const additional = history ? sorted.slice(1, history.limit)
    .map(event => history.encodeEntry(toPayload(event))).filter(Boolean) : [];
  const sharedGrowthCards = history?.encodeGrowthCard
    ? growthCards.map((card) => history.encodeGrowthCard(card)).filter(Boolean)
    : [];
  const payload = {
    d: String(dateKey ?? ""),
    c: counts,
    b: bestEvent ? toPayload(bestEvent) : null,
    u: bestEvent !== null && bestEvent === bestClearUpdateEvent ? 1 : 0,
    ...(additional.length ? { l: additional } : {}),
    ...(sharedGrowthCards.length ? { a: sharedGrowthCards } : {}),
  };
  try {
    return window.cpiSharePayload?.buildUrl?.("history", payload)
      ?? "https://cpi-next.com/mypage.html?utm_source=x&utm_medium=share&utm_campaign=mypage_history";
  } catch (_error) {
    return "https://cpi-next.com/mypage.html?utm_source=x&utm_medium=share&utm_campaign=mypage_history";
  }
}
function mypageBuildUpdateHistoryShareText(
  dateLabel,
  events,
  bestClearUpdateEvent,
  shareUrl = mypageBuildHistoryShareUrl("", events, bestClearUpdateEvent),
  growthCards = [],
) {
  const summaryCounts = new Map();
  for (const event of events) {
    const status = String(event?.afterStatus ?? "").trim().toLowerCase();
    summaryCounts.set(status, (summaryCounts.get(status) ?? 0) + 1);
  }

  const summary = ["assisted", "easy", "clear", "hard"]
    .filter((status) => summaryCounts.has(status))
    .map((status) => mypageGetHistoryShareMarker(status) + "+" + summaryCounts.get(status))
    .join(" / ");
  const bestEvent = events.slice().sort(mypageCompareUpdateHistoryEvents)[0] ?? null;
  const lines = ["《" + dateLabel + "の更新》 #CPINext", "", summary];

  const achievementLines = growthCards.slice(0, 2).map((card) => {
    const medal = card.importance === "major" ? "🥇" : "🥈";
    if (card.type === "best-clear") return medal + "ベストクリア更新！";
    const result = card.value === 1
      ? "初クリア！"
      : card.value.toLocaleString("ja-JP") + "譜面達成！";
    return medal + card.label + " " + result;
  });
  if (achievementLines.length) lines.push("", ...achievementLines);

  if (bestEvent) {
    const status = String(bestEvent.afterStatus ?? "").trim().toLowerCase();
    const marker = mypageGetHistoryShareMarker(status);
    const difficulty = mypageGetHistoryDifficulty(bestEvent);
    const title = window.cpiShareText.formatTitle(bestEvent.title).trim() || "譜面";
    const titleWithDifficulty = difficulty ? title + " [" + difficulty + "]" : title;
    const pred = mypageGetHistoryEventPred(bestEvent);
    lines.push(
      "",
      "最高クリア: " + (marker ? marker + " " : "") + titleWithDifficulty,
      "Pred: " + (pred === null ? "－" : pred.toFixed(2)),
    );
  }

  lines.push(
    "",
    shareUrl.replace("https://", "").replace("http://", ""),
  );
  return lines.join("\n");
}
function mypageRenderUpdateHistoryDay(
  dateKey,
  events,
  visibleEvents,
  isOpen,
  bestClearUpdateEvent,
  dailyGrowth,
) {
  const details = document.createElement("details");
  details.className = "mypage-history__day";
  details.dataset.cycleKey = dateKey;
  details.open = isOpen;

  const summary = document.createElement("summary");
  summary.className = "mypage-history__day-summary";

  const dateLabel = window.cpiUpdateHistory?.formatCycleDate?.(dateKey) ?? dateKey;
  const hasBestClearUpdate = Boolean(bestClearUpdateEvent && events.includes(bestClearUpdateEvent));
  const growthCards = mypageGetVisibleHistoryGrowthItems(dailyGrowth, hasBestClearUpdate);
  const summaryCounts = new Map();
  for (const event of events) {
    const status = String(event?.afterStatus ?? "").trim().toLowerCase();
    summaryCounts.set(status, (summaryCounts.get(status) ?? 0) + 1);
  }

  const date = document.createElement("span");
  date.className = "mypage-history__day-date";
  const dateMatch = String(dateLabel).match(/^(\d{4}-)(\d{1,2}-\d{1,2})$/);
  if (dateMatch) {
    const year = document.createElement("span");
    year.className = "mypage-history__day-date-year";
    year.textContent = dateMatch[1];
    const monthDay = document.createElement("span");
    monthDay.className = "mypage-history__day-date-month-day";
    monthDay.textContent = dateMatch[2];
    date.append(year, monthDay);
  } else {
    date.textContent = dateLabel;
  }

  const overview = document.createElement("span");
  overview.className = "mypage-history__day-overview";
  const overviewParts = [];
  for (const status of ["assisted", "easy", "clear", "hard"]) {
    const count = summaryCounts.get(status);
    if (!count) continue;
    const chip = mypageRenderHistoryStatus(status);
    chip.textContent = status === "hard" ? "HARD以上" : mypageGetHistoryStatusLabel(status);
    const overviewItem = document.createElement("span");
    overviewItem.className = "mypage-history__day-overview-item";
    const countLabel = document.createElement("strong");
    countLabel.className = "mypage-history__day-count";
    countLabel.textContent = "+" + count;
    overviewItem.append(chip, countLabel);
    overview.append(overviewItem);
    overviewParts.push(chip.textContent + "+" + count);
  }

  summary.setAttribute(
    "aria-label",
    dateLabel + (overviewParts.length ? " " + overviewParts.join(" ") : ""),
  );
  const shareButton = document.createElement("a");
  shareButton.className = "mypage-share__button mypage-history__share-button";
  shareButton.textContent = "Xで共有";
  const historyShareUrl = mypageBuildHistoryShareUrl(dateKey, events, bestClearUpdateEvent, growthCards);
  const historyShareText = mypageBuildUpdateHistoryShareText(
    dateLabel,
    events,
    bestClearUpdateEvent,
    historyShareUrl,
    growthCards,
  );
  shareButton.href = "https://x.com/intent/tweet?"
    + new URLSearchParams({ text: historyShareText }).toString();
  shareButton.target = "_blank";
  shareButton.rel = "noopener noreferrer";
  shareButton.setAttribute("aria-label", dateLabel + "の更新履歴をXで共有");
  summary.append(date, overview);

  const shareArea = document.createElement("div");
  shareArea.className = "mypage-history__share";

  const imageShareButton = document.createElement("button");
  imageShareButton.type = "button";
  imageShareButton.className = "mypage-share__button mypage-history__share-button mypage-history__image-share-button";
  imageShareButton.textContent = "画像で共有";
  imageShareButton.setAttribute("aria-label", dateLabel + "の更新履歴を画像で共有");
  imageShareButton.setAttribute("aria-haspopup", "dialog");
  imageShareButton.setAttribute("aria-controls", "mypageHistoryImageDialog");
  imageShareButton.addEventListener("click", async () => {
    if (imageShareButton.disabled) return;
    imageShareButton.disabled = true;
    try {
      await mypageOpenHistoryImageDialog({
        details,
        dateKey,
        dateLabel,
        events,
        bestClearUpdateEvent,
        xShareHref: shareButton.href,
        shareText: historyShareText,
      });
    } finally {
      imageShareButton.disabled = false;
    }
  });
  shareArea.append(shareButton, imageShareButton);

  const list = document.createElement("div");
  list.className = "mypage-history__day-events";
  list.append(...visibleEvents.map((event) => (
    mypageRenderUpdateHistoryEvent(event, event === bestClearUpdateEvent)
  )));
  const growthPanel = mypageRenderHistoryGrowth(growthCards);
  const children = [summary];
  if (growthPanel) children.push(growthPanel);
  children.push(shareArea, list);
  if (visibleEvents.length < events.length) {
    const moreButton = document.createElement("button");
    moreButton.type = "button";
    moreButton.className = "mypage-load-more mypage-history__more";
    moreButton.textContent = "さらに表示";
    moreButton.setAttribute("aria-label", dateLabel + "の更新履歴をさらに表示");
    moreButton.addEventListener("click", () => {
      const currentLimit = mypageState.historyVisibleLimits.get(dateKey) ?? visibleEvents.length;
      const nextLimit = Math.min(events.length, currentLimit + mypageHistoryPageSize);
      const nextEvents = events.slice(currentLimit, nextLimit);
      list.append(...nextEvents.map((event) => (
        mypageRenderUpdateHistoryEvent(event, event === bestClearUpdateEvent)
      )));
      mypageState.historyVisibleLimits.set(dateKey, nextLimit);
      if (nextLimit >= events.length) moreButton.remove();
    });
    children.push(moreButton);
  }
  details.append(...children);
  return details;
}

function mypageLoadHistoryImageRenderer() {
  if (typeof window.html2canvas === "function") {
    return Promise.resolve(window.html2canvas);
  }
  if (mypageHistoryImageRendererPromise) return mypageHistoryImageRendererPromise;

  mypageHistoryImageRendererPromise = (async () => {
    for (const renderer of mypageHistoryImageRendererUrls) {
      try {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = renderer.url;
          script.integrity = renderer.integrity;
          script.crossOrigin = "anonymous";
          script.referrerPolicy = "no-referrer";
          script.onload = () => {
            if (typeof window.html2canvas === "function") resolve();
            else reject(new Error("画像描画ライブラリを読み込めませんでした。"));
          };
          script.onerror = () => reject(new Error("画像描画ライブラリを読み込めませんでした。"));
          document.head.append(script);
        });
        return window.html2canvas;
      } catch (_error) {
        continue;
      }
    }
    throw new Error("画像描画ライブラリを読み込めませんでした。");
  })().catch((error) => {
    mypageHistoryImageRendererPromise = null;
    throw error;
  });
  return mypageHistoryImageRendererPromise;
}

function mypageCreateCaptureBrand(platform) {
  const brand = document.createElement("div");
  brand.className = "mypage-history-image-capture__brand";
  const logoGroup = document.createElement("div");
  logoGroup.className = "mypage-history-image-capture__logo-group";
  const logoImage = document.createElement("img");
  logoImage.className = "mypage-history-image-capture__logo-image";
  logoImage.src = "site-icon.jpg?v=20260904-2";
  logoImage.alt = "";
  logoImage.width = 36;
  logoImage.height = 36;
  const logo = document.createElement("span");
  logo.className = "mypage-history-image-capture__logo";
  logo.textContent = "CPI:Next";
  logoGroup.append(logoImage, logo);
  const platformLabel = document.createElement("span");
  platformLabel.className = "mypage-history-image-capture__platform";
  platformLabel.textContent = platform === "inf" ? "INFINITAS" : "AC";
  brand.append(logoGroup, platformLabel);
  return brand;
}

async function mypageCreateHistoryImageBlob({
  details,
  dateLabel,
  pageEvents,
  pageIndex,
  pageCount,
  totalEvents,
  bestClearUpdateEvent,
}) {
  const renderHtml = await mypageLoadHistoryImageRenderer();
  const platform = mypagePlatform?.platform === "inf" ? "inf" : "ac";
  const captureRoot = document.createElement("div");
  captureRoot.className = "mypage-history-image-capture mypage-history-panel";
  captureRoot.dataset.platform = platform;
  captureRoot.style.width = mypageHistoryImageWidth + "px";
  captureRoot.id = "mypageHistoryImageCapture";
  captureRoot.append(mypageCreateCaptureBrand(platform));

  const imageDay = details.cloneNode(true);
  imageDay.open = true;
  imageDay.classList.add("mypage-history__day--capture");
  imageDay.querySelectorAll(".mypage-history__growth").forEach((item) => item.remove());
  const captureDate = imageDay.querySelector(".mypage-history__day-date");
  if (captureDate) captureDate.textContent = dateLabel + "の更新";
  imageDay.querySelectorAll("details").forEach((item) => { item.open = true; });
  const eventList = imageDay.querySelector(".mypage-history__day-events");
  if (eventList) {
    const pageStart = pageIndex * mypageHistoryImagePageSize;
    const pageEnd = Math.min(totalEvents, pageStart + pageEvents.length);
    const pageLabel = document.createElement("p");
    pageLabel.className = "mypage-history-image-capture__page-label";
    pageLabel.textContent = totalEvents
      ? "更新 " + (pageStart + 1).toLocaleString("ja-JP") + "–" + pageEnd.toLocaleString("ja-JP")
        + " / " + totalEvents.toLocaleString("ja-JP") + "件"
      : "更新なし";
    imageDay.insertBefore(pageLabel, eventList);
    eventList.replaceChildren(...pageEvents.map((event) => (
      mypageRenderUpdateHistoryEvent(event, event === bestClearUpdateEvent)
    )));
  }
  imageDay.querySelectorAll(".mypage-history__share, .mypage-history__more, button").forEach((control) => control.remove());
  captureRoot.append(imageDay);
  document.body.append(captureRoot);

  try {
    if (document.fonts?.ready) {
      try { await document.fonts.ready; } catch (_error) { /* Use the available fallback font. */ }
    }
    await Promise.all([...captureRoot.querySelectorAll("img")].map((image) => (
      image.decode?.().catch(() => {}) ?? Promise.resolve()
    )));
    const canvas = await renderHtml(captureRoot, {
      backgroundColor: "#f1f5f9",
      logging: false,
      scale: mypageHistoryImageRenderScale,
      useCORS: true,
      onclone(clonedDocument) {
        const clonedRoot = clonedDocument.getElementById("mypageHistoryImageCapture");
        if (!clonedRoot) return;
        clonedRoot.style.visibility = "visible";
        clonedRoot.style.opacity = "1";
        clonedRoot.style.zIndex = "2147483647";
        clonedRoot.style.boxShadow = "none";
      },
    });
    const blob = await new Promise((resolve, reject) => {
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error("PNGを作成できませんでした。")), "image/png");
        return;
      }
      try {
        const data = canvas.toDataURL("image/png").split(",")[1];
        const binary = window.atob(data);
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
        resolve(new Blob([bytes], { type: "image/png" }));
      } catch (error) {
        reject(error);
      }
    });
    return {
      blob,
      platform,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
    };
  } finally {
    captureRoot.remove();
  }
}

function mypageSetHistoryImageDialogStatus(message, isError = false) {
  const status = mypageElements.historyImageDialogStatus;
  if (!status) return;
  status.textContent = message;
  status.dataset.state = isError ? "error" : "ready";
}

async function mypageOpenHistoryImageDialog({ details, dateKey, dateLabel, events, bestClearUpdateEvent, xShareHref, shareText }) {
  const dialog = mypageElements.historyImageDialog;
  if (!dialog) return;
  const preview = mypageElements.historyImagePreview;
  const previewFrame = mypageElements.historyImagePreviewFrame;
  const actions = mypageElements.historyImageDialogActions;
  const hint = mypageElements.historyImageDialogHint;
  const nativeShare = mypageElements.historyImageNativeShare;
  const copyButton = mypageElements.historyImageCopy;
  const downloadLink = mypageElements.historyImageDownload;
  const xPostLink = mypageElements.historyImageXPost;
  const pageCount = Math.max(1, Math.ceil(events.length / mypageHistoryImagePageSize));

  Object.assign(mypageHistoryImageShareState, {
    details,
    dateKey,
    dateLabel,
    events: events.slice(),
    bestClearUpdateEvent,
    xShareHref,
    shareText,
    pageIndex: 0,
    pageCount,
  });

  preview.hidden = true;
  previewFrame.hidden = true;
  preview.removeAttribute("src");
  actions.hidden = true;
  hint.hidden = true;
  nativeShare.hidden = true;
  copyButton.hidden = true;
  mypageElements.historyImagePager.hidden = pageCount <= 1;
  mypageElements.historyImagePrevious.disabled = true;
  mypageElements.historyImageNext.disabled = pageCount <= 1;
  mypageElements.historyImagePageLabel.textContent = "画像 1 / " + pageCount.toLocaleString("ja-JP");
  mypageSetHistoryImageDialogStatus("その日の更新履歴から画像を作成しています…");
  if (!dialog.open) dialog.showModal();

  await mypageRenderHistoryImagePage(0);
}

async function mypageRenderHistoryImagePage(pageIndex) {
  if (mypageHistoryImageShareState.isRendering) return;
  const {
    details,
    dateKey,
    dateLabel,
    events,
    bestClearUpdateEvent,
    xShareHref,
    shareText,
    pageCount,
  } = mypageHistoryImageShareState;
  if (!details || !pageCount) return;

  const normalizedPageIndex = Math.max(0, Math.min(pageCount - 1, pageIndex));
  const pageStart = normalizedPageIndex * mypageHistoryImagePageSize;
  const pageEvents = events.slice(pageStart, pageStart + mypageHistoryImagePageSize);
  const preview = mypageElements.historyImagePreview;
  const previewFrame = mypageElements.historyImagePreviewFrame;
  const actions = mypageElements.historyImageDialogActions;
  const hint = mypageElements.historyImageDialogHint;
  const nativeShare = mypageElements.historyImageNativeShare;
  const copyButton = mypageElements.historyImageCopy;
  const downloadLink = mypageElements.historyImageDownload;
  const xPostLink = mypageElements.historyImageXPost;

  mypageHistoryImageShareState.isRendering = true;
  mypageElements.historyImagePrevious.disabled = true;
  mypageElements.historyImageNext.disabled = true;
  preview.hidden = true;
  previewFrame.hidden = true;
  actions.hidden = true;
  mypageSetHistoryImageDialogStatus(
    "画像 " + (normalizedPageIndex + 1).toLocaleString("ja-JP") + " / " + pageCount.toLocaleString("ja-JP") + " を作成しています…",
  );
  try {
    const { blob, platform, pixelWidth, pixelHeight } = await mypageCreateHistoryImageBlob({
      details,
      dateLabel,
      pageEvents,
      pageIndex: normalizedPageIndex,
      pageCount,
      totalEvents: events.length,
      bestClearUpdateEvent,
    });
    if (mypageHistoryImageShareState.objectUrl) {
      URL.revokeObjectURL(mypageHistoryImageShareState.objectUrl);
    }
    const pageSuffix = pageCount > 1 ? "-p" + String(normalizedPageIndex + 1).padStart(2, "0") : "";
    const fileName = "cpi-next-update-" + platform + "-" + dateKey + pageSuffix + ".png";
    const objectUrl = URL.createObjectURL(blob);
    let file = null;
    try { file = new File([blob], fileName, { type: "image/png" }); } catch (_error) { /* The preview and save link still work. */ }
    Object.assign(mypageHistoryImageShareState, {
      blob,
      file,
      objectUrl,
      fileName,
      shareText,
      pageIndex: normalizedPageIndex,
    });

    preview.src = objectUrl;
    preview.alt = dateLabel + "の更新履歴、画像 " + (normalizedPageIndex + 1) + " / " + pageCount;
    preview.hidden = false;
    previewFrame.hidden = false;
    downloadLink.href = objectUrl;
    downloadLink.download = fileName;
    xPostLink.href = xShareHref;
    actions.hidden = false;
    hint.hidden = false;
    let canShareFile = false;
    try {
      canShareFile = Boolean(file)
        && typeof navigator.share === "function"
        && typeof navigator.canShare === "function"
        && navigator.canShare({ files: [file] });
    } catch (_error) {
      canShareFile = false;
    }
    nativeShare.hidden = !canShareFile;
    copyButton.hidden = !window.ClipboardItem || !navigator.clipboard?.write;
    mypageElements.historyImagePager.hidden = pageCount <= 1;
    mypageElements.historyImagePageLabel.textContent = "画像 "
      + (normalizedPageIndex + 1).toLocaleString("ja-JP") + " / " + pageCount.toLocaleString("ja-JP")
      + "（" + (events.length ? (pageStart + 1).toLocaleString("ja-JP") + "–"
        + Math.min(events.length, pageStart + pageEvents.length).toLocaleString("ja-JP") : "0")
      + " / " + events.length.toLocaleString("ja-JP") + "件）";
    mypageElements.historyImagePrevious.disabled = normalizedPageIndex <= 0;
    mypageElements.historyImageNext.disabled = normalizedPageIndex >= pageCount - 1;
    hint.textContent = pageCount > 1
      ? "1枚に10譜面ずつ表示しています。前後のページも個別に保存・共有できます。"
      : "画像を保存またはコピーしてから、Xの投稿画面に添付できます。";
    const isStressDemo = new URLSearchParams(window.location.search).get("demo") === "update-history-stress";
    const pixelSize = isStressDemo ? "（PNG " + pixelWidth + " × " + pixelHeight + " px）" : "";
    mypageSetHistoryImageDialogStatus("プレビューを確認して、共有方法を選んでください。" + pixelSize);
  } catch (error) {
    const isStressDemo = new URLSearchParams(window.location.search).get("demo") === "update-history-stress";
    const errorDetail = isStressDemo ? " (" + String(error?.message ?? error) + ")" : "";
    mypageSetHistoryImageDialogStatus(
      "画像を作成できませんでした。通信環境を確認して、もう一度お試しください。" + errorDetail,
      true,
    );
  } finally {
    mypageHistoryImageShareState.isRendering = false;
  }
}

function mypageBindHistoryImageDialog() {
  const dialog = mypageElements.historyImageDialog;
  if (!dialog) return;
  mypageElements.historyImageDialogClose.addEventListener("click", () => dialog.close());
  mypageElements.historyImagePrevious.addEventListener("click", () => {
    void mypageRenderHistoryImagePage(mypageHistoryImageShareState.pageIndex - 1);
  });
  mypageElements.historyImageNext.addEventListener("click", () => {
    void mypageRenderHistoryImagePage(mypageHistoryImageShareState.pageIndex + 1);
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  mypageElements.historyImageNativeShare.addEventListener("click", async () => {
    const { file } = mypageHistoryImageShareState;
    if (!file || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        files: [file],
        title: "CPI:Next 更新履歴",
        text: mypageHistoryImageShareState.shareText,
      });
    } catch (error) {
      if (error?.name !== "AbortError") {
        mypageSetHistoryImageDialogStatus("共有を開始できませんでした。画像を保存して共有してください。", true);
      }
    }
  });
  mypageElements.historyImageCopy.addEventListener("click", async () => {
    const { blob } = mypageHistoryImageShareState;
    if (!blob || !window.ClipboardItem || !navigator.clipboard?.write) return;
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
      mypageSetHistoryImageDialogStatus("画像をコピーしました。投稿先に貼り付けてください。");
    } catch (_error) {
      mypageSetHistoryImageDialogStatus("画像をコピーできませんでした。保存して共有してください。", true);
    }
  });
}

function mypageGetHistoryDifficulty(event) {
  const row = mypageState.rowsByChartId.get(String(event?.chartId ?? "").trim());
  const currentLabel = mypageDifficultyLabels[String(row?.difficulty ?? "").trim().toUpperCase()];
  if (currentLabel) return currentLabel;
  const value = String(event?.difficulty ?? "").trim().toUpperCase();
  const label = mypageDifficultyLabels[value] ?? value.replace(/^\[|\]$/g, "");
  return label;
}

function mypageGetHistoryStatusLabel(status) {
  return window.cpiUpdateHistory?.statusLabels?.[status] ?? mypageGetStatusLabel(status);
}

function mypageRenderHistoryStatus(status) {
  const normalized = window.cpiUpdateHistory?.statusLabels?.[status] ? status : "unregistered";
  const chip = document.createElement("span");
  chip.className = "mypage-history__status";
  chip.dataset.status = normalized;
  chip.textContent = mypageGetHistoryStatusLabel(normalized);
  return chip;
}

function mypageRenderUpdateHistoryEvent(event, showBestClearUpdate = false) {
  const article = document.createElement("article");
  article.className = "mypage-history__event";

  const body = document.createElement("div");
  body.className = "mypage-history__event-body";

  const songLine = document.createElement("div");
  songLine.className = "mypage-history__song-line";

  const difficultyLabel = mypageGetHistoryDifficulty(event);
  const difficultyValue = Object.keys(mypageDifficultyLabels)
    .find((value) => mypageDifficultyLabels[value] === difficultyLabel);
  const songChip = document.createElement("span");
  songChip.className = "mypage-history__song-chip " + (mypageDifficultyClasses[difficultyValue] ?? "");

  const title = document.createElement("a");
  title.className = "mypage-history__title";
  title.textContent = String(event?.title ?? "").trim() || "譜面";
  const chartId = String(event?.chartId ?? "").trim();
  if (/^\d+$/.test(chartId)) {
    title.href = mypageGetChartPageHref(chartId);
  } else {
    title.classList.add("is-unlinked");
  }

  songChip.append(title);
  if (difficultyLabel) {
    const difficulty = document.createElement("span");
    difficulty.className = "mypage-history__difficulty";
    difficulty.textContent = "[" + difficultyLabel + "]";
    songChip.append(document.createTextNode(" "), difficulty);
  }
  songLine.append(songChip);

  const levelPredLine = document.createElement("div");
  levelPredLine.className = "mypage-history__level-pred";

  const level = document.createElement("span");
  level.className = "mypage-history__level";
  level.textContent = String(event?.level ?? "").trim() ? "☆" + String(event.level).trim() : "☆";

  const pred = mypageGetHistoryEventPred(event);
  levelPredLine.append(level, document.createTextNode("　"));
  if (pred === null) {
    const predText = document.createElement("span");
    predText.className = "mypage-history__pred mypage-history__pred--missing";
    predText.textContent = "－";
    levelPredLine.append(predText);
  } else {
    const predMode = {
      easy: "easy",
      clear: "normal",
      hard: "hard",
    }[String(event?.afterStatus ?? "").trim().toLowerCase()] ?? "normal";
    const predBounds = mypageGetPredBounds(predMode);
    const predLabel = document.createElement("span");
    predLabel.className = "mypage-history__pred-label";
    predLabel.textContent = "Pred";
    const predValue = document.createElement("strong");
    predValue.className = "mypage-history__pred numeric-value numeric-value--pred";
    predValue.textContent = pred.toFixed(1);
    const predColor = getNumericScaleColor(pred, predBounds.min, predBounds.max);
    if (predColor) {
      predValue.style.setProperty("--numeric-color", predColor);
    }
    const predGroup = document.createElement("span");
    predGroup.className = "mypage-history__pred-group";
    predGroup.append(predLabel, predValue);
    levelPredLine.append(predGroup);
  }

  const bestClearUpdate = showBestClearUpdate
    ? Object.assign(document.createElement("div"), {
      className: "mypage-history__best-clear-update",
      textContent: "ベストクリア更新🎉",
    })
    : null;

  const transition = document.createElement("div");
  transition.className = "mypage-history__transition";
  transition.append(
    mypageRenderHistoryStatus(event?.beforeStatus),
    document.createTextNode("→"),
    mypageRenderHistoryStatus(event?.afterStatus),
  );

  body.append(songLine, levelPredLine);
  if (bestClearUpdate) body.append(bestClearUpdate);
  body.append(transition);
  article.append(body);
  return article;
}
function mypageTrackStateEvent() {
  if (mypageState.analyticsStateTracked || typeof window.cpiAnalytics?.track !== "function") {
    return;
  }
  const analysis = mypageGetAnalysis();
  const state = mypageState.records.size === 0
    ? "empty"
    : analysis.overallResult?.usedLogistic === true
      ? "ready"
      : "provisional";
  window.cpiAnalytics.track("mypage_state", {
    state,
    registered_count: mypageState.records.size,
  });
  mypageState.analyticsStateTracked = true;
}
const mypageDirtyTabs = new Set();

function mypageRenderActiveTab() {
  const tab = mypageState.activeTab;
  if (!mypageDirtyTabs.has(tab)) return;
  if (tab === "history") mypageRenderUpdateHistory();
  else if (tab === "summary") mypageRenderPredEstimate();
  else mypageRenderDetail();
  mypageDirtyTabs.delete(tab);
}

function mypageRender() {
  mypageUpdateMissingDataMessage();
  for (const tab of ["summary", "detail", "history"]) mypageDirtyTabs.add(tab);
  mypageRenderActiveTab();
}

function mypageRenderDetail() {
  mypageUpdateAdvancedSummary();
  const filteredRows = mypageGetVisibleRows();
  const visibleRows = filteredRows.slice(0, mypageState.visibleLimit);
  mypageUpdateRowCount(visibleRows.length);
  mypageRenderTable(visibleRows);
  mypageElements.loadMoreButton.hidden = visibleRows.length >= filteredRows.length;
  mypageUpdateTableOverflowState();
  mypageUpdateSortMarks();
}

function mypageCancelScheduledRender() {
  if (mypageState.renderTimer !== null) {
    window.clearTimeout(mypageState.renderTimer);
    mypageState.renderTimer = null;
  }
}

function mypageScheduleRender(delay = 60) {
  mypageCancelScheduledRender();
  mypageState.visibleLimit = mypagePageSize;
  mypageState.renderTimer = window.setTimeout(() => {
    mypageState.renderTimer = null;
    mypageRender();
  }, delay);
}

function mypageSetSort(key) {
  if (mypageState.sortKey === key) {
    mypageState.sortDir = mypageState.sortDir === "asc" ? "desc" : "asc";
  } else {
    mypageState.sortKey = key;
    mypageState.sortDir = "asc";
  }
  mypageState.visibleLimit = mypagePageSize;
  mypageCancelScheduledRender();
  mypageRender();
}

function mypageParseFilterNumber(value, fallback) {
  const numeric = mypageGetNumericValue(value);
  return numeric === null ? fallback : numeric;
}

function mypageClampBpm(value, fallback) {
  return Math.min(999, Math.max(0, mypageParseFilterNumber(value, fallback)));
}

function mypageUpdateBpmFilters() {
  mypageState.bpmMinFilter = mypageClampBpm(mypageElements.bpmMinFilter.value, 0);
  mypageState.bpmMaxFilter = mypageClampBpm(mypageElements.bpmMaxFilter.value, 999);
  mypageScheduleRender();
}

function mypageCommitBpmFilters() {
  mypageState.bpmMinFilter = mypageClampBpm(mypageElements.bpmMinFilter.value, 0);
  mypageState.bpmMaxFilter = mypageClampBpm(mypageElements.bpmMaxFilter.value, 999);
  mypageElements.bpmMinFilter.value = String(mypageState.bpmMinFilter);
  mypageElements.bpmMaxFilter.value = String(mypageState.bpmMaxFilter);
  mypageCancelScheduledRender();
  mypageRender();
}
function mypageCloseOtherFilterDetails(activeDetails) {
  document.querySelectorAll(".mypage-filter-details").forEach((details) => {
    if (details !== activeDetails) {
      details.open = false;
    }
  });
}

function mypageSetupFilterDetails() {
  document.querySelectorAll(".mypage-filter-details").forEach((details) => {
    details.addEventListener("toggle", () => {
      if (details.open) {
        mypageCloseOtherFilterDetails(details);
      }
    });
  });

  document.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof Element
      ? event.target
      : event.target?.parentElement;
    if (target?.closest("summary")) {
      return;
    }
    mypageCloseOtherFilterDetails(target?.closest(".mypage-filter-details") ?? null);
  });
}

function mypageUpdateScrollTopButton() {
  mypageElements.scrollTopButton.hidden = window.scrollY <= 0;
}

function mypageScrollToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function mypagePopulateFilters() {
  mypageFillValueFilter(
    "statusFilter",
    mypageStatuses,
    mypageElements.statusFilterSummary,
    mypageElements.statusFilterOptions,
  );
  mypageFillValueFilter(
    "levelFilter",
    mypageGetLevelOptions(),
    mypageElements.levelFilterSummary,
    mypageElements.levelFilterOptions,
  );
  mypageFillValueFilter(
    "difficultyFilter",
    mypageGetDifficultyOptions(),
    mypageElements.difficultyFilterSummary,
    mypageElements.difficultyFilterOptions,
  );
  mypageFillFeatureFilter();
}

function mypageSetActiveTab(tabName) {
  const activeTab = ["detail", "history"].includes(tabName) ? tabName : "summary";
  mypageState.activeTab = activeTab;
  const tabs = [
    [mypageElements.summaryTab, mypageElements.summaryPanel, activeTab === "summary"],
    [mypageElements.detailTab, mypageElements.detailPanel, activeTab === "detail"],
    [mypageElements.historyTab, mypageElements.historyPanel, activeTab === "history"],
  ];
  tabs.forEach(([tab, panel, active]) => {
    if (!tab || !panel) return;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
    tab.tabIndex = active ? 0 : -1;
    panel.hidden = !active;
    panel.setAttribute("aria-hidden", active ? "false" : "true");
  });
  mypageRenderActiveTab();
}
const mypageHistoryAchievementsPreferenceKey = "cpi-mypage-history-achievements-visible";

function mypageSetHistoryAchievementsVisible(visible, persist = true) {
  const enabled = Boolean(visible);
  const toggle = mypageElements.historyAchievementsToggle;
  const panel = mypageElements.historyPanel;
  if (!toggle || !panel) return;

  toggle.setAttribute("aria-checked", String(enabled));
  const state = toggle.querySelector(".mypage-history__display-state");
  if (state) state.textContent = enabled ? "ON" : "OFF";
  panel.classList.toggle("is-achievements-hidden", !enabled);

  if (persist) {
    try {
      window.localStorage.setItem(mypageHistoryAchievementsPreferenceKey, enabled ? "on" : "off");
    } catch (_error) {
      // Keep the selection for this page session when storage is unavailable.
    }
  }
}

function mypageSetupHistoryAchievementsToggle() {
  const toggle = mypageElements.historyAchievementsToggle;
  if (!toggle) return;

  let visible = true;
  try {
    visible = window.localStorage.getItem(mypageHistoryAchievementsPreferenceKey) !== "off";
  } catch (_error) {
    // The default is visible when storage is unavailable.
  }
  mypageSetHistoryAchievementsVisible(visible, false);
  toggle.addEventListener("click", () => {
    mypageSetHistoryAchievementsVisible(toggle.getAttribute("aria-checked") !== "true");
  });
}

function mypageBindEvents() {
  mypageSetupHistoryAchievementsToggle();
  mypageBindHistoryImageDialog();
  [mypageElements.summaryTab, mypageElements.detailTab, mypageElements.historyTab].forEach((tab) => {
    tab?.addEventListener("click", () => {
      mypageSetActiveTab(tab.dataset.mypageTab);
      const url = new URL(window.location.href);
      if (mypageState.activeTab === "summary") url.searchParams.delete("tab");
      else url.searchParams.set("tab", mypageState.activeTab);
      window.history.replaceState(null, "", url.href);
    });
  });
  mypageElements.statusDistributionDetailsButton.addEventListener("click", () => {
    mypageRenderStatusDistributionDetails();
    mypageElements.statusDistributionDialog.showModal();
  });
  mypageElements.statusDistributionDialogClose.addEventListener("click", () => {
    mypageElements.statusDistributionDialog.close();
  });
  mypageElements.statusDistributionDialog.addEventListener("click", (event) => {
    if (event.target === mypageElements.statusDistributionDialog) {
      mypageElements.statusDistributionDialog.close();
    }
  });
  mypageElements.highPredMore.addEventListener("click", () => {
    mypageState.highPredVisibleLimit += mypageRecommendationPageSize;
    mypageRender();
  });

  mypageElements.searchInput.addEventListener("input", () => {
    mypageState.query = mypageElements.searchInput.value;
    mypageScheduleRender(100);
  });

  mypageElements.bpmMinFilter.addEventListener("input", mypageUpdateBpmFilters);
  mypageElements.bpmMaxFilter.addEventListener("input", mypageUpdateBpmFilters);
  mypageElements.bpmMinFilter.addEventListener("blur", mypageCommitBpmFilters);
  mypageElements.bpmMaxFilter.addEventListener("blur", mypageCommitBpmFilters);
  mypageElements.includeUnregistered.addEventListener("change", () => {
    mypageState.includeUnregistered = mypageElements.includeUnregistered.checked;
    mypageRenderStatusDistribution();
  });
  mypageElements.includeUnowned.addEventListener("change", () => {
    mypageState.includeUnowned = mypageElements.includeUnowned.checked;
    mypageRenderStatusDistribution();
  });

  mypageElements.table.querySelectorAll("thead button[data-sort-key]").forEach((button) => {
    button.addEventListener("click", () => mypageSetSort(button.dataset.sortKey));
  });
  mypageElements.tableBody.addEventListener("pointerdown", (event) => {
    const select = event.target.closest?.(".mypage-status-select");
    mypagePrepareStatusSelect(select);
  });
  mypageElements.tableBody.addEventListener("focusin", (event) => {
    const select = event.target.closest?.(".mypage-status-select");
    mypagePrepareStatusSelect(select);
  });
  mypageElements.tableBody.addEventListener("change", mypageHandleStatusChange);
  mypageElements.tableBody.addEventListener("change", mypageHandleManualMemoChange);
  mypageElements.loadMoreButton.addEventListener("click", () => {
    mypageState.visibleLimit += mypagePageSize;
    mypageRender();
  });
  mypageElements.scrollTopButton.addEventListener("click", mypageScrollToTop);
  window.addEventListener("scroll", mypageUpdateScrollTopButton, { passive: true });
  window.addEventListener("resize", mypageUpdateTableOverflowState);
  const refreshFromStorage = () => {
    void mypageRefreshFromStorage();
  };
  window.addEventListener("cpi:status-changed", refreshFromStorage);
  window.addEventListener(mypagePlatform?.event("cpi:storage-changed") ?? "cpi:storage-changed", refreshFromStorage);
  window.addEventListener("pageshow", refreshFromStorage);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      refreshFromStorage();
    }
  });
  window.addEventListener("focus", refreshFromStorage);
  mypageUpdateScrollTopButton();
}

function mypageLoadRows() {
  const csvText = window.__CSV_BUNDLE__;
  if (typeof csvText !== "string") {
    throw new Error("データを読み込めませんでした。");
  }
  const rows = normalizeRows(csvText);
  if (!rows.length) {
    throw new Error("譜面データが空です。");
  }
  return mypagePlatform?.filterCharts(rows) ?? rows;
}

function mypageOpenDatabase() {
  return window.cpiStorage.open(mypagePlatform?.platform);
}
window.addEventListener(mypagePlatform?.event("cpi:storage-versionchange") ?? "cpi:storage-versionchange", () => {
  if (mypageState.db) {
    mypageOpenDatabase().then(database => { mypageState.db = database; }).catch(error => console.warn(error));
  }
});

function mypageReadAllRecords() {
  return new Promise((resolve, reject) => {
    const transaction = mypageState.db.transaction(mypageStoreName, "readonly");
    const request = transaction.objectStore(mypageStoreName).getAll();
    request.onsuccess = () => resolve(mypagePlatform?.filterRecords(request.result ?? []) ?? request.result ?? []);
    request.onerror = () => reject(request.error ?? new Error("記録を読み込めませんでした。"));
  });
}

function mypageCreateHistoryStressDemoEvents() {
  const statusGroups = [
    { afterStatus: "assisted", beforeStatus: "failed", difficulty: "HYPER", level: "10" },
    { afterStatus: "easy", beforeStatus: "failed", difficulty: "ANOTHER", level: "11" },
    { afterStatus: "clear", beforeStatus: "easy", difficulty: "HYPER", level: "11" },
    { afterStatus: "hard", beforeStatus: "clear", difficulty: "ANOTHER", level: "12" },
  ];
  const cycleKey = window.cpiUpdateHistory?.getDemoEvents?.()[0]?.cycleKey
    ?? new Date().toISOString().slice(0, 10);
  const baseTime = new Date(cycleKey + "T00:00:00.000Z").getTime();
  const events = [];
  statusGroups.forEach((group, groupIndex) => {
    for (let index = 1; index <= 1000; index += 1) {
      const sequence = groupIndex * 1000 + index;
      const sequenceLabel = String(sequence).padStart(4, "0");
      const titleVariant = sequence % 5;
      const title = [
        "A",
        "Short Fiction " + sequenceLabel,
        "A Fictional Song With a Medium-Length Name " + sequenceLabel,
        "長い架空曲名で折り返しを確認するためのタイトル " + sequenceLabel + " Extended Edition",
        "UnbrokenToken-" + "X".repeat(52) + "-" + sequenceLabel,
      ][titleVariant];
      events.push({
        id: "demo-stress-" + sequence,
        chartId: "demo-stress-" + sequence,
        cycleKey,
        changedAt: new Date(baseTime + sequence * 1000).toISOString(),
        beforeStatus: group.beforeStatus,
        afterStatus: group.afterStatus,
        source: "demo",
        title,
        difficulty: group.difficulty,
        level: group.level,
      });
    }
  });
  return events;
}

function mypageReadUpdateHistory(records = []) {
  if (!window.cpiUpdateHistory || !mypageState.db) return Promise.resolve([]);
  const demoMode = new URLSearchParams(window.location.search).get("demo");
  if (demoMode === "update-history-stress") {
    return Promise.resolve(mypageCreateHistoryStressDemoEvents());
  }
  if (demoMode === "update-history") {
    return Promise.resolve(window.cpiUpdateHistory.getDemoEvents());
  }
  return window.cpiUpdateHistory.cleanup(mypageState.db)
    .then(() => window.cpiUpdateHistory.backfillFromRecords(
      mypageState.db,
      records,
      mypageState.rowsByChartId,
    ))
    .then(() => window.cpiUpdateHistory.readEvents(mypageState.db));
}
function mypageReadAllManualMemos() {
  return new Promise((resolve, reject) => {
    const transaction = mypageState.db.transaction(mypageManualMemoStoreName, "readonly");
    const request = transaction.objectStore(mypageManualMemoStoreName).getAll();
    request.onsuccess = () => resolve(request.result ?? []);
    request.onerror = () => reject(request.error ?? new Error("手動メモを読み込めませんでした。"));
  });
}

function mypageWriteManualMemo(chartId, registered) {
  return new Promise((resolve, reject) => {
    if (!mypageState.db) {
      reject(new Error("ローカル保存を開けませんでした。"));
      return;
    }
    const transaction = mypageState.db.transaction(mypageManualMemoStoreName, "readwrite");
    const store = transaction.objectStore(mypageManualMemoStoreName);
    if (registered) {
      store.put({ chartId, updatedAt: new Date().toISOString() });
    } else {
      store.delete(chartId);
    }
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(
      transaction.error ?? new Error("手動メモを保存できませんでした。"),
    );
  });
}

function mypageApplyManualMemos(memos) {
  mypageState.manualMemoIds = new Set(
    (memos ?? [])
      .map((memo) => String(memo?.chartId ?? "").trim())
      .filter((chartId) => /^\d+$/.test(chartId)),
  );
}

function mypageWriteStatus(chartId, status, beforeStatus = null) {
  return new Promise((resolve, reject) => {
    if (!mypageState.db) {
      reject(new Error("ローカル保存を開けませんでした。"));
      return;
    }
    const normalizedChartId = String(chartId ?? "").trim();
    const previousStatus = beforeStatus
      ?? mypageState.records.get(normalizedChartId)?.status
      ?? "unregistered";
    const now = new Date();
    const hasHistory = Boolean(
      window.cpiUpdateHistory
      && mypageState.db.objectStoreNames.contains(mypageUpdateHistoryStoreName),
    );
    const stores = hasHistory
      ? [mypageStoreName, mypageUpdateHistoryStoreName]
      : [mypageStoreName];
    const transaction = mypageState.db.transaction(stores, "readwrite");
    const store = transaction.objectStore(mypageStoreName);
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
        snapshot: mypageState.rowsByChartId.get(normalizedChartId),
      }], { source: "mypage", changedAt: now, reconcileReverts: true });
    }
    transaction.oncomplete = () => {
      resolve();
      window.dispatchEvent(new CustomEvent("cpi:status-changed", {
        detail: { source: "mypage", chartId: normalizedChartId, status },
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
function mypageApplyRecords(records) {
  mypageState.records = new Map();
  for (const record of records) {
    const chartId = String(record?.chartId ?? record?.chart_id ?? "").trim();
    const status = String(record?.status ?? record?.clearType ?? "").trim().toLowerCase();
    if (/^\d+$/.test(chartId) && mypageStoredStatusValues.has(status)) {
      mypageState.records.set(chartId, { ...(record ?? {}), chartId, status });
    }
  }
  mypageInvalidateAnalysis();
}
async function mypageHandleStatusChange(event) {
  const select = event.target.closest?.(".mypage-status-select");
  if (!select || !mypageStatusValues.has(select.value)) {
    return;
  }

  const chartId = select.dataset.chartId;
  const previousStatus = mypageState.records.get(chartId)?.status ?? "unregistered";
  const status = select.value;
  select.disabled = true;
  try {
    await mypageWriteStatus(chartId, status);
    window.cpiAnalytics?.track("status_change", { source: "mypage" });
    if (status === "unregistered") {
      mypageState.records.delete(chartId);
    } else {
      mypageState.records.set(chartId, {
        chartId,
        status,
        updatedAt: new Date().toISOString(),
      });
    }
    mypageUpdateStatusSelect(select);
    const row = mypageState.rowsByChartId.get(chartId);
    const currentPredCell = select.closest("tr")?.querySelector(".mypage-current-pred");
    if (row && currentPredCell) currentPredCell.outerHTML = mypageRenderCurrentPredCell(row, status);
    mypageInvalidateAnalysis();
    mypageRender();
    mypageSetMessage("記録を保存しました。");
    window.cpiStatusToast?.show({
      onUndo: async () => {
        await mypageWriteStatus(chartId, previousStatus, status);
        if (previousStatus === "unregistered") {
          mypageState.records.delete(chartId);
        } else {
          mypageState.records.set(chartId, {
            chartId,
            status: previousStatus,
            updatedAt: new Date().toISOString(),
          });
        }
        mypageInvalidateAnalysis();
        mypageRender();
        mypageSetMessage("記録を元に戻しました。");
      },
    });
  } catch (error) {
    select.value = previousStatus;
    mypageUpdateStatusSelect(select);
    mypageCompactStatusSelect(select);
    mypageSetMessage(error.message || "記録を保存できませんでした。");
  } finally {
    select.disabled = false;
  }
}
async function mypageHandleManualMemoChange(event) {
  const checkbox = event.target.closest?.(".mypage-memo-checkbox");
  if (!checkbox) {
    return;
  }

  const chartId = String(checkbox.dataset.chartId ?? "").trim();
  const row = mypageState.rowsByChartId.get(chartId);
  if (!row || !mypageState.db) {
    checkbox.checked = false;
    return;
  }

  const previousValue = mypageState.manualMemoIds.has(chartId);
  const nextValue = checkbox.checked;
  checkbox.disabled = true;
  try {
    await mypageWriteManualMemo(chartId, nextValue);
    if (nextValue) {
      mypageState.manualMemoIds.add(chartId);
    } else {
      mypageState.manualMemoIds.delete(chartId);
    }
    const action = nextValue ? "手動メモから削除" : "手動メモに登録";
    checkbox.setAttribute("aria-label", row.title + "を" + action);
    checkbox.title = action;
  } catch (error) {
    checkbox.checked = previousValue;
    const action = previousValue ? "手動メモから削除" : "手動メモに登録";
    checkbox.setAttribute("aria-label", row.title + "を" + action);
    checkbox.title = action;
    mypageSetMessage(error.message || "手動メモを保存できませんでした。");
  } finally {
    checkbox.disabled = false;
  }
}

function mypageSetMessage(message) {
  mypageElements.message.textContent = message;
  mypageElements.message.hidden = !message;
}

let mypageInitialLoadComplete = false;

async function mypageRefreshFromStorage(options = {}) {
  if (!options.initial && !mypageInitialLoadComplete) return;
  if (!mypageState.db) {
    return;
  }
  if (mypageState.storageRefreshPromise) {
    return mypageState.storageRefreshPromise;
  }
  mypageState.storageRefreshPromise = mypageOpenDatabase().then(database => {
    mypageState.db = database;
    return Promise.all([
    mypageReadAllRecords(),
    mypageReadAllManualMemos(),
    ]);
  })
    .then(([records, memos]) => {
      mypageApplyRecords(records);
      mypageApplyManualMemos(memos);
      return mypageReadUpdateHistory(records);
    })
    .then((updateHistory) => {
      mypageApplyUpdateHistory(updateHistory);
      mypageRender();
    })    .catch((error) => {
      if (options.initial) throw error;
      mypageSetMessage(error.message || "記録を読み込めませんでした。");
    })
    .finally(() => {
      mypageState.storageRefreshPromise = null;
    });
  return mypageState.storageRefreshPromise;
}
function mypageInitializeElements() {
  mypageElements.searchInput = document.getElementById("mypageSearchInput");
  mypageElements.statusFilterSummary = document.getElementById("mypageStatusFilterSummary");
  mypageElements.statusFilterOptions = document.getElementById("mypageStatusFilterOptions");
  mypageElements.levelFilterSummary = document.getElementById("mypageLevelFilterSummary");
  mypageElements.levelFilterOptions = document.getElementById("mypageLevelFilterOptions");
  mypageElements.difficultyFilterSummary = document.getElementById("mypageDifficultyFilterSummary");
  mypageElements.difficultyFilterOptions = document.getElementById("mypageDifficultyFilterOptions");
  mypageElements.featureFilterSummary = document.getElementById("mypageFeatureFilterSummary");
  mypageElements.featureFilterOptions = document.getElementById("mypageFeatureFilterOptions");
  mypageElements.bpmMinFilter = document.getElementById("mypageBpmMinFilter");
  mypageElements.bpmMaxFilter = document.getElementById("mypageBpmMaxFilter");
  mypageElements.advancedFilterSummary = document.getElementById("mypageAdvancedFilterSummary");
  mypageElements.table = document.getElementById("mypageTable");
  mypageElements.tableBody = document.getElementById("mypageTableBody");
  mypageElements.tableShell = document.getElementById("mypageTableShell");
  mypageElements.rowCount = document.getElementById("mypageRowCount");
  mypageElements.loadMoreButton = document.getElementById("mypageLoadMoreButton");
  mypageElements.scrollTopButton = document.getElementById("mypageScrollTopButton");
  mypageElements.message = document.getElementById("mypageMessage");
  mypageElements.missingDataMessage = document.getElementById("mypageMissingDataMessage");
  mypageElements.predEstimate = document.getElementById("mypagePredEstimate");
  mypageElements.statusDistributionChart = document.getElementById("mypageStatusDistributionChart");
  mypageElements.statusDistributionLegend = document.getElementById("mypageStatusDistributionLegend");
  mypageElements.statusDistributionDetailsButton = document.getElementById("mypageStatusDistributionDetailsButton");
  mypageElements.statusDistributionDialog = document.getElementById("mypageStatusDistributionDialog");
  mypageElements.statusDistributionDialogClose = document.getElementById("mypageStatusDistributionDialogClose");
  mypageElements.statusDistributionTableShell = document.getElementById("mypageStatusDistributionTableShell");
  mypageElements.featureResult = document.getElementById("mypageFeatureResult");
  mypageElements.featureBars = document.getElementById("mypageFeatureBars");
  mypageElements.includeUnregistered = document.getElementById("mypageIncludeUnregistered");
  mypageElements.includeUnowned = document.getElementById("mypageIncludeUnowned");
  mypageElements.predEstimateNote = document.getElementById("mypagePredEstimateNote");
  mypageElements.predLampEstimates = document.getElementById("mypagePredLampEstimates");
  mypageElements.summaryTab = document.getElementById("mypageSummaryTab");
  mypageElements.detailTab = document.getElementById("mypageDetailTab");
  mypageElements.historyTab = document.getElementById("mypageHistoryTab");
  mypageElements.historyPanel = document.getElementById("mypageHistoryPanel");
  mypageElements.historyAchievementsToggle = document.getElementById("mypageHistoryAchievementsToggle");
  mypageElements.historyMessage = document.getElementById("mypageHistoryMessage");
  mypageElements.historyEvents = document.getElementById("mypageHistoryEvents");
  mypageElements.historyImageDialog = document.getElementById("mypageHistoryImageDialog");
  mypageElements.historyImageDialogClose = document.getElementById("mypageHistoryImageDialogClose");
  mypageElements.historyImageDialogStatus = document.getElementById("mypageHistoryImageDialogStatus");
  mypageElements.historyImagePreviewFrame = document.getElementById("mypageHistoryImagePreviewFrame");
  mypageElements.historyImagePreview = document.getElementById("mypageHistoryImagePreview");
  mypageElements.historyImagePager = document.getElementById("mypageHistoryImagePager");
  mypageElements.historyImagePrevious = document.getElementById("mypageHistoryImagePrevious");
  mypageElements.historyImageNext = document.getElementById("mypageHistoryImageNext");
  mypageElements.historyImagePageLabel = document.getElementById("mypageHistoryImagePageLabel");
  mypageElements.historyImageDialogActions = document.getElementById("mypageHistoryImageDialogActions");
  mypageElements.historyImageDialogHint = document.getElementById("mypageHistoryImageDialogHint");
  mypageElements.historyImageNativeShare = document.getElementById("mypageHistoryImageNativeShare");
  mypageElements.historyImageCopy = document.getElementById("mypageHistoryImageCopy");
  mypageElements.historyImageDownload = document.getElementById("mypageHistoryImageDownload");
  mypageElements.historyImageXPost = document.getElementById("mypageHistoryImageXPost");
  mypageElements.summaryPanel = document.getElementById("mypageSummaryPanel");
  mypageElements.detailPanel = document.getElementById("mypageDetailPanel");
  mypageElements.highPredCards = document.getElementById("mypageHighPredCards");
  mypageElements.highPredMore = document.getElementById("mypageHighPredMore");
  mypageElements.highPredMessage = document.getElementById("mypageHighPredMessage");
  mypageElements.updateTargetCards = document.getElementById("mypageUpdateTargetCards");
  mypageElements.updateTargetMessage = document.getElementById("mypageUpdateTargetMessage");
  mypageElements.shareButton = document.getElementById("mypageShareButton");
  mypageElements.shareButtonTop = document.getElementById("mypageShareButtonTop");
}

async function mypageInitialize() {
  mypageInitializeElements();
  mypageSetupFilterDetails();

  try {
    mypageState.rows = mypageLoadRows();
    mypageState.rowsByChartId = new Map(
      mypageState.rows.map((row) => [String(row.chart_id ?? "").trim(), row]),
    );
    const predRange = mypageGetNumericExtremes(
      mypageState.rows,
      "calibrated_pred_skill",
      0,
      999,
    );
    mypageState.predDataMin = predRange.min;
    mypageState.predDataMax = predRange.max;
    mypagePopulateFilters();
    mypageBindEvents();
    mypageSetActiveTab(new URLSearchParams(window.location.search).get("tab"));
  } catch (error) {
    window.cpiPageLoading?.fail(error.message || "マイページを初期化できませんでした。");
    return;
  }

  try {
    mypageState.db = await mypageOpenDatabase();
    await mypageRefreshFromStorage({ initial: true });
    mypageInitialLoadComplete = true;
    window.cpiPageLoading?.ready();
    mypageTrackStateEvent();
  } catch (error) {
    window.cpiPageLoading?.fail(error.message || "記録を読み込めませんでした。");
  }
}

document.addEventListener("DOMContentLoaded", mypageInitialize);
