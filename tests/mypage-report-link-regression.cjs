"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

test("My Page links to the analysis report between level status and high-rated lamps", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "mypage.html"), "utf8");
  assert.match(html,
    /レベル別クリア状況[\s\S]*?<\/dialog>\s*<div class="mypage-analysis-report-link-wrap">\s*<a class="mypage-recommendation-more mypage-analysis-report-link" href="report\.html">[\s\S]*?<svg class="mypage-analysis-report-link__icon"[\s\S]*?<span>マイ分析レポートへ<\/span>[\s\S]*?<\/a>\s*<\/div>\s*<section[^>]*aria-labelledby="mypageHighPredTitle"/);
  const styles = fs.readFileSync(path.join(__dirname, "..", "mypage.css"), "utf8");
  assert.match(styles, /\.mypage-analysis-report-link-wrap \{[\s\S]*?padding-top: 20px;[\s\S]*?border-top: 1px solid var\(--line\)/);
  assert.match(styles, /\.mypage-recommendation-block--start \{[\s\S]*?margin-top: 20px;/);
  assert.match(styles, /\.mypage-analysis-report-link,[\s\S]*?box-shadow: none;[\s\S]*?text-decoration: none;/);
});
