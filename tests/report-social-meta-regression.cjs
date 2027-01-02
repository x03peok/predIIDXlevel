"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const html = fs.readFileSync(path.join(__dirname, "..", "report.html"), "utf8");

test("report page exposes a complete X social card", () => {
  assert.match(html, /<meta property="og:type" content="website">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/cpi-next\.com\/report\.html">/);
  assert.match(html, /<meta property="og:title" content="マイ分析レポート \| CPI:Next">/);
  assert.match(html, /<meta property="og:description" content="今の実力や得意・苦手を分析し、目標に合った練習方針とおすすめの譜面を提案します。クリアランプ未登録でも分析できます。">/);
  assert.match(html, /<meta name="twitter:card" content="summary">/);
  assert.match(html, /<meta name="twitter:title" content="マイ分析レポート \| CPI:Next">/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/cpi-next\.com\/site-icon\.jpg\?v=20260904-2">/);
});
