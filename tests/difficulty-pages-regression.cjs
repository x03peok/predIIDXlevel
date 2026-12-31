"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { loadRows } = require("../generate_chart_pages.js");
const { buildPage, toDifficultyCharts } = require("../generate_difficulty_pages.js");
const core = require("../difficulty-pages-core.js");

const root = path.resolve(__dirname, "..");
const rows = loadRows();
const read = relative => fs.readFileSync(path.join(root, relative), "utf8").replace(/\r\n/g, "\n");

test("Pred bins truncate to tenths, sort by title inside bins, and keep missing values last", () => {
  assert.equal(core.getPredBin("11.09"), 110);
  assert.equal(core.getPredBin("11.10"), 111);
  assert.equal(core.getPredBin("8.05"), 80);
  assert.equal(core.getPredBin(null), null);
  assert.deepEqual(core.getStrongFeatures("連皿+、物量++、同時押し、連打"), ["連皿+", "物量++"]);

  const charts = [
    { id: "4", title: "Beta", difficulty: "ANOTHER", platforms: ["ac"], pred: { normal: 10.19 } },
    { id: "3", title: "Alpha 2", difficulty: "ANOTHER", platforms: ["ac"], pred: { normal: 10.12 } },
    { id: "2", title: "Alpha 1", difficulty: "HYPER", platforms: ["ac"], pred: { normal: 10.11 } },
    { id: "1", title: "Uncomputed", difficulty: "ANOTHER", platforms: ["ac"], pred: { normal: null } },
    { id: "5", title: "Inf only", difficulty: "ANOTHER", platforms: ["inf"], pred: { normal: 9.9 } },
  ];
  assert.deepEqual(core.buildGroups(charts, "ac", "normal").map(group => group.bin), [101, null]);
  assert.deepEqual(core.buildGroups(charts, "ac", "normal", "desc").map(group => group.bin), [101, null]);
  assert.deepEqual(core.buildGroups(charts, "ac", "normal")[0].charts.map(chart => chart.title), ["Alpha 1", "Alpha 2", "Beta"]);
  assert.deepEqual(core.buildGroups(charts, "ac", "normal", "desc")[0].charts.map(chart => chart.title), ["Alpha 1", "Alpha 2", "Beta"]);
});

test("five generated pages reuse Pred overview filters and list markup", () => {
  for (const level of [8, 9, 10, 11, 12]) {
    const page = read(`difficulty/sp${level}.html`);
    assert.equal(page, buildPage(rows, level), `regenerate difficulty/sp${level}.html`);
    assert.match(page, new RegExp(`<title>IIDX SP ☆${level} 難易度表 \\| CPI:Next</title>`));
    assert.match(page, new RegExp(`<h1 id="difficultyPageHeading">IIDX SP ☆${level} 難易度表`));
    assert.doesNotMatch(page, /Pred難易度表へ戻る|difficulty-page__(?:intro|method|caveat|stats|selection|level-nav)/);
    assert.doesNotMatch(page, /中央値|中央80%|全範囲|掲載譜面|Pred算出/);
    assert.match(page, /class="pred-summary__filters"/);
    assert.match(page, new RegExp(`type="radio" name="difficultyLevel" data-difficulty-level value="${level}" checked`));
    assert.equal((page.match(/type="radio" name="difficultyLevel" data-difficulty-level/g) ?? []).length, 5);
    assert.match(page, /data-difficulty-mode="normal" value="normal" checked/);
    assert.match(page, /legend>クリアランプ <span class="pred-summary__selection-hint">1つ選択<\/span>/);
    assert.match(page, /id="difficultyIncludeIndividualCharts" type="checkbox" role="switch"[^>]*checked/,
      "level pages should include individual-difference charts by default");
    assert.match(page, /<span>⚠️個人差譜面<\/span>\s*<details id="difficultyIndividualInfo"/);
    assert.match(page, /<\/details>\s*<span>（β）<\/span>/);
    assert.match(page, /id="difficultyIndividualInfo" class="pred-summary__individual-info"/);
    assert.match(page, /顕著な譜面傾向を持ち、得意・不得意の影響を受けやすい可能性がある譜面/);
    assert.match(page, /class="pred-summary__correction pred-summary__individual-toggle">\s*<input id="difficultyIncludeIndividualCharts"[^>]*aria-label="個人差譜面を表示"/);
    assert.match(page, /data-difficulty-platform="ac" aria-pressed="true">AC/);
    assert.match(page, /data-difficulty-platform="inf" aria-pressed="false">INFINITAS/);
    assert.match(page, /id="difficultyPageCount" class="pred-summary__count"/);
    assert.deepEqual([...page.matchAll(/class="pred-summary__bin-count">(\d+)譜面<\/span>/g)].map(match => Number(match[1])),
      core.buildGroups(toDifficultyCharts(rows, level), "ac", "normal").map(group => group.charts.length));
    assert.match(page, /Pred 昇順↑/);
    assert.match(page, /id="scrollTopButton" class="scroll-top-button"[^>]*hidden>↑<\/button>/);
    assert.match(page, /class="pred-summary__group"/);
    assert.match(page, /class="pred-summary__heading"/);
    assert.match(page, /class="pred-summary__songs"/);
    assert.match(page, /class="pred-summary__song chart-link difficulty--/);
    assert.match(page, new RegExp('list=sp' + level + '&amp;listPlatform=ac&amp;listLamp=normal&amp;listSort=asc'));
    assert.doesNotMatch(page, /difficulty-page__bin(?:["\s])|difficultyPageStats|difficultyPageData|data-difficulty-level-link/);
    assert.match(page, /charts\.js\?v=[a-f0-9]{12}/);
    assert.match(page, /pred-tabs\.css\?v=20261217-4/);
    assert.match(page, /menu\.js\?v=[a-f0-9]{12}/);
    assert.match(page, /difficulty-pages\.css\?v=20261217-2/);
    assert.match(page, /difficulty-pages-core\.js\?v=20261215-3/);
    assert.match(page, /difficulty-pages\.js\?v=20261217-2/);
    assert.match(page, /href="\.\.\/about\.html">この表の難易度基準について<\/a>/);
    assert.match(page, /href="\.\.\/record\.html" data-difficulty-record-link>クリアランプを登録して個人差傾向を反映させる<\/a>/);
    assert.doesNotMatch(page, /localStorage|adjustPred|現在Status|補正Pred/);

    const defaultCharts = toDifficultyCharts(rows, level);
    assert.equal(defaultCharts.some(chart => chart.features === undefined), false);
    const expectedGroups = core.buildGroups(defaultCharts, "ac", "normal");
    const expectedWarnings = expectedGroups.flatMap(group => group.charts)
      .filter(chart => core.getStrongFeatures(chart.features).length > 0).length;
    assert.equal((page.match(/class="pred-summary__group"/g) ?? []).length, expectedGroups.length);
    assert.equal((page.match(/class="pred-summary__song chart-link/g) ?? []).length,
      expectedGroups.reduce((sum, group) => sum + group.charts.length, 0));
    assert.equal((page.match(/data-feature-warning/g) ?? []).length, expectedWarnings);
  }

  assert.match(read("menu.js"), /currentPage === "difficulty"/);

  const sharedData = read("difficulty/charts.js");
  const payload = sharedData.match(/^window\.__DIFFICULTY_CHARTS__=(.*);\n$/)?.[1];
  assert.ok(payload, "all-level chart data should be available as a separate cacheable file");
  const charts = JSON.parse(payload);
  assert.ok(charts.length > 0);
  assert.ok(charts.some(chart => core.getStrongFeatures(chart.features).length > 0));
  assert.ok(charts.some(chart => chart.level === 12 && core.getStrongFeatures(chart.features).length > 0),
    "the browser toggle fixture should include an individual-difference chart at level 12");
  assert.deepEqual(new Set(charts.map(chart => chart.level)), new Set([8, 9, 10, 11, 12]));
  assert.match(read("difficulty-pages.js"), /core\.getStrongFeatures\(chart\.features\)\.length === 0/);

  const sitemap = read("sitemap.xml");
  const mainPage = read("main.html");
  assert.match(mainPage, /<body data-page="home" data-show-feature-warnings="true">/,
    "the home page should explicitly enable individual-difference warning marks");
  assert.doesNotMatch(mainPage, /difficulty-page__level-nav--overview|レベル別一覧/,
    "main page should not show a separate level directory");
  assert.match(mainPage, /id="predSummaryPanel"/, "main page should keep the Pred overview");
  assert.match(mainPage, /id="predSummaryIndividualCharts" type="checkbox" role="switch"[^>]*checked/,
    "main page should show individual-difference charts by default");
  assert.match(mainPage, /<span>⚠️個人差譜面<\/span>\s*<details id="predSummaryIndividualInfo"/);
  assert.match(mainPage, /<\/details>\s*<span>（β）<\/span>/);
  assert.doesNotMatch(mainPage, /class="pred-tabs"|id="predDetailTab"|id="predDetailPanel"|id="tableBody"/,
    "main page should expose only the overview, without a detail tab or table");
  assert.doesNotMatch(read("pred.html"), /id="predSummaryIndividualCharts"/,
    "the individual-difference toggle should be limited to the home page");
  assert.doesNotMatch(read("pred.html"), /data-show-feature-warnings="true"/,
    "the dedicated Pred page should not enable individual-difference warning marks");
  assert.doesNotMatch(read("pred.html"), /difficulty-page__level-nav--overview|data-personal-platform-link/);
  for (const page of ["main.html", "pred.html"]) {
    assert.match(read(page), /difficulty-pages\.css\?v=20261215-4/);
  }
  for (const level of [8, 9, 10, 11, 12]) {
    const url = `https://cpi-next.com/difficulty/sp${level}.html`;
    assert.equal(sitemap.split(url).length - 1, 1, `${url} should appear exactly once in sitemap`);
  }
});
