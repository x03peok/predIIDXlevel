"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const report = fs.readFileSync(path.join(__dirname, "..", "report.js"), "utf8");

test("analysis entry, environment, and result views are tracked with low-cardinality labels", () => {
  assert.match(report, /trackReportEvent\("report_analysis_start"/);
  assert.match(report, /registration_state: registered\.length === 2 \? "both"/);
  assert.match(report, /trackReportEvent\("report_environment_select"/);
  assert.match(report, /trackReportEvent\("report_result_view", params\)/);
  assert.match(report, /analysis_mode: state\.simple \? "simple" : "detailed"/);
  assert.match(report, /goal_type: state\.simple \? "self_assessment" : reportGoalKeys\[state\.goal\]/);
  assert.match(report, /if \(!reportAnalysisStarted\) return;\s*reportAnalysisStarted = false;/);
  assert.match(report, /trackReportStart\("insufficient_data_quick"\)/);
});

test("result navigation distinguishes chart picks, tools, and lamp registration without chart identifiers", () => {
  assert.match(report, /trackReportEvent\("report_result_selection_click"/);
  assert.match(report, /selection_type: "chart_detail"/);
  assert.match(report, /selectionType = "my_target"/);
  assert.match(report, /selectionType = "difficulty_table"/);
  assert.match(report, /selectionType = "similar_search"/);
  assert.match(report, /trackReportEvent\("report_registration_click"/);
  assert.match(report, /destination: "clear_lamp_registration"/);
  const eventBindings = [...report.matchAll(/trackReportEvent\([\s\S]*?\);/g)].map(([binding]) => binding);
  assert.ok(eventBindings.length > 0);
  assert.ok(eventBindings.every(binding => !/chart_id|chart_title/.test(binding)));
});

test("simple-to-detailed and fresh-lamp analysis actions are tracked", () => {
  assert.match(report, /trackReportEvent\(wasSimple \? "report_detail_analysis_click" : "report_lamp_reanalysis_click"/);
  assert.match(report, /trackReportEvent\("report_more_answers_click"/);
  assert.match(report, /trackReportEvent\("report_x_share_click"/);
});
