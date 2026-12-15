"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const scrollTopButton = document.getElementById("similarScrollTop");
  const updateScrollTopButton = () => { scrollTopButton.hidden = window.scrollY <= 0; };
  scrollTopButton.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  window.addEventListener("scroll", updateScrollTopButton, { passive: true });
  updateScrollTopButton();
  const core = window.cpiSimilarSearch;
  const form = document.getElementById("similarForm");
  const query = document.getElementById("similarQuery");
  const suggestions = document.getElementById("similarSuggestions");
  const selectedLabel = document.getElementById("similarSelected");
  const selectedBadge = document.getElementById("similarSelectedBadge");
  const error = document.getElementById("similarError");
  const resultsPanel = document.getElementById("similarResults");
  const resultRows = document.getElementById("similarResultRows");
  const sort = document.getElementById("similarSort");
  const more = document.getElementById("similarMore");
  const share = document.getElementById("similarShare");
  const modeLabels = { easy: "イージー", normal: "ノマゲ", hard: "ハード" };
  const levels = [8, 9, 10, 11, 12];
  const pageSize = 10;
  const state = { platform: "ac", selected: null, suggestions: [], active: -1, results: null, shown: pageSize, sort: "similar" };
  const decoder = document.createElement("textarea");
  const decodeTitle = value => {
    decoder.innerHTML = value;
    const stripped = decoder.value.replace(/<\/?[A-Za-z][^>]*>/g, "");
    decoder.innerHTML = stripped;
    return decoder.value.trim();
  };
  const field = name => form.elements.namedItem(name);
  let charts, featureData;
  try {
    featureData = window.__FEATURE_DATA__;
    if (!core || typeof window.__CSV_BUNDLE__ !== "string" || featureData?.version !== 1
      || featureData.id !== window.__FEATURE_DATA_ID__) throw new Error("譜面データを読み込めませんでした。再読み込みしてください。");
    charts = core.parseCharts(window.__CSV_BUNDLE__, decodeTitle);
  } catch (exception) {
    const message = document.getElementById("similarLoadError");
    message.textContent = exception.message;
    message.hidden = false;
    form.querySelector('[type="submit"]').disabled = true;
    return;
  }
  const byId = new Map(charts.map(chart => [chart.id, chart]));

  function setError(message = "") {
    error.textContent = message;
    error.hidden = !message;
  }
  function hideSuggestions() {
    suggestions.hidden = true;
    query.setAttribute("aria-expanded", "false");
    query.removeAttribute("aria-activedescendant");
    state.active = -1;
  }
  function chartChip(chart) {
    const title = document.createElement("span");
    title.className = "chart-link difficulty--" + chart.difficulty.toLowerCase();
    const name = document.createElement("span");
    name.className = "chart-title-cell__name";
    name.textContent = chart.title;
    const difficulty = document.createElement("span");
    difficulty.className = "chart-title-cell__difficulty";
    difficulty.textContent = " [" + core.labels[chart.difficulty] + "]";
    title.append(name, difficulty);
    const level = document.createElement("span");
    level.className = "similar-suggestion-level";
    level.textContent = "☆" + chart.level;
    return [title, level];
  }
  function chartDetailLink(chart, title) {
    const link = document.createElement("a");
    const url = new URL("chart-pages/" + encodeURIComponent(chart.id) + ".html", window.location.href);
    if (state.platform === "inf") url.searchParams.set("platform", "inf");
    link.href = url.href;
    link.className = "similar-result-card__link";
    link.append(title);
    return link;
  }
  function showSelected() {
    selectedLabel.hidden = !state.selected;
    selectedBadge.hidden = !state.selected;
    selectedLabel.replaceChildren();
    if (!state.selected) return;
    const chart = state.selected;
    const header = document.createElement("div");
    header.className = "similar-result-card__header";
    const [title, level] = chartChip(chart);
    header.append(chartDetailLink(chart, title), level);
    const metrics = document.createElement("div");
    metrics.className = "similar-result-card__metrics";
    const mode = field("baseMode").value;
    const pred = chart.pred[mode];
    const predLabel = document.createElement("span");
    predLabel.className = "similar-result-card__pred";
    predLabel.append(modeLabels[mode] + "Pred ");
    const value = document.createElement("strong");
    value.textContent = Number.isFinite(pred) ? pred.toFixed(2) : "未算出";
    if (Number.isFinite(pred) && window.CpiDifficultyPagesCore) value.style.color = window.CpiDifficultyPagesCore.getPredColor(pred);
    predLabel.append(value);
    const bpm = document.createElement("span");
    bpm.className = "similar-result-card__bpm";
    bpm.textContent = "BPM " + formatBpm(chart);
    metrics.append(predLabel, bpm);
    selectedLabel.append(header, metrics, makeFeatureChips(chart));
  }
  function selectChart(chart) {
    state.selected = chart;
    query.value = "";
    showSelected();
    hideSuggestions();
    setError();
  }
  function setActive(index) {
    state.active = index;
    [...suggestions.children].forEach((item, position) => item.setAttribute("aria-selected", String(position === index)));
    if (index >= 0) {
      query.setAttribute("aria-activedescendant", "similarOption" + index);
      suggestions.children[index]?.scrollIntoView({ block: "nearest" });
    } else query.removeAttribute("aria-activedescendant");
  }
  function showSuggestions() {
    state.suggestions = core.findSuggestions(charts, query.value, state.platform);
    suggestions.replaceChildren();
    state.suggestions.forEach((chart, index) => {
      const item = document.createElement("li");
      item.id = "similarOption" + index;
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", "false");
      item.append(...chartChip(chart));
      item.addEventListener("click", () => selectChart(chart));
      suggestions.append(item);
    });
    suggestions.hidden = !state.suggestions.length;
    query.setAttribute("aria-expanded", String(!suggestions.hidden));
    setActive(-1);
  }
  function invalidateResults() {
    state.results = null;
    resultsPanel.hidden = true;
    setError();
  }
  function setPlatform(platform, persist = false) {
    state.platform = platform;
    document.body.dataset.platform = platform;
    form.querySelectorAll('[name="platform"]').forEach(input => { input.checked = input.value === platform; });
    if (persist) {
      try { localStorage.setItem("cpi-next-record-platform", platform); } catch { /* Storage is optional. */ }
    }
    if (state.selected && !state.selected.platforms.includes(platform)) selectChart(null);
  }
  function getOptions() {
    return {
      platform: state.platform, baseMode: field("baseMode").value, targetMode: field("targetMode").value,
      direction: field("direction").value, featureWeight: field("featureWeight").value,
      levels: [...form.querySelectorAll('[name="level"]:checked')].map(input => Number(input.value)),
    };
  }
  function writeUrl(push) {
    const options = getOptions();
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("chart", state.selected.id);
    url.searchParams.set("platform", options.platform);
    url.searchParams.set("base", options.baseMode);
    url.searchParams.set("target", options.targetMode);
    url.searchParams.set("direction", options.direction);
    url.searchParams.set("feature", options.featureWeight);
    url.searchParams.set("levels", options.levels.join(","));
    url.searchParams.set("sort", state.sort);
    const publicUrl = new URL("https://cpi-next.com/similar.html");
    publicUrl.search = url.search;
    const target = options.targetMode === "same" ? options.baseMode : options.targetMode;
    const levelText = options.levels.length === levels.length ? "☆8〜12" : options.levels.map(level => "☆" + level).join("・");
    const lampColor = { easy: "🟩", normal: "🟦", hard: "🟥" }[options.baseMode];
    const suffix = " [" + core.labels[state.selected.difficulty] + "] " + lampColor + "と似ている譜面一覧 #CPINext";
    const conditions = [
      "", "＜条件＞", "・" + (options.platform === "inf" ? "INFINITAS" : "AC"), "・" + levelText,
      "・対象ランプ：" + modeLabels[target],
      "・難易度：" + ({ easier: "易しめ", same: "同程度", harder: "難しめ" })[options.direction],
      "・譜面傾向の重視度：" + ({ low: "低め", normal: "標準", high: "高め" })[options.featureWeight],
    ].join("\n");
    const title = window.cpiShareText?.formatTitle(state.selected.title) ?? state.selected.title;
    const weight = char => char.codePointAt(0) <= 0x7f ? 1 : 2;
    const budget = 255 - Array.from(suffix + conditions).reduce((sum, char) => sum + weight(char), 0);
    let titleWeight = 0, shortTitle = "";
    for (const char of title) {
      if (titleWeight + weight(char) > budget - 2) { shortTitle += "…"; break; }
      shortTitle += char;
      titleWeight += weight(char);
    }
    const shareText = shortTitle + suffix + conditions;
    share.href = "https://x.com/intent/tweet?" + new URLSearchParams({ text: shareText, url: publicUrl.href });
    try { history[push ? "pushState" : "replaceState"]({}, "", url); } catch { /* Local files may not allow history changes. */ }
  }
  function formatBpm(chart) {
    if (!chart.bpmMin && !chart.bpmMax) return "―";
    const min = chart.bpmMin ?? chart.bpmMax, max = chart.bpmMax ?? chart.bpmMin;
    return min === max ? String(min) : min + "–" + max;
  }
  function makeFeatureChips(chart) {
    const chips = document.createElement("div");
    chips.className = "feature-chips similar-result-card__features";
    for (const feature of chart.features.split("、").filter(value => value && value !== "特徴なし")) {
      const chip = document.createElement("span");
      const plus = feature.match(/\+{1,2}$/)?.[0].length ?? 0;
      chip.className = "feature-chip feature-chip--plus-" + plus;
      chip.textContent = feature;
      chips.append(chip);
    }
    if (!chips.children.length) chips.textContent = "特徴なし";
    return chips;
  }
  function renderResults() {
    if (!state.results) return;
    const { options, matches } = state.results;
    const targetMode = options.targetMode === "same" ? options.baseMode : options.targetMode;
    const ordered = [...matches];
    if (state.sort !== "similar") ordered.sort((a, b) => (state.sort === "asc" ? a.pred - b.pred : b.pred - a.pred) || a.score - b.score);
    const fragment = document.createDocumentFragment();
    for (const match of ordered.slice(0, state.shown)) {
      const { chart, pred, delta } = match;
      const card = document.createElement("article");
      card.className = "similar-result-card";
      const header = document.createElement("div");
      header.className = "similar-result-card__header";
      const [title, level] = chartChip(chart);
      const link = chartDetailLink(chart, title);
      header.append(link, level);
      const metrics = document.createElement("div");
      metrics.className = "similar-result-card__metrics";
      const predLabel = document.createElement("span");
      predLabel.className = "similar-result-card__pred";
      predLabel.append(modeLabels[targetMode] + "Pred ");
      const predValue = document.createElement("strong");
      predValue.className = "numeric-value numeric-value--pred";
      predValue.textContent = pred.toFixed(2);
      if (window.CpiDifficultyPagesCore) predValue.style.color = window.CpiDifficultyPagesCore.getPredColor(pred);
      predLabel.append(predValue);
      const roundedDelta = Math.round(delta * 100) / 100;
      const deltaText = (roundedDelta > 0 ? "+" : "") + roundedDelta.toFixed(2);
      const difference = document.createElement("span");
      difference.className = "similar-result-card__delta" + (roundedDelta > 0 ? " similar-delta--higher" : roundedDelta < 0 ? " similar-delta--lower" : "");
      difference.textContent = "Pred差 " + deltaText;
      const bpm = document.createElement("span");
      bpm.className = "similar-result-card__bpm";
      bpm.textContent = "BPM " + formatBpm(chart);
      metrics.append(predLabel, difference, bpm);
      const chips = makeFeatureChips(chart);
      const rebase = document.createElement("button");
      rebase.type = "button";
      rebase.className = "similar-rebase";
      rebase.dataset.rebase = chart.id;
      rebase.textContent = "基準にする";
      const footer = document.createElement("div");
      footer.className = "similar-result-card__footer";
      footer.append(chips, rebase);
      card.append(header, metrics, footer);
      fragment.append(card);
    }
    if (!ordered.length) {
      const empty = document.createElement("p");
      empty.className = "similar-results__empty";
      empty.textContent = "条件に合う譜面はありません。レベルや難易度を変更してください。";
      fragment.append(empty);
    }
    resultRows.replaceChildren(fragment);
    more.hidden = state.shown >= ordered.length;
    more.textContent = "さらに表示（残り" + (ordered.length - state.shown).toLocaleString() + "件）";
    resultsPanel.hidden = false;
  }
  function runSearch(push = true) {
    const options = getOptions();
    hideSuggestions();
    if (!state.selected) { setError("候補から基準譜面を選択してください。"); query.focus(); return false; }
    if (!options.levels.length) { setError("対象レベルを1つ以上選択してください。"); return false; }
    if (!Number.isFinite(state.selected.pred[options.baseMode])) {
      setError("選択した基準ランプのPredが未算出です。別のランプまたは譜面を選択してください。"); return false;
    }
    if (!core.getVector(featureData, state.selected.id, options.baseMode)) {
      setError("選択した基準ランプの譜面傾向が未算出のため、類似譜面を検索できません。"); return false;
    }
    setError();
    const matches = core.search(charts, featureData, state.selected, options);
    state.results = { options, matches };
    state.shown = pageSize;
    renderResults();
    writeUrl(push);
    if (push) resultsPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    return true;
  }
  function restoreUrl() {
    const params = new URL(window.location.href).searchParams;
    let saved = "ac";
    try { saved = localStorage.getItem("cpi-next-record-platform") === "inf" ? "inf" : "ac"; } catch { /* Storage is optional. */ }
    const platform = params.get("platform");
    setPlatform(platform === "ac" || platform === "inf" ? platform : saved);
    const values = {
      baseMode: [core.modes, "normal", params.get("base")],
      targetMode: [["same", ...core.modes], "same", params.get("target")],
      direction: [["easier", "same", "harder"], "same", params.get("direction")],
      featureWeight: [["low", "normal", "high"], "normal", params.get("feature")],
    };
    for (const [name, [allowed, fallback, value]] of Object.entries(values)) field(name).value = allowed.includes(value) ? value : fallback;
    const requested = params.has("levels") ? params.get("levels").split(",").map(Number).filter(level => levels.includes(level)) : levels;
    form.querySelectorAll('[name="level"]').forEach(input => { input.checked = requested.includes(Number(input.value)); });
    state.sort = ["similar", "asc", "desc"].includes(params.get("sort")) ? params.get("sort") : "similar";
    sort.value = state.sort;
    const chart = byId.get(params.get("chart"));
    selectChart(chart?.platforms.includes(state.platform) ? chart : null);
    invalidateResults();
    if (state.selected) runSearch(false);
  }

  query.addEventListener("input", () => {
    state.selected = null;
    showSelected();
    invalidateResults();
    showSuggestions();
  });
  query.addEventListener("focus", () => { if (!state.selected) showSuggestions(); });
  query.addEventListener("keydown", event => {
    if (event.key === "Escape") { hideSuggestions(); return; }
    if (suggestions.hidden) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const count = state.suggestions.length;
      const next = state.active < 0 ? (event.key === "ArrowDown" ? 0 : count - 1)
        : (state.active + (event.key === "ArrowDown" ? 1 : count - 1)) % count;
      setActive(next);
    } else if (event.key === "Enter" && state.active >= 0) {
      event.preventDefault();
      selectChart(state.suggestions[state.active]);
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!event.target.closest(".similar-search-field")) hideSuggestions();
    if (!event.target.closest(".similar-info")) {
      document.querySelectorAll(".similar-info[open]").forEach(info => { info.open = false; });
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    document.querySelectorAll(".similar-info[open]").forEach(info => {
      info.open = false;
      info.querySelector("summary").focus();
    });
  });
  form.addEventListener("change", event => {
    invalidateResults();
    if (event.target.name === "baseMode") showSelected();
    if (event.target.name === "platform") {
      setPlatform(event.target.value, true);
      if (!state.selected) showSuggestions();
    }
  });
  form.addEventListener("submit", event => { event.preventDefault(); runSearch(); });
  sort.addEventListener("change", () => {
    state.sort = sort.value;
    state.shown = pageSize;
    renderResults();
    if (state.results) writeUrl(false);
  });
  more.addEventListener("click", () => { state.shown += pageSize; renderResults(); });
  resultRows.addEventListener("click", event => {
    const button = event.target.closest("[data-rebase]");
    if (!button) return;
    const chart = byId.get(button.dataset.rebase);
    if (!chart) return;
    const options = getOptions();
    field("baseMode").value = options.targetMode === "same" ? options.baseMode : options.targetMode;
    selectChart(chart);
    runSearch();
  });
  window.addEventListener("popstate", restoreUrl);
  restoreUrl();
});
