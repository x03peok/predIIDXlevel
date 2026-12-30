"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..");
const featureNames = ["同時押し", "BPM変化"];
const modes = ["easy", "normal", "hard"];
const calls = [];
const featureData = {
  features: featureNames,
  modes,
  charts: {
    "1": [[0, 0], [0, 0], [0, 0]],
    "2": [[0, 2], [0, 2], [0, 2]],
    "3": [[2, 0], [2, 0], [2, 0]],
    "4": [[2, 2], [2, 2], [2, 2]],
    "5": [[0, 2], [0, 2], [0, 2]],
    "6": [[0, 2], [0, 2], [0, 2]],
    "7": [[0, 2], [0, 2], [0, 2]],
    "99": [[0, 2], [0, 2], [0, 2]],
  },
};
const model = { intercept: 0, slope: 1, center: 10, scale: 1 };
const prediction = {
  featureVector(row, mode, names) {
    const values = featureData.charts[String(row.chart_id)]?.[modes.indexOf(mode)] || [];
    return names.map(name => values[featureNames.indexOf(name)] || 0);
  },
  adjustPred(raw, values, deltas) {
    return raw + values.reduce((sum, value, index) => sum + value * (deltas[index] || 0), 0);
  },
  probability(_model, value) { return 1 / (1 + Math.exp(value - 10)); },
  probabilityRange() { return { min: 9.8, max: 10.2 }; },
};
const search = {
  modes,
  bands: { same: [-0.2, 0.2], easier: [-1, -0.2] },
  search(charts, _data, base, options) {
    calls.push({ ids: charts.map(chart => chart.id), base, options });
    return [];
  },
};
const context = { window: {
  cpiPrediction: prediction,
  cpiSimilarSearch: search,
  __FEATURE_DATA__: featureData,
} };
vm.runInNewContext(fs.readFileSync(path.join(root, "report-analysis.js"), "utf8"), context);
const analysis = context.window.cpiReportAnalysis;

function makeRow(id, platform, tags, level = 11, raw = 10) {
  return {
    id: String(id), chart_id: String(id), title: `Chart ${id}`, difficulty: "A", level,
    platforms: [platform], playable: [platform], tags,
    features: tags.length ? tags.join("、") : "特徴なし",
    pred: { easy: raw, normal: raw, hard: raw },
  };
}

function makeProfile(rows, platform) {
  const records = new Map(rows.map(row => [row.id, { status: "easy" }]));
  return {
    rows, records, platform,
    analyze() {
      return {
        modelsByMode: Object.fromEntries(modes.map(mode => [mode, model])),
        boundsByMode: Object.fromEntries(modes.map(mode => [mode, { min: 8, max: 12 }])),
        deltas: [0, 0],
      };
    },
  };
}

test("rank-stage reference charts remain available across practice-platform filtering", () => {
  calls.length = 0;
  const practiceRows = [makeRow(1, "inf", ["同時押し"])];
  const acStage = makeRow(2, "ac", ["BPM変化"]);
  const profile = makeProfile(practiceRows, "inf");
  const state = {
    goal: 2, concern: "distance", lamp: "easy", exam: "ac", rank: "十段",
    chart: "", stages: [], targets: ["?"], traits: ["?"], answers: {},
  };
  const z = analysis.build(profile, state, [{
    chart_id: "2", stage: "FINAL", pred: 10.8, level: 11, title: acStage.title, difficulty: "A",
  }], [...practiceRows, acStage]);

  assert.equal(z.stages[0].x.r.id, "2");
  assert.deepEqual(Array.from(z.stages[0].x.r.tags), ["BPM変化"]);
  assert.equal(z.stages[0].x.referenceOnly, true);
  assert.ok(calls.some(call => call.base.id === "2" && call.options.platform === "inf"));
  assert.ok(calls.every(call => call.ids.every(id => practiceRows.some(row => row.id === id))));
});

test("rank practice distinguishes current-band picks from future stage-level picks", () => {
  calls.length = 0;
  const practiceRows = [
    makeRow(5, "inf", ["BPM変化"], 11, 10),
    makeRow(6, "inf", ["BPM変化"], 11, 10.9),
    makeRow(7, "inf", ["BPM変化"], 11, 12),
  ];
  const acStage = makeRow(99, "ac", ["BPM変化"], 11, 12);
  const profile = makeProfile(practiceRows, "inf");
  const state = {
    goal: 2, concern: "distance", lamp: "easy", exam: "ac", rank: "十段",
    chart: "", stages: [], targets: ["?"], traits: ["?"], answers: {},
  };
  const z = analysis.build(profile, state, [{
    chart_id: "99", stage: "FINAL", pred: 12, level: 11, title: acStage.title, difficulty: "A",
  }], [...practiceRows, acStage]);

  assert.deepEqual(Array.from(z.picks, pick => pick.item.r.id), ["5", "6", "7"]);
  assert.deepEqual(Array.from(z.picks, pick => pick.horizon), ["current", "future", "future"]);
  assert.deepEqual(Array.from(z.picks, pick => pick.step), ["今の適正付近", "段位曲より易しめ", "Stage適正付近"]);
});

test("no detected weakness yields general practice picks without inventing a feature focus", () => {
  calls.length = 0;
  const rows = [
    makeRow(1, "inf", ["同時押し"]), makeRow(2, "inf", ["同時押し"]),
    makeRow(3, "inf", ["BPM変化"]), makeRow(4, "inf", ["BPM変化"]),
  ];
  const profile = makeProfile(rows, "inf");
  const state = {
    goal: 3, concern: "practice", lamp: "easy", exam: "inf", rank: "", stages: [],
    targets: ["?"], traits: ["?"], answers: {},
  };
  const z = analysis.build(profile, state);

  assert.equal(z.selected.length, 0);
  assert.equal(z.picks.length, 2);
  assert.deepEqual(Array.from(z.picks, pick => pick.purpose), ["fit", "variety"]);
  assert.ok(z.picks.every(pick => pick.name === undefined));
});

test("weak-feature recommendations follow the feature selected in the answer switch", () => {
  const rows = [
    makeRow(31, "inf", ["同時押し"]), makeRow(32, "inf", ["同時押し"]),
    makeRow(33, "inf", ["BPM変化"]), makeRow(34, "inf", ["BPM変化"]),
  ];
  const profile = makeProfile(rows, "inf");
  const base = {
    goal: 3, concern: "weak", lamp: "normal", exam: "inf", rank: "", stages: [],
    targets: ["?"], traits: ["同時押し", "BPM変化"], answers: {},
  };
  const selectedBpm = analysis.build(profile, {...base, traitFocus: "BPM変化"});
  const selectedChord = analysis.build(profile, {...base, traitFocus: "同時押し"});

  assert.equal(selectedBpm.focusedTrait.name, "BPM変化");
  assert.ok(selectedBpm.picks.length > 0);
  assert.ok(selectedBpm.picks.every(pick => pick.name === "BPM変化" && pick.item.r.tags.includes("BPM変化")));
  assert.equal(selectedChord.focusedTrait.name, "同時押し");
  assert.ok(selectedChord.picks.length > 0);
  assert.ok(selectedChord.picks.every(pick => pick.name === "同時押し" && pick.item.r.tags.includes("同時押し")));
});

test("other-weakness recommendations follow the feature highlighted by the answer", () => {
  const rows = [
    makeRow(41, "inf", ["同時押し"]), makeRow(42, "inf", ["同時押し"]),
    makeRow(43, "inf", ["BPM変化"]), makeRow(44, "inf", ["BPM変化"]),
  ];
  const profile = makeProfile(rows, "inf");
  profile.records = new Map([
    ["41", {status:"clear"}], ["42", {status:"clear"}],
    ["43", {status:"failed"}], ["44", {status:"failed"}],
  ]);
  const analyze = profile.analyze;
  profile.analyze = records => ({...analyze(records), model, deltas:[0, .2]});
  const z = analysis.build(profile, {
    goal:3, concern:"others", lamp:"normal", exam:"inf", rank:"", stages:[],
    targets:["?"], traits:["同時押し"], answers:{},
  });

  assert.equal(z.focusedTrait.name, "BPM変化");
  assert.ok(z.picks.length > 0);
  assert.ok(z.picks.every(pick => pick.name === "BPM変化" && pick.item.r.tags.includes("BPM変化")));
});

test("practice recommendations are generated independently for each lamp", () => {
  const rows = [
    makeRow(51, "inf", ["同時押し"]), makeRow(52, "inf", ["同時押し"]),
    makeRow(53, "inf", ["BPM変化"]), makeRow(54, "inf", ["BPM変化"]),
  ];
  const profile = makeProfile(rows, "inf");
  const z = analysis.build(profile, {
    goal:3, concern:"practice", lamp:"easy", exam:"inf", rank:"", stages:[],
    targets:["?"], traits:["同時押し", "BPM変化"], answers:{},
  });

  assert.deepEqual(Array.from(z.practiceSuggestions, entry => entry.mode), modes);
  assert.ok(z.practiceSuggestions.every(entry => entry.picks.length > 0));
  assert.ok(z.picks.every(pick => z.practiceSuggestions.find(entry => entry.mode === z.mode).picks.includes(pick)));
});

test("fill-the-level recommendations start with unregistered and NO PLAY charts", () => {
  const rows = [
    makeRow(11, "inf", [], 11, 10), makeRow(12, "inf", [], 11, 10),
    makeRow(13, "inf", [], 11, 10), makeRow(14, "inf", [], 11, 10),
  ];
  const profile = makeProfile(rows, "inf");
  profile.records = new Map([
    ["11", { status: "failed" }], ["12", { status: "failed" }],
    ["13", { status: "no-play" }],
  ]);
  const state = {
    goal: 0, concern: "fill", lamp: "easy", exam: "inf", rank: "", stages: [],
    targets: ["?"], traits: [], answers: {},
  };
  const z = analysis.build(profile, state);

  assert.deepEqual(Array.from(z.picks, pick => pick.item.r.id), ["13", "14"]);
  assert.ok(z.picks.every(pick => !pick.item.played));
});

test("rank practice reserves a present-day pick for multiple marked stages before future picks", () => {
  const practiceRows = [
    makeRow(21, "inf", ["BPM変化"], 11, 10), makeRow(22, "inf", ["BPM変化"], 11, 10),
    makeRow(23, "inf", ["BPM変化"], 11, 10.9), makeRow(24, "inf", ["BPM変化"], 11, 12),
  ];
  const stageA = makeRow(98, "ac", ["BPM変化"]);
  const stageB = makeRow(99, "ac", ["BPM変化"]);
  const profile = makeProfile(practiceRows, "inf");
  const state = {
    goal: 2, concern: "practice", lamp: "easy", exam: "ac", rank: "十段",
    chart: "", stages: ["1st", "FINAL"], targets: ["?"], traits: [], answers: {},
  };
  const z = analysis.build(profile, state, [
    { chart_id: "98", stage: "1st", pred: 12, level: 11, title: stageA.title, difficulty: "A" },
    { chart_id: "99", stage: "FINAL", pred: 12.5, level: 11, title: stageB.title, difficulty: "A" },
  ], [...practiceRows, stageA, stageB]);
  const current = z.picks.filter(pick => pick.horizon === "current");

  assert.equal(current.length, 2);
  assert.notEqual(current[0].stage, current[1].stage);
  assert.ok(z.picks.length <= 3);
});

test("multi-feature difficulty examples switch one feature and show each lamp", () => {
  const view = fs.readFileSync(path.join(root, "report-view.js"), "utf8");
  const analysis = fs.readFileSync(path.join(root, "report-analysis.js"), "utf8");
  assert.match(view, /「やや狙い目」の難易度がオススメです/);
  assert.match(view, /multiLampSuggestions\.map\(\(\{mode,pick\}\)/);
  assert.match(analysis, /traitSuggestionsByFeature = z\.selected\.map\(trait =>/);
  assert.match(analysis, /entries = search\.modes\.map\(mode =>/);
  assert.doesNotMatch(view, /特徴ごとに最適なランプを判定したものではありません/);
});
