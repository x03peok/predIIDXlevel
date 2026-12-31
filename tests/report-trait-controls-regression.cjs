"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..");
const report = fs.readFileSync(path.join(root, "report.js"), "utf8");
const styles = fs.readFileSync(path.join(root, "report.css"), "utf8");
const page = fs.readFileSync(path.join(root, "report.html"), "utf8");
const view = fs.readFileSync(path.join(root, "report-view.js"), "utf8");
const analysis = fs.readFileSync(path.join(root, "report-analysis.js"), "utf8");

test("trait labels are compact and trait selection does not resize buttons", () => {
  assert.match(styles, /trait-option__label\{[^}]*font-size:clamp\(\.54rem,2\.8vw,\.63rem\)/);
  assert.match(styles, /trait-option__select\{[^}]*font-size:\.76rem/);
  assert.match(styles, /trait-option__description\{[^}]*font-size:\.70rem/);
  assert.match(report, /aria-pressed="'\+selected\(value\)\+'">選ぶ<\/button>/);
  assert.doesNotMatch(report, /button\.textContent=pressed\?"選択中":"選ぶ"/);
  assert.match(styles, /trait-option__select\[aria-pressed=true\]::before\{content:"✓"/);
});

test("the unknown-feature choice stays inside the trait grid", () => {
  assert.match(report, /class="multi multi--traits"[^]*<div class="trait-options">[^]*<\/div><div class="multi__unknown">/);
  assert.match(styles, /\.trait-options\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(styles, /\.trait-option\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(styles, /multi--traits \.multi__unknown\{[^}]*display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box/);
  assert.match(styles, /multi--traits \.multi__unknown button\{[^}]*flex:none;width:100%;max-width:100%;min-width:0;margin:0;box-sizing:border-box/);
});

test("the browser reloads the updated report assets instead of stale cached files", () => {
  assert.match(page, /href="report\.css\?v=20261231-8"/);
  assert.match(page, /src="report-analysis\.js\?v=20261231-9"/);
  assert.match(page, /src="report-view\.js\?v=20261231-21"/);
  assert.match(page, /src="report\.js\?v=[a-f0-9]{12}"/);
});

test("the selected trait concern has a compact prompt and one switchable comparison", () => {
  assert.match(report, /weak:"この譜面傾向は実際に苦手？"/);
  assert.match(report, /view\.querySelectorAll\("\[data-trait-focus\]"\)/);
  assert.match(view, /function focusedTraitAnswer\(t, z, ranges\)/);
  assert.match(view, /data-trait-focus="\$\{esc\(t\.name\)\}"/);
  assert.match(view, /selectedTraits\.find\(t => t\.name === state\.traitFocus\) \|\| selectedTraits\[0\]/);
  assert.match(styles, /\.rr-trait-switch\{display:grid;grid-template-columns:repeat\(var\(--trait-count\),minmax\(0,1fr\)\)/);
});

test("weak-feature hint copy follows the currently focused feature", () => {
  assert.match(analysis, /state\.concern === "weak" && z\.selected\.length/);
  assert.match(analysis, /trait => trait\.name === state\.traitFocus\) \|\| z\.selected\[0\]/);
  assert.match(analysis, /practice\(profile, \{\.\.\.z, selected:\[focus\]\}, state\)/);
  assert.match(view, /state\.concern === "weak" && z\.focusedTrait/);
  assert.match(view, /「\$\{z\.focusedTrait\.name\}」を含む譜面から/);
  assert.match(view, /key === "weak" && z\.focusedTrait \? \[z\.focusedTrait\]/);
});

test("other-weakness recommendations and links follow the highlighted weak feature", () => {
  assert.match(analysis, /state\.concern === "others"/);
  assert.match(analysis, /trait => trait\.sign === "weak" && !state\.traits\.includes\(trait\.name\)/);
  assert.match(analysis, /z\.picks = focus \? practice\(profile, \{\.\.\.z, selected:\[focus\]\}, state\) : \[\]/);
  assert.match(view, /state\.goal === 3 && state\.concern === "others"\) return z\.focusedTrait/);
  assert.match(view, /key === "others" \? \(z\.focusedTrait \? \[z\.focusedTrait\] : \[\]\)/);
});

test("the recommended-practice answer uses a generic headline and lamp switch", () => {
  assert.match(view, /headline: picks\.length \? "おすすめの譜面を選びました。"/);
  assert.match(view, /rr-practice-lamp-tabs/);
  assert.match(view, /data-mode="\$\{mode\}" aria-pressed="\$\{mode === z\.mode\}"/);
  assert.match(styles, /rr-answer \.rr-practice-lamp-tabs\{width:100%;max-width:none/);
});

test("practice suggestions inside the main answer use distinct card surfaces", () => {
  assert.match(view, /pickCard\(pick, z, platform, true, "rr-answer-pick-card"\)/);
  assert.match(styles, /rr-answer \.rr-answer-pick-card\{display:grid;gap:7px;[^}]*border:1px solid var\(--rule\);border-radius:11px;background:#fff/);
});

test("target difficulty graph keeps only the numeric details disclosure below it", () => {
  assert.match(view, /return `\$\{track\}\$\{difficultyDetails\(x,z\.ranges\[2\]\)\}`;/);
  assert.doesNotMatch(view, /function targetVisual\(z\)[^]*?<div class="rr-target">/);
});

test("gentle-difficulty recommendations avoid the removed caveat", () => {
  assert.match(view, /「やや狙い目」の難易度がオススメです。/);
  assert.match(view, /const notes = gentle \? \[\] : missing\.length/);
  assert.match(view, /reason:notes\.join\("<br>"\)/);
  assert.doesNotMatch(view, /reason: found \?/);
  assert.doesNotMatch(view, /gentle \? "選んだ特徴を含む候補をランプ別に表示しています。"/);
  assert.doesNotMatch(view, /reason: found \? `\$\{features\}を含む譜面から/);
  assert.doesNotMatch(view, /特徴ごとに最適なランプを判定したものでは/);
});

test("the recommendation area switches features and shows one suggestion per lamp", () => {
  assert.match(analysis, /traitSuggestionsByFeature = z\.selected\.map\(trait =>/);
  assert.match(analysis, /entries = search\.modes\.map\(mode =>/);
  assert.match(view, /multiLampFeatures = multiLampTrait/);
  assert.match(view, /multiLampSuggestions\.map\(\(\{mode,pick\}\)/);
  assert.match(view, /aria-label="練習例を表示する譜面傾向"/);
});

test("trait comparison removes redundant copy and stretches the lamp switch to full width", () => {
  assert.doesNotMatch(view, /登録したクリア実績を、難しさが近い譜面同士で比べています。/);
  assert.doesNotMatch(view, /右端は譜面数です。/);
  assert.match(view, /rr-tabs--inline rr-trait-lamp-tabs/);
  assert.match(styles, /rr-comparison \.rr-trait-lamp-tabs\{width:100%;max-width:none;box-sizing:border-box/);
});

test("trait tendency bars keep the same red and blue direction colors as My Page", () => {
  assert.match(styles, /rr-gap-fill--left\{justify-self:end;background:#dc2626/);
  assert.match(styles, /rr-gap-fill--right\{justify-self:start;background:#2563eb/);
  assert.doesNotMatch(styles, /rr-gap-track\[data-confidence="mixed"\] \.rr-gap-fill/);
  assert.doesNotMatch(view, /rr-gap-track" data-confidence=/);
});
