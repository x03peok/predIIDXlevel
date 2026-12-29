"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..");
const report = fs.readFileSync(path.join(root, "report.js"), "utf8");
const view = fs.readFileSync(path.join(root, "report-view.js"), "utf8");

test("the entry and question labels match the analysis flow", () => {
  assert.match(report, /今の実力や得意・苦手を分析し、目標に合った練習方針とおすすめの譜面を提案します。クリアランプを登録していなくても、簡単な質問に答えて分析できます。/);
  assert.match(report, /適正帯で対象ランプ未達成の譜面が多いのは、EASY挑戦とHARD埋めのどちら？/);
  assert.match(report, /苦手意識はクリア実績にも表れている？/);
  assert.match(report, /苦手な譜面を練習するなら、どのくらいの難易度がいい？/);
  assert.match(report, /この譜面で、これまでに達成した最高ランプは？/);
});

test("the fill answer distinguishes achieved, lower, NO PLAY, and unregistered counts", () => {
  assert.match(view, /適正帯の内訳は、.*対象ランプ未達（FAILED・ASSIST・下位ランプ）.*NO PLAY.*未登録/);
  assert.match(view, /適正帯に、未登録・NO PLAYの譜面が/);
  assert.match(view, /登録済み未達譜面の更新を狙う方法もあります/);
  assert.match(view, /適正帯の達成状況と登録状況/);
});

test("the EASY challenge versus HARD fill answer explains what its counts mean", () => {
  assert.match(view, /適正帯で対象ランプを未達成の譜面数/);
  assert.match(view, /EASY未達成.*HARD未達成/);
  assert.match(view, /下位ランプ・FAILED・ASSIST・NO PLAY・未登録を含み、挑戦回数や失敗回数は表しません/);
});

test("rank, feature, and 50-50 results use evidence-based wording", () => {
  assert.match(view, /全課題曲のStage適正Predが、普段のEASY適正範囲を下回っています/);
  assert.match(view, /普段の練習に、気になる課題曲に似た譜面を取り入れるのがおすすめです/);
  assert.match(view, /登録されたクリア実績では比較的クリアしやすい傾向があります/);
  assert.match(view, /過去のクリアランプ実績から、達成割合が五分五分になる難しさを示しています。次の1回のプレイでクリアする確率ではありません/);
});

test("simple report links to registration and starts detailed analysis only after reading statuses", () => {
  assert.match(view, /登録状況を読み込んで詳細分析/);
  assert.match(view, /クリアランプを登録すると、登録状況を使った詳しい分析に切り替えられます/);
  assert.match(report, /if \(wasSimple\) simpleEntry = false/);
  assert.match(report, /url\.searchParams\.delete\("mode"\)/);
});

test("wizard progress does not change denominators after the goal determines its route", () => {
  assert.match(report, /question\(1,"現在の目標は？",3,false\)/);
  assert.match(report, /const stepNumber=skipsDetail\(s\.goal\)\?2:3/);
  assert.match(report, /question\(2,"具体的な目標は？",3\)/);
});
