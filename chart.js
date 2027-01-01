const chartDatabaseName = "cpi-next-clear-status";

const chartStatusStoreName = "chart-statuses";
const chartManualMemoStoreName = "manual-targets";
const chartDailyTargetsStoreName = "daily-targets";
const chartUpdateHistoryStoreName = "status-update-events";
const chartState = {
  chartId: "",
  manualMemo: false,
  manualMemoBusy: false,
  manualMemoLoadVersion: 0,
  optionMemos: new Set(),
  optionMemoReady: false,
  optionMemoBusy: false,
  currentStatus: "unregistered",
  statusPlatform: "ac",
  statusReady: false,
  statusBusy: false,
  statusLoadVersion: 0,
  statusRefreshPending: false,
  predRows: null,
  predRow: null,
  predPositions: null,
  predNumericScales: null,
  predHistogramResizeTimer: null,
  selectedPredMode: "normal",
  personalAnalysis: null,
  personalAnalysisPlatform: "",
  personalAnalysisVersion: 0,
};

const chartDifficultyCycle = ["NORMAL", "HYPER", "ANOTHER", "LEGGENDARIA"];

const chartDifficultyLabels = {
  NORMAL: "N",
  HYPER: "H",
  ANOTHER: "A",
  LEGGENDARIA: "L",
};

const chartDifficultyClasses = {
  NORMAL: "difficulty--normal",
  HYPER: "difficulty--hyper",
  ANOTHER: "difficulty--another",
  LEGGENDARIA: "difficulty--leggendaria",
};

const chartFeatureDescriptions = {
  "特徴なし": "既定の譜面特徴に強く当てはまらない譜面です。",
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
const chartEntityDecoder = document.createElement("textarea");

function parseChartCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const ch = text[i];

    if (inQuotes) {
      if (ch === "\"" && text[i + 1] === "\"") {
        cell += "\"";
        i += 1;
      } else if (ch === "\"") {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === "\"") {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (code === 13 || code === 10) {
      if (code === 13 && text.charCodeAt(i + 1) === 10) {
        i += 1;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  rows.push(row);

  if (
    rows.length > 1 &&
    rows[rows.length - 1].length === 1 &&
    rows[rows.length - 1][0] === "" &&
    (text.charCodeAt(text.length - 1) === 10 || text.charCodeAt(text.length - 1) === 13)
  ) {
    rows.pop();
  }

  return rows;
}

function decodeChartEntities(value) {
  chartEntityDecoder.innerHTML = value;
  return chartEntityDecoder.value;
}

function normalizeChartTitle(value) {
  const decoded = decodeChartEntities(value);
  const stripped = decoded.replace(/<\/?[A-Za-z][^>]*>/g, "");
  return decodeChartEntities(stripped);
}

function getChartRows(csvText) {
  const parsed = parseChartCsv(csvText);
  const headers = parsed.shift().map((value) => value.trim());
  const headerIndex = new Map(headers.map((header, index) => [header, index]));
  const requiredHeaders = [
    "chart_id",
    "title",
    "difficulty",
    "original_level",
    "easy_pred_skill",
    "calibrated_pred_skill",
    "hard_pred_skill",
    "bpm_min",
    "bpm_max",
    "features",
  ];

  for (const header of requiredHeaders) {
    if (!headerIndex.has(header)) {
      throw new Error("Missing required column: " + header);
    }
  }

  return parsed.map((cells) => ({
    chart_id: (cells[headerIndex.get("chart_id")] ?? "").trim(),
    title: normalizeChartTitle((cells[headerIndex.get("title")] ?? "").trim()),
    officialVersion: (cells[headerIndex.get("official_version")] ?? "").trim(),
    difficulty: (cells[headerIndex.get("difficulty")] ?? "").trim(),
    original_level: (cells[headerIndex.get("original_level")] ?? "").trim(),
    easy_pred_skill: (cells[headerIndex.get("easy_pred_skill")] ?? "").trim(),
    calibrated_pred_skill: (cells[headerIndex.get("calibrated_pred_skill")] ?? "").trim(),
    hard_pred_skill: (cells[headerIndex.get("hard_pred_skill")] ?? "").trim(),
    bpm_min: (cells[headerIndex.get("bpm_min")] ?? "").trim(),
    bpm_max: (cells[headerIndex.get("bpm_max")] ?? "").trim(),
    features: (cells[headerIndex.get("features")] ?? "").trim(),
    platforms: (cells[headerIndex.get("platforms")] ?? "").trim().toLowerCase(),
    url: headerIndex.has("url") ? (cells[headerIndex.get("url")] ?? "").trim() : "",
  }));
}

const chartPredModes = {
  easy: { key: "easy_pred_skill", label: "イージーPred" },
  normal: { key: "calibrated_pred_skill", label: "CLEAR Pred" },
  hard: { key: "hard_pred_skill", label: "ハードPred" },
};
const chartFeatureNames = ["同時押し", "単鍵ラッシュ", "物量", "連打", "連皿", "皿複合", "チャージノート", "BPM変化", "ラスト難"];

function getChartPredValue(row, mode = "normal") {
  return row?.[chartPredModes[mode]?.key ?? chartPredModes.normal.key] ?? "";
}
function formatChartPred(value) {
  const numeric = toFiniteChartNumber(value);
  return Number.isFinite(numeric) ? (Math.round(numeric * 100) / 100).toFixed(2) : "—";
}

function getChartNumericScale(rows, mode = "normal") {
  const values = [...rows]
    .map((row) => toFiniteChartNumber(getChartPredValue(row, mode)))
    .filter((value) => value !== null);
  return values.length
    ? { min: Math.min(...values), max: Math.max(...values) }
    : null;
}

function getChartNumericScaleColor(value, scale) {
  const numeric = toFiniteChartNumber(value);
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

function hslToRgbString(hue, saturation, lightness) {
  const normalizedHue = ((hue % 360) + 360) % 360;
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const sector = normalizedHue / 60;
  const x = chroma * (1 - Math.abs((sector % 2) - 1));
  const rgb = sector < 1 ? [chroma, x, 0]
    : sector < 2 ? [x, chroma, 0]
      : sector < 3 ? [0, chroma, x]
        : sector < 4 ? [0, x, chroma]
          : sector < 5 ? [x, 0, chroma]
            : [chroma, 0, x];
  const match = l - chroma / 2;
  return "rgb(" + rgb.map((channel) => Math.round((channel + match) * 255)).join(", ") + ")";
}
function getChartNumericColorStyle(value, scale) {
  const color = getChartNumericScaleColor(value, scale);
  return color ? ' style="--numeric-color:' + color + '"' : "";
}
function setChartNumericColor(element, value, scale) {
  const color = getChartNumericScaleColor(value, scale);
  if (color) {
    element.style.setProperty("--numeric-color", color);
  } else {
    element.style.removeProperty("--numeric-color");
  }
}
function toFiniteChartNumber(value) {
  const text = String(value ?? "").trim();
  if (!text) {
    return null;
  }
  const numeric = Number(text);
  return Number.isFinite(numeric) ? numeric : null;
}

const chartHistogramFineStepWidth = 520;

function getChartHistogramBinStep() {
  const predBlock = document.querySelector(".chart-detail__pred-card");
  const width = predBlock?.getBoundingClientRect().width ?? 0;
  return width >= chartHistogramFineStepWidth ? 0.05 : 0.1;
}

function getChartPredPosition(row, rows, mode = "normal", binStep = 0.1) {
  const targetPred = toFiniteChartNumber(getChartPredValue(row, mode));
  if (targetPred === null) {
    return null;
  }

  const binScale = Math.round(1 / binStep);

  const levelPreds = rows
    .filter((item) => item.original_level === row.original_level)
    .map((item) => toFiniteChartNumber(getChartPredValue(item, mode)))
    .filter((value) => value !== null);

  if (!levelPreds.length) {
    return null;
  }

  const counts = new Map();
  levelPreds.forEach((value) => {
    const bin = Math.round(value * binScale) / binScale;
    counts.set(bin, (counts.get(bin) ?? 0) + 1);
  });

  const minBin = Math.floor(Math.min(...levelPreds) * binScale);
  const maxBin = Math.ceil(Math.max(...levelPreds) * binScale);
  const histogram = [];
  for (let bin = minBin; bin <= maxBin; bin += 1) {
    const value = bin / binScale;
    histogram.push({ value, count: counts.get(value) ?? 0 });
  }

  const percentile = Math.round(
    (levelPreds.filter((value) => value <= targetPred).length / levelPreds.length) * 1000,
  ) / 10;
  return {
    targetPred,
    targetBin: Math.round(targetPred * binScale) / binScale,
    percentile,
    min: minBin / binScale,
    max: maxBin / binScale,
    maxCount: Math.max(...histogram.map((item) => item.count)),
    histogram,
  };
}

function getChartPredPercentileDisplay(predPosition) {
  if (!predPosition) {
    return null;
  }

  const side = predPosition.percentile < 50 ? "下位" : "上位";
  const percentage = predPosition.percentile < 50 ? predPosition.percentile : 100 - predPosition.percentile;
  const rounded = Math.round(percentage * 10) / 10;
  return {
    side,
    percentage: rounded < 10 ? rounded.toFixed(1) : String(Math.round(rounded)),
  };
}

function formatChartPredPercentile(predPosition, row) {
  const display = getChartPredPercentileDisplay(predPosition);
  if (!display) {
    return "";
  }

  return "（☆" + row.original_level + display.side + display.percentage + "%）";
}

function formatChartAxisValue(value) {
  return Number.isFinite(value) ? value.toFixed(2) : "";
}

function renderChartHistogramAxis(predPosition, numericScale, axisId) {
  const axis = document.getElementById(axisId);
  const range = predPosition.max - predPosition.min;
  if (!axis || !Number.isFinite(range) || range <= 0) {
    if (axis) {
      axis.textContent = "";
    }
    return;
  }

  const firstTick = Math.ceil(predPosition.min - 1e-9);
  const lastTick = Math.floor(predPosition.max + 1e-9);
  const labels = [];
  for (let value = firstTick; value <= lastTick; value += 1) {
    const position = ((value - predPosition.min) / range) * 100;
    let edgeClass = "";
    if (position <= 0) {
      edgeClass = " chart-pred-position__axis-label--start";
    } else if (position >= 100) {
      edgeClass = " chart-pred-position__axis-label--end";
    }
    const color = getChartNumericScaleColor(value, numericScale);
    const colorStyle = color ? ' --numeric-color:' + color + ';' : '';
    labels.push('<span class="chart-pred-position__axis-label' + edgeClass + '" style="left:' + position.toFixed(2) + '%;' + colorStyle + '">' + formatChartAxisValue(value) + "</span>");
  }
  axis.innerHTML = labels.join("");
}

function renderChartPredPosition(predPositions, row, numericScales) {
  const container = document.getElementById("chartPredPosition");
  if (!container) {
    return;
  }

  let hasVisiblePosition = false;
  Object.keys(chartPredModes).forEach((mode) => {
    const position = predPositions[mode];
    const positionRow = container.querySelector('[data-chart-pred-position-mode="' + mode + '"]');
    const valueElement = document.getElementById("chartPredPositionValue" + (mode === "normal" ? "Normal" : mode === "easy" ? "Easy" : "Hard"));
    const percentileElement = document.getElementById("chartPredPositionPercentile" + (mode === "normal" ? "Normal" : mode === "easy" ? "Easy" : "Hard"));
    if (!positionRow) {
      return;
    }
    positionRow.hidden = mode !== chartState.selectedPredMode;
    if (!position) {
      if (mode === chartState.selectedPredMode) hasVisiblePosition = true;
      if (valueElement) {
        valueElement.textContent = "—";
        valueElement.style.removeProperty("--numeric-color");
      }
      if (percentileElement) percentileElement.textContent = "Pred未算出";
      const histogram = positionRow.querySelector(".chart-pred-histogram");
      if (histogram) histogram.hidden = true;
      const axis = positionRow.querySelector(".chart-pred-position__axis");
      if (axis) axis.hidden = true;
      return;
    }

    hasVisiblePosition = true;
    if (valueElement) {
      valueElement.textContent = formatChartPred(position.targetPred);
      setChartNumericColor(valueElement, position.targetPred, numericScales[mode]);
    }
    if (percentileElement) percentileElement.textContent = formatChartPredPercentile(position, row);

    const histogram = document.getElementById("chartPredHistogram" + (mode === "normal" ? "Normal" : mode === "easy" ? "Easy" : "Hard"));
    const axisId = "chartPredHistogramAxis" + (mode === "normal" ? "Normal" : mode === "easy" ? "Easy" : "Hard");
    if (!histogram) {
      return;
    }
    histogram.hidden = false;
    const axis = document.getElementById(axisId);
    if (axis) axis.hidden = false;
    const bars = position.histogram.map((item) => {
      const height = item.count === 0 ? 0 : Math.max(4, (item.count / position.maxCount) * 100);
      const currentClass = item.value === position.targetBin ? " chart-pred-histogram__bar--current" : "";
      return '<span class="chart-pred-histogram__bar' + currentClass + '" style="height:' + height.toFixed(2) + '%" title="Pred ' + item.value.toFixed(2) + ': ' + item.count + '譜面"></span>';
    }).join("");

    histogram.innerHTML = bars;
    histogram.setAttribute("aria-label", "同じ☆" + row.original_level + "内の" + chartPredModes[mode].label + "分布。現在の" + chartPredModes[mode].label + "は" + formatChartPred(position.targetPred) + "です。");
    renderChartHistogramAxis(position, numericScales[mode], axisId);
  });

  container.hidden = !hasVisiblePosition;
}

function chartRenderPredChoices() {
  const container = document.getElementById("chartPredChoices");
  const row = chartState.predRow;
  if (!container || !row) return;
  const labels = { easy: "EASY", normal: "CLEAR", hard: "HARD" };
  const colors = { easy: "#168d7e", normal: "#3167cf", hard: "#df5967" };
  container.innerHTML = Object.keys(chartPredModes).map(mode => {
    const value = toFiniteChartNumber(getChartPredValue(row, mode));
    const position = chartState.predPositions?.[mode];
    const selected = mode === chartState.selectedPredMode;
    const formatted = value === null ? "未算出" : formatChartPred(value);
    const pale = { easy: "#eaf8f2", normal: "#eaf0ff", hard: "#fff0f1" }[mode];
    const percentile = getChartPredPercentileDisplay(position);
    const rankLabel = percentile
      ? "☆" + row.original_level + percentile.side + percentile.percentage + "%"
      : "Pred未算出";
    return '<button type="button" class="chart-detail__pred-choice' + (selected ? " is-selected" : "")
      + '" data-chart-pred-choice="' + mode + '" aria-pressed="' + selected + '" style="--gauge-color:' + colors[mode] + ';--gauge-pale:' + pale + '">'
      + '<span class="chart-detail__pred-choice-name">' + labels[mode] + '</span><strong class="numeric-value numeric-value--pred">' + formatted + '</strong>'
      + '<span class="chart-detail__pred-choice-rank">' + escapeChartHtml(rankLabel) + '</span></button>';
  }).join("");
  container.querySelectorAll("[data-chart-pred-choice]").forEach(button => {
    button.addEventListener("click", () => {
      chartState.selectedPredMode = button.dataset.chartPredChoice;
      renderChartPredHistogramsForCurrentWidth();
      chartRenderPersonalGraph();
    });
  });
  const selectedLabel = labels[chartState.selectedPredMode] ?? labels.normal;
  const personalModeLabel = document.getElementById("chartPersonalModeLabel");
  if (personalModeLabel) {
    personalModeLabel.textContent = selectedLabel;
    personalModeLabel.style.setProperty("--gauge-color", colors[chartState.selectedPredMode] ?? colors.normal);
  }
}

function chartGraphText(x, y, value, size = 13, color = "#243b57", weight = 500, anchor = "start") {
  return '<text x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" font-size="' + size + '" fill="' + color
    + '" font-weight="' + weight + '" text-anchor="' + anchor + '" dominant-baseline="central">' + escapeChartHtml(value) + "</text>";
}

function chartGraphLine(x1, y1, x2, y2, color = "#d9e4ef", width = 1) {
  return '<line x1="' + x1.toFixed(2) + '" y1="' + y1.toFixed(2) + '" x2="' + x2.toFixed(2) + '" y2="' + y2.toFixed(2)
    + '" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round"/>';
}

function chartPositionSvg(width, height, content, label) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="'
    + escapeChartHtml(label) + '"><title>' + escapeChartHtml(label) + '</title>' + content + '</svg>';
}

function chartBindPositionYAxis(axisElement, viewportElement) {
  if (!axisElement || !viewportElement) return;
  const updateOffset = () => axisElement.style.setProperty("--chart-position-y-offset", -viewportElement.scrollTop + "px");
  if (axisElement.dataset.scrollFor !== viewportElement.id) {
    viewportElement.addEventListener("scroll", updateOffset, { passive: true });
    axisElement.dataset.scrollFor = viewportElement.id;
  }
  updateOffset();
}

function chartBindPositionVerticalScrollbar(track, viewport) {
  if (!track || !viewport) return;
  const thumb = track.querySelector(".chart-position__vscroll-thumb");
  if (!thumb) return;

  const update = () => {
    const trackHeight = track.clientHeight;
    const viewportHeight = viewport.clientHeight;
    const maxScroll = Math.max(0, viewport.scrollHeight - viewportHeight);
    const thumbHeight = maxScroll > 0
      ? Math.min(trackHeight, Math.max(18, trackHeight * viewportHeight / viewport.scrollHeight))
      : trackHeight;
    const maxTop = Math.max(0, trackHeight - thumbHeight);
    const top = maxScroll > 0 ? viewport.scrollTop / maxScroll * maxTop : 0;
    thumb.style.height = thumbHeight + "px";
    thumb.style.top = top + "px";
    track.setAttribute("aria-valuemax", String(maxScroll));
    track.setAttribute("aria-valuenow", String(Math.round(viewport.scrollTop)));
    track.setAttribute("aria-disabled", String(maxScroll === 0));
  };

  if (track.dataset.scrollFor !== viewport.id) {
    let dragOffset = null;
    const scrollFromPointer = clientY => {
      const trackRect = track.getBoundingClientRect();
      const thumbHeight = thumb.getBoundingClientRect().height;
      const maxTop = Math.max(0, track.clientHeight - thumbHeight);
      const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
      if (maxTop <= 0 || maxScroll <= 0) return;
      const top = Math.max(0, Math.min(maxTop, clientY - trackRect.top - dragOffset));
      viewport.scrollTop = top / maxTop * maxScroll;
    };
    track.addEventListener("pointerdown", event => {
      const thumbRect = thumb.getBoundingClientRect();
      dragOffset = event.target === thumb ? event.clientY - thumbRect.top : thumbRect.height / 2;
      scrollFromPointer(event.clientY);
      track.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    track.addEventListener("pointermove", event => {
      if (dragOffset !== null) scrollFromPointer(event.clientY);
    });
    const stopDragging = () => { dragOffset = null; };
    track.addEventListener("pointerup", stopDragging);
    track.addEventListener("pointercancel", stopDragging);
    track.addEventListener("keydown", event => {
      const pageStep = Math.max(32, viewport.clientHeight * 0.85);
      const steps = { ArrowUp: -32, ArrowDown: 32, PageUp: -pageStep, PageDown: pageStep };
      if (event.key === "Home") viewport.scrollTop = 0;
      else if (event.key === "End") viewport.scrollTop = viewport.scrollHeight;
      else if (steps[event.key] !== undefined) viewport.scrollTop += steps[event.key];
      else return;
      event.preventDefault();
    });
    viewport.addEventListener("scroll", update, { passive: true });
    track.dataset.scrollFor = viewport.id;
  }
  update();
}

function chartBindPositionHorizontalSync(first, second) {
  if (!first || !second || first.dataset.horizontalSyncBound === "true") return;
  const sync = (source, target) => {
    if (Math.abs(source.scrollLeft - target.scrollLeft) < 1) return;
    target.scrollLeft = source.scrollLeft;
  };
  first.addEventListener("scroll", () => sync(first, second), { passive: true });
  second.addEventListener("scroll", () => sync(second, first), { passive: true });
  first.dataset.horizontalSyncBound = "true";
}

function chartGetStageData(platform) {
  const rows = Array.isArray(window.__DANILABO_ROWS__) ? window.__DANILABO_ROWS__ : [];
  const requestedVersion = platform === "inf" ? "INFINITAS" : "ZINRAI";
  let version = requestedVersion;
  let matches = rows.filter(item => String(item.version ?? "").toUpperCase() === requestedVersion);
  if (!matches.length && platform === "ac") {
    const available = [...new Set(rows.map(item => String(item.version ?? "").trim()).filter(item => item && item !== "INFINITAS"))];
    version = available.at(-1) ?? requestedVersion;
    matches = rows.filter(item => String(item.version ?? "").trim() === version);
  }
  const order = ["四段", "五段", "六段", "七段", "八段", "九段", "十段", "中伝", "皆伝"];
  const groups = new Map();
  for (const item of matches) {
    const value = toFiniteChartNumber(item.pred);
    const rank = String(item.class ?? "").trim();
    if (value === null || !order.includes(rank)) continue;
    if (!groups.has(rank)) groups.set(rank, []);
    groups.get(rank).push({ ...item, value });
  }
  return { version, groups, order };
}

function chartRenderPositionGraph() {
  const scrollElement = document.getElementById("chartPositionScroll");
  const levelScrollElement = document.getElementById("chartPositionLevelScroll");
  const stageScrollElement = document.getElementById("chartPositionStageScroll");
  const axisElement = document.getElementById("chartPositionAxis");
  const levelAxisElement = document.getElementById("chartLevelAxis");
  const stageAxisElement = document.getElementById("chartStageAxis");
  const levelScrollTrack = document.getElementById("chartLevelScrollTrack");
  const stageScrollTrack = document.getElementById("chartStageScrollTrack");
  const levelElement = document.getElementById("chartLevelDistribution");
  const stageElement = document.getElementById("chartStageDistribution");
  const row = chartState.predRow;
  if (!scrollElement || !levelScrollElement || !stageScrollElement || !axisElement || !levelAxisElement || !stageAxisElement || !levelScrollTrack || !stageScrollTrack || !levelElement || !stageElement || !row || !chartState.predRows) return;

  const positionGraphHasRendered = levelScrollElement.dataset.rendered === "true";
  const horizontalScrollLeft = positionGraphHasRendered ? levelScrollElement.scrollLeft : null;
  const levelScrollTop = levelElement.dataset.rendered ? levelElement.scrollTop : null;
  const stageScrollTop = stageElement.dataset.rendered ? stageElement.scrollTop : null;
  const totalWidth = Math.max(600, Math.floor(scrollElement.clientWidth || levelElement.clientWidth || stageElement.clientWidth || 300));
  scrollElement.style.setProperty("--chart-position-graph-width", totalWidth + "px");
  const scrollbarWidth = Math.max(0, levelElement.offsetWidth - levelElement.clientWidth);
  scrollElement.style.setProperty("--chart-position-scrollbar-width", scrollbarWidth + "px");
  const width = Math.max(100, levelElement.clientWidth || totalWidth - 48 - scrollbarWidth);
  const left = 0;
  const right = width - 12;
  const platformRows = chartState.predRows.filter(item => chartSupportsPlatform(chartState.statusPlatform, item));
  const mode = chartState.selectedPredMode;
  const levels = [8, 9, 10, 11, 12].map(level => {
    const values = platformRows
      .filter(item => Number(item.original_level) === level)
      .map(item => toFiniteChartNumber(getChartPredValue(item, mode)))
      .filter(value => value !== null);
    return { level, values };
  });
  const stageData = chartGetStageData(chartState.statusPlatform);
  const stageValues = stageData.order.flatMap(rank => (stageData.groups.get(rank) ?? []).map(item => item.value));
  const allValues = [...levels.flatMap(item => item.values), ...stageValues];
  const target = toFiniteChartNumber(getChartPredValue(row, mode));
  const modeColor = { easy: "#168d7e", normal: "#3167cf", hard: "#df5967" }[mode] ?? "#168d7e";
  if (target !== null) allValues.push(target);
  if (!allValues.length) {
    axisElement.innerHTML = "";
    levelAxisElement.innerHTML = "";
    stageAxisElement.innerHTML = "";
    levelElement.innerHTML = '<p class="chart-detail__empty">難易度分布を表示できるPredデータがありません。</p>';
    stageElement.innerHTML = '<p class="chart-detail__empty">段位データを読み込めませんでした。</p>';
    return;
  }
  levelAxisElement.innerHTML = levels.map(item => '<div class="chart-position__y-label chart-position__y-label--level">☆' + item.level + "</div>").join("");

  const min = Math.floor((Math.min(...allValues) - 0.05) * 2) / 2;
  const max = Math.ceil((Math.max(...allValues) + 0.05) * 2) / 2;
  const plotWidth = right - left;
  const x = value => left + ((value - min) / Math.max(0.5, max - min)) * plotWidth;
  const targetX = target === null ? null : x(target);
  const modeLabel = chartPredModes[mode]?.label ?? "Pred";
  const axisTick = plotWidth / Math.max(1, max - min) >= 27 ? 1 : 2;
  let axis = "";
  let targetMarkerX = null;
  if (targetX !== null) {
    const labelX = Math.max(left + 44, Math.min(right - 44, targetX));
    targetMarkerX = 58 + labelX;
    axis += '<rect x="' + (labelX - 43).toFixed(2) + '" y="2" width="86" height="24" rx="7" fill="' + modeColor + '"/>';
    axis += chartGraphText(labelX, 14, "この譜面", 13, "#fff", 750, "middle");
    axis += chartGraphLine(labelX, 26, targetX, 28, modeColor, 1.7);
  }
  axisElement.innerHTML = chartPositionSvg(width, 28, axis, "選択中の譜面の" + modeLabel + "は" + (target === null ? "未算出" : formatChartPred(target)) + "です。");

  const barStepCount = Math.min(4, Math.max(1, Math.ceil(6 / Math.max(0.1, plotWidth / (max - min) * 0.1))));
  const binStep = barStepCount / 10;
  const binCenter = value => Math.round(value / binStep) * binStep;
  const maxShare = Math.max(0.01, ...levels.flatMap(item => {
    if (!item.values.length) return [];
    const counts = new Map();
    item.values.forEach(value => {
      const key = binCenter(value);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return [...counts.values()].map(count => count / item.values.length);
  }));
  const levelHeight = levels.length * 42;
  let levelSvg = "";
  for (let tick = Math.ceil(min / axisTick) * axisTick; tick <= max; tick += axisTick) {
    levelSvg += chartGraphLine(x(tick), 0, x(tick), levelHeight, "#e1e8f1");
  }
  levels.forEach((item, index) => {
    const centerY = 24 + index * 42;
    levelSvg += chartGraphLine(left, centerY + 1, right, centerY + 1, "#dbe5ef");
    if (!item.values.length) return;
    const counts = new Map();
    item.values.forEach(value => {
      const key = binCenter(value);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    const barWidth = Math.max(2.2, Math.abs(x(min + binStep) - x(min)) * 0.84);
    const selectedBin = target === null ? null : binCenter(target);
    for (const [center, count] of counts) {
      const share = count / item.values.length;
      const height = Math.max(2.5, Math.min(33, share / maxShare * 32));
      const highlighted = Number(item.level) === Number(row.original_level) && selectedBin !== null && center === selectedBin;
      levelSvg += '<rect x="' + (x(center) - barWidth / 2).toFixed(2) + '" y="' + (centerY + 1 - height).toFixed(2)
        + '" width="' + barWidth.toFixed(2) + '" height="' + height.toFixed(2) + '" rx="1" fill="' + (highlighted ? modeColor : "#b5c9e0") + '"><title>☆'
        + item.level + " Pred " + formatChartPred(center) + "、" + count + "譜面</title></rect>";
    }
  });
  if (targetX !== null) levelSvg += chartGraphLine(targetX, 0, targetX, levelHeight, modeColor, 1.7);
  levelElement.innerHTML = chartPositionSvg(width, levelHeight, levelSvg, "☆8から☆12の" + modeLabel + " Pred分布。縦線は現在の譜面です。");

  const stageRows = stageData.order.map(rank => ({ rank, charts: stageData.groups.get(rank) ?? [] })).filter(item => item.charts.length);
  const stageRowHeight = 32;
  const stageHeight = Math.max(stageRowHeight, stageRows.length * stageRowHeight);
  stageAxisElement.innerHTML = stageRows.map(item => '<div class="chart-position__y-label chart-position__y-label--stage" data-rank="' + escapeChartHtml(item.rank) + '">' + escapeChartHtml(item.rank) + "</div>").join("");
  let stageSvg = "";
  for (let tick = Math.ceil(min / axisTick) * axisTick; tick <= max; tick += axisTick) {
    stageSvg += chartGraphLine(x(tick), 0, x(tick), stageHeight, "#e1e8f1");
  }
  stageRows.forEach((item, index) => {
    const y = stageRowHeight / 2 + index * stageRowHeight;
    const values = item.charts.map(chart => chart.value);
    if (values.length > 1) stageSvg += chartGraphLine(x(Math.min(...values)), y, x(Math.max(...values)), y, "#b0c2d4", 4);
    const sortedCharts = [...item.charts].sort((a, b) => Number(a.stage === "FINAL") - Number(b.stage === "FINAL"));
    sortedCharts.forEach(chart => {
      const cx = x(chart.value);
      const final = chart.stage === "FINAL";
      const radius = final ? 6.5 : 4.5;
      const cy = y;
      const fill = final ? "#e2a13c" : "#506f91";
      const title = item.rank + " " + chart.stage + " " + chart.title + " [" + chart.difficulty + "]、Stage突破適正Pred " + formatChartPred(chart.value);
      stageSvg += '<g><title>' + escapeChartHtml(title) + '</title><circle cx="' + cx.toFixed(2) + '" cy="' + cy.toFixed(2) + '" r="' + radius
        + '" fill="' + fill + '" stroke="#fff" stroke-width="1.4"/></g>';
    });
  });
  if (targetX !== null) stageSvg += chartGraphLine(targetX, 0, targetX, stageHeight, modeColor, 1.7);
  stageElement.innerHTML = stageRows.length
    ? chartPositionSvg(width, stageHeight, stageSvg, stageData.version + "の段位Stage突破適正Pred。縦線は現在の譜面の" + modeLabel + "です。")
    : '<p class="chart-detail__empty">この環境の段位Predデータがありません。</p>';
  const stagePlatformChip = document.getElementById("chartStagePlatformChip");
  if (stagePlatformChip) {
    const platformLabel = chartState.statusPlatform === "inf" ? "INFINITAS" : "AC";
    stagePlatformChip.textContent = platformLabel;
    stagePlatformChip.setAttribute("aria-label", "段位データ: " + platformLabel);
  }

  if (levelScrollTop === null) {
    levelElement.scrollTop = Math.max(0, (Number(row.original_level) - 9) * 42);
  } else {
    levelElement.scrollTop = levelScrollTop;
  }
  if (stageScrollTop === null) {
    const closestIndex = stageRows.reduce((best, item, index) => {
      const distance = Math.min(...item.charts.map(chart => Math.abs(chart.value - (target ?? chart.value))));
      return distance < best.distance ? { index, distance } : best;
    }, { index: 0, distance: Infinity }).index;
    stageElement.scrollTop = Math.max(0, closestIndex * stageRowHeight - stageElement.clientHeight / 2);
  } else {
    stageElement.scrollTop = stageScrollTop;
  }
  chartBindPositionYAxis(levelAxisElement, levelElement);
  chartBindPositionYAxis(stageAxisElement, stageElement);
  chartBindPositionVerticalScrollbar(levelScrollTrack, levelElement);
  chartBindPositionVerticalScrollbar(stageScrollTrack, stageElement);
  chartBindPositionHorizontalSync(levelScrollElement, stageScrollElement);
  if (horizontalScrollLeft !== null) {
    levelScrollElement.scrollLeft = horizontalScrollLeft;
    stageScrollElement.scrollLeft = horizontalScrollLeft;
  } else if (targetMarkerX !== null) {
    const stickyAxisWidth = 58;
    const visibleCenter = stickyAxisWidth + (levelScrollElement.clientWidth - stickyAxisWidth) / 2;
    const maxScrollLeft = Math.max(0, levelScrollElement.scrollWidth - levelScrollElement.clientWidth);
    const nextScrollLeft = Math.max(0, Math.min(maxScrollLeft, targetMarkerX - visibleCenter));
    levelScrollElement.scrollLeft = nextScrollLeft;
    stageScrollElement.scrollLeft = nextScrollLeft;
  }
  levelScrollElement.dataset.rendered = "true";
  stageScrollElement.dataset.rendered = "true";
  levelElement.dataset.rendered = "true";
  stageElement.dataset.rendered = "true";
}

function chartSetPersonalUnavailable(message, showRegister = true) {
  const graph = document.getElementById("chartPersonalGraph");
  const fallback = document.getElementById("chartPersonalUnavailable");
  const messageElement = document.getElementById("chartPersonalUnavailableMessage");
  const link = document.getElementById("chartPersonalRegisterLink");
  if (graph) {
    graph.innerHTML = "";
    graph.hidden = true;
  }
  if (messageElement) messageElement.textContent = message;
  if (fallback) fallback.hidden = false;
  if (link) {
    link.hidden = !showRegister;
    const prefix = document.body?.dataset.staticChartPage === "true" ? "../" : "";
    const destination = new URL(prefix + "record.html", window.location.href);
    destination.searchParams.set("platform", chartState.statusPlatform);
    link.href = destination.href;
  }
}

function chartRenderPersonalGraph() {
  const graph = document.getElementById("chartPersonalGraph");
  const fallback = document.getElementById("chartPersonalUnavailable");
  const analysis = chartState.personalAnalysis;
  const row = chartState.predRow;
  const mode = chartState.selectedPredMode;
  if (!graph || !fallback || !analysis || chartState.personalAnalysisPlatform !== chartState.statusPlatform || !row) return;

  const model = window.cpiPrediction.modelForMode(analysis.modelsByMode, analysis.model, mode);
  const bounds = analysis.boundsByMode?.[mode];
  const rawPred = toFiniteChartNumber(getChartPredValue(row, mode));
  const featureVector = window.cpiPrediction.featureVector(row, mode, chartFeatureNames);
  const adjustedPred = window.cpiPrediction.adjustPred(rawPred, featureVector, analysis.deltas);
  const range = window.cpiPrediction.probabilityRange(model, bounds);
  if (rawPred === null) {
    chartSetPersonalUnavailable((chartPredModes[mode]?.label ?? "このゲージのPred") + "が未算出のため、個人向けグラフを表示できません。", false);
    return;
  }
  if (adjustedPred === null || !range || !Number.isFinite(bounds?.min) || !Number.isFinite(bounds?.max)) {
    chartSetPersonalUnavailable("このゲージではまだ個人向けの目安を算出できません。クリアランプを登録すると、達成・未達成の記録から推定します。");
    return;
  }

  const dataMin = Math.min(range.min, range.max, adjustedPred, rawPred);
  const dataMax = Math.max(range.min, range.max, adjustedPred, rawPred);
  const scalePadding = Math.max(0.08, (dataMax - dataMin) * 0.08);
  const scaleStep = 0.2;
  let min = Math.floor((dataMin - scalePadding) / scaleStep + 1e-6) * scaleStep;
  let max = Math.ceil((dataMax + scalePadding) / scaleStep - 1e-6) * scaleStep;
  min = Number(min.toFixed(1));
  max = Number(max.toFixed(1));
  if (max <= min) max = min + 0.5;
  if (max - min < 0.8) {
    const center = (dataMin + dataMax) / 2;
    min = Math.floor((center - 0.4) / scaleStep + 1e-6) * scaleStep;
    max = min + 0.8;
    if (min > dataMin) {
      min -= scaleStep;
      max = min + 0.8;
    }
    if (max < dataMax) {
      max += scaleStep;
      min = max - 0.8;
    }
  }
  const width = Math.max(230, Math.floor(graph.clientWidth || graph.parentElement?.clientWidth || 300));
  const left = 16;
  const right = width - 16;
  const x = value => left + ((value - min) / Math.max(0.2, max - min)) * (right - left);
  const rangeStart = x(range.min);
  const rangeEnd = x(range.max);
  const marker = x(adjustedPred);
  const rawMarker = x(rawPred);
  const modeName = chartPredModes[mode]?.label ?? "Pred";
  const gaugeColor = { easy: "#168d7e", normal: "#3167cf", hard: "#df5967" }[mode] ?? "#3167cf";
  const adjustedLabelX = Math.max(left + 58, Math.min(right - 58, marker));
  const pixelsPerPred = (right - left) / Math.max(0.2, max - min);
  const tickStep = [0.1, 0.2, 0.5, 1, 2, 5].find(step => pixelsPerPred * step >= 38) ?? 10;
  let svg = '<line x1="' + left + '" y1="45" x2="' + right + '" y2="45" stroke="#9db1c9" stroke-width="2.5" stroke-linecap="round"/>'
    + '<circle cx="' + rawMarker.toFixed(2) + '" cy="45" r="5.3" fill="#455979" stroke="#fff" stroke-width="1.8"/>'
    + '<rect x="' + (marker - 6.5).toFixed(2) + '" y="38.5" width="13" height="13" rx="2.4" fill="#d77717" stroke="#fff" stroke-width="2" transform="rotate(45 ' + marker.toFixed(2) + ' 45)"/>'
    + '<rect x="' + rangeStart.toFixed(2) + '" y="59" width="' + Math.max(4, rangeEnd - rangeStart).toFixed(2) + '" height="16" rx="0" fill="' + gaugeColor + '"/>'
    + '<text x="' + ((rangeStart + rangeEnd) / 2).toFixed(2) + '" y="84" fill="' + gaugeColor + '" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="750">あなたの適正範囲</text>'
    + '<text x="' + adjustedLabelX.toFixed(2) + '" y="26" fill="#b66e17" text-anchor="middle" dominant-baseline="central" font-size="13.5" font-weight="750">補正Pred ' + formatChartPred(adjustedPred) + '</text>';
  for (let tick = Math.ceil((min - 1e-6) / tickStep) * tickStep; tick <= max + 1e-6; tick = Math.round((tick + tickStep) * 100) / 100) {
    const tickX = x(tick);
    svg += '<line x1="' + tickX.toFixed(2) + '" y1="97" x2="' + tickX.toFixed(2) + '" y2="101" stroke="#9ab0c7" stroke-width="1.2"/>'
      + '<text x="' + tickX.toFixed(2) + '" y="111" fill="#53697f" text-anchor="middle" dominant-baseline="central" font-size="12.5">' + tick.toFixed(1) + '</text>';
  }
  svg += '<text x="' + (width - 4) + '" y="132" fill="#455979" text-anchor="end" dominant-baseline="central" font-size="11.5" font-weight="650">● 補正前の元Pred</text>';
  graph.innerHTML = '<svg class="chart-personal-graph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' 144" role="img" aria-label="'
    + modeName + 'の適正目安は' + formatChartPred(range.min) + 'から' + formatChartPred(range.max) + '、補正前Predは' + formatChartPred(rawPred)
    + '、あなたの場合は' + formatChartPred(adjustedPred) + 'です"><title>' + modeName + 'の難易度とあなたの場合</title>' + svg + '</svg>';
  graph.hidden = false;
  fallback.hidden = true;
}

function chartUpdateOfficialVersion(row, rows = chartState.predRows ?? [], platform = chartState.statusPlatform) {
  const label = document.getElementById("chartOfficialVersion");
  if (!label) return;
  const title = String(row?.title ?? "").trim().toLocaleLowerCase();
  const versions = [...new Set(rows
    .filter(item => String(item.title ?? "").trim().toLocaleLowerCase() === title && chartSupportsPlatform(platform, item))
    .map(item => String(item.officialVersion ?? "").trim())
    .filter(Boolean))];
  if (!versions.length && String(row?.officialVersion ?? "").trim()) versions.push(String(row.officialVersion).trim());
  label.textContent = versions.length
    ? versions.join(" / ")
    : "バージョン未登録";
}

function getChartPredPositionsForCurrentWidth(row, rows) {
  const histogramBinStep = getChartHistogramBinStep();
  return Object.fromEntries(Object.keys(chartPredModes).map((mode) => [mode, getChartPredPosition(row, rows, mode, histogramBinStep)]));
}

function renderChartPredHistogramsForCurrentWidth() {
  const { predRow, predRows, predNumericScales } = chartState;
  if (!predRow || !predRows || !predNumericScales) {
    return null;
  }
  const platformRows = predRows.filter(row => chartSupportsPlatform(chartState.statusPlatform, row));
  const predPositions = getChartPredPositionsForCurrentWidth(predRow, platformRows);
  chartState.predPositions = predPositions;
  chartRenderPredChoices();
  chartRenderPositionGraph();
  return predPositions;
}

function scheduleChartPredHistogramResize() {
  if (chartState.predHistogramResizeTimer !== null) {
    window.clearTimeout(chartState.predHistogramResizeTimer);
  }
  chartState.predHistogramResizeTimer = window.setTimeout(() => {
    chartState.predHistogramResizeTimer = null;
    renderChartPredHistogramsForCurrentWidth();
  }, 100);
}
function formatChartBpm(minValue, maxValue) {
  const min = String(minValue ?? "").trim();
  const max = String(maxValue ?? "").trim();
  const minNumber = toFiniteChartNumber(min);
  const maxNumber = toFiniteChartNumber(max);

  if (minNumber === null && maxNumber === null) {
    return "";
  }
  if (minNumber === null) {
    return max;
  }
  if (maxNumber === null || minNumber === maxNumber) {
    return min;
  }
  return min + "~" + max;
}

function escapeChartHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return character;
    }
  });
}

function formatChartBpmCell(minValue, maxValue) {
  const text = formatChartBpm(minValue, maxValue);
  if (!text.includes("~")) {
    return escapeChartHtml(text);
  }

  const [minText, maxText] = text.split("~", 2);
  return [
    '<span class="bpm-range">',
    '<span class="bpm-range__min">' + escapeChartHtml(minText) + "~</span>",
    '<span class="bpm-range__max">' + escapeChartHtml(maxText) + "</span>",
    "</span>",
  ].join("");
}

function renderChartFeatureChips(row, showEmpty = false) {
  const features = String(row.features ?? "")
    .split("、")
    .map((feature) => feature.trim())
    .filter(Boolean);
  if (features.length === 0) {
    if (!showEmpty) {
      return "";
    }
    const description = chartFeatureDescriptions["特徴なし"];
    return '<div class="feature-chips"><span class="feature-chip feature-chip--none" data-tooltip="' + escapeChartHtml(description) + '" tabindex="0" role="button" aria-label="特徴の説明">特徴なし</span></div>';
  }

  return '<div class="feature-chips">' + features.map((feature) => {
    const plusCount = (feature.match(/\+/g) ?? []).length;
    const colorLevel = Math.min(3, plusCount);
    const baseFeature = feature.replace(/\++$/, "");
    const description = chartFeatureDescriptions[baseFeature] ?? "";
    const tooltip = description ? ' data-tooltip="' + escapeChartHtml(description) + '" tabindex="0" role="button" aria-label="特徴の説明"' : "";
    return '<span class="feature-chip feature-chip--plus-' + colorLevel + '"' + tooltip + '>' + escapeChartHtml(feature) + "</span>";
  }).join("") + "</div>";
}
function normalizeChartId(value) {
  const text = String(value ?? "").trim();
  return text.replace(/^0+(?=\d)/, "");
}

function getChartPageHref(chartId) {
  const encodedId = encodeURIComponent(normalizeChartId(chartId));
  return document.body?.dataset.staticChartPage === "true"
    ? encodedId + ".html"
    : "chart-pages/" + encodedId + ".html";
}

function chartGetDifficultyListContext() {
  const params = new URLSearchParams(window.location.search);
  const match = /^sp(8|9|10|11|12)$/.exec(params.get("list") ?? "");
  if (!match) return null;
  const mode = params.get("listLamp");
  return {
    level: match[1],
    platform: params.get("listPlatform") === "inf" ? "inf" : "ac",
    mode: ["easy", "normal", "hard"].includes(mode) ? mode : "normal",
    sort: params.get("listSort") === "desc" ? "desc" : "asc",
  };
}

function chartApplyDifficultyListContext(url, context = chartGetDifficultyListContext()) {
  if (!context) return url;
  url.searchParams.set("list", "sp" + context.level);
  url.searchParams.set("listPlatform", context.platform);
  url.searchParams.set("listLamp", context.mode);
  url.searchParams.set("listSort", context.sort);
  return url;
}

function chartGetInternalChartHref(chartId, platform = chartState.statusPlatform) {
  const destination = new URL(getChartPageHref(chartId), window.location.href);
  if (platform === "inf") destination.searchParams.set("platform", "inf");
  else destination.searchParams.delete("platform");
  return chartApplyDifficultyListContext(destination).href;
}

function chartInitializeBackLink() {
  const context = chartGetDifficultyListContext();
  const link = document.querySelector(".chart-back-link");
  if (!context || !link) return;
  const destination = new URL("../difficulty/sp" + context.level + ".html", window.location.href);
  if (context.platform === "inf") destination.searchParams.set("platform", "inf");
  if (context.mode !== "normal") destination.searchParams.set("mode", context.mode);
  if (context.sort === "desc") destination.searchParams.set("sort", "desc");
  link.href = destination.href;
}

function chartGetSongPath(row) {
  if (!row.url) return "";
  try {
    const url = new URL(row.url);
    return url.hostname === "textage.cc" && url.pathname.startsWith("/score/") ? url.pathname : "";
  } catch { return ""; }
}

function chartFindNextDifficulty(row, rows, platform) {
  const difficulty = row.difficulty.trim().toUpperCase();
  const start = chartDifficultyCycle.indexOf(difficulty);
  if (start < 0) return null;
  const path = chartGetSongPath(row);
  const siblings = rows.filter(candidate => {
    if (candidate.chart_id === row.chart_id || candidate.title !== row.title || !chartSupportsPlatform(platform, candidate)) return false;
    const candidatePath = chartGetSongPath(candidate);
    return path && candidatePath ? path === candidatePath : row.officialVersion === candidate.officialVersion;
  });
  for (let offset = 1; offset < chartDifficultyCycle.length; offset += 1) {
    const next = chartDifficultyCycle[(start + offset) % chartDifficultyCycle.length];
    const matches = siblings.filter(candidate => candidate.difficulty.trim().toUpperCase() === next);
    if (matches.length === 1) return matches[0];
  }
  return null;
}

function chartRenderDifficultyChip() {
  const chip = document.getElementById("chartDifficulty");
  const { predRow, predRows, statusPlatform } = chartState;
  if (!chip || !predRow || !predRows) return;
  const difficulty = predRow.difficulty.trim().toUpperCase();
  const next = chartFindNextDifficulty(predRow, predRows, statusPlatform);
  const replacement = document.createElement(next ? "a" : "span");
  replacement.id = chip.id;
  replacement.className = "chart-detail__difficulty " + (chartDifficultyClasses[difficulty] ?? "");
  const difficultyLabel = chartDifficultyLabels[difficulty];
  replacement.textContent = difficultyLabel ? "[" + difficultyLabel + "]" : "[" + difficulty + "]";
  if (next) {
    replacement.href = chartGetInternalChartHref(next.chart_id, statusPlatform);
    replacement.title = next.difficulty + "の譜面へ";
    replacement.setAttribute("aria-label", replacement.textContent + "。次の難易度 " + next.difficulty + " の譜面へ");
  }
  chip.replaceWith(replacement);
}

function getPublicChartUrl(chartId) {
  const encodedId = encodeURIComponent(normalizeChartId(chartId));
  if (/^https?:$/.test(window.location.protocol)) {
    return new URL(getChartPageHref(chartId), window.location.href).href;
  }
  return "https://cpi-next.com/chart-pages/" + encodedId + ".html";
}

function getTextageTwoPlayerUrl(url) {
  const text = String(url ?? "");
  if (text.length < 5 || text.slice(-5, -4) !== "1") {
    return "";
  }
  return text.slice(0, -5) + "2" + text.slice(-4);
}

function setTextageLink(element, url) {
  if (!element) {
    return;
  }
  if (url) {
    element.href = url;
    element.removeAttribute("aria-disabled");
    element.removeAttribute("tabindex");
    return;
  }
  element.removeAttribute("href");
  element.setAttribute("aria-disabled", "true");
  element.tabIndex = -1;
}

function chartOpenDatabase(platform = "ac") {
  return window.cpiStorage.open(platform);
}

function chartReadAllStatuses(database) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(chartStatusStoreName, "readonly");
    const request = transaction.objectStore(chartStatusStoreName).getAll();
    let records = [];
    request.onsuccess = () => { records = Array.isArray(request.result) ? request.result : []; };
    transaction.oncomplete = () => resolve(records);
    transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error("クリアランプを読み込めませんでした。"));
  });
}

async function chartLoadPersonalAnalysis() {
  const graph = document.getElementById("chartPersonalGraph");
  const fallback = document.getElementById("chartPersonalUnavailable");
  if (!graph || !fallback || !chartState.predRow || !chartState.predRows) return;
  const version = ++chartState.personalAnalysisVersion;
  const platform = chartState.statusPlatform;
  chartState.personalAnalysis = null;
  chartState.personalAnalysisPlatform = "";
  graph.hidden = false;
  graph.innerHTML = '<p class="chart-detail__loading">クリアランプ情報を確認しています…</p>';
  fallback.hidden = true;

  try {
    if (!window.cpiPrediction || !window.cpiCreateTargetAnalysis || !window.__FEATURE_DATA__) {
      throw new Error("補正に必要なデータを読み込めませんでした。ページを再読み込みしてください。");
    }
    const database = await chartOpenDatabase(platform);
    const stored = await chartReadAllStatuses(database);
    if (version !== chartState.personalAnalysisVersion || platform !== chartState.statusPlatform) return;
    const records = new Map(stored.filter(item => item && /^\d{1,32}$/.test(String(item.chartId ?? "")))
      .map(item => [String(item.chartId), { ...item, status: chartNormalizeStatus(item.status) }]));
    const rows = chartState.predRows.filter(item => chartSupportsPlatform(platform, item));
    const featureVector = (item, mode) => window.cpiPrediction.featureVector(item, mode, chartFeatureNames);
    const analysis = window.cpiCreateTargetAnalysis({
      rows,
      predModes: chartPredModes,
      featureNames: chartFeatureNames,
      featureVector,
      number: toFiniteChartNumber,
    })(records);
    const hasModel = Object.keys(chartPredModes).some(mode =>
      window.cpiPrediction.modelForMode(analysis.modelsByMode, analysis.model, mode));
    if (!hasModel) {
      chartSetPersonalUnavailable(records.size === 0
        ? "クリアランプが未登録のため、個人向けの難易度をまだ表示できません。"
        : "個人向けの適正目安を出すには、クリア済み・未達成の両方を含むクリアランプ登録がもう少し必要です。");
      return;
    }
    chartState.personalAnalysis = analysis;
    chartState.personalAnalysisPlatform = platform;
    chartRenderPersonalGraph();
  } catch {
    if (version !== chartState.personalAnalysisVersion || platform !== chartState.statusPlatform) return;
    chartSetPersonalUnavailable("クリアランプ情報を読み込めませんでした。再読み込みしても直らない場合は、登録状況を確認してください。");
  }
}

function chartReadManualMemo(database, chartId) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(chartManualMemoStoreName, "readonly");
    const request = transaction.objectStore(chartManualMemoStoreName).get(chartId);
    request.onsuccess = () => resolve(Boolean(request.result));
    request.onerror = () => reject(request.error ?? new Error("手動メモを読み込めませんでした。"));
  });
}

function chartSetOptionMemoMessage(message) {
  const element = document.getElementById("chartOptionMemoMessage");
  if (!element) return;
  element.textContent = message;
  element.hidden = !message;
}

function chartSetStatusMessage(message) {
  const element = document.getElementById("chartCurrentStatusMessage");
  if (!element) return;
  element.textContent = message;
  element.hidden = !message;
}

function chartNormalizeStatus(value) {
  const status = String(value ?? "").trim().toLowerCase();
  return Object.hasOwn(window.cpiUpdateHistory?.statusLabels ?? {}, status) ? status : "unregistered";
}

function chartSupportsPlatform(platform, row = chartState.predRow) {
  const platforms = row?.platforms;
  return !platforms || platforms.split("|").includes(platform);
}

function chartUpdateSimilarSearchLink() {
  const link = document.getElementById("chartSimilarSearchLink");
  if (!link || !chartState.chartId) return;
  const url = new URL((document.body.dataset.staticChartPage === "true" ? "../" : "") + "similar.html", window.location.href);
  url.searchParams.set("chart", chartState.chartId);
  url.searchParams.set("platform", chartState.statusPlatform);
  link.href = url.href;
  link.hidden = !chartSupportsPlatform(chartState.statusPlatform);
}

function chartUpdateStatusPlatform() {
  const isInf = chartState.statusPlatform === "inf";
  const badge = document.getElementById("chartPlatformBadge");
  const label = document.getElementById("chartCurrentStatusLabel");
  document.body.dataset.chartPlatform = chartState.statusPlatform;
  chartUpdateSimilarSearchLink();
  chartUpdateDifficultyLevelLink();
  if (label) label.textContent = isInf ? "現在Status (INF)" : "現在Status (AC)";
  if (badge) {
    const otherPlatform = isInf ? "ac" : "inf";
    const exclusive = chartSupportsPlatform(chartState.statusPlatform) && !chartSupportsPlatform(otherPlatform);
    badge.textContent = isInf ? "INFINITAS" : "AC";
    badge.setAttribute("aria-label", exclusive ? badge.textContent + "版専用の譜面"
      : isInf ? "現在の登録先：INFINITAS。ACに切り替える" : "現在の登録先：AC。INFINITASに切り替える");
    badge.toggleAttribute("data-exclusive", exclusive);
    badge.disabled = exclusive || chartState.statusBusy || chartState.manualMemoBusy;
  }
}

function chartUpdateDifficultyLevelLink() {
  const levelLink = document.getElementById("chartLevel");
  const level = String(chartState.predRow?.original_level ?? levelLink?.textContent?.match(/\d+/)?.[0] ?? "").trim();
  if (!levelLink || !/^(8|9|10|11|12)$/.test(level)) return;
  const destination = new URL("../difficulty/sp" + level + ".html", window.location.href);
  if (chartState.statusPlatform === "inf") destination.searchParams.set("platform", "inf");
  levelLink.href = destination.href;
}

function chartUpdateStatusSelect() {
  const select = document.getElementById("chartCurrentStatus");
  if (!select) return;
  select.value = chartState.statusReady ? chartState.currentStatus : "";
  select.dataset.status = chartState.statusReady ? chartState.currentStatus : "loading";
  select.disabled = !chartState.statusReady || chartState.statusBusy;
  chartUpdateStatusPlatform();
}

async function chartLoadStatusState() {
  if (!chartState.chartId || !document.getElementById("chartCurrentStatus")) return;
  if (chartState.statusBusy) { chartState.statusRefreshPending = true; return; }
  const version = ++chartState.statusLoadVersion;
  const platform = chartState.statusPlatform;
  if (!chartSupportsPlatform(platform)) {
    chartState.statusReady = false;
    chartSetStatusMessage("この版では対象外の譜面です。");
    chartUpdateStatusSelect();
    return;
  }
  try {
    const database = await chartOpenDatabase(platform);
    const status = await new Promise((resolve, reject) => {
      const transaction = database.transaction(chartStatusStoreName, "readonly");
      const request = transaction.objectStore(chartStatusStoreName).get(chartState.chartId);
      let value = "unregistered";
      request.onsuccess = () => { value = chartNormalizeStatus(request.result?.status); };
      transaction.oncomplete = () => resolve(value);
      transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error("現在Statusを読み込めませんでした。"));
    });
    if (version !== chartState.statusLoadVersion || chartState.statusBusy) return;
    chartState.currentStatus = status;
    chartState.statusReady = true;
    chartSetStatusMessage("");
  } catch (error) {
    if (version !== chartState.statusLoadVersion || chartState.statusBusy) return;
    chartState.statusReady = false;
    chartSetStatusMessage(error.message || "現在Statusを読み込めませんでした。");
  }
  chartUpdateStatusSelect();
}

function chartWriteCurrentStatus(database, chartId, status, platform = "ac", expected = null) {
  if (!/^\d{1,32}$/.test(chartId) || !Object.hasOwn(window.cpiUpdateHistory?.statusLabels ?? {}, status)) {
    return Promise.reject(new Error("Statusの指定が不正です。"));
  }
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([chartStatusStoreName, chartUpdateHistoryStoreName], "readwrite");
    const store = transaction.objectStore(chartStatusStoreName);
    const request = store.get(chartId);
    let result;
    request.onsuccess = () => {
      try {
        // Read the baseline inside this transaction so another tab cannot leave a stale history transition.
        const beforeStatus = chartNormalizeStatus(request.result?.status);
        if (expected !== null && beforeStatus !== expected) throw new Error("別の画面でランプが変更されたため中止しました。");
        result = { beforeStatus, afterStatus: status, changed: beforeStatus !== status };
        if (!result.changed) return;
        const now = new Date();
        if (status === "unregistered") store.delete(chartId);
        else store.put({ ...request.result, chartId, status, updatedAt: now.toISOString() });
        window.cpiUpdateHistory.appendToTransaction(transaction, [{
          chartId, beforeStatus, afterStatus: status, snapshot: chartState.predRow,
        }], { source: "chart", changedAt: now });
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    transaction.oncomplete = () => {
      resolve(result);
      if (result.changed) window.dispatchEvent(new CustomEvent("cpi:status-changed", {
        detail: { source: "chart", chartId, status, platform },
      }));
    };
    transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error("Statusを保存できませんでした。"));
  });
}

async function chartSaveCurrentStatus(status, platform = chartState.statusPlatform) {
  if (!chartState.statusReady || chartState.statusBusy || platform !== chartState.statusPlatform) return null;
  chartState.statusBusy = true;
  chartState.statusLoadVersion += 1;
  chartUpdateStatusSelect();
  try {
    const database = await chartOpenDatabase(platform);
    const result = await chartWriteCurrentStatus(database, chartState.chartId, status, platform, chartState.currentStatus);
    chartState.currentStatus = result.afterStatus;
    chartSetStatusMessage("");
    return result;
  } catch (error) {
    chartSetStatusMessage(error.message || "Statusを保存できませんでした。");
    throw error;
  } finally {
    chartState.statusBusy = false;
    chartUpdateStatusSelect();
    if (chartState.statusRefreshPending) {
      chartState.statusRefreshPending = false;
      void chartLoadStatusState();
    }
  }
}

async function chartHandleStatusChange(event) {
  const platform = chartState.statusPlatform;
  try {
    const result = await chartSaveCurrentStatus(event.target.value, platform);
    if (result?.changed) void chartLoadPersonalAnalysis();
    if (result?.changed) window.cpiStatusToast?.show({
      onUndo: () => {
        if (chartState.currentStatus !== result.afterStatus) throw new Error("ランプが変更されたため元に戻せません。");
        return chartSaveCurrentStatus(result.beforeStatus, platform).then(undoResult => {
          if (undoResult?.changed) void chartLoadPersonalAnalysis();
          return undoResult;
        });
      },
    });
  } catch { /* The inline message explains the failure; the saved value remains selected. */ }
}

function chartInitializePlatform() {
  const badge = document.getElementById("chartPlatformBadge");
  const params = new URLSearchParams(window.location.search);
  if (params.has("platform")) {
    chartState.statusPlatform = params.get("platform") === "inf" ? "inf" : "ac";
  } else {
    chartState.statusPlatform = !chartSupportsPlatform("ac") && chartSupportsPlatform("inf") ? "inf" : "ac";
  }
  if (badge) badge.addEventListener("click", () => {
    if (chartState.statusBusy || chartState.manualMemoBusy) return;
    const next = chartState.statusPlatform === "inf" ? "ac" : "inf";
    if (!chartSupportsPlatform(next)) return;
    if (!chartSupportsPlatform(chartState.statusPlatform)) {
      const url = new URL(window.location.href);
      url.searchParams.set("platform", next);
      window.location.replace(url.href);
      return;
    }
    window.cpiStatusToast?.hide();
    chartState.statusPlatform = next;
    chartState.statusReady = false;
    chartRenderDifficultyChip();
    chartUpdateShareLink(chartState.predRow, renderChartPredHistogramsForCurrentWidth());
    chartSetStatusMessage("");
    chartUpdateStatusSelect();
    void chartLoadStatusState();
    void chartLoadManualMemoState();
    void chartLoadPersonalAnalysis();
  });
  chartUpdateStatusPlatform();
}

function chartInitializeCurrentStatus() {
  const select = document.getElementById("chartCurrentStatus");
  if (!select) return;
  if (!window.cpiUpdateHistory) {
    chartSetStatusMessage("現在Statusを読み込めませんでした。再読み込みしてください。");
    return;
  }
  select.innerHTML = '<option value="" disabled hidden>読み込み中…</option>'
    + Object.entries(window.cpiUpdateHistory.statusLabels).map(([value, label]) =>
      '<option value="' + escapeChartHtml(value) + '">' + escapeChartHtml(label) + '</option>').join("");
  if (!select.dataset.bound) {
    select.dataset.bound = "true";
    select.addEventListener("change", chartHandleStatusChange);
  }
  chartUpdateStatusSelect();
  void chartLoadStatusState();
}

function chartUpdateOptionMemoButtons() {
  document.querySelectorAll("#chartOptionMemos [data-chart-option]").forEach(button => {
    button.setAttribute("aria-pressed", String(chartState.optionMemos.has(button.dataset.chartOption)));
    button.disabled = !chartState.optionMemoReady || chartState.optionMemoBusy;
  });
}

async function chartLoadOptionMemoState() {
  if (!chartState.chartId || !window.cpiChartOptions || chartState.optionMemoBusy) return;
  try {
    const database = await chartOpenDatabase("ac");
    const options = await window.cpiChartOptions.read(database, chartState.chartId);
    if (chartState.optionMemoBusy) return;
    chartState.optionMemos = new Set(options);
    chartState.optionMemoReady = true;
    chartSetOptionMemoMessage("");
  } catch (error) {
    chartState.optionMemoReady = false;
    chartSetOptionMemoMessage(error.message || "オプションメモを読み込めませんでした。");
  }
  chartUpdateOptionMemoButtons();
}

async function chartHandleOptionMemo(event) {
  const button = event.target.closest?.("[data-chart-option]");
  if (!button || !chartState.optionMemoReady || chartState.optionMemoBusy) return;
  chartState.optionMemoBusy = true;
  chartUpdateOptionMemoButtons();
  try {
    const database = await chartOpenDatabase("ac");
    const options = await window.cpiChartOptions.toggle(database, chartState.chartId, button.dataset.chartOption);
    chartState.optionMemos = new Set(options);
    chartSetOptionMemoMessage("");
  } catch (error) {
    chartSetOptionMemoMessage(error.message || "オプションメモを保存できませんでした。");
  } finally {
    chartState.optionMemoBusy = false;
    chartUpdateOptionMemoButtons();
  }
}

function chartInitializeOptionMemos() {
  const container = document.getElementById("chartOptionMemos");
  if (!container) return;
  if (!window.cpiChartOptions) {
    chartSetOptionMemoMessage("オプションメモを読み込めませんでした。再読み込みしてください。");
    return;
  }
  container.innerHTML = window.cpiChartOptions.definitions.map(({ value, label }) =>
    '<button type="button" class="chart-option-chip" data-chart-option="' + value + '" aria-pressed="false" disabled>' + escapeChartHtml(label) + '</button>'
  ).join("");
  if (!container.dataset.bound) {
    container.dataset.bound = "true";
    container.addEventListener("click", chartHandleOptionMemo);
  }
  chartUpdateOptionMemoButtons();
  void chartLoadOptionMemoState();
}

function chartWriteManualMemo(database, chartId, registered) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(chartManualMemoStoreName, "readwrite");
    const store = transaction.objectStore(chartManualMemoStoreName);
    if (registered) {
      store.put({ chartId, updatedAt: new Date().toISOString() });
    } else {
      store.delete(chartId);
    }
    transaction.oncomplete = resolve;
    transaction.onerror = transaction.onabort = () => reject(
      transaction.error ?? new Error("手動メモを保存できませんでした。"),
    );
  });
}

function chartUpdateManualMemoButton() {
  const button = document.getElementById("chartManualMemoButton");
  if (!button) {
    return;
  }
  button.textContent = chartState.manualMemo ? "手動メモから削除" : "手動メモに登録";
  button.setAttribute("aria-pressed", String(chartState.manualMemo));
  button.hidden = false;
}

async function chartLoadManualMemoState() {
  const button = document.getElementById("chartManualMemoButton");
  if (!button || !chartState.chartId || chartState.manualMemoBusy) return;
  const platform = chartState.statusPlatform;
  const version = ++chartState.manualMemoLoadVersion;
  button.hidden = true;
  if (!chartSupportsPlatform(platform)) return;
  try {
    const database = await chartOpenDatabase(platform);
    const registered = await chartReadManualMemo(database, chartState.chartId);
    if (version !== chartState.manualMemoLoadVersion) return;
    chartState.manualMemo = registered;
    chartUpdateManualMemoButton();
  } catch (error) {
    if (version === chartState.manualMemoLoadVersion) button.hidden = true;
  }
}

async function chartHandleManualMemo() {
  const button = document.getElementById("chartManualMemoButton");
  if (!button || button.hidden || chartState.manualMemoBusy || !chartState.chartId) {
    return;
  }
  chartState.manualMemoBusy = true;
  chartState.manualMemoLoadVersion += 1;
  chartUpdateStatusPlatform();
  button.disabled = true;
  const platform = chartState.statusPlatform;
  const nextValue = !chartState.manualMemo;
  try {
    const database = await chartOpenDatabase(platform);
    await chartWriteManualMemo(database, chartState.chartId, nextValue);
    chartState.manualMemo = nextValue;
    chartUpdateManualMemoButton();
  } catch (error) {
    button.title = error.message || "手動メモを保存できませんでした。";
  } finally {
    chartState.manualMemoBusy = false;
    button.disabled = false;
    chartUpdateStatusPlatform();
  }
}

function getSimilarChartRows(targetRow, rowsById) {
  const similarMap = window.__SIMILAR_CHARTS__ ?? {};
  const similarIds = similarMap[normalizeChartId(targetRow.chart_id)] ?? [];
  return similarIds
    .map((chartId) => rowsById.get(normalizeChartId(chartId)))
    .filter(row => row && chartSupportsPlatform(chartState.statusPlatform, row))
    .slice(0, 10);
}

function renderSimilarChartRows(targetRow, rows, mode = "normal") {
  const section = document.getElementById("similarChartsSection");
  const body = document.getElementById("similarChartsBody");
  const similarRows = getSimilarChartRows(targetRow, rows);
  const numericScale = getChartNumericScale(rows.values(), mode);

  const header = document.getElementById("similarChartsPredHeader");
  if (header) header.textContent = chartPredModes[mode]?.label ?? chartPredModes.normal.label;

  body.innerHTML = similarRows.map((row) => {
    const difficulty = String(row.difficulty ?? "").trim().toUpperCase();
    const difficultyClass = chartDifficultyClasses[difficulty] ?? "";
    const difficultyText = chartDifficultyLabels[difficulty] ?? difficulty;
    const originalText = "☆" + (row.original_level ?? "");
    const predictedValue = getChartPredValue(row, mode);
    const predictedText = formatChartPred(predictedValue) ?? predictedValue ?? "";
    const titleText = row.title ?? "";
    const levelColorStyle = getChartNumericColorStyle(row.original_level, numericScale);
    const predictedColorStyle = getChartNumericColorStyle(predictedValue, numericScale);

    return [
      "<tr>",
      '<td class="mono numeric-value numeric-value--level"' + levelColorStyle + '>' + escapeChartHtml(originalText) + "</td>",
      '<td class="chart-title-cell"><a class="chart-link ' + difficultyClass + '" href="' + escapeChartHtml(chartGetInternalChartHref(row.chart_id)) + '"><span class="chart-title-cell__name">' + escapeChartHtml(titleText) + '</span>' + (difficultyText ? ' <span class="chart-title-cell__difficulty">[' + escapeChartHtml(difficultyText) + ']</span>' : "") + "</a></td>",
      '<td class="mono numeric-value numeric-value--pred"' + predictedColorStyle + '>' + escapeChartHtml(predictedText) + "</td>",
      '<td class="mono">' + formatChartBpmCell(row.bpm_min, row.bpm_max) + "</td>",
      "<td>" + renderChartFeatureChips(row) + "</td>",
      "</tr>",
    ].join("");
  }).join("");

  section.hidden = true;
  updateSimilarTableOverflowState();
}

function updateSimilarTableOverflowState() {
  const shell = document.getElementById("similarChartsShell");
  if (!shell) {
    return;
  }
  shell.classList.toggle("is-overflowing", shell.scrollWidth > shell.clientWidth + 1);
}

function showChartError(message) {
  document.getElementById("chartDetail").hidden = true;
  const error = document.getElementById("chartError");
  error.textContent = message;
  error.hidden = false;
}

function chartUpdateShareLink(row, predPositions) {
  const chartId = row.chart_id;
  const difficulty = row.difficulty.trim().toUpperCase();
  const shareButton = document.getElementById("chartShareButton");
  if (shareButton) {
    const shareDifficultyLabel = chartDifficultyLabels[difficulty] ?? difficulty;
    const sharePredLines = Object.entries(chartPredModes).map(([mode, definition]) => {
      const pred = formatChartPred(getChartPredValue(row, mode));
      const percentile = formatChartPredPercentile(predPositions?.[mode], row)
        .replace("（", "(").replace("）", ")");
      return definition.label + ": " + pred + (percentile ? " " + percentile : "");
    });
    const shareFeatureValues = String(row.features ?? "")
      .split("、")
      .map((feature) => feature.trim())
      .filter(Boolean)
      .join("、");
    const shareFeatures = !shareFeatureValues || shareFeatureValues === "特徴なし" ? "―" : shareFeatureValues;
    const shareUrl = new URL(getPublicChartUrl(chartId), window.location.href);
    shareUrl.search = "";
    shareUrl.hash = "";
    const shareText = [
      "☆" + (row.original_level ?? "") + " " + window.cpiShareText.formatTitle(row.title) + (shareDifficultyLabel ? " [" + shareDifficultyLabel + "]" : ""),
      "",
      ...sharePredLines,
      "",
      "Feature: " + shareFeatures,
      "",
      shareUrl,
    ].join("\n");
    const shareParams = new URLSearchParams({ text: shareText });
    shareButton.href = "https://x.com/intent/tweet?" + shareParams.toString();
    shareButton.hidden = false;
  }
}

function renderChart() {
  chartInitializeBackLink();
  const csvText = window.__CSV_BUNDLE__;
  const chartId = new URLSearchParams(window.location.search).get("id") || document.body?.dataset.chartId || "";

  if (typeof csvText !== "string" || !chartId) {
    showChartError("譜面が見つかりません。");
    return;
  }

  try {
    const rows = getChartRows(csvText);
    const rowsById = new Map(rows.map((item) => [normalizeChartId(item.chart_id), item]));
    const row = rows.find((item) => item.chart_id === chartId);
    if (!row) {
      showChartError("譜面が見つかりません。");
      return;
    }

    chartState.predRow = row;
    chartState.predRows = rows;
    chartInitializePlatform();
    if (!chartSupportsPlatform(chartState.statusPlatform)) {
      showChartError(chartState.statusPlatform === "inf"
        ? "この譜面はAC版専用です。INFINITAS版では表示できません。"
        : "この譜面はINFINITAS版専用です。AC版では表示できません。");
      return;
    }

    const chartDetailElement = document.getElementById("chartDetail");
    if (chartDetailElement) {
      chartDetailElement.hidden = false;
    }
    chartUpdateOfficialVersion(row, rows, chartState.statusPlatform);

    const difficulty = String(row.difficulty ?? "").trim().toUpperCase();
    chartState.chartId = chartId;
    const manualMemoButton = document.getElementById("chartManualMemoButton");
    if (manualMemoButton && !manualMemoButton.dataset.bound) {
      manualMemoButton.dataset.bound = "true";
      manualMemoButton.addEventListener("click", chartHandleManualMemo);
    }
    const titleElement = document.getElementById("chartMainTitle");
    if (titleElement) titleElement.textContent = row.title;
    const difficultyLabel = chartDifficultyLabels[difficulty] ?? difficulty;
    document.title = row.title + (difficultyLabel ? " [" + difficultyLabel + "]" : "")
      + " | 推定難易度・譜面傾向 | CPI:Next";

    const numericScale = getChartNumericScale(rows);
    const chartLevelElement = document.getElementById("chartLevel");
    chartLevelElement.textContent = "☆" + row.original_level;
    setChartNumericColor(chartLevelElement, row.original_level, numericScale);





    const numericScales = Object.fromEntries(Object.keys(chartPredModes).map((mode) => [mode, getChartNumericScale(rows, mode)]));
    chartRenderDifficultyChip();
    chartState.predNumericScales = numericScales;
    const predPositions = renderChartPredHistogramsForCurrentWidth();

    document.getElementById("chartFeatures").innerHTML = renderChartFeatureChips(row, true);
    chartInitializeCurrentStatus();
    chartInitializeOptionMemos();
    void chartLoadPersonalAnalysis();
    document.getElementById("chartBpm").textContent = formatChartBpm(row.bpm_min, row.bpm_max);
    const textageOnePlayerUrl = row.url || window.__TEXTAGE_URLS__?.[normalizeChartId(row.chart_id)] || "";
    setTextageLink(document.getElementById("textage1pLink"), textageOnePlayerUrl);
    setTextageLink(document.getElementById("textage2pLink"), getTextageTwoPlayerUrl(textageOnePlayerUrl));
    chartUpdateShareLink(row, predPositions);
    document.getElementById("chartDetail").hidden = false;
    void chartLoadManualMemoState();
    window.cpiAnalytics?.track("chart_view", {
      chart_id: chartId,
      level: row.original_level,
      difficulty,
    });
  } catch (error) {
    console.error(error);
    showChartError("譜面データを読み込めませんでした。");
  }
}

window.addEventListener("resize", scheduleChartPredHistogramResize, { passive: true });
window.addEventListener("cpi:storage-changed", chartLoadOptionMemoState);
for (const platform of ["ac", "inf"]) {
  const suffix = platform === "inf" ? "-inf" : "";
  for (const event of ["cpi:storage-changed", "cpi:storage-versionchange"]) {
    window.addEventListener(event + suffix, () => {
      if (chartState.statusPlatform === platform) {
        void chartLoadStatusState();
        void chartLoadManualMemoState();
        void chartLoadPersonalAnalysis();
      }
    });
  }
}
window.addEventListener("cpi:status-changed", event => {
  if ((event.detail?.platform ?? "ac") === chartState.statusPlatform) {
    void chartLoadStatusState();
    void chartLoadPersonalAnalysis();
  }
});
window.addEventListener("pageshow", chartLoadOptionMemoState);
window.addEventListener("pageshow", chartLoadStatusState);
window.addEventListener("pageshow", chartLoadManualMemoState);
window.addEventListener("pageshow", chartLoadPersonalAnalysis);
window.addEventListener("focus", chartLoadOptionMemoState);
window.addEventListener("focus", chartLoadStatusState);
window.addEventListener("focus", chartLoadManualMemoState);
window.addEventListener("focus", chartLoadPersonalAnalysis);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    void chartLoadOptionMemoState();
    void chartLoadStatusState();
    void chartLoadManualMemoState();
    void chartLoadPersonalAnalysis();
  }
});
document.addEventListener("DOMContentLoaded", renderChart);
