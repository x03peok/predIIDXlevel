(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CpiDifficultyPagesCore = api;
})(globalThis, function () {
  "use strict";

  const difficultyOrder = ["NORMAL", "HYPER", "ANOTHER", "LEGGENDARIA"];
  const difficultyLabels = {
    NORMAL: "N",
    HYPER: "H",
    ANOTHER: "A",
    LEGGENDARIA: "L",
  };
  const predKeys = { easy: "easy", normal: "normal", hard: "hard" };

  function getPredValue(chart, mode) {
    const value = Number(chart?.pred?.[predKeys[mode] ?? "normal"]);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function getPredBin(value) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const text = String(value).trim();
    const decimal = text.match(/^(\d+)(?:\.(\d*))?$/);
    if (decimal) return Number(decimal[1]) * 10 + Number((decimal[2] || "0")[0]);
    const numeric = Number(text);
    return Number.isFinite(numeric) ? Math.floor(numeric * 10 + 1e-9) : null;
  }

  function filterCharts(charts, platform) {
    return charts.filter(chart => Array.isArray(chart.platforms)
      ? chart.platforms.includes(platform)
      : String(chart.platforms ?? "").toLowerCase().split(/[|,]/).map(value => value.trim()).includes(platform));
  }

  function getStrongFeatures(features) {
    return String(features ?? "").split("、")
      .map(feature => feature.trim())
      .filter(feature => feature.endsWith("+"));
  }

  function sortCharts(charts) {
    const collator = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });
    return charts.sort((left, right) => collator.compare(left.title, right.title)
      || difficultyOrder.indexOf(String(left.difficulty).toUpperCase()) - difficultyOrder.indexOf(String(right.difficulty).toUpperCase())
      || collator.compare(String(left.id ?? left.chart_id), String(right.id ?? right.chart_id)));
  }

  function buildGroups(charts, platform, mode, direction = "asc") {
    const groups = new Map();
    for (const chart of filterCharts(charts, platform)) {
      const bin = getPredBin(getPredValue(chart, mode));
      if (!groups.has(bin)) groups.set(bin, []);
      groups.get(bin).push(chart);
    }
    return [...groups]
      .sort(([left], [right]) => left === null ? (right === null ? 0 : 1)
        : right === null ? -1 : direction === "desc" ? right - left : left - right)
      .map(([bin, items]) => ({ bin, charts: sortCharts(items) }));
  }

  function getPredColor(value) {
    const stops = [
      { value: 8, color: [37, 99, 235] },
      { value: 9, color: [249, 115, 22] },
      { value: 10, color: [22, 163, 74] },
      { value: 11, color: [220, 38, 38] },
      { value: 12, color: [147, 51, 234] },
      { value: 13, color: [109, 40, 217] },
      { value: 14, color: [76, 29, 149] },
    ];
    const clamped = Math.min(14, Math.max(8, Number(value)));
    let start = stops[0];
    let end = stops.at(-1);
    for (let index = 1; index < stops.length; index += 1) {
      if (clamped <= stops[index].value) {
        start = stops[index - 1];
        end = stops[index];
        break;
      }
    }
    const ratio = (clamped - start.value) / (end.value - start.value);
    return "rgb(" + start.color.map((channel, index) => Math.round(
      channel + (end.color[index] - channel) * ratio,
    )).join(", ") + ")";
  }

  return { difficultyLabels, buildGroups, filterCharts, getPredBin, getPredColor, getPredValue, getStrongFeatures };
});
