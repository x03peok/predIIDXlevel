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
  assert.match(report, /EASY挑戦とHARD埋めのどっちをやるべき？/);
  assert.doesNotMatch(report, /適正帯で対象ランプ未達成の譜面が多いのは、EASY挑戦とHARD埋めのどちら？/);
  assert.match(report, /この譜面傾向は実際に苦手？/);
  assert.match(report, /苦手な譜面を練習するなら、どのくらいの難易度がいい？/);
  assert.match(report, /この譜面で、これまでに達成した最高ランプは？/);
});

test("result sharing uses the displayed Q/A and the analysis entry URL", () => {
  assert.match(view, /CPI:Next マイ分析レポート結果/);
  assert.match(view, /"＜" \+ goal \+ "＞"/);
  assert.match(view, /"Q: " \+ question/);
  assert.match(view, /"A: " \+ answer/);
  assert.match(view, /https:\/\/cpi-next\.com\/report\.html/);
  assert.match(view, /shareLink\(goal, questionHeading, answer\.headline, "top"\)/);
  assert.match(view, /shareLink\(goal, questionHeading, answer\.headline, "bottom"\)/);
  assert.match(view, /shareLink\("自分の実力を知りたい","自分の実力を知りたい",simpleAnswer,"top"\)/);
  assert.match(view, /shareLink\("自分の実力を知りたい","自分の実力を知りたい",simpleAnswer,"bottom"\)/);
});

test("the fill answer avoids repeating unplayed and lower-lamp counts", () => {
  assert.match(view, /適正帯に、まだ埋めていない譜面が\$\{count\(unplayed\)\}あります/);
  assert.match(view, /プレイ済で\$\{targetLamp\}未満の譜面も\$\{count\(near\.lower\.length\)\}あります/);
  assert.doesNotMatch(view, /適正帯の内訳は、/);
  assert.doesNotMatch(view, /まだ触れていない譜面を探すなら、未登録・NO PLAY/);
  assert.match(view, /適正帯の達成状況と登録状況/);
  assert.doesNotMatch(view, /未登録・NO PLAY: \$\{count\(z\.near\.unregistered \+ z\.near\.noPlay\)\}/);
});

test("the EASY challenge versus HARD fill answer explains what its counts mean", () => {
  assert.match(view, /適正帯で対象ランプを未達成の譜面数/);
  assert.match(view, /EASYのほうが未達成譜面は多いです/);
  assert.doesNotMatch(view, /EASY未達成は\$\{count\(easy\.remaining\)\}/);
  assert.doesNotMatch(view, /挑戦回数や失敗回数は表しません/);
  assert.doesNotMatch(view, /各ランプの適正帯で、対象ランプをまだ達成していない譜面数を比べています/);
});

test("rank, feature, and 50-50 results use evidence-based wording", () => {
  assert.match(view, /普段のEASY適正範囲と比べると、段位合格の可能性は十分あります/);
  assert.match(view, /全ての譜面がEASY適正範囲を下回っています/);
  assert.match(view, /普段の練習に、気になる課題曲に似た譜面を取り入れるのがおすすめです/);
  assert.match(view, /登録されたクリア実績では比較的クリアしやすい傾向があります/);
  assert.match(view, /過去のクリアランプ実績から、達成割合が五分五分になる難しさを示しています。次の1回のプレイでクリアする確率ではありません/);
  assert.doesNotMatch(view, /達成割合が五分五分になる難しさの範囲が重なっています。次の1回の成功確率ではありません/);
});

test("feature analysis combines strengths and weaknesses in its headline and uses concise evidence copy", () => {
  assert.match(view, /「\$\{strongest\.name\}」が得意で、\$\{weakLabel\}が苦手な傾向です。/);
  assert.match(view, /登録されたクリア実績から、同じくらいの難しさの譜面の中で、どんな特徴があるとクリアしやすいかを調べました。/);
  assert.doesNotMatch(view, /同じくらいの難しさの譜面で、どんな特徴があるとクリアしやすいかを見ています。/);
});

test("the representative chart result omits obvious lower-lamp caveats", () => {
  assert.doesNotMatch(view, /未達成には下位ランプも含みます。/);
  assert.doesNotMatch(view, /このランプに挑戦して失敗したとは限りません。/);
});

test("simple report links to registration and starts detailed analysis only after reading statuses", () => {
  assert.match(view, /登録状況を読み込んで詳細分析/);
  assert.match(view, /クリアランプを登録すると、登録状況を使った詳しい分析に切り替えられます/);
  assert.match(report, /if \(wasSimple\) simpleEntry = false/);
  assert.match(report, /url\.searchParams\.delete\("mode"\)/);
});

test("report save notices do not mention separate storage for simple and detailed reports", () => {
  assert.doesNotMatch(view, /簡易分析と詳細レポートは別々に保存されます/);
  assert.doesNotMatch(view, /簡易分析は詳細レポートと別に保存されます/);
  assert.match(view, /回答は正式なクリアランプには登録されません。/);
});

test("difficulty distribution headings state only the lamp threshold and chart count", () => {
  assert.match(view, /rr-zone-heading">\$\{lampGoal\(z\.mode\)\}の譜面数/);
  assert.doesNotMatch(view, /難しさ別に見る、\$\{lampGoal\(z\.mode\)\}の譜面数/);
});

test("EASY and HARD update graphs label unmet played lamps accurately", () => {
  const updateGraph = view.match(/function updateGraph\(rows\) \{([\s\S]*?)\n  \}/)?.[1] ?? "";
  assert.match(updateGraph, /r\.mode === "easy" \? "FAILED・ASSIST"/);
  assert.match(updateGraph, /r\.mode === "hard" \? "FAILED～CLEAR"/);
});

test("target-chart explanations appear only when feature adjustment changes the difficulty band", () => {
  const targetShift = view.match(/function targetShift\(z\) \{([\s\S]*?)\n  \}/)?.[1] ?? "";
  const targetAnswer = view.match(/function targetAnswer\(z\) \{([\s\S]*?)\n  \}/)?.[1] ?? "";
  assert.match(targetAnswer, /const reason = targetShift\(z\);/);
  assert.match(targetAnswer, /今の実力の適正範囲を少し上回っています。/);
  assert.doesNotMatch(targetAnswer, /得意・苦手を考慮しても、今の実力に合う範囲/);
  assert.match(targetShift, /得意な譜面傾向があり、クリアの見込みが高めです。/);
  assert.match(targetShift, /やや苦手な譜面傾向ですが、今の実力でも十分に狙えそうです。/);
  assert.match(targetShift, /やや苦手な譜面傾向ですが、それを加味しても適正範囲内です。/);
  assert.match(targetShift, /苦手な譜面傾向を考えると、今の実力より少し上の難しさです。/);
  assert.match(targetShift, /得意な譜面傾向があるため、今の実力より少し上を目指す際にも候補になりそうです。/);
  assert.match(targetShift, /苦手な譜面傾向があり、今の実力では手ごわい譜面になりそうです。/);
  assert.doesNotMatch(view, /背伸び/);
  assert.match(view, /少し上を目指すときは「やや挑戦」が目安です。/);
});

test("wizard progress does not change denominators after the goal determines its route", () => {
  assert.match(report, /question\(1,"現在の目標は？",3,false\)/);
  assert.match(report, /const stepNumber=skipsDetail\(s\.goal\)\?2:3/);
  assert.match(report, /question\(2,"具体的な目標は？",3\)/);
});
