"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { loadRows, readChartPlatforms } = require("../generate_chart_pages.js");
const root = path.resolve(__dirname, "..");
const chartScript = fs.readFileSync(path.join(root, "chart.js"), "utf8");
const chartTemplate = fs.readFileSync(path.join(root, "chart.html"), "utf8");
const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");

test("chart detail shows the official release version above the Pred histogram", () => {
  assert.match(chartScript, /function chartUpdateOfficialVersion\(row\)/);
  assert.match(chartScript, /label\.textContent = officialVersion;/);
  assert.match(chartTemplate, /chart\.js\?v=[a-f0-9]{12}/);
  assert.match(chartTemplate, /styles\.css\?v=20261231-1/);
  assert.match(styles, /\.chart-detail__official-version\{?\s*|\.chart-detail__official-version\s*\{/);
  assert.match(styles, /\.chart-detail__official-version\s*\{[^}]*width: min\(100%, 560px\)/);
});

test("generated chart pages contain complete cards without running JavaScript", () => {
  const rows = new Map(loadRows().map(row => [row.chart_id, row]));
  for (const id of ["1", "3155", "6144", "6230"]) {
    const source = fs.readFileSync(path.join(root, "chart-pages", id + ".html"), "utf8");
    const row = rows.get(id);
    const platform = readChartPlatforms(row.platforms, id).includes("ac") ? "ac" : "inf";
    const levelPlatformQuery = platform === "inf" ? "?platform=inf" : "";
    assert(source.includes('<a id="chartLevel" class="chart-page-heading__level chart-page-heading__level-link chart-link numeric-value numeric-value--level" href="../difficulty/sp' + row.original_level + '.html' + levelPlatformQuery + '">☆' + row.original_level + "</a>"));
    assert(source.includes('href="../similar.html?chart=' + id + '&amp;platform=' + platform + '"'));
    assert(source.includes("../" + chartTemplate.match(/chart\.js\?v=[a-f0-9]{12}/)[0]));
    assert(source.includes('../styles.css?v=20261231-1'));
    const head = source.slice(0, source.indexOf("</head>"));
    const metas = new Map();
    for (const [, key, content] of head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)">/g)) {
      assert(!metas.has(key), id + ": duplicate " + key);
      metas.set(key, content);
    }
    const url = "https://cpi-next.com/chart-pages/" + id + ".html";
    assert(head.includes('<link rel="canonical" href="' + url + '">'));
    assert.equal(metas.get("og:url"), url);
    assert.equal(metas.get("twitter:card"), "summary");
    assert(metas.get("twitter:title").includes(rows.get(id).title));
    assert.equal(metas.get("og:title"), metas.get("twitter:title"));
    assert.equal(metas.get("og:description"), metas.get("twitter:description"));
    for (const label of ["イージーPred", "ノマゲPred", "ハードPred"]) {
      assert(metas.get("twitter:description").includes(label));
      if (id === "6144") assert(metas.get("twitter:description").includes(label + " —"));
    }
    for (const key of ["og:image", "og:image:secure_url", "twitter:image"]) {
      assert.equal(metas.get(key), "https://cpi-next.com/site-icon.jpg");
    }
    assert.equal(metas.get("og:image:type"), "image/jpeg");
    assert(!/noindex|nofollow/.test(metas.get("robots")));
    assert(!head.includes("utm_"));
  }
});

test("similar search has a canonical sitemap entry", () => {
  const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
  assert.equal(sitemap.split("<loc>https://cpi-next.com/similar.html</loc>").length - 1, 1);
});
