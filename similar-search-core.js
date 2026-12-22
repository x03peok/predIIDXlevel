(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.cpiSimilarSearch = api;
})(globalThis, function () {
  "use strict";

  const modes = ["easy", "normal", "hard"];
  const predKeys = { easy: "easy_pred_skill", normal: "calibrated_pred_skill", hard: "hard_pred_skill" };
  const labels = { NORMAL: "N", HYPER: "H", ANOTHER: "A", LEGGENDARIA: "L" };
  const bands = { easier: [-0.8, -0.2], same: [-0.3, 0.3], harder: [0.2, 0.8] };
  const featureLimits = { low: 1.5, normal: 1.25, high: 1.0 };
  const collator = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });

  function parseCsv(text) {
    const rows = [];
    let row = [], cell = "", quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (quoted) {
        if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"') quoted = true;
      else if (char === ",") { row.push(cell); cell = ""; }
      else if (char === "\n" || char === "\r") {
        if (char === "\r" && text[index + 1] === "\n") index += 1;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += char;
    }
    if (quoted) throw new Error("譜面データの形式が不正です。");
    if (row.length || cell) { row.push(cell); rows.push(row); }
    return rows;
  }

  function number(value) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  function parseCharts(text, decodeTitle = value => value) {
    const rows = parseCsv(text);
    const headers = (rows.shift() ?? []).map(value => value.trim());
    const index = new Map(headers.map((name, position) => [name, position]));
    for (const key of ["chart_id", "title", "difficulty", "original_level", ...Object.values(predKeys), "bpm_min", "bpm_max", "features"]) {
      if (!index.has(key)) throw new Error("譜面データを読み込めませんでした。");
    }
    return rows.map(cells => {
      const get = key => String(cells[index.get(key)] ?? "").trim();
      const platforms = get("platforms").toLowerCase().split("|").filter(Boolean);
      return {
        id: get("chart_id"), title: decodeTitle(get("title")), difficulty: get("difficulty").toUpperCase(),
        level: Number(get("original_level")), platforms: platforms.length ? platforms : ["ac", "inf"],
        officialTitles: ["official_title", "official_title_ac", "official_title_inf"].map(get).filter(Boolean).map(decodeTitle),
        pred: Object.fromEntries(modes.map(mode => [mode, number(get(predKeys[mode]))])),
        bpmMin: number(get("bpm_min")), bpmMax: number(get("bpm_max")), features: get("features"),
      };
    }).filter(chart => /^[1-9]\d*$/.test(chart.id) && chart.title && labels[chart.difficulty]);
  }

  function normalizeQuery(value) {
    return String(value ?? "").normalize("NFKC").toLocaleLowerCase("ja").replace(/\s+/g, "");
  }

  function findSuggestions(charts, query, platform, limit = 10) {
    const needle = normalizeQuery(query);
    if (!needle) return [];
    return charts.filter(chart => chart.platforms.includes(platform)).map(chart => {
      const title = normalizeQuery(chart.title);
      const aliases = [title, ...chart.officialTitles.map(normalizeQuery)];
      const difficulty = labels[chart.difficulty];
      const searchable = [...aliases, ...aliases.map(alias => alias + "[" + difficulty.toLowerCase() + "]"), chart.id];
      const match = searchable.some(value => value.includes(needle));
      const priority = chart.id === needle || title === needle ? 0 : title.startsWith(needle) ? 1 : 2;
      return { chart, match, priority };
    }).filter(item => item.match).sort((a, b) => a.priority - b.priority
      || collator.compare(a.chart.title, b.chart.title)
      || Object.keys(labels).indexOf(a.chart.difficulty) - Object.keys(labels).indexOf(b.chart.difficulty)
      || collator.compare(a.chart.id, b.chart.id)).slice(0, limit).map(item => item.chart);
  }

  function getVector(data, id, mode) {
    const vector = data?.charts?.[id]?.[data.modes?.indexOf(mode)];
    return Array.isArray(vector) && vector.length === data.features?.length && vector.every(Number.isFinite)
      ? vector.map(value => Math.max(-4, Math.min(4, value))) : null;
  }

  function search(charts, featureData, base, options) {
    const basePred = options.referencePred ?? base?.pred?.[options.baseMode];
    const targetMode = options.targetMode === "same" ? options.baseMode : options.targetMode;
    if (!Number.isFinite(basePred) || !base.platforms.includes(options.platform)
      || !modes.includes(targetMode) || !bands[options.direction]) return [];
    const baseVector = getVector(featureData, base.id, options.baseMode);
    if (!baseVector) return [];
    const [min, max] = bands[options.direction];
    const ideal = options.direction === "easier" ? -0.5 : options.direction === "harder" ? 0.5 : 0;
    const weight = { low: 0.5, normal: 1, high: 2 }[options.featureWeight] ?? 1;
    const featureLimit = featureLimits[options.featureWeight] ?? featureLimits.normal;
    return charts.flatMap(chart => {
      if (chart.id === base.id || !chart.platforms.includes(options.platform) || !options.levels.includes(chart.level)) return [];
      const pred = chart.pred[targetMode];
      if (!Number.isFinite(pred)) return [];
      const delta = pred - basePred;
      if (delta < min - 1e-9 || delta > max + 1e-9) return [];
      const vector = getVector(featureData, chart.id, targetMode);
      if (!vector) return [];
      const differences = baseVector.map((value, index) => Math.abs(value - vector[index]));
      if (differences.some(value => value > 3 + 1e-9)) return [];
      const featureDistance = Math.sqrt(differences.reduce((sum, value) => sum + value ** 2, 0) / differences.length);
      if (featureDistance > featureLimit + 1e-9) return [];
      const score = weight * featureDistance + 0.3 * Math.abs(delta - ideal);
      return [{ chart, pred, delta, score }];
    }).sort((a, b) => a.score - b.score || Math.abs(a.delta - ideal) - Math.abs(b.delta - ideal)
      || collator.compare(a.chart.title, b.chart.title) || collator.compare(a.chart.id, b.chart.id));
  }

  return { modes, labels, bands, featureLimits, parseCsv, parseCharts, normalizeQuery, findSuggestions, getVector, search };
});
