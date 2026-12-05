"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readCsv, normalizeRows, buildStageRows, groupStageRows, joinRegistrySources, serializeCsv } = require("../import_dataset.js");

const source = overrides => ({ chart_id: "2", title: "A", official_title: "A", official_version: "7th style",
  diff_label_from_query: "ANOTHER", level_from_query: "12", "1SD\u4ee5\u4e0a\u306e\u8981\u7d20": "",
  bpm: "93\uFF5E191", url: "", EASY_Pred: "11.66", CLEAR_Pred: "11.93", HARD_Pred: "12.17", ...overrides });

test("imports BPM ranges and fixed BPM without including unrelated source numbers", () => {
  const [range] = normalizeRows([source()]);
  assert.equal(range.bpm_min, "93");
  assert.equal(range.bpm_max, "191");
  const [fixed] = normalizeRows([source({ bpm: "200" })]);
  assert.equal(fixed.bpm_min, fixed.bpm_max);
  assert.throws(() => normalizeRows([source({ bpm: "191~93" })]));
  assert.throws(() => normalizeRows([source({ bpm: "unknown" })]));
});

test("retains a separate INFINITAS title when the source omits its column", () => {
  const saved = new Map([["2", "INFINITAS title"]]);
  const getInfTitle = overrides => normalizeRows([source(overrides)], new Map(), saved)[0].official_title_inf;
  assert.equal(getInfTitle({}), "INFINITAS title");
  assert.equal(getInfTitle({ official_title_inf: "New title" }), "New title");
  assert.equal(getInfTitle({ official_title_inf: "" }), "");
});

test("preserves missing predictions, exact chart IDs and supplied titles", () => {
  const [chart] = normalizeRows([source({ chart_id: "12345", title: 'A, "B"', bpm: "", EASY_Pred: "", CLEAR_Pred: "", HARD_Pred: "" })]);
  assert.equal(chart.chart_id, "12345");
  assert.equal(chart.calibrated_pred_skill, "");
  assert.equal(chart.bpm_min, "");
  assert.deepEqual(readCsv("\uFEFF" + serializeCsv([chart])), [chart]);
  assert.throws(() => normalizeRows([source(), source()]));
  assert.throws(() => normalizeRows([source({ official_version: "" })]));
});

test("restores the known 9-1 title without changing unrelated supplied titles", () => {
  for (const chart_id of ["6042", "6043"]) {
    const [chart] = normalizeRows([source({ chart_id, title: "9月1日", official_title: "9月1日" })]);
    assert.equal(chart.title, "9-1");
    assert.equal(chart.official_title, "9-1");
  }
  const [other] = normalizeRows([source({ title: "9月1日", official_title: "Other title" })]);
  assert.equal(other.title, "9月1日");
  assert.equal(other.official_title, "Other title");
});

test("updates stage skills while preserving other versions", () => {
  const charts = normalizeRows([source()]);
  const course = { version: "ZINRAI", course: "test" };
  for (let index = 1; index <= 4; index += 1) {
    course[`stage_${index}_chart_id`] = "2";
    course[`skill_after_${index}`] = String(8 + index / 10);
  }
  const retained = { version: "INFINITAS" };
  const stages = buildStageRows([course], charts, [retained, { version: "ZINRAI" }]);
  assert.equal(stages.length, 5);
  assert.equal(stages[0], retained);
  assert.equal(stages[4].stage, "FINAL");
  assert.equal(stages[4].pred, "8.4");
  assert.equal(stages[4].title, "A");
  assert.throws(() => buildStageRows([{ ...course, stage_4_chart_id: "missing" }], charts, []));
  assert.throws(() => buildStageRows([course, course], charts, []));
});

test("joins split dataset files by ID and retains previous title aliases", () => {
  const registry = [{ chart_id: "2", title: "A", version: "7th style", original_level: "12",
    difficulty: "ANOTHER", platform: "AC,INF", published: "0", textage_url: "", textage_bpm: "" }];
  const predictions = [{ chart_id: "2", title: "A", version: "7th style", level: "12",
    difficulty: "ANOTHER", easy_skill: "11.66", normal_skill: "11.93", hard_skill: "" }];
  const previous = [{ chart_id: "2", official_title: "Old common", official_title_inf: "Old INF" }];
  const aliases = [{ chart_id: "2", title: "A", official_title_ac: "AC alias", official_title_inf: "" }];
  const [chart] = normalizeRows(joinRegistrySources(registry, predictions, aliases, previous));
  assert.equal(chart.official_title, "Old common");
  assert.equal(chart.official_title_ac, "AC alias");
  assert.equal(chart.official_title_inf, "Old INF");
  assert.equal(chart.hard_pred_skill, "");
  assert.throws(() => joinRegistrySources(registry, [], aliases, previous), /metadata mismatch/);
  assert.throws(() => joinRegistrySources(registry, predictions, aliases, [...previous, { chart_id: "3" }]), /missing from registry/);
});

test("reads evaluated_skill in the new long-format stage CSV", () => {
  const [course] = groupStageRows([{ version: "ZINRAI", course: "test", stage: "1", chart_id: "2", evaluated_skill: "8.25" }]);
  assert.equal(course.skill_after_1, "8.25");
});
