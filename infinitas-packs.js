"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const query = document.getElementById("packQuery");
  const clearQuery = document.getElementById("packQueryClear");
  const songQuery = document.getElementById("packSongQuery");
  const clearSongQuery = document.getElementById("packSongQueryClear");
  const songSearch = document.getElementById("packSongSearch");
  const songSuggestions = document.getElementById("packSongSuggestions");
  const songStatus = document.getElementById("packSongStatus");
  const songSelected = document.getElementById("packSongSelected");
  const resultCount = document.getElementById("packResultCount");
  const cards = document.getElementById("packCards");
  const empty = document.getElementById("packEmpty");
  const loadError = document.getElementById("packLoadError");
  const rankTargetModes = [...document.querySelectorAll('input[name="packRankTargetMode"]')];
  const predTargetModes = [...document.querySelectorAll('input[name="packTargetMode"]')];
  const currentRankSelect = document.getElementById("packCurrentRank");
  const goalRankSelect = document.getElementById("packGoalRank");
  const currentRankSelected = document.getElementById("packCurrentRankSelected");
  const goalRankSelected = document.getElementById("packGoalRankSelected");
  const predMin = document.getElementById("packPredMin");
  const predMax = document.getElementById("packPredMax");
  const predAutofill = document.getElementById("packPredAutofill");
  const targetClear = document.getElementById("packTargetClear");
  const targetStatus = document.getElementById("packTargetStatus");
  const rankTargetStatus = document.getElementById("packRankTargetStatus");
  const sortSelect = document.getElementById("packSort");
  const ownershipFilter = document.getElementById("packOwnershipFilter");
  const scrollTop = document.getElementById("packScrollTop");
  const entries = [];
  const packOwnershipKey = "cpi-next-inf-pack:";
  let comparisonWasActive = false;
  let songCatalog = [];
  let selectedSong = null;
  let rankMarkers = [];
  let selectedRankGuides = new Set();
  let aptitudeRows = [];
  let aptitudeAnalysisEngine = null;
  let aptitudeRanges = {};
  let aptitudeRefreshSequence = 0;
  const formatPred = (value) => Number(value.toFixed(10)).toString();
  const formatPredRange = (min, max) => min === null
    ? `${formatPred(max)}以下`
    : max === null ? `${formatPred(min)}以上` : `${formatPred(min)}〜${formatPred(max)}`;
  const formatRankLabel = (currentRank, goalRank) => currentRank && goalRank
    ? `${currentRank.rank}→${goalRank.rank}目標／`
    : currentRank ? `現在${currentRank.rank}／`
      : goalRank ? `目標${goalRank.rank}／` : "";
  const formatRankResultLabel = (currentRank, goalRank) => currentRank && goalRank
    ? `${currentRank.rank}→${goalRank.rank}目標`
    : currentRank ? `${currentRank.rank}以上`
      : goalRank ? `${goalRank.rank}以下` : "";
  const selectedMode = (controls) => controls.find((input) => input.checked)?.value ?? "normal";
  const data = window.__INFINITAS_PACKS__;
  const core = window.cpiInfinitasPacks;
  const chartCore = window.cpiSimilarSearch;
  const decoder = document.createElement("textarea");
  const decodeTitle = (value) => {
    decoder.innerHTML = value;
    const stripped = decoder.value.replace(/<\/?[A-Za-z][^>]*>/g, "");
    decoder.innerHTML = stripped;
    return decoder.value.trim();
  };

  function readPackOwnership(packId) {
    try {
      return core.normalizePackOwnershipState(window.localStorage.getItem(packOwnershipKey + packId));
    } catch {
      return "unset";
    }
  }

  function updateOwnershipChip(chip, state) {
    const labels = { owned: "所持", unowned: "未所持", unset: "未設定" };
    chip.dataset.state = state;
    chip.textContent = labels[state];
    chip.setAttribute("aria-label", "パック所持状況: " + labels[state]);
  }

  const updateScrollTop = () => { scrollTop.hidden = window.scrollY <= 0; };
  scrollTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  window.addEventListener("scroll", updateScrollTop, { passive: true });
  updateScrollTop();

  function showLoadError(message) {
    loadError.textContent = message;
    loadError.hidden = false;
    resultCount.textContent = "データを表示できません";
  }

  function updateAptitudeAutofillVisibility() {
    predAutofill.hidden = !aptitudeRanges[selectedMode(predTargetModes)];
  }

  async function refreshInfinitasAptitudeRanges() {
    const sequence = ++aptitudeRefreshSequence;
    if (!window.cpiStorage || !window.cpiCreateTargetAnalysis || !window.cpiPrediction?.probabilityRange
      || aptitudeRows.length === 0) {
      aptitudeRanges = {};
      updateAptitudeAutofillVisibility();
      return;
    }
    try {
      let knownDatabases = null;
      try {
        knownDatabases = await window.indexedDB?.databases?.();
      } catch {
        // Continue with the standard open path when database enumeration is unavailable.
      }
      if (Array.isArray(knownDatabases)
        && !knownDatabases.some((database) => database.name === "cpi-next-clear-status-inf")) {
        if (sequence !== aptitudeRefreshSequence) return;
        aptitudeRanges = {};
        updateAptitudeAutofillVisibility();
        return;
      }
      const database = await window.cpiStorage.open("inf");
      const records = await new Promise((resolve, reject) => {
        const transaction = database.transaction("chart-statuses", "readonly");
        const request = transaction.objectStore("chart-statuses").getAll();
        request.onsuccess = () => resolve(request.result ?? []);
        request.onerror = () => reject(request.error ?? new Error("INFINITASの登録データを読み込めませんでした。"));
      });
      const validStatuses = new Set(["failed", "assisted", "easy", "clear", "hard", "no-play", "unowned"]);
      const recordMap = new Map();
      records.forEach((record) => {
        const chartId = String(record?.chartId ?? record?.chart_id ?? "").trim();
        const status = String(record?.status ?? record?.clearType ?? "").trim().toLowerCase();
        if (/^\d+$/.test(chartId) && validStatuses.has(status)) recordMap.set(chartId, { ...record, chartId, status });
      });
      if (!aptitudeAnalysisEngine) {
        const number = (value) => {
          const text = String(value ?? "").trim();
          if (!text) return null;
          const parsed = Number(text);
          return Number.isFinite(parsed) ? parsed : null;
        };
        const predModes = {
          easy: { key: "easy_pred_skill", clear: new Set(["easy", "clear", "hard"]), notClear: new Set(["failed", "assisted"]) },
          normal: { key: "calibrated_pred_skill", clear: new Set(["clear", "hard"]), notClear: new Set(["failed", "assisted", "easy"]) },
          hard: { key: "hard_pred_skill", clear: new Set(["hard"]), notClear: new Set(["failed", "assisted", "easy", "clear"]) },
        };
        aptitudeAnalysisEngine = window.cpiCreateTargetAnalysis({
          rows: aptitudeRows,
          predModes,
          outcomes: predModes,
          featureNames: [],
          featureVector: () => [],
          number,
        });
      }
      const analysis = aptitudeAnalysisEngine(recordMap);
      const nextRanges = {};
      for (const mode of core.modes) {
        const model = analysis.modelsByMode[mode];
        const observations = analysis.observationsByMode[mode] ?? [];
        const observedChartCount = new Set(observations.map(({ row }) => String(row?.chart_id ?? ""))).size;
        if (observedChartCount < 5 || !model) continue;
        const range = window.cpiPrediction.probabilityRange(model, analysis.boundsByMode[mode]);
        if (range) nextRanges[mode] = range;
      }
      if (sequence !== aptitudeRefreshSequence) return;
      aptitudeRanges = nextRanges;
    } catch {
      if (sequence !== aptitudeRefreshSequence) return;
      aptitudeRanges = {};
    }
    updateAptitudeAutofillVisibility();
  }

  function makeCombinedHistogram(pack, stats, rankMarkers) {
    const bins = pack.distributions[stats.modes[0]].bins;
    const figure = document.createElement("figure");
    figure.className = "infinitas-pack-histogram infinitas-pack-histogram--combined";
    const heading = document.createElement("figcaption");
    heading.className = "infinitas-pack-histogram__heading";
    const title = document.createElement("strong");
    title.textContent = "Pred分布";
    const legend = document.createElement("span");
    legend.className = "infinitas-pack-histogram__legend";
    for (const mode of stats.modes) {
      const item = document.createElement("span");
      item.className = "infinitas-pack-histogram__legend-item";
      item.dataset.mode = mode;
      const swatch = document.createElement("span");
      swatch.className = "infinitas-pack-histogram__legend-swatch";
      const label = document.createElement("span");
      label.textContent = core.modeLabels[mode];
      item.append(swatch, label);
      legend.append(item);
    }
    heading.append(title, legend);
    figure.append(heading);

    if (!bins.length) {
      const note = document.createElement("p");
      note.className = "infinitas-pack-histogram__empty";
      note.textContent = "表示できるPredがありません";
      figure.append(note);
      return figure;
    }

    const predColumnWidth = 34;
    const rankColumnWidth = 52;
    const gridColumns = `${predColumnWidth}px minmax(0, 1fr) ${rankColumnWidth}px`;
    const viewport = document.createElement("div");
    viewport.className = "infinitas-pack-histogram__scroll";
    const inner = document.createElement("div");
    inner.className = "infinitas-pack-histogram__inner";
    inner.style.width = "100%";

    const columns = document.createElement("div");
    columns.className = "infinitas-pack-histogram__columns";
    columns.style.gridTemplateColumns = gridColumns;
    const predHeading = document.createElement("span");
    predHeading.textContent = "Pred";
    columns.append(predHeading);
    columns.append(document.createElement("span"));
    const rankHeading = document.createElement("span");
    rankHeading.className = "infinitas-pack-histogram__rank-heading";
    rankHeading.textContent = "段位目安";
    columns.append(rankHeading);

    const plot = document.createElement("div");
    plot.className = "infinitas-pack-histogram__plot";
    plot.style.setProperty("--pred-column-width", predColumnWidth + "px");
    plot.style.setProperty("--rank-column-width", rankColumnWidth + "px");
    plot.setAttribute("role", "group");
    plot.setAttribute("aria-label", "Pred帯ごとに、イージー・ノマゲ・ハードの順で譜面数をマス表示しています。1マスが1譜面です。破線は段位Predの目安です。");

    const binsByMode = Object.fromEntries(stats.modes.map((mode) => [mode,
      new Map(pack.distributions[mode].bins.map((bin) => [bin.index, bin]))]));
    for (const referenceBin of [...bins].reverse()) {
      const row = document.createElement("div");
      row.className = "infinitas-pack-histogram__row";
      row.style.gridTemplateColumns = gridColumns;
      row.append(document.createElement("span"));

      const lanes = document.createElement("span");
      lanes.className = "infinitas-pack-histogram__lanes";
      for (const mode of stats.modes) {
        const bin = binsByMode[mode].get(referenceBin.index) ?? { count: 0 };
        const lane = document.createElement("span");
        lane.className = "infinitas-pack-histogram__lane";
        lane.dataset.mode = mode;
        lane.setAttribute("aria-label", `${core.modeLabels[mode]}Pred: ${bin.count.toLocaleString()}譜面`);
        const bar = document.createElement("span");
        bar.className = "infinitas-pack-histogram__bar";
        for (let chart = 0; chart < bin.count; chart += 1) {
          const square = document.createElement("span");
          square.className = "infinitas-pack-histogram__square";
          square.setAttribute("aria-hidden", "true");
          bar.append(square);
        }
        lane.append(bar);
        lanes.append(lane);
      }
      row.append(lanes);
      row.append(document.createElement("span"));
      plot.append(row);
    }

    const min = bins[0].start;
    const max = bins[bins.length - 1].start + stats.binSize;
    const predRange = max - min;
    for (let tick10 = Math.ceil((min * 10) / 5) * 5; tick10 <= max * 10; tick10 += 5) {
      const pred = tick10 / 10;
      const tick = document.createElement("span");
      tick.className = "infinitas-pack-histogram__pred-tick";
      if (tick10 % 10 === 0) tick.classList.add("is-major");
      tick.style.top = (((max - pred) / predRange) * 100).toFixed(3) + "%";
      const label = document.createElement("span");
      label.textContent = pred.toFixed(1);
      label.setAttribute("aria-hidden", "true");
      tick.append(label);
      plot.append(tick);
    }
    rankMarkers.forEach((marker) => {
      if (marker.pred < min || marker.pred > max) return;
      const line = document.createElement("span");
      line.className = "infinitas-pack-histogram__rank-marker";
      line.dataset.rank = marker.rank;
      line.style.top = (((max - marker.pred) / predRange) * 100).toFixed(3) + "%";
      if (selectedRankGuides.has(marker.rank)) line.classList.add("is-forced");
      const chip = document.createElement("button");
      chip.className = "infinitas-pack-histogram__rank-chip";
      chip.type = "button";
      chip.textContent = marker.rank;
      chip.setAttribute("aria-label", marker.rank + "の段位目安");
      const clearHighlight = () => line.classList.remove("is-active");
      chip.addEventListener("pointerdown", (event) => {
        line.classList.add("is-active");
        chip.setPointerCapture(event.pointerId);
      });
      chip.addEventListener("pointerup", clearHighlight);
      chip.addEventListener("pointercancel", clearHighlight);
      chip.addEventListener("lostpointercapture", clearHighlight);
      chip.addEventListener("keydown", (event) => {
        if (event.code === "Enter" || event.code === "Space") line.classList.add("is-active");
      });
      chip.addEventListener("keyup", clearHighlight);
      chip.addEventListener("blur", clearHighlight);
      line.append(chip);
      plot.append(line);
    });

    inner.append(columns, plot);
    viewport.append(inner);
    figure.append(viewport);
    return figure;
  }

  function makePackCard(pack, stats, rankMarkers, packCharts, originalOrder) {
    const card = document.createElement("details");
    card.className = "infinitas-pack-card";
    const packageSearch = chartCore.normalizeQuery(pack.name + " " + pack.id);
    const targetCharts = packCharts.filter((chart) => stats.levels.includes(Number(chart.level)));
    const levelCharts = Object.fromEntries(stats.levels.map((level) => [level,
      targetCharts.filter((chart) => Number(chart.level) === level)]));
    const levelCells = {};
    const summary = document.createElement("summary");
    summary.className = "infinitas-pack-card__summary";
    const top = document.createElement("span");
    top.className = "infinitas-pack-card__top";
    const name = document.createElement("strong");
    name.className = "infinitas-pack-card__name";
    name.textContent = core.formatPackDisplayName(pack.name);
    const ownership = document.createElement("span");
    ownership.className = "infinitas-pack-card__ownership";
    updateOwnershipChip(ownership, readPackOwnership(pack.id));
    const disclosure = document.createElement("span");
    disclosure.className = "infinitas-pack-card__disclosure";
    disclosure.textContent = "詳細 ＋";
    top.append(name, ownership, disclosure);

    const levels = document.createElement("table");
    levels.className = "infinitas-pack-level-counts";
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    const body = document.createElement("tbody");
    const valueRow = document.createElement("tr");
    for (const level of stats.levels) {
      const heading = document.createElement("th");
      heading.scope = "col";
      heading.textContent = "☆" + level;
      headRow.append(heading);
      const value = document.createElement("td");
      const matched = document.createElement("span");
      matched.className = "infinitas-pack-level-counts__matched";
      const totalCount = pack.levelCounts[level] ?? 0;
      matched.textContent = totalCount.toLocaleString();
      const total = document.createElement("span");
      total.className = "infinitas-pack-level-counts__total";
      total.textContent = "/" + totalCount.toLocaleString();
      total.hidden = true;
      value.append(matched, total);
      valueRow.append(value);
      levelCells[level] = { matched, total, totalCount };
    }
    head.append(headRow);
    body.append(valueRow);
    levels.append(head, body);
    const matchInfo = document.createElement("div");
    matchInfo.className = "infinitas-pack-card__match-info";
    matchInfo.hidden = true;
    const targetMatch = document.createElement("p");
    targetMatch.className = "infinitas-pack-card__target-match";
    matchInfo.append(targetMatch);
    summary.append(top, levels, matchInfo);

    const content = document.createElement("div");
    content.className = "infinitas-pack-card__content";
    const histograms = document.createElement("div");
    histograms.className = "infinitas-pack-histograms";
    content.append(histograms);
    card.addEventListener("toggle", () => {
      disclosure.textContent = card.open ? "閉じる −" : "詳細 ＋";
      if (!card.open || card.dataset.histogramsRendered === "true") return;
      histograms.append(makeCombinedHistogram(pack, stats, rankMarkers));
      card.dataset.histogramsRendered = "true";
    });

    if (pack.missingChartCount > 0 || pack.nonInfChartCount > 0) {
      const warning = document.createElement("p");
      warning.className = "infinitas-pack-card__warning";
      const messages = [];
      if (pack.missingChartCount > 0) messages.push("現在の譜面データにないID " + pack.missingChartCount + "件");
      if (pack.nonInfChartCount > 0) messages.push("INFINITAS対象外 " + pack.nonInfChartCount + "譜面");
      warning.textContent = messages.join(" / ");
      content.append(warning);
    }
    card.append(summary, content);
    return {
      card, packageSearch, ownership, packId: pack.id,
      songKeys: new Set(packCharts.map((chart) => core.normalizeSongQuery(chart.title))),
      targetCharts, levelCharts, levelCells,
      originalOrder, targetMatch, matchInfo, targetCount: 0,
    };
  }

  function hideSongSuggestions() {
    songSuggestions.hidden = true;
    songQuery.setAttribute("aria-expanded", "false");
  }

  function getSongAvailability(song) {
    if (!song.inInfinitas) return "INFINITAS未収録・パック対象外";
    if (!song.inPack) return "INFINITAS収録・パック対象外";
    return "パック収録";
  }

  function updateSongSuggestions() {
    const needle = core.normalizeSongQuery(songQuery.value);
    const suggestions = core.findSongSuggestions(songCatalog, songQuery.value, 8);
    songSuggestions.replaceChildren();
    clearSongQuery.hidden = songQuery.value.length === 0;
    songSelected.hidden = !selectedSong;
    songStatus.hidden = false;
    if (!needle || selectedSong) {
      hideSongSuggestions();
      if (!selectedSong) {
        songStatus.textContent = "曲名を入力し、候補を選ぶと収録パックを検索します。";
      } else if (!selectedSong.inInfinitas) {
        songStatus.textContent = `「${selectedSong.title}」はINFINITAS未収録のため、楽曲パックには含まれません。`;
      } else if (!selectedSong.inPack) {
        songStatus.textContent = `「${selectedSong.title}」はINFINITAS収録曲ですが、楽曲パック対象外です。`;
      } else {
        songStatus.textContent = "";
        songStatus.hidden = true;
      }
      return;
    }
    if (!suggestions.length) {
      hideSongSuggestions();
      songStatus.textContent = "曲名候補がありません。別の表記で検索してください。";
      return;
    }
    suggestions.forEach((song) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "infinitas-pack-song-search__suggestion";
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      const title = document.createElement("span");
      title.className = "infinitas-pack-song-search__suggestion-title";
      title.textContent = song.title;
      const availability = document.createElement("span");
      availability.className = "infinitas-pack-song-search__suggestion-status";
      availability.textContent = getSongAvailability(song);
      availability.dataset.state = !song.inInfinitas ? "not-inf" : song.inPack ? "pack" : "inf-only";
      option.append(title, availability);
      option.addEventListener("click", () => {
        selectedSong = song;
        songQuery.value = song.title;
        updateSongSuggestions();
        filterCards();
      });
      songSuggestions.append(option);
    });
    songSuggestions.hidden = false;
    songQuery.setAttribute("aria-expanded", "true");
    songStatus.textContent = "候補を選ぶと、その曲を収録するパックに絞り込まれます。";
  }

  function filterCards() {
    const needle = chartCore.normalizeQuery(query.value);
    const lower = predMin.value === "" ? null : Number(predMin.value);
    const upper = predMax.value === "" ? null : Number(predMax.value);
    const hasRangeInput = lower !== null || upper !== null;
    const rangeComplete = Number.isFinite(lower) && Number.isFinite(upper);
    const currentRank = rankMarkers.find((item) => item.rank === currentRankSelect.value);
    const goalRank = rankMarkers.find((item) => item.rank === goalRankSelect.value);
    const hasRankSelection = Boolean(currentRankSelect.value || goalRankSelect.value);
    currentRankSelected.hidden = !currentRankSelect.value;
    goalRankSelected.hidden = !goalRankSelect.value;
    currentRankSelect.classList.toggle("has-value", Boolean(currentRankSelect.value));
    goalRankSelect.classList.toggle("has-value", Boolean(goalRankSelect.value));
    const mode = selectedMode(hasRankSelection ? rankTargetModes : predTargetModes);
    const rankRange = hasRankSelection ? core.getRankGoalRange(currentRank, goalRank) : null;
    const rankRangeInvalid = hasRankSelection && !rankRange;
    const comparisonActive = hasRankSelection
      ? Boolean(rankRange)
      : rangeComplete && lower <= upper;
    const countMin = hasRankSelection ? rankRange?.min ?? null : lower;
    const countMax = hasRankSelection ? rankRange?.max ?? null : upper;
    const rankOrderReversed = core.isRankOrderReversed(currentRank, goalRank);
    const rankRangeEmpty = Boolean(rankRange && (rankOrderReversed
      || (countMin !== null && countMax !== null && countMin > countMax)));
    selectedRankGuides = new Set(comparisonActive && hasRankSelection
      ? [currentRank, goalRank].filter(Boolean).map((rank) => rank.rank)
      : []);
    document.querySelectorAll(".infinitas-pack-histogram__rank-marker").forEach((line) => {
      line.classList.toggle("is-forced", selectedRankGuides.has(line.dataset.rank));
    });

    rankTargetStatus.hidden = !hasRankSelection;
    targetStatus.hidden = hasRankSelection;
    if (hasRankSelection) {
      if (rankRangeInvalid) {
        if (currentRank && goalRank) {
          rankTargetStatus.textContent = "目標の段位は、現在の段位より上を選んでください。";
        } else {
          rankTargetStatus.textContent = "選択した段位のPredを読み込めないため、比較できません。";
        }
      } else if (rankRangeEmpty) {
        rankTargetStatus.textContent = rankOrderReversed
          ? "現在の段位が目標の段位より上のため、該当譜面はありません。"
          : "選択した段位目安の範囲に該当する譜面はありません。";
      } else {
        const rankLabel = formatRankLabel(currentRank, goalRank);
        const rankRangeLabel = currentRank && goalRank
          ? "段位適正範囲" : currentRank ? "段位適正以上" : "段位適正以下";
        rankTargetStatus.textContent = `${rankLabel}${core.modeLabels[mode]}Predが${rankRangeLabel}の譜面数を各パックに表示しています。`;
      }
    } else if (!hasRangeInput) {
      targetStatus.textContent = "段位を選ぶか、Pred下限・上限を直接指定すると、選択ランプの☆8〜☆12譜面数を比較します。";
    } else if (!rangeComplete) {
      targetStatus.textContent = "Pred下限と上限を両方入力してください。";
    } else if (lower > upper) {
      targetStatus.textContent = "Pred上限は下限以上にしてください。";
    } else {
      targetStatus.textContent = `${core.modeLabels[mode]}Pred ${formatPredRange(lower, upper)}（両端を含む）の譜面数を各パックに表示しています。`;
    }

    if (comparisonActive !== comparisonWasActive) {
      sortSelect.value = comparisonActive ? "target" : "pack";
      comparisonWasActive = comparisonActive;
    }
    sortSelect.disabled = !comparisonActive;

    let visible = 0;
    for (const entry of entries) {
      const matchesPackage = !needle || entry.packageSearch.includes(needle);
      const matchesSong = !selectedSong || (selectedSong.inInfinitas && selectedSong.inPack
        && entry.songKeys.has(selectedSong.key));
      const ownership = readPackOwnership(entry.packId);
      updateOwnershipChip(entry.ownership, ownership);
      entry.targetCount = comparisonActive
        ? (rankRangeEmpty ? 0 : core.countChartsInPredRange(entry.targetCharts, mode, countMin, countMax))
        : 0;
      Object.entries(entry.levelCells).forEach(([level, cell]) => {
        const matchedCount = comparisonActive
          ? (rankRangeEmpty ? 0 : core.countChartsInPredRange(entry.levelCharts[level], mode, countMin, countMax))
          : cell.totalCount;
        cell.matched.textContent = matchedCount.toLocaleString();
        cell.total.hidden = !comparisonActive;
      });
      const matchesOwnership = core.matchesPackOwnership(ownership, ownershipFilter.value);
      const matches = matchesPackage && matchesSong && matchesOwnership
        && (!comparisonActive || entry.targetCount > 0);
      entry.card.hidden = !matches;
      if (comparisonActive) {
        entry.targetMatch.textContent = hasRankSelection
          ? `${formatRankResultLabel(currentRank, goalRank)}：${entry.targetCount.toLocaleString()}譜面`
          : `${core.modeLabels[mode]}Pred ${formatPredRange(countMin, countMax)}：${entry.targetCount.toLocaleString()}譜面`;
        entry.targetMatch.hidden = false;
      } else {
        entry.targetMatch.hidden = true;
      }
      entry.matchInfo.hidden = entry.targetMatch.hidden;
      if (matches) visible += 1;
    }
    const ordered = [...entries].sort((a, b) => {
      if (comparisonActive && sortSelect.value === "target") {
        return b.targetCount - a.targetCount || a.originalOrder - b.originalOrder;
      }
      return a.originalOrder - b.originalOrder;
    });
    ordered.forEach((entry) => cards.append(entry.card));

    const countLabel = needle || selectedSong || ownershipFilter.value
      ? `${visible.toLocaleString()} / ${entries.length.toLocaleString()}パック`
      : `${entries.length.toLocaleString()}パック`;
    resultCount.textContent = countLabel;
    empty.hidden = visible > 0;
    if (ownershipFilter.value) {
      const ownershipLabels = { owned: "所持", unowned: "未所持", unset: "未設定" };
      empty.textContent = comparisonActive
        ? `検索・比較条件と所持状況が「${ownershipLabels[ownershipFilter.value]}」に該当するパックがありません。`
        : `所持状況が「${ownershipLabels[ownershipFilter.value]}」のパックがありません。`;
    } else {
      empty.textContent = comparisonActive
        ? "検索・比較条件に該当する譜面を含むパックがありません。"
        : "該当するパックがありません。パック名や曲名を変えて検索してください。";
    }
    clearQuery.hidden = query.value.length === 0;
  }

  try {
    if (!core || !chartCore || !data || data.schemaVersion !== 1
      || typeof window.__CSV_BUNDLE__ !== "string") {
      throw new Error("パックまたは譜面データを読み込めませんでした。再読み込みしてください。");
    }
    const charts = chartCore.parseCharts(window.__CSV_BUNDLE__, decodeTitle);
    aptitudeRows = charts.filter((chart) => chart.platforms.includes("inf")).map((chart) => ({
      chart_id: chart.id,
      easy_pred_skill: chart.pred.easy,
      calibrated_pred_skill: chart.pred.normal,
      hard_pred_skill: chart.pred.hard,
    }));
    rankMarkers = core.getInfinitasRankPreds(window.__DANILABO_ROWS__);
    if (rankMarkers.length !== core.rankOrder.length) {
      throw new Error("INFINITAS段位Predを読み込めませんでした。");
    }
    rankMarkers.forEach((marker) => {
      const option = document.createElement("option");
      option.value = marker.rank;
      option.textContent = marker.rank;
      currentRankSelect.append(option.cloneNode(true));
      goalRankSelect.append(option);
    });
    const stats = core.buildPackStats(data, charts, rankMarkers);
    songCatalog = core.buildSongCatalog(data, charts);
    const chartById = new Map(charts.map((chart) => [String(chart.id), chart]));
    const sourcePackById = new Map(data.packs.map((pack) => [String(pack.id), pack]));
    if (stats.predRange) {
      const min = (stats.predRange.min / 5).toFixed(1);
      const max = ((stats.predRange.max + 1) / 5).toFixed(1);
      [predMin, predMax].forEach((input) => { input.min = min; input.max = max; });
    }
    stats.packs.forEach((pack, index) => {
      const sourcePack = sourcePackById.get(pack.id);
      const packCharts = (sourcePack?.chartIds ?? []).map((id) => chartById.get(String(id)))
        .filter((chart) => chart?.platforms?.includes("inf"));
      const entry = makePackCard(pack, stats, rankMarkers, packCharts, index);
      entries.push(entry);
      cards.append(entry.card);
    });
    filterCards();
    void refreshInfinitasAptitudeRanges();
  } catch (error) {
    showLoadError(error instanceof Error ? error.message : "データを読み込めませんでした。");
  }

  query.addEventListener("input", filterCards);
  ownershipFilter.addEventListener("change", filterCards);
  songQuery.addEventListener("input", () => {
    selectedSong = null;
    updateSongSuggestions();
    filterCards();
  });
  songQuery.addEventListener("keydown", (event) => {
    const firstSuggestion = songSuggestions.querySelector("button");
    if (event.key === "ArrowDown" && firstSuggestion && !songSuggestions.hidden) {
      event.preventDefault();
      firstSuggestion.focus();
    } else if (event.key === "Enter" && !songSuggestions.hidden
      && songSuggestions.children.length === 1) {
      event.preventDefault();
      songSuggestions.firstElementChild.click();
    } else if (event.key === "Escape") {
      hideSongSuggestions();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!songSearch.contains(event.target)) hideSongSuggestions();
  });
  rankTargetModes.forEach((input) => {
    input.addEventListener("change", filterCards);
  });
  predTargetModes.forEach((input) => {
    input.addEventListener("change", () => {
      updateAptitudeAutofillVisibility();
      filterCards();
    });
  });
  [predMin, predMax].forEach((input) => {
    input.addEventListener("input", () => {
      if (currentRankSelect.value || goalRankSelect.value) {
        currentRankSelect.value = "";
        goalRankSelect.value = "";
      }
      filterCards();
    });
  });
  const applyRankRange = () => {
    const current = rankMarkers.find((item) => item.rank === currentRankSelect.value);
    const goal = rankMarkers.find((item) => item.rank === goalRankSelect.value);
    const range = current || goal ? core.getRankGoalRange(current, goal) : null;
    if (range) {
      predMin.value = range.min === null ? "" : formatPred(range.min);
      predMax.value = range.max === null ? "" : formatPred(range.max);
    } else {
      predMin.value = "";
      predMax.value = "";
    }
    filterCards();
  };
  currentRankSelect.addEventListener("change", applyRankRange);
  goalRankSelect.addEventListener("change", applyRankRange);
  predAutofill.addEventListener("click", () => {
    const range = aptitudeRanges[selectedMode(predTargetModes)];
    if (!range) return;
    currentRankSelect.value = "";
    goalRankSelect.value = "";
    predMin.value = range.min.toFixed(2);
    predMax.value = range.max.toFixed(2);
    filterCards();
  });
  window.addEventListener("cpi:storage-changed-inf", () => { void refreshInfinitasAptitudeRanges(); });
  window.addEventListener("pageshow", () => {
    filterCards();
    void refreshInfinitasAptitudeRanges();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key.startsWith(packOwnershipKey)) filterCards();
  });
  sortSelect.addEventListener("change", filterCards);
  clearQuery.addEventListener("click", () => {
    query.value = "";
    filterCards();
    query.focus();
  });
  clearSongQuery.addEventListener("click", () => {
    selectedSong = null;
    songQuery.value = "";
    updateSongSuggestions();
    filterCards();
    songQuery.focus();
  });
  targetClear.addEventListener("click", () => {
    currentRankSelect.value = "";
    goalRankSelect.value = "";
    predMin.value = "";
    predMax.value = "";
    filterCards();
  });
});
