"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const core = require("../similar-search-core.js");
const { normalizeTitle } = require("../generate_chart_pages.js");
const { selectPractice } = require("../generate_dan_practice.js");
const root = path.resolve(__dirname, "..");
const scriptContext = { window: {} };

for (const file of ["data.js", "feature-data.js", "danilabo-data.js"]) {
  vm.runInNewContext(fs.readFileSync(path.join(root, file), "utf8"), scriptContext, { filename: file });
}

const charts = core.parseCharts(scriptContext.window.__CSV_BUNDLE__, normalizeTitle);
const featureData = scriptContext.window.__FEATURE_DATA__;
const stageRows = scriptContext.window.__DANILABO_ROWS__;
const ranks = ["四段", "五段", "六段", "七段", "八段", "九段", "十段", "中伝", "皆伝"];
const slugs = ["4", "5", "6", "7", "8", "9", "10", "chuden", "kaiden"];

test("all 18 practice pages reuse the site's masthead, menu, bottom-nav setup, and platform theme", () => {
  for (const platform of ["ac", "inf"]) {
    for (let index = 0; index < ranks.length; index += 1) {
      const file = `${platform}-${slugs[index]}.html`;
      const html = fs.readFileSync(path.join(root, "dan-practice", file), "utf8");
      assert.match(html, /<main class="app">/);
      assert.match(html, /<header class="masthead">/);
      assert.match(html, /id="menuRoot"/);
      assert.match(html, /id="menuButton"/);
      assert.match(html, /data-page="danilabo" data-static-chart-page="true"/);
      assert.match(html, new RegExp(`data-platform="${platform}"`));
      assert.match(html, /\.\.\/menu\.js/);
      assert.match(html, /\.\.\/menu\.css/);
      assert.match(html, /\.\.\/styles\.css/);
      assert.match(html, /\.\.\/similar-search\.css/);
      assert.match(html, /\.\.\/storage\.js/);
      assert.match(html, /<form id="danPracticeForm" class="similar-condition-grid dan-practice-condition-grid"/);
      assert.match(html, /<details class="dan-practice-condition-disclosure" id="danPracticeConditions">\s*<summary id="danPracticeConditionsTitle">検索条件<\/summary>\s*<div class="dan-practice-condition-fields">/);
      assert.doesNotMatch(html, /<details class="dan-practice-condition-disclosure"[^>]*\sopen(?:\s|>)/);
      assert.match(html, /<div class="dan-practice-condition-fields">[\s\S]*?<div class="similar-submit dan-practice-submit"><button class="similar-primary" type="submit">類似練習譜面を更新<\/button>[\s\S]*?<\/div>\s*<\/div>\s*<\/details>/);
      assert.match(html, /mobile-bottom-nav|menu\.js/);
      assert.match(html, new RegExp(`<title>IIDX SP ${ranks[index]}の段位対策・練習曲`));
      assert.match(html, new RegExp(`<meta name="description" content="beatmania IIDX SP ${ranks[index]}の段位対策譜面一覧`));
      assert.match(html, /<meta name="twitter:title"/);
      assert.match(html, /class="similar-intro dan-practice-intro"/);
      assert.match(html, /各Stageの課題曲と適正Predを基準に、近い難易度・譜面傾向の練習譜面を表示します。/);
      assert.doesNotMatch(html, /Stage適正Predを基準に/);
      assert.ok(html.indexOf("similar-intro dan-practice-intro") < html.indexOf('id="danPracticeForm"'));
      assert.match(html, /<fieldset class="similar-field similar-field--platform"><legend>対象バージョン<\/legend>/);
      assert.match(html, /<fieldset class="similar-field similar-field--levels"><legend>対象段位 <small>1つ選択<\/small><\/legend>/);
      assert.match(html, new RegExp(`<a class="dan-practice-rank-option" href="${platform}-${slugs[index]}\\.html" data-settings-link aria-current="page">${ranks[index]}<\\/a>`));
      assert.match(html, /基準Pred<\/div><div class="dan-practice-fixed-value">段位<\/div>/);
      assert.match(html, /<select id="danPracticeTargetMode" name="targetMode"><option value="easy" selected>イージー/);
      assert.match(fs.readFileSync(path.join(root, "dan-practice.css"), "utf8"), /\.dan-practice-fixed-value\s*\{[^}]*min-height:\s*36px/s);
      assert.match(html, /<select id="danPracticeDirection" name="direction">/);
      assert.match(html, /<select id="danPracticeFeatureWeight" name="featureWeight">/);
      assert.match(html, /類似練習譜面を更新/);
      assert.match(html, /\.\.\/dan-practice\.js/);
      assert.doesNotMatch(html, /合格適正Pred|Stageへ移動|>1st<|>2nd<|>3rd<|>FINAL<\/nav>/);
    }
  }
});

test("each stage lists only platform-valid, non-course charts within its Stage Pred band", () => {
  const practiceCss = fs.readFileSync(path.join(root, "dan-practice.css"), "utf8");
  assert.match(practiceCss, /\.dan-practice-stage\s*\{[^}]*border:[^}]*background:/s);
  for (const platform of ["ac", "inf"]) {
    for (const [index, rank] of ranks.entries()) {
      const version = platform === "ac" ? "ZINRAI" : "INFINITAS";
      const course = stageRows.filter(row => row.version === version && row.class === rank);
      assert.equal(course.length, 4);
      const expected = selectPractice(course, platform, charts, featureData);
      const html = fs.readFileSync(path.join(root, "dan-practice", `${platform}-${slugs[index]}.html`), "utf8");
      const sections = [...html.matchAll(/<section class="danilabo-rank dan-practice-stage" id="s(\d+)"[^>]*>([\s\S]*?)<\/section>/g)];
      assert.equal(sections.length, 4);

      for (const [stageIndex, [, id, content]] of sections.entries()) {
        const sourceIndex = course.length - 1 - stageIndex;
        assert.equal(Number(id), sourceIndex);
        assert.doesNotMatch(content, /danilabo-rank__title/);
        assert.match(content, new RegExp(`<div class="danilabo-stage-card__stage">${course[sourceIndex].stage} Stage<\\/div>`));
        const chartLinks = [...content.matchAll(/href="\.\.\/chart-pages\/(\d+)\.html(\?platform=inf)?"/g)];
        assert.equal(chartLinks[0]?.[1], String(course[sourceIndex].chart_id), "The stage's official chart is the reference");
        const ids = chartLinks.slice(1).map(([, chartId]) => chartId);
        assert.deepEqual(ids, expected[sourceIndex].picks.map(hit => hit.chart.id));
        assert.ok(ids.length >= 3 && ids.length <= 20);
        assert.equal(new Set(ids).size, ids.length);
        assert.match(content, /<div class="dan-practice-results-heading"><span>類似練習譜面<\/span><span class="dan-practice-detail-control"><span>詳細<\/span><button class="dan-practice-detail-toggle" type="button" data-practice-details-toggle aria-pressed="false" aria-label="詳細表示 OFF"[^>]*><span data-practice-detail-state>OFF<\/span>/);
        assert.doesNotMatch(content, /data-practice-count|data-more-count|\d+譜面/);
        assert.doesNotMatch(content, /<details class="dan-practice-disclosure"/);
        assert.match(content, /class="similar-result-cards dan-practice-candidates" data-practice-list>/);
        assert.doesNotMatch(content, /data-practice-list[^>]*hidden/);
        const initialList = content.match(/data-practice-list>([\s\S]*?)<\/div>\s*<div class="dan-practice-result-actions"/)?.[1] ?? "";
        assert.equal([...initialList.matchAll(/class="similar-result-card dan-practice-candidate"/g)].length, Math.min(5, ids.length));
        assert.match(content, /data-practice-more-toggle aria-controls="practiceMore\d+">さらに表示/);
        assert.match(content, /data-practice-more-list hidden/);
        assert.equal([...content.matchAll(/class="similar-result-card dan-practice-candidate dan-practice-more-item" data-practice-more-item hidden/g)].length, Math.max(0, ids.length - 5));
        assert.match(content, /class="similar-suggestion-level">☆\d+<\/span><a class="similar-result-card__link"/);
        assert.match(content, /numeric-value--pred" style="--numeric-color:rgb\(/);
        assert.match(content, /class="similar-result-card dan-practice-candidate"/);
        assert.match(content, /class="similar-result-card__metrics"/);
        assert.match(content, /Pred差 [+-]?\d+\.\d{2}/);
        assert.match(content, /class="feature-chips similar-result-card__features"/);
        assert.match(content, /class="dan-practice-memo-toggle"[^>]*data-memo-toggle[^>]*data-chart-id=/);

        for (const chartId of ids) {
          const chart = charts.find(item => item.id === chartId);
          assert.ok(chart, `Unknown chart ID ${chartId}`);
          assert.ok(chart.platforms.includes(platform), `${chartId} is not available on ${platform}`);
          assert.ok(!course.some(row => String(row.chart_id) === chartId), `${chartId} belongs to the active course`);
          assert.ok(Math.abs(chart.pred.easy - Number(course[sourceIndex].pred)) <= 0.3000001);
        }
      }
    }
  }
});

test("target lamp changes candidate Pred while the stage breakthrough Pred remains the comparison baseline", () => {
  const course = stageRows.filter(row => row.version === "ZINRAI" && row.class === "八段");
  const hardResults = selectPractice(course, "ac", charts, featureData, { targetMode: "hard", direction: "same", featureWeight: "normal" });
  assert.ok(hardResults.some(stage => stage.picks.length > 0));
  for (const stage of hardResults) {
    for (const hit of stage.picks) {
      assert.equal(hit.pred, hit.chart.pred.hard);
      assert.equal(Math.round(hit.delta * 100) / 100, Math.round((hit.chart.pred.hard - Number(stage.r.pred)) * 100) / 100);
    }
  }
});

test("practice cards use the selected platform's manual memo store and notify other views", () => {
  const source = fs.readFileSync(path.join(root, "dan-practice.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "dan-practice.css"), "utf8");
  const tableCss = fs.readFileSync(path.join(root, "danilabo-table.css"), "utf8");
  assert.match(css, /\.dan-practice-candidate \.similar-result-card__metrics,\s*\.dan-practice-candidate \.similar-result-card__footer\s*\{\s*display:\s*none/s);
  assert.match(css, /\.dan-practice-stage--detailed \.dan-practice-candidate \.similar-result-card__metrics\s*\{[^}]*flex-wrap:\s*wrap;[^}]*white-space:\s*normal;[^}]*font-size:\s*clamp\(0\.66rem, 2\.6vw, 0\.74rem\)/s);
  assert.match(css, /\.dan-practice-results-heading > span:first-child\s*\{\s*color:\s*var\(--accent\)/s);
  assert.match(css, /\.dan-practice-condition-grid\s*\{[^}]*border-color:\s*color-mix\(in srgb, var\(--accent\) 35%, var\(--line-strong\)\)/s);
  assert.match(css, /\.dan-practice-action-button\s*\{[^}]*background:\s*var\(--accent\);\s*color:\s*#fff/s);
  assert.match(tableCss, /\.view--danilabo \.danilabo-stage-card__stage\s*\{[^}]*border-radius:\s*13px 13px 0 0/s);
  assert.match(tableCss, /\.view--danilabo \.danilabo-stage-card__content\s*\{[^}]*border-radius:\s*0 0 13px 13px/s);
  assert.match(source, /data-practice-details-toggle/);
  assert.match(source, /data-practice-more-toggle/);
  assert.match(source, /–<wbr>/);
  assert.match(source, /window\.cpiStorage\.open\(storagePlatform\)/);
  assert.match(source, /const memoStoreName = "manual-targets"/);
  assert.match(source, /new CustomEvent\("cpi:manual-memo-changed"/);
  assert.match(source, /data-memo-toggle/);
});

test("the Danilabo page links each rank to the selected platform's practice page", () => {
  const source = fs.readFileSync(path.join(root, "danilabo-table.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "danilabo-table.css"), "utf8");
  assert.match(source, /dan-practice\/"\s*\+\s*\(selectedVersion === "INFINITAS" \? "inf" : "ac"\)/);
  assert.match(source, /danilabo-practice-link/);
  assert.match(source, /danilabo-practice-link__icon/);
  assert.match(source, /<span>段位練習曲<\/span>/);
  assert.doesNotMatch(source, /この段位の練習曲を見る|🔎/);
  assert.match(css, /\.danilabo-practice-link a\s*\{[^}]*background:\s*var\(--accent\);\s*color:\s*#fff/s);
  assert.match(css, /\.danilabo-practice-link a\s*\{[^}]*display:\s*inline-flex/);
  assert.match(css, /\.danilabo-practice-link__icon\s*\{[^}]*stroke:\s*currentColor/s);
  assert.match(fs.readFileSync(path.join(root, "generate_chart_pages.js"), "utf8"), /generate_dan_practice\.js/);
});

test("Danilabo rank links use full-label chips without an extra label", () => {
  const html = fs.readFileSync(path.join(root, "danilabo.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "danilabo-table.css"), "utf8");
  assert.doesNotMatch(html, /danilabo-rank-nav__label|danilabo-rank-nav__separator/);
  for (const [index, label] of ["四段", "五段", "六段", "七段", "八段", "九段", "十段", "中伝", "皆伝"].entries()) {
    assert.match(html, new RegExp(`<a href="#danilabo-rank-${index}">${label}</a>`));
  }
  assert.match(css, /\.danilabo-rank-nav\s*\{[^}]*grid-template-columns:\s*repeat\(9,/s);
  assert.match(css, /\.danilabo-rank-nav a\s*\{[^}]*min-height:\s*32px;[^}]*border-radius:\s*9px;[^}]*box-shadow:[^}]*color:\s*var\(--accent\);[^}]*font-size:\s*0\.84rem/s);
  assert.match(css, /@media \(max-width:\s*640px\)\s*\{\s*\.danilabo-rank-nav\s*\{\s*grid-template-columns:\s*repeat\(3,/s);
  assert.match(css, /\.danilabo-rank-nav a\[href="#danilabo-rank-5"\],\s*\.danilabo-rank-nav a\[href="#danilabo-rank-6"\]\s*\{\s*color:\s*#b91c1c;\s*\}/);
  assert.match(css, /\.danilabo-rank-nav a\[href="#danilabo-rank-7"\]\s*\{\s*color:\s*#526780;\s*\}/);
  assert.match(css, /\.danilabo-rank-nav a\[href="#danilabo-rank-8"\]\s*\{\s*color:\s*#946200;\s*\}/);
  assert.doesNotMatch(css, /\.danilabo-rank-nav a:hover\s*\{/);
});
