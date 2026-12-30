(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.cpiInfinitasPacks = api;
})(globalThis, function () {
  "use strict";

  const modes = ["easy", "normal", "hard"];
  const modeLabels = { easy: "イージー", normal: "ノマゲ", hard: "ハード" };
  const levels = [8, 9, 10, 11, 12];
  const rankOrder = ["四段", "五段", "六段", "七段", "八段", "九段", "十段", "中伝", "皆伝"];
  const binSize = 0.2;
  const binsPerPred = 5;

  function getBinIndex(value) {
    return Math.floor((value + 1e-9) * binsPerPred);
  }

  function formatPackDisplayName(name) {
    return String(name ?? "")
      .replace(/^beatmania\s+iidx\s+infinitas\s*/i, "")
      .replace(/\s*楽曲パック\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeSongQuery(value) {
    return String(value ?? "").normalize("NFKC").toLocaleLowerCase("ja").replace(/\s+/g, "");
  }

  function buildSongCatalog(packData, charts) {
    const packChartIds = new Set((packData?.packs ?? []).flatMap((pack) => pack.chartIds ?? []).map(String));
    const songs = new Map();
    for (const chart of charts) {
      if (!chart.title) continue;
      const key = normalizeSongQuery(chart.title);
      let song = songs.get(key);
      if (!song) {
        song = { key, title: chart.title, aliases: new Set(), chartIds: new Set(), inInfinitas: false, inPack: false };
        songs.set(key, song);
      }
      song.aliases.add(chart.title);
      (chart.officialTitles ?? []).forEach((title) => song.aliases.add(title));
      song.chartIds.add(String(chart.id));
      if (chart.platforms?.includes("inf")) {
        song.inInfinitas = true;
        if (packChartIds.has(String(chart.id))) song.inPack = true;
      }
    }
    return [...songs.values()].map((song) => ({
      key: song.key,
      title: song.title,
      aliases: [...song.aliases],
      chartIds: [...song.chartIds],
      inInfinitas: song.inInfinitas,
      inPack: song.inPack,
    }));
  }

  function findSongSuggestions(songs, query, limit = 8) {
    const needle = normalizeSongQuery(query);
    if (!needle || !Array.isArray(songs)) return [];
    const collator = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });
    return songs.map((song) => {
      const aliases = song.aliases.map(normalizeSongQuery);
      const exact = aliases.some((alias) => alias === needle);
      const startsWith = aliases.some((alias) => alias.startsWith(needle));
      const matches = needle.length >= 3 && aliases.some((alias) => alias.includes(needle));
      return { song, priority: exact ? 0 : startsWith ? 1 : matches ? 2 : 3 };
    }).filter((entry) => entry.priority < 3)
      .sort((a, b) => a.priority - b.priority || collator.compare(a.song.title, b.song.title))
      .slice(0, Math.max(1, limit)).map((entry) => entry.song);
  }

  function getInfinitasRankPreds(rows) {
    if (!Array.isArray(rows)) return [];
    return rankOrder.flatMap((rank) => {
      const finalStage = rows.find((row) => row.version === "INFINITAS" && row.class === rank
        && String(row.stage ?? "").trim().toUpperCase() === "FINAL");
      const pred = Number(finalStage?.pred);
      return Number.isFinite(pred) && pred > 0
        ? [{ rank, pred, displayPred: (Math.round(pred * 10) / 10).toFixed(1) }]
        : [];
    });
  }

  function countChartsInPredRange(charts, mode, min, max) {
    if (!Array.isArray(charts) || !modes.includes(mode)
      || (min !== null && !Number.isFinite(min))
      || (max !== null && !Number.isFinite(max))
      || (min === null && max === null)
      || (min !== null && max !== null && min > max)) return 0;
    return charts.filter((chart) => chart.platforms?.includes("inf")
      && levels.includes(Number(chart.level))
      && Number.isFinite(chart.pred?.[mode])
      && (min === null || chart.pred[mode] >= min - 1e-9)
      && (max === null || chart.pred[mode] <= max + 1e-9)).length;
  }

  function getRankGoalRange(currentMarker, goalMarker) {
    if (!currentMarker && !goalMarker) return null;
    const currentPred = currentMarker ? Number(currentMarker.pred) : null;
    const goalPred = goalMarker ? Number(goalMarker.pred) : null;
    if ((currentPred !== null && (!Number.isFinite(currentPred) || currentPred <= 0))
      || (goalPred !== null && (!Number.isFinite(goalPred) || goalPred <= 0))) return null;
    const current = currentPred === null ? null : Number(currentPred.toFixed(10));
    const goal = goalPred === null ? null : Number(goalPred.toFixed(10));
    const min = current === null ? null : Number((current - 0.1).toFixed(10));
    const max = goal === null ? null : Number((goal + 0.1).toFixed(10));
    return {
      min,
      max,
      current,
      goal,
    };
  }

  function isRankOrderReversed(currentMarker, goalMarker) {
    if (!currentMarker || !goalMarker) return false;
    const currentIndex = rankOrder.indexOf(currentMarker.rank);
    const goalIndex = rankOrder.indexOf(goalMarker.rank);
    return currentIndex >= 0 && goalIndex >= 0 && currentIndex > goalIndex;
  }

  function normalizePackOwnershipState(state) {
    return state === "owned" || state === "unowned" ? state : "unset";
  }

  function matchesPackOwnership(state, filter) {
    return !filter || normalizePackOwnershipState(state) === filter;
  }

  function buildPackStats(packData, charts, rankMarkers = []) {
    if (!Array.isArray(packData?.packs) || !Array.isArray(charts)) {
      throw new TypeError("パックまたは譜面データが不正です。");
    }

    const chartById = new Map(charts.map((chart) => [String(chart.id), chart]));
    const supportedCharts = charts.filter((chart) => chart.platforms?.includes("inf")
      && levels.includes(Number(chart.level)));
    const allPredIndexes = supportedCharts.flatMap((chart) => modes.map((mode) => chart.pred?.[mode]))
      .filter(Number.isFinite).concat(rankMarkers.map((marker) => marker.pred).filter(Number.isFinite))
      .map(getBinIndex);
    const predRange = allPredIndexes.length
      ? { min: Math.min(...allPredIndexes), max: Math.max(...allPredIndexes) }
      : null;
    const modeRanges = Object.fromEntries(modes.map((mode) => [mode, predRange]));

    const packs = packData.packs.map((pack) => {
      const listedIds = Array.isArray(pack.chartIds) ? pack.chartIds : [];
      const foundCharts = listedIds.map((id) => chartById.get(String(id))).filter(Boolean);
      const mappedCharts = foundCharts.filter((chart) => chart.platforms?.includes("inf"));
      const targetCharts = mappedCharts.filter((chart) => levels.includes(Number(chart.level)));
      const levelCounts = Object.fromEntries(levels.map((level) => [level,
        targetCharts.filter((chart) => Number(chart.level) === level).length]));
      const distributions = Object.fromEntries(modes.map((mode) => {
        const values = targetCharts.map((chart) => chart.pred?.[mode]).filter(Number.isFinite);
        const counts = new Map();
        values.forEach((value) => {
          const index = getBinIndex(value);
          counts.set(index, (counts.get(index) ?? 0) + 1);
        });
        const range = modeRanges[mode];
        const bins = range ? Array.from({ length: range.max - range.min + 1 }, (_, offset) => {
          const index = range.min + offset;
          return { index, start: index / binsPerPred, count: counts.get(index) ?? 0 };
        }) : [];
        return [mode, {
          scoredCount: values.length,
          unscoredCount: targetCharts.length - values.length,
          bins,
          maxCount: Math.max(0, ...counts.values()),
        }];
      }));

      return {
        id: String(pack.id ?? ""),
        name: String(pack.name ?? ""),
        mappedChartCount: mappedCharts.length,
        missingChartCount: listedIds.length - foundCharts.length,
        nonInfChartCount: foundCharts.length - mappedCharts.length,
        targetChartCount: targetCharts.length,
        levelCounts,
        distributions,
      };
    });

    const modeMaxCounts = Object.fromEntries(modes.map((mode) => [mode,
      Math.max(0, ...packs.flatMap((pack) => pack.distributions[mode].bins.map((bin) => bin.count)))]));
    const maxBinCount = Math.max(0, ...Object.values(modeMaxCounts));

    return { modes, modeLabels, levels, binSize, predRange, modeRanges, modeMaxCounts, maxBinCount, packs };
  }

  return {
    modes, modeLabels, levels, rankOrder, binSize, formatPackDisplayName, normalizeSongQuery,
    buildSongCatalog, findSongSuggestions, getInfinitasRankPreds, getRankGoalRange, isRankOrderReversed,
    normalizePackOwnershipState, matchesPackOwnership, countChartsInPredRange, buildPackStats,
  };
});
