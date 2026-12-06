"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = { window: {} };
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "growth-achievements.js"), "utf8"),
  context,
);
const { buildDailyAchievements, hashTieRank, selectDailyAchievements } = context.window.cpiGrowthAchievements;

const date = "2026-12-06";
function row(id, level = 11, features = "皿複合+", pred = 11.2) {
  return {
    chart_id: String(id),
    original_level: String(level),
    features,
    easy_pred_skill: pred,
    calibrated_pred_skill: pred,
    hard_pred_skill: pred,
  };
}

function event(id, chartId, beforeStatus, afterStatus, source = "mypage", minute = id) {
  return {
    id,
    chartId: String(chartId),
    cycleKey: date,
    changedAt: `${date}T10:${String(minute).padStart(2, "0")}:00.000Z`,
    beforeStatus,
    afterStatus,
    source,
  };
}

function calculate(rows, statuses, events, randomRank = () => "tie") {
  return buildDailyAchievements({
    rows,
    records: Object.entries(statuses).map(([chartId, status]) => ({ chartId, status })),
    events,
    randomRank,
    featureNone: "特徴なし",
  }).get(date) ?? [];
}

{
  const rows = [
    row(1, 8, "皿複合", 8.1),
    row(2, 9, "物量", 9.1),
    row(3, 10, "連皿", 10.1),
    row(4, 11, "同時押し", 11.1),
    row(5, 12, "チャージノート", 12.1),
    row(6, 10, "BPM変化", 10.3),
    row(7, 11, "特徴なし", 11.3),
  ];
  const events = rows.map((item, index) => event(index + 1, item.chart_id, "failed", "easy", "csv-import", index + 1));
  const achievements = calculate(rows, Object.fromEntries(rows.map((item) => [item.chart_id, "easy"])), events);
  assert.ok(achievements.length > 5, "major milestones are not limited to five cards");
  assert.ok(achievements.every((item) => item.milestone?.kind === "major"));
  assert.ok(achievements.filter((item) => item.family === "level").length > 2);
  assert.ok(achievements.filter((item) => item.family === "pred").length > 2);
  assert.ok(!achievements.some((item) => item.family === "feature"));
}

{
  const rows = [row(1, 9, "連皿", 9.1)];
  const achievements = calculate(rows, { 1: "hard" }, [event(1, 1, "failed", "hard")]);
  const level = achievements.filter((item) => item.family === "level");
  const pred = achievements.filter((item) => item.family === "pred");
  assert.equal(level.length, 1);
  assert.equal(level[0].label, "☆9 HARD");
  assert.equal(pred.length, 3, "Pred first-clear milestones may remain alongside one another");
  assert.ok(!achievements.some((item) => item.family === "feature"));
}

{
  const rows = [row(1, 9, "物量", 9.1), row(2, 9, "連皿", 9.3)];
  const events = [event(1, 2, "failed", "easy")];
  const achievements = calculate(rows, { 1: "easy", 2: "easy" }, events);
  assert.ok(
    achievements.some((item) => item.family === "feature" && item.label === "☆9 連皿 EASY"),
    "feature first-clear remains when the level itself was already cleared",
  );
}

{
  const rows = [row(1, 9, "特徴なし", 9.1), row(2, 9, "連皿", 9.3)];
  const events = [event(1, 2, "failed", "hard")];
  const achievements = calculate(rows, { 1: "hard", 2: "hard" }, events);
  const featureAchievements = achievements.filter((item) => item.family === "feature");
  assert.equal(featureAchievements.length, 1);
  assert.equal(featureAchievements[0].label, "☆9 連皿 HARD");
}

{
  const features = ["BPM変化", "チャージノート", "ラスト難", "皿複合", "単鍵ラッシュ", "同時押し"];
  const rows = [];
  const statuses = {};
  const events = [];
  let chartId = 1;
  for (let index = 0; index < features.length; index += 1) {
    const level = index + 8;
    const pred = level + 0.1;
    for (let count = 0; count < 10; count += 1) {
      const id = chartId++;
      rows.push(row(id, level, features[index], pred));
      statuses[id] = "easy";
      if (count === 9) {
        events.push(event(index + 1, id, "assisted", "easy", "mypage", index + 1));
      }
    }
  }
  const achievements = calculate(
    rows,
    statuses,
    events,
    (_date, family, key) => `${family === "feature" ? "a" : family === "level" ? "b" : "c"}|${key}`,
  );
  assert.equal(achievements.length, 6, "regular milestones fill the display target of six cards");
  assert.ok(achievements.every((item) => item.milestone?.kind === "regular"));
  assert.ok(achievements.filter((item) => item.family === "feature").length > 1, "no per-family limit is applied");
  assert.ok(achievements.every((item, index, list) => (
    index === 0 || list[index - 1].maxPred >= item.maxPred
  )), "results are ranked across families by contributing Pred");
}

{
  const rows = [row(1)];
  const events = [
    event(1, 1, "failed", "easy", "mypage", 1),
    event(2, 1, "easy", "failed", "mypage", 2),
  ];
  assert.equal(calculate(rows, { 1: "failed" }, events).length, 0);
}

{
  const rows = [row(1)];
  const events = [
    event(1, 1, "failed", "easy", "updatedat-backfill"),
  ];
  assert.equal(calculate(rows, { 1: "easy" }, events).length, 0);
}

{
  const rows = [row(1), row(2), row(3), row(4)];
  const events = [event(1, 3, "assisted", "easy")];
  const achievements = calculate(rows, { 1: "easy", 2: "easy", 3: "easy", 4: "failed" }, events);
  assert.equal(achievements.length, 0, "progress that does not reach a milestone is omitted");
}

{
  const rows = [row(1, 10, "特徴なし", null)];
  const achievements = calculate(rows, { 1: "easy" }, [event(1, 1, "failed", "easy")]);
  assert.ok(achievements.some((item) => item.family === "level"));
  assert.ok(!achievements.some((item) => item.family === "pred"));
  assert.ok(!achievements.some((item) => item.family === "feature"));
}

{
  const easy = calculate([row(1, 11, "特徴なし", 11.8)], { 1: "easy" }, [event(1, 1, "failed", "easy")]);
  const clear = calculate([row(1, 11, "特徴なし", 11.8)], { 1: "clear" }, [event(1, 1, "easy", "clear")]);
  const hard = calculate([row(1, 11, "特徴なし", 11.8)], { 1: "hard" }, [event(1, 1, "clear", "hard")]);
  assert.equal(easy.find((item) => item.family === "pred")?.label, "イージーPred 11.8-12.0");
  assert.equal(clear.find((item) => item.family === "pred")?.label, "ノマゲPred 11.8-12.0");
  assert.equal(hard.find((item) => item.family === "pred")?.label, "ハードPred 11.8-12.0");
}

{
  const rows = [row(1, 10, "特徴なし", 11.2), row(2, 11, "特徴なし", 11.2)];
  const events = [
    event(1, 1, "failed", "easy", "mypage", 1),
    event(2, 2, "clear", "hard", "mypage", 2),
  ];
  const achievements = calculate(
    rows,
    { 1: "easy", 2: "hard" },
    events,
    (_date, family, key) => family === "level" && key.startsWith("level|11|") ? "a" : "z",
  );
  const levelLabels = achievements.filter((item) => item.family === "level").map((item) => item.label);
  assert.equal(levelLabels[0], "☆11 HARD");
  assert.equal(levelLabels[1], "☆10 EASY");
}

{
  const rows = [row(1, 10, "特徴なし", 10.1), row(2, 11, "特徴なし", 12.1)];
  const events = [
    event(1, 1, "failed", "easy", "mypage", 1),
    event(2, 2, "clear", "hard", "mypage", 2),
  ];
  const achievements = calculate(
    rows,
    { 1: "easy", 2: "hard" },
    events,
    () => "same-rank",
  );
  const levelLabels = achievements.filter((item) => item.family === "level").map((item) => item.label);
  assert.equal(levelLabels[0], "☆11 HARD", "higher contributing Pred wins before random tie-breaking");
}

{
  const rows = Array.from({ length: 42 }, (_value, index) => row(index + 1, 11, "物量", 11.2));
  const events = rows.slice(38).map((item, index) => event(index + 1, item.chart_id, "failed", "easy", "csv-import", index + 1));
  const achievements = calculate(rows, Object.fromEntries(rows.map((item) => [item.chart_id, "easy"])), events);
  const levelAchievement = achievements.find((item) => item.family === "level");
  assert.equal(levelAchievement.before, 38);
  assert.equal(levelAchievement.after, 42);
  assert.deepEqual(
    { kind: levelAchievement.milestone.kind, value: levelAchievement.milestone.value },
    { kind: "regular", value: 40 },
  );
}

{
  const rows = Array.from({ length: 63 }, (_value, index) => row(index + 1, 11, "物量", 11.2));
  const events = rows.slice(48).map((item, index) => event(index + 1, item.chart_id, "failed", "easy", "csv-import", index + 1));
  const achievements = calculate(rows, Object.fromEntries(rows.map((item) => [item.chart_id, "easy"])), events);
  const levelAchievement = achievements.find((item) => item.family === "level");
  assert.equal(levelAchievement.before, 48);
  assert.equal(levelAchievement.after, 63);
  assert.deepEqual(
    { kind: levelAchievement.milestone.kind, value: levelAchievement.milestone.value },
    { kind: "major", value: 50 },
    "important milestones outrank the regular 60 milestone",
  );
}

assert.equal(hashTieRank("seed", "category"), hashTieRank("seed", "category"));
assert.notEqual(hashTieRank("seed-a", "category"), hashTieRank("seed-b", "category"));

{
  const make = (id, kind) => ({ id, milestone: { kind } });
  const candidates = [
    make("major-1", "major"),
    make("major-2", "major"),
    ...Array.from({ length: 6 }, (_value, index) => make(`regular-${index + 1}`, "regular")),
  ];
  const selected = selectDailyAchievements(candidates, 1);
  assert.equal(selected.length, 5, "one reserved best-clear card plus achievements reaches six total");
  assert.deepEqual(Array.from(selected, (item) => item.id), ["major-1", "major-2", "regular-1", "regular-2", "regular-3"]);
}

{
  const candidates = Array.from({ length: 8 }, (_value, index) => ({
    id: `major-${index + 1}`,
    milestone: { kind: "major" },
  }));
  const selected = selectDailyAchievements(candidates, 1);
  assert.equal(selected.length, 8, "all important milestones remain uncapped when a best-clear card is added");
}

console.log("Growth achievement tests passed.");
