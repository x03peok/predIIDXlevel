"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { buildCharts } = require("./generate_public_data.js");
const { loadRows, readChartPlatforms } = require("./generate_chart_pages.js");

function readCsv(text) {
  const records = [];
  let row = [], cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell); cell = "";
    } else if ((char === "\r" || char === "\n") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some(value => value !== "")) records.push(row);
      row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("Unclosed CSV quote.");
  if (cell || row.length) { row.push(cell); records.push(row); }
  const headers = records.shift();
  if (!headers?.length || new Set(headers).size !== headers.length) throw new Error("Invalid CSV header.");
  return records.map((values, index) => {
    if (values.length !== headers.length) throw new Error(`Invalid CSV row ${index + 2}.`);
    return Object.fromEntries(headers.map((header, column) => [header, values[column]]));
  });
}

function hasFeatureMetrics(row) {
  return Object.keys(row).some(key => /^(easy|normal|hard)_.+_(amount|impact)_sd$/.test(key));
}

function normalizeSourceTitle(title, chartId) {
  // Restore the known song title when spreadsheet software converts it to a date.
  return ["6042", "6043"].includes(String(chartId)) && title === "9月1日" ? "9-1" : title;
}

function normalizeRows(source, existingPlatforms = new Map(), existingInfTitles = new Map()) {
  const rows = source.map(row => {
    const bpm = row.bpm ?? row.textage_bpm ?? "";
    const match = bpm.trim().match(/^(\d+(?:\.\d+)?)(?:[~\uFF5E\u301C-](\d+(?:\.\d+)?))?$/);
    if (bpm && !match) throw new Error(`Invalid BPM for chart ${row.chart_id}.`);
    if (match && Number(match[1]) > Number(match[2] ?? match[1])) throw new Error(`Reversed BPM for chart ${row.chart_id}.`);
    return {
      chart_id: row.chart_id,
      title: normalizeSourceTitle(row.title, row.chart_id),
      difficulty: row.diff_label_from_query ?? row.difficulty,
      original_level: row.level_from_query ?? row.level,
      easy_pred_skill: row.EASY_Pred,
      calibrated_pred_skill: row.CLEAR_Pred,
      hard_pred_skill: row.HARD_Pred,
      features: row["1SD\u4ee5\u4e0a\u306e\u8981\u7d20"] ?? (hasFeatureMetrics(row) ? "" : undefined),
      bpm_min: match?.[1] ?? "",
      bpm_max: match ? match[2] ?? match[1] : "",
      official_title: normalizeSourceTitle(row.official_title, row.chart_id),
      official_version: row.official_version ?? row.version,
      url: row.url ?? row.textage_url,
      platforms: readChartPlatforms(
        row.platform ?? row.platforms ?? existingPlatforms.get(String(row.chart_id).trim()),
        row.chart_id,
      ).join("|"),
      official_title_inf: normalizeSourceTitle(
        row.official_title_inf ?? existingInfTitles.get(String(row.chart_id).trim()) ?? "",
        row.chart_id,
      ),
      official_title_ac: normalizeSourceTitle(row.official_title_ac ?? "", row.chart_id),
    };
  });
  if (!rows.length || rows.some(row => Object.values(row).some(value => value === undefined))) {
    throw new Error("Missing chart data or required source columns.");
  }
  if (rows.some(row => !row.official_version.trim())) throw new Error("Missing official_version.");
  buildCharts(rows);
  return rows;
}

function buildStageRows(courses, charts, existing) {
  const byId = new Map(charts.map(row => [row.chart_id, row]));
  const versions = new Set(courses.map(row => row.version));
  const seen = new Set();
  if (!courses.length) throw new Error("Missing stage data.");
  const stages = courses.flatMap(course => {
    const key = `${course.version}:${course.course}`;
    if (!course.version || !course.course || seen.has(key)) throw new Error(`Invalid course: ${key}`);
    seen.add(key);
    return [1, 2, 3, 4].map(stage => {
      const chart = byId.get(course[`stage_${stage}_chart_id`]);
      const pred = course[`skill_after_${stage}`];
      if (!chart || !pred?.trim() || !Number.isFinite(Number(pred)) || Number(pred) <= 0) {
        throw new Error(`Invalid stage ${stage} of ${key}.`);
      }
      return { version: course.version, class: course.course,
        stage: ["1st", "2nd", "3rd", "FINAL"][stage - 1],
        title: chart.title, difficulty: chart.difficulty, level: chart.original_level,
        chart_id: chart.chart_id, pred };
    });
  });
  return [...existing.filter(row => !versions.has(row.version)), ...stages];
}

function groupStageRows(rows) {
  const courses = new Map();
  for (const row of rows) {
    const { version, course, stage, chart_id } = row;
    const skill = row.evaluated_skill ?? row.skill;
    if (!version || !course || !/^[1-4]$/.test(stage)) throw new Error("Invalid long-format stage: " + chart_id);
    const key = JSON.stringify([version, course]);
    if (!courses.has(key)) courses.set(key, { version, course });
    const entry = courses.get(key);
    const idField = "stage_" + stage + "_chart_id";
    if (Object.hasOwn(entry, idField)) throw new Error("Duplicate stage: " + version + " " + course + " " + stage);
    entry[idField] = chart_id;
    entry["skill_after_" + stage] = skill;
  }
  return [...courses.values()];
}

function serializeCsv(rows) {
  const headers = Object.keys(rows[0]);
  const escape = value => /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
  return [headers.join(","), ...rows.map(row => headers.map(key => escape(row[key])).join(","))].join("\r\n") + "\r\n";
}

function indexSourceRows(rows, label) {
  const result = new Map();
  for (const row of rows) {
    if (!/^[1-9]\d*$/.test(row.chart_id) || result.has(row.chart_id)) {
      throw new Error(`Invalid or duplicate ${label} chart ID: ${row.chart_id}`);
    }
    result.set(row.chart_id, row);
  }
  return result;
}

function joinRegistrySources(registry, predictions, overrides, existing) {
  const chartIds = indexSourceRows(registry, "registry");
  const byPredId = indexSourceRows(predictions, "prediction");
  const byTitleId = indexSourceRows(overrides, "title override");
  const byExistingId = indexSourceRows(existing, "existing");
  for (const id of [...byExistingId.keys(), ...byPredId.keys(), ...byTitleId.keys()]) {
    if (!chartIds.has(id)) throw new Error(`Chart missing from registry: ${id}`);
  }
  return registry.map(row => {
    const id = row.chart_id;
    const pred = byPredId.get(id);
    const override = byTitleId.get(id);
    const previous = byExistingId.get(id);
    const title = normalizeSourceTitle(row.title, id);
    const platforms = readChartPlatforms(row.platform, id);
    if (!row.platform?.trim() || !pred || title !== normalizeSourceTitle(pred.title, id)
      || row.difficulty !== pred.difficulty || Number(row.original_level) !== Number(pred.level)
      || row.version !== pred.version || ["easy_skill", "normal_skill", "hard_skill"].some(key => !Object.hasOwn(pred, key))) {
      throw new Error(`Registry / prediction metadata mismatch: ${id}`);
    }
    if (override && (normalizeSourceTitle(override.title, id) !== title
      || !Object.hasOwn(override, "official_title_ac") || !Object.hasOwn(override, "official_title_inf")
      || (override.official_title_ac && !platforms.includes("ac"))
      || (override.official_title_inf && !platforms.includes("inf")))) {
      throw new Error(`Title override metadata mismatch: ${id}`);
    }
    return {
      ...row, title, level: row.original_level,
      official_title: previous?.official_title || title,
      official_title_ac: platforms.includes("ac") ? override?.official_title_ac || previous?.official_title_ac || "" : "",
      official_title_inf: platforms.includes("inf") ? override?.official_title_inf || previous?.official_title_inf || "" : "",
      official_version: row.version?.toLowerCase() === "consumer only" ? "INFINITAS" : row.version,
      EASY_Pred: pred.easy_skill, CLEAR_Pred: pred.normal_skill, HARD_Pred: pred.hard_skill,
      "1SD\u4ee5\u4e0a\u306e\u8981\u7d20": "",
    };
  });
}

function buildPackData(rows, version) {
  const groups = new Map();
  const mapped = new Set();
  const split = value => value?.trim() ? value.split("|").map(part => part.trim()) : [];
  for (const row of rows) {
    const ids = split(row.inf_pack_ids);
    const names = split(row.inf_pack_names);
    const chart = row.chart_id.trim();
    if (ids.length !== names.length || (ids.length && !readChartPlatforms(row.platform, chart).includes("inf"))) {
      throw new Error("Invalid INF pack assignment: " + chart);
    }
    ids.forEach((id, i) => {
      const name = names[i];
      const pack = groups.get(id) || { id, name, chartIds: [] };
      if (!/^[a-z0-9_-]+$/i.test(id) || !name || pack.name !== name || pack.chartIds.includes(chart)) {
        throw new Error("Invalid INF pack: " + id + " / " + chart);
      }
      pack.chartIds.push(chart);
      groups.set(id, pack);
      mapped.add(chart);
    });
  }
  if (!groups.size || !/^\d{6}$/.test(version)) throw new Error("Expected INF pack data in a YYMMDD directory");
  const packs = [...groups.values()].sort((a,b) => a.id.localeCompare(b.id, "en"));
  for (const pack of packs) pack.chartIds.sort((a,b) => Number(a)-Number(b));
  const hash = require("node:crypto").createHash("sha256").update(JSON.stringify(packs)).digest("hex").slice(0,12);
  return { schemaVersion: 1, dataVersion: "20"+version+"-"+hash, sourceRegistryVersion: version,
    packCount: packs.length, mappedChartCount: mapped.size, packs };
}

function importDataset(directory, root = __dirname, elementsPath) {
  const inputFile = (legacy, current) => {
    const currentPath = path.join(directory, current);
    return fs.existsSync(currentPath) ? currentPath : path.join(directory, legacy);
  };
  const dataPath = path.join(root, "data.js");
  const readSource = file => readCsv(fs.readFileSync(file, "utf8"));
  const registryPath = path.join(directory, "chart_registry.csv");
  const splitSources = fs.existsSync(registryPath);
  let source;
  if (splitSources) {
    const previous = { window: {} };
    if (fs.existsSync(dataPath)) vm.runInNewContext(fs.readFileSync(dataPath, "utf8"), previous, { timeout: 5000 });
    source = joinRegistrySources(readSource(registryPath),
      readSource(path.join(directory, "chart_predictions.csv")),
      readSource(path.join(directory, "official_csv_title_overrides.csv")),
      readCsv(previous.window.__CSV_BUNDLE__ ?? "chart_id"));
  } else {
    source = readSource(inputFile("data.csv", "data_new.csv"));
  }
  const existingPlatforms = new Map();
  const existingInfTitles = new Map();
  const needsPlatforms = source.length && !Object.hasOwn(source[0], "platform") && !Object.hasOwn(source[0], "platforms");
  const needsInfTitles = source.length && !Object.hasOwn(source[0], "official_title_inf");
  const needsAcTitles = source.length && !Object.hasOwn(source[0], "official_title_ac");
  if ((needsPlatforms || needsInfTitles || needsAcTitles) && fs.existsSync(dataPath)) {
    const existingData = fs.readFileSync(dataPath, "utf8");
    if (existingData.includes("__CSV_BUNDLE__")) {
      const existingAcTitles = new Map();
      for (const row of loadRows(dataPath, existingData)) {
        if (needsPlatforms) existingPlatforms.set(row.chart_id, row.platforms.join("|"));
        if (needsInfTitles) existingInfTitles.set(row.chart_id, row.official_title_inf);
        if (needsAcTitles) existingAcTitles.set(row.chart_id, row.official_title_ac);
      }
      if (needsAcTitles) source = source.map(row => ({ ...row, official_title_ac: existingAcTitles.get(row.chart_id) ?? "" }));
    }
  }
  let charts = normalizeRows(source, existingPlatforms, existingInfTitles);
  const stageSource = readCsv(fs.readFileSync(inputFile("stage_skills.csv", "stage_skills_long.csv"), "utf8"));
  const courses = stageSource.length && Object.hasOwn(stageSource[0], "stage") ? groupStageRows(stageSource) : stageSource;
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, "danilabo-data.js"), "utf8"), context, { timeout: 5000 });
  const stages = buildStageRows(courses, charts, context.window.__DANILABO_ROWS__);
  let bundles = null;
  const legacyElementsPath = path.join(directory, "chart_elements_48.csv");
  const sdOnlyPath = path.join(directory, "chart_elements_48_sd_only.csv");
  const elements = elementsPath !== undefined
    ? readCsv(fs.readFileSync(elementsPath, "utf8"))
    : source.some(hasFeatureMetrics)
      ? source
      : fs.existsSync(sdOnlyPath)
        ? readSource(sdOnlyPath)
        : fs.existsSync(legacyElementsPath) ? readSource(legacyElementsPath) : null;
  if (elements) {
    const { buildFeatureDataset, serializeFeatureBundles } = require("./generate_feature_data.js");
    const result = buildFeatureDataset(charts, elements);
    charts = result.charts;
    bundles = serializeFeatureBundles(result);
  } else if (fs.existsSync(path.join(root, "feature-data.js"))) {
    throw new Error("Continuous Feature data requires embedded metrics, chart_elements_48.csv, or an explicit metrics CSV argument. No files were changed.");
  }
  const packData = splitSources && buildPackData(source, path.basename(path.resolve(directory)));
  if (packData) {
    fs.writeFileSync(path.join(root, "infinitas-packs-data.js"), "window.__INFINITAS_PACKS__ = " + JSON.stringify(packData) + ";\n");
    for (const file of ["infinitas-packs.html", "record.html"]) {
      const pagePath = path.join(root, file);
      if (!fs.existsSync(pagePath)) continue;
      const page = fs.readFileSync(pagePath, "utf8");
      fs.writeFileSync(pagePath, page.replace(/infinitas-packs-data\.js\?v=[\w-]+/, "infinitas-packs-data.js?v="+packData.dataVersion));
    }
  }
  fs.writeFileSync(dataPath, bundles?.charts ?? `window.__CSV_BUNDLE__ = ${JSON.stringify(serializeCsv(charts))};\n`);
  if (bundles) fs.writeFileSync(path.join(root, "feature-data.js"), bundles.corrections);
  fs.writeFileSync(path.join(root, "danilabo-data.js"), `window.__DANILABO_ROWS__ = ${JSON.stringify(stages)};\n`);
  console.log(`Imported ${charts.length} charts and ${courses.length} courses (${stages.length} stages including retained versions).`);
}

module.exports = { readCsv, normalizeRows, buildStageRows, groupStageRows, joinRegistrySources, serializeCsv, importDataset };
if (require.main === module) {
  if (!process.argv[2]) throw new Error("Usage: node import_dataset.js <source-directory> [private-chart-elements-csv]");
  importDataset(path.resolve(process.argv[2]), __dirname, process.argv[3] ? path.resolve(process.argv[3]) : undefined);
}
