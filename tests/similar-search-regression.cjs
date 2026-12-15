"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const core = require("../similar-search-core.js");
const root = path.resolve(__dirname, "..");

test("search parses quoted titles, aliases, platforms and missing Pred", () => {
  const csv = [
    "chart_id,title,difficulty,original_level,easy_pred_skill,calibrated_pred_skill,hard_pred_skill,bpm_min,bpm_max,features,platforms,official_title",
    '1,"A, B",ANOTHER,10,9.5,10.1,,120,180,連皿+,ac|inf,Alias',
    "2,Other,HYPER,9,,9.8,10,140,140,,inf,",
  ].join("\r\n");
  const charts = core.parseCharts(csv);
  assert.equal(charts[0].title, "A, B");
  assert.equal(charts[0].pred.hard, null);
  assert.deepEqual(charts[0].platforms, ["ac", "inf"]);
  assert.deepEqual(core.findSuggestions(charts, "alias", "ac").map(chart => chart.id), ["1"]);
  assert.deepEqual(core.findSuggestions(charts, "Other", "ac"), []);
  assert.deepEqual(core.findSuggestions(charts, "Ａ，Ｂ", "inf").map(chart => chart.id), ["1"]);
  assert.deepEqual(core.findSuggestions(charts, "A, B [A]", "inf").map(chart => chart.id), ["1"]);
});

test("ranking uses gauge-specific vectors and Pred bands, not BPM", () => {
  const chart = (id, normal, hard, bpm, platforms = ["ac"]) => ({
    id, title: id, level: 10, platforms, pred: { normal, hard, easy: normal }, bpmMin: bpm, bpmMax: bpm,
  });
  const charts = [chart("1", 10, 11), chart("2", 10.1, 10.1, 300), chart("3", 10.1, 10.1, 100),
    chart("4", 10.6, 10.6, 100), chart("5", 10.1, 10.1, 100, ["inf"]), chart("6", 10.1, null, 100)];
  const data = { features: ["a", "b"], modes: ["easy", "normal", "hard"], charts: {
    1: [[0, 0], [0, 0], [2, 2]], 2: [[0, 0], [3, 3], [0.1, 0.1]],
    3: [[0, 0], [0.1, 0.1], [2, 2]], 4: [[0, 0], [0, 0], [0, 0]],
    5: [[0, 0], [0, 0], [0, 0]], 6: [[0, 0], [0, 0], [0, 0]],
  } };
  const options = { platform: "ac", levels: [10], baseMode: "normal", targetMode: "same", direction: "same", featureWeight: "normal" };
  assert.deepEqual(core.search(charts, data, charts[0], options).map(result => result.chart.id), ["6", "3"]);
  assert.deepEqual(core.search(charts, data, charts[0], { ...options, targetMode: "hard" }).map(result => result.chart.id), ["2"]);
  assert.deepEqual(core.search(charts, data, charts[0], { ...options, direction: "harder" }).map(result => result.chart.id), ["4"]);
  const before = core.search(charts, data, charts[0], options).map(result => result.score);
  charts[1].bpmMin = charts[1].bpmMax = 20;
  assert.deepEqual(core.search(charts, data, charts[0], options).map(result => result.score), before);
});

test("feature limits exclude distant or unavailable vectors", () => {
  const chart = id => ({ id, title: id, level: 10, platforms: ["ac"], pred: { normal: 10 } });
  const charts = ["1", "2", "3", "4", "5"].map(chart);
  const vector = value => Array(9).fill(value);
  const data = { features: vector(0), modes: ["normal"], charts: {
    1: [vector(0)], 2: [vector(1.25)], 3: [vector(1.4)], 4: [[3.1, ...Array(8).fill(0)]],
  } };
  const options = { platform: "ac", levels: [10], baseMode: "normal", targetMode: "same", direction: "same", featureWeight: "normal" };
  assert.deepEqual(core.search(charts, data, charts[0], options).map(result => result.chart.id), ["2"]);
  assert.deepEqual(core.search(charts, data, charts[0], { ...options, featureWeight: "low" }).map(result => result.chart.id), ["2", "3"]);
  assert.deepEqual(core.search(charts, data, charts[0], { ...options, featureWeight: "high" }), []);
  assert.deepEqual(core.search(charts, data, charts[4], options), []);
});

test("current catalog supports independent lamp and platform searches", () => {
  const context = { window: {} };
  for (const file of ["data.js", "feature-data.js"]) vm.runInNewContext(fs.readFileSync(path.join(root, file), "utf8"), context);
  const charts = core.parseCharts(context.window.__CSV_BUNDLE__);
  const base = charts.find(chart => chart.id === "3267");
  assert.ok(base);
  const options = { platform: "inf", levels: [8, 9, 10, 11, 12], baseMode: "normal", targetMode: "hard", direction: "same", featureWeight: "normal" };
  const matches = core.search(charts, context.window.__FEATURE_DATA__, base, options);
  assert.ok(matches.length > 0);
  assert.ok(matches.every(({ chart, delta }) => chart.id !== base.id && chart.platforms.includes("inf") && Math.abs(delta) <= 0.300000001));
  assert.ok(matches.every((match, index) => index === 0 || matches[index - 1].score <= match.score));
});
