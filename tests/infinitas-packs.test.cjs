"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const core = require("../infinitas-packs-core.js");
const chartCore = require("../similar-search-core.js");
const root = path.resolve(__dirname, "..");

test("pack display names omit the common game and pack wording", () => {
  assert.equal(core.formatPackDisplayName(
    "beatmania IIDX INFINITAS 楽曲パック vol.5( 20 tricoro + セレクション )"),
  "vol.5( 20 tricoro + セレクション )");
  assert.equal(core.formatPackDisplayName(
    "beatmania IIDX INFINITAS BPL セレクション 楽曲パック vol.1"),
  "BPL セレクション vol.1");
});

test("pack statistics count only INFINITAS ☆8-12 charts and keep missing Pred out of bins", () => {
  const charts = [
    { id: "1", level: 8, platforms: ["inf"], pred: { easy: 8.01, normal: 8.2, hard: null } },
    { id: "2", level: 12, platforms: ["inf"], pred: { easy: 8.22, normal: 8.39, hard: 8.6 } },
    { id: "3", level: 9, platforms: ["ac"], pred: { easy: 9, normal: 9, hard: 9 } },
    { id: "4", level: 7, platforms: ["inf"], pred: { easy: 7, normal: 7, hard: 7 } },
    { id: "5", level: 9, platforms: ["inf"], pred: { easy: null, normal: null, hard: null } },
  ];
  const result = core.buildPackStats({ packs: [{ id: "test", name: "Test pack", chartIds: ["1", "2", "3", "4", "5", "404"] }] }, charts,
    [{ rank: "六段", pred: 9.2 }]);
  const pack = result.packs[0];

  assert.equal(pack.targetChartCount, 3);
  assert.equal(pack.mappedChartCount, 4);
  assert.equal(pack.missingChartCount, 1);
  assert.equal(pack.nonInfChartCount, 1);
  assert.equal(pack.levelCounts[8], 1);
  assert.equal(pack.levelCounts[9], 1);
  assert.equal(pack.levelCounts[12], 1);
  assert.equal(pack.distributions.easy.scoredCount, 2);
  assert.equal(pack.distributions.easy.unscoredCount, 1);
  assert.deepEqual(pack.distributions.easy.bins.filter(bin => bin.count).map(bin => [bin.start, bin.count]), [[8, 1], [8.2, 1]]);
  assert.equal(pack.distributions.normal.bins.find(bin => bin.start === 8.2).count, 2);
  assert.equal(pack.distributions.hard.scoredCount, 1);
  assert.ok(result.modes.every(mode => pack.distributions[mode].bins.length === 7));
  assert.equal(result.predRange.max, 46);
});

test("target comparison counts only selected-lamp Preds in the inclusive range", () => {
  const charts = [
    { id: "1", level: 8, platforms: ["inf"], pred: { easy: 8.01, normal: 8.2, hard: null } },
    { id: "2", level: 12, platforms: ["inf"], pred: { easy: 8.22, normal: 8.39, hard: 8.6 } },
    { id: "3", level: 9, platforms: ["ac"], pred: { easy: 8.1, normal: 8.2, hard: 8.3 } },
    { id: "4", level: 7, platforms: ["inf"], pred: { easy: 8.1, normal: 8.2, hard: 8.3 } },
  ];
  assert.equal(core.countChartsInPredRange(charts, "easy", 8, 8.2), 1);
  assert.equal(core.countChartsInPredRange(charts, "normal", 8.2, 8.39), 2);
  assert.equal(core.countChartsInPredRange(charts, "hard", 8.4, 9), 1);
  assert.equal(core.countChartsInPredRange(charts, "normal", 8.3, null), 1);
  assert.equal(core.countChartsInPredRange(charts, "normal", null, 8.2), 1);
  assert.equal(core.countChartsInPredRange(charts, "normal", 8.4, 8.39), 0);
});

test("rank comparison spans current Pred minus 0.1 through goal Pred plus 0.1", () => {
  assert.deepEqual(core.getRankGoalRange({ pred: 9.24 }, { pred: 11.76 }), {
    min: 9.14, max: 11.86, current: 9.24, goal: 11.76,
  });
  assert.deepEqual(core.getRankGoalRange({ pred: 9.24 }, null), {
    min: 9.14, max: null, current: 9.24, goal: null,
  });
  assert.deepEqual(core.getRankGoalRange(null, { pred: 11.76 }), {
    min: null, max: 11.86, current: null, goal: 11.76,
  });
  assert.deepEqual(core.getRankGoalRange({ pred: 9.24 }, { pred: 9.1 }), {
    min: 9.14, max: 9.2, current: 9.24, goal: 9.1,
  });
  assert.equal(core.getRankGoalRange({ pred: null }, { pred: 11.76 }), null);
});

test("a current rank above the selected goal rank yields an empty comparison", () => {
  assert.equal(core.isRankOrderReversed({ rank: "九段" }, { rank: "六段" }), true);
  assert.equal(core.isRankOrderReversed({ rank: "六段" }, { rank: "九段" }), false);
  assert.equal(core.isRankOrderReversed({ rank: "六段" }, null), false);
});

test("pack ownership filtering treats only saved owned and unowned values as explicit states", () => {
  assert.equal(core.normalizePackOwnershipState("owned"), "owned");
  assert.equal(core.normalizePackOwnershipState("unowned"), "unowned");
  assert.equal(core.normalizePackOwnershipState(null), "unset");
  assert.equal(core.normalizePackOwnershipState("unexpected"), "unset");
  assert.equal(core.matchesPackOwnership("owned", "owned"), true);
  assert.equal(core.matchesPackOwnership("unowned", "owned"), false);
  assert.equal(core.matchesPackOwnership(null, "unset"), true);
  assert.equal(core.matchesPackOwnership("owned", ""), true);
});

test("song suggestions group difficulties and search titles without difficulty labels", () => {
  const packs = [{ id: "p1", chartIds: ["1", "2", "3", "5"] }];
  const charts = [
    { id: "1", title: "delta", officialTitles: ["Delta AC"], platforms: ["inf"], difficulty: "ANOTHER" },
    { id: "2", title: "delta", officialTitles: ["Delta INF"], platforms: ["inf"], difficulty: "HYPER" },
    { id: "3", title: "AWA AWA", officialTitles: ["AWA AWA"], platforms: ["inf"], difficulty: "ANOTHER" },
    { id: "4", title: "AA", officialTitles: ["AA"], platforms: ["inf"], difficulty: "ANOTHER" },
    { id: "5", title: "AA -rebuild-", officialTitles: ["AA -rebuild-"], platforms: ["inf"], difficulty: "HYPER" },
    { id: "6", title: "AC only", officialTitles: ["AC only"], platforms: ["ac"], difficulty: "ANOTHER" },
  ];
  const songs = core.buildSongCatalog({ packs }, charts);
  const suggestions = core.findSongSuggestions(songs, "Delta INF");
  const aaSuggestions = core.findSongSuggestions(songs, "AA");
  const aa = songs.find((song) => song.title === "AA");
  const acOnly = songs.find((song) => song.title === "AC only");

  assert.equal(songs.length, 5);
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].title, "delta");
  assert.deepEqual(suggestions[0].chartIds, ["1", "2"]);
  assert.deepEqual(aaSuggestions.map((song) => song.title), ["AA", "AA -rebuild-"]);
  assert.equal(aa.inInfinitas, true);
  assert.equal(aa.inPack, false);
  assert.equal(acOnly.inInfinitas, false);
  assert.equal(acOnly.inPack, false);
  assert.equal(core.findSongSuggestions(songs, "delta [a]").length, 0);
});

test("the generated pack index matches the current public INF chart catalog", () => {
  const context = { window: {} };
  for (const file of ["data.js", "infinitas-packs-data.js", "danilabo-data.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), "utf8"), context);
  }
  const charts = chartCore.parseCharts(context.window.__CSV_BUNDLE__);
  const rankMarkers = core.getInfinitasRankPreds(context.window.__DANILABO_ROWS__);
  const stats = core.buildPackStats(context.window.__INFINITAS_PACKS__, charts, rankMarkers);
  const total = stats.packs.reduce((sum, pack) => sum + pack.mappedChartCount, 0);

  const index = context.window.__INFINITAS_PACKS__;
  assert.match(index.dataVersion, /^\d{8}-[a-f0-9]{12}$/);
  assert.ok(index.packCount > 0);
  assert.equal(stats.packs.length, index.packCount);
  assert.equal(new Set(index.packs.map(pack => pack.id)).size, index.packCount);
  assert.equal(new Set(index.packs.flatMap(pack => pack.chartIds)).size, index.mappedChartCount);
  assert.equal(total, index.packs.reduce((sum, pack) => sum + new Set(pack.chartIds).size, 0));
  assert.equal(stats.packs.reduce((sum, pack) => sum + pack.missingChartCount, 0), 0);
  assert.ok(stats.packs.every(pack => pack.nonInfChartCount === 0));
  assert.ok(stats.packs.every(pack => pack.targetChartCount > 0));
  assert.deepEqual(rankMarkers.map(marker => marker.rank), core.rankOrder);
  assert.ok(rankMarkers.every(marker => marker.displayPred === marker.pred.toFixed(1)));
  assert.ok(rankMarkers.every(marker => marker.pred >= stats.predRange.min / 5
    && marker.pred < (stats.predRange.max + 1) / 5));
  const page = fs.readFileSync(path.join(root, "infinitas-packs.html"), "utf8");
  assert.match(page, /<title>INF楽曲パック検索｜CPI:Next<\/title>/);
  assert.match(page, /class="infinitas-pack-intro__mark" aria-hidden="true"[\s\S]*?<svg viewBox="0 0 24 24"[\s\S]*?<rect x="5\.5" y="12"[\s\S]*?<rect x="14\.5" y="6"/);
  assert.doesNotMatch(page, /infinitas-pack-intro__mark" aria-hidden="true">INF/);
  assert.match(page, /楽曲パック・収録曲名で検索し、段位目標に合う譜面数と分布を比較できます。/);
  assert.match(page, /パック名で検索/);
  assert.match(page, /曲名から収録パックを探す/);
  assert.match(page, /id="packSongQuery"/);
  assert.match(page, /id="packSongSelected"[^>]*>選択中<\/span>/);
  assert.match(page, /曲名を入力し、候補を選ぶと収録パックを検索します。/);
  assert.match(page, /id="packSongSuggestions"/);
  assert.match(page, /id="packTargetMode"/);
  assert.match(page, /id="packRankTargetMode"/);
  assert.match(page, /id="packRankTargetStatus"[^>]*hidden/);
  assert.match(page, /name="packTargetMode" value="easy"/);
  assert.match(page, /name="packRankTargetMode" value="hard"/);
  assert.match(page, /<details class="infinitas-pack-target"[\s\S]*?<summary id="packTargetTitle">Pred帯を直接指定して比較<\/summary>/);
  assert.doesNotMatch(page.match(/<details class="infinitas-pack-target"[^>]*>/)?.[0] ?? "", /\sopen(?:\s|>)/);
  assert.match(page, /段位目標で比較/);
  assert.match(page, /id="packCurrentRank"/);
  assert.match(page, /id="packGoalRank"/);
  assert.match(page, /id="packCurrentRankSelected"[^>]*>選択中<\/span>/);
  assert.match(page, /id="packGoalRankSelected"[^>]*>選択中<\/span>/);
  assert.match(page, /id="packPredMin"/);
  assert.match(page, /id="packPredMax"/);
  assert.match(page, /id="packPredAutofill"[^>]*hidden>適正Predを自動入力/);
  assert.match(page, /storage\.js/);
  assert.match(page, /target-analysis\.js/);
  assert.match(page, /id="packSort"/);
  assert.match(page, /id="packLoadError"[^>]*hidden[\s\S]*?<\/section>\s*<p id="packResultCount" class="infinitas-pack-result-count"/);
  assert.match(page, /id="packOwnershipFilter"/);
  assert.match(page, /<option value="owned">所持<\/option>/);
  assert.match(page, /<option value="unowned">未所持<\/option>/);
  assert.match(page, /<option value="unset">未設定<\/option>/);
  assert.doesNotMatch(page, /収録譜面一致/);
  assert.match(page, /danilabo-data\.js/);
  assert.doesNotMatch(page, /packRankLegend|段位Pred目安|Pred分布：0\.2刻み/);
});

test("pack histograms combine all gauges with Pred bands on the vertical axis", () => {
  const pageScript = fs.readFileSync(path.join(root, "infinitas-packs.js"), "utf8");
  const styles = fs.readFileSync(path.join(root, "infinitas-packs.css"), "utf8");
  assert.deepEqual(core.modes, ["easy", "normal", "hard"]);
  assert.match(pageScript, /function makeCombinedHistogram/);
  assert.match(pageScript, /cpi-next-inf-pack:/);
  assert.match(pageScript, /core\.matchesPackOwnership\(ownership, ownershipFilter\.value\)/);
  assert.match(pageScript, /infinitas-pack-card__ownership/);
  assert.match(styles, /infinitas-pack-card__ownership\[data-state="owned"\]/);
  assert.match(styles, /infinitas-pack-card__ownership\[data-state="unowned"\]/);
  assert.match(styles, /infinitas-pack-card__ownership\[data-state="unset"\]/);
  assert.match(styles, /infinitas-pack-search__sort select,[\s\S]*?min-height: 30px; padding: 4px 24px 4px 8px/);
  assert.match(styles, /\.infinitas-pack-result-count \{ margin: 6px 4px 0/);
  assert.match(pageScript, /histograms\.append\(makeCombinedHistogram/);
  assert.match(pageScript, /line\.style\.top =/);
  assert.match(pageScript, /chip\.addEventListener\("pointerdown"/);
  assert.match(pageScript, /chip\.addEventListener\("pointerup"/);
  assert.match(pageScript, /chip\.textContent = marker\.rank/);
  assert.match(pageScript, /selectedRankGuides\.has\(marker\.rank\)/);
  assert.match(pageScript, /line\.classList\.toggle\("is-forced"/);
  assert.match(pageScript, /core\.isRankOrderReversed\(currentRank, goalRank\)/);
  assert.match(pageScript, /rankRangeEmpty \? 0 : core\.countChartsInPredRange/);
  assert.match(pageScript, /rankTargetStatus\.hidden = !hasRankSelection/);
  assert.match(pageScript, /targetStatus\.hidden = hasRankSelection/);
  assert.match(pageScript, /"段位適正範囲" : currentRank \? "段位適正以上" : "段位適正以下"/);
  assert.doesNotMatch(pageScript, /段位目安、両端を含む/);
  assert.match(pageScript, /currentRankSelect\.classList\.toggle\("has-value"/);
  assert.match(styles, /infinitas-pack-rank-target__field select\.has-value \{ font-weight: 800; \}/);
  assert.match(pageScript, /matchesPackage && matchesSong && matchesOwnership\s+&& \(!comparisonActive \|\| entry\.targetCount > 0\)/);
  assert.match(pageScript, /検索・比較条件に該当する譜面を含むパックがありません。/);
  assert.match(styles, /\.infinitas-pack-histogram__rank-marker\.is-forced/);
  assert.match(styles, /infinitas-pack-target > summary \{[^}]*border-bottom: 1px solid/);
  assert.match(styles, /infinitas-pack-target\[open\] \{[^}]*border-bottom: 1px solid/);
  assert.match(styles, /infinitas-pack-target\[open\] > summary \{[^}]*border-bottom: 0/);
  assert.match(pageScript, /disclosure\.textContent = card\.open \? "閉じる −" : "詳細 ＋"/);
  assert.match(pageScript, /core\.findSongSuggestions\(songCatalog, songQuery\.value, 8\)/);
  assert.match(pageScript, /songSelected\.hidden = !selectedSong/);
  assert.doesNotMatch(pageScript, /選択中：\$\{selectedSong\.title\}。収録パックに絞り込んでいます。/);
  assert.match(pageScript, /entry\.songKeys\.has\(selectedSong\.key\)/);
  assert.doesNotMatch(pageScript, /収録譜面一致|chartSearch|matchedChartCount/);
  assert.match(pageScript, /core\.countChartsInPredRange/);
  assert.match(pageScript, /refreshInfinitasAptitudeRanges/);
  assert.match(pageScript, /selectedMode\(predTargetModes\)/);
  assert.match(pageScript, /cpiStorage\.open\("inf"\)/);
  assert.match(pageScript, /probabilityRange\(model, analysis\.boundsByMode\[mode\]\)/);
  assert.match(pageScript, /entry\.levelCharts\[level\]/);
  assert.match(pageScript, /cell\.total\.hidden = !comparisonActive/);
  assert.match(styles, /infinitas-pack-level-counts__total \{[\s\S]*font-size: 0\.66em; font-weight: 550/);
  assert.match(pageScript, /core\.getRankGoalRange\(current, goal\)/);
  assert.match(pageScript, /document\.createElement\("table"\)/);
  assert.match(pageScript, /document\.createElement\("th"\)/);
  assert.match(pageScript, /document\.createElement\("td"\)/);
  assert.doesNotMatch(pageScript, /☆8〜12 /);
  assert.doesNotMatch(pageScript, /aria-pressed/);
  assert.doesNotMatch(pageScript, /Pred帯（0\.2刻み）ごとに/);
  assert.doesNotMatch(pageScript, /rankColors/);
  assert.match(pageScript, /tick10 \+= 5/);
  assert.match(pageScript, /tick10 % 10 === 0/);
  assert.match(styles, /infinitas-pack-histogram__row/);
  assert.match(styles, /infinitas-pack-histogram__lanes \{ display: flex/);
  assert.match(styles, /infinitas-pack-histogram__lane\[data-mode="easy"\]/);
  assert.match(styles, /infinitas-pack-histogram__lane\[data-mode="normal"\]/);
  assert.match(styles, /infinitas-pack-histogram__lane\[data-mode="hard"\]/);
  assert.match(styles, /infinitas-pack-histogram__scroll \{ width: 100%; overflow: hidden;/);
  assert.match(styles, /infinitas-pack-histogram__rank-marker \{[\s\S]*border-top: 1px dashed rgb\(117 130 149 \/ 18%\)/);
  assert.match(styles, /infinitas-pack-histogram__rank-marker\.is-active,[\s\S]*?rank-marker\.is-forced \{[^}]*border-top: 2px dashed/);
  assert.match(styles, /infinitas-pack-histogram__pred-tick\.is-major::before/);
  assert.doesNotMatch(styles, /infinitas-pack-histogram__row \{[^}]*border-bottom/);
  assert.match(styles, /infinitas-pack-level-counts \{ width: min\(100%, 320px\); min-width: 0; table-layout: fixed;/);
  assert.match(styles, /infinitas-pack-level-counts th,/);
  assert.match(styles, /infinitas-pack-level-counts td/);
  assert.match(styles, /infinitas-pack-level-counts tbody td \{[^}]*font-weight: 800/);
  assert.match(styles, /infinitas-pack-search__field input:focus \{[^}]*box-shadow: none/);
  assert.match(styles, /::-webkit-search-cancel-button \{ display: none/);
  assert.match(styles, /infinitas-pack-card__disclosure/);
  assert.doesNotMatch(pageScript, /infinitas-pack-histogram__count/);
});
