"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { loadRows, normalizeTitle } = require("./generate_chart_pages.js");
const core = require("./difficulty-pages-core.js");

const levels = [8, 9, 10, 11, 12];
const publicBaseUrl = "https://cpi-next.com/";
const siteTitle = "CPI:Next";
const difficultyNames = {
  NORMAL: "NORMAL",
  HYPER: "HYPER",
  ANOTHER: "ANOTHER",
  LEGGENDARIA: "LEGGENDARIA",
};
const difficultyClasses = {
  NORMAL: "difficulty--normal",
  HYPER: "difficulty--hyper",
  ANOTHER: "difficulty--another",
  LEGGENDARIA: "difficulty--leggendaria",
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function safeJson(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, character => ({
    "<": "\\u003c",
    ">": "\\u003e",
    "&": "\\u0026",
    "\u2028": "\\u2028",
    "\u2029": "\\u2029",
  })[character]);
}

function toDifficultyCharts(rows, level = null) {
  return rows.filter(row => levels.includes(Number(row.original_level))
    && (level === null || Number(row.original_level) === level)).map(row => ({
    id: String(row.chart_id),
    title: normalizeTitle(row.title).trim(),
    difficulty: String(row.difficulty).toUpperCase(),
    level: Number(row.original_level),
    platforms: row.platforms,
    features: String(row.features ?? "").trim(),
    pred: {
      easy: toPredNumber(row.easy_pred_skill),
      normal: toPredNumber(row.calibrated_pred_skill),
      hard: toPredNumber(row.hard_pred_skill),
    },
  }));
}

function toPredNumber(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function getDifficultyDataVersion(rows) {
  return crypto.createHash("sha256").update(JSON.stringify(toDifficultyCharts(rows))).digest("hex").slice(0, 12);
}

function renderSongList(charts, id, platform = "ac") {
  const songs = charts.map(chart => {
    const difficulty = String(chart.difficulty).toUpperCase();
    const params = new URLSearchParams();
    if (platform === "inf") params.set("platform", "inf");
    params.set("list", "sp" + chart.level);
    params.set("listPlatform", platform);
    params.set("listLamp", "normal");
    params.set("listSort", "asc");
    const href = `../chart-pages/${encodeURIComponent(chart.id)}.html?${params.toString()}`;
    const strongFeatures = core.getStrongFeatures(chart.features);
    const tooltipText = strongFeatures.join(" | ");
    const warning = tooltipText
      ? `<button type="button" class="difficulty-page__feature-warning" data-feature-warning aria-label="Feature: ${escapeHtml(tooltipText)}" aria-controls="difficultyFeatureTooltip${escapeHtml(chart.id)}" aria-expanded="false">⚠️</button><span id="difficultyFeatureTooltip${escapeHtml(chart.id)}" class="difficulty-page__feature-tooltip" role="tooltip">${escapeHtml(tooltipText)}</span>`
      : "";
    return `
            <li><a class="pred-summary__song chart-link ${difficultyClasses[difficulty] ?? ""}" href="${escapeHtml(href)}" aria-label="${escapeHtml(chart.title)} [${difficultyNames[difficulty] ?? difficulty}]">${escapeHtml(chart.title)}</a>${warning}</li>`;
  }).join("");
  return `<ul class="pred-summary__songs" aria-labelledby="${id}">${songs}
          </ul>`;
}

function renderGroups(groups, selectedLevels, platform = "ac") {
  return groups.map(({ bin, charts }, index) => {
    const headingId = `predSummaryGroup${index}`;
    const heading = bin === null ? "未算出" : (bin / 10).toFixed(1);
    const colorStyle = bin === null ? "" : ` style="--numeric-color:${core.getPredColor(bin / 10)}"`;
    let contents;
    if (selectedLevels.size > 1) {
      const sections = [...selectedLevels].sort((left, right) => left - right).map(level => {
        const levelCharts = charts.filter(chart => chart.level === level);
        if (!levelCharts.length) return "";
        return `
            <section class="pred-summary__level-group" data-level="${level}">
              <h3 class="pred-summary__level-heading">☆${level}</h3>
              ${renderSongList(levelCharts, headingId, platform)}
            </section>`;
      }).join("");
      contents = `<div class="pred-summary__level-groups">${sections}
          </div>`;
    } else {
      contents = renderSongList(charts, headingId, platform);
    }
    return `
        <section class="pred-summary__group" aria-labelledby="${headingId}">
          <div class="pred-summary__bin-label">
            <h2 id="${headingId}" class="pred-summary__heading"${colorStyle}>${heading}</h2>
            <span class="pred-summary__bin-count">${charts.length}譜面</span>
          </div>
          ${contents}
        </section>`;
  }).join("");
}

function buildPage(rows, level, dataVersion = getDifficultyDataVersion(rows)) {
  const charts = toDifficultyCharts(rows, level);
  const groups = core.buildGroups(charts, "ac", "normal");
  const title = `IIDX SP ☆${level} 難易度表 | ${siteTitle}`;
  const description = `beatmania IIDX SP ☆${level}の譜面を、AC・INFINITAS別、イージー・ノマゲ・ハードPred別に一覧します。`;
  const canonicalUrl = `${publicBaseUrl}difficulty/sp${level}.html`;
  const levelChoices = levels.map(item => `
                <label class="pred-summary__choice"><input type="radio" name="difficultyLevel" data-difficulty-level value="${item}"${item === level ? " checked" : ""}>☆${item}</label>`).join("");

  return require("./sync_script_versions").scriptVersions()(`<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${canonicalUrl}">
  <meta name="robots" content="index,follow">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${siteTitle}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:locale" content="ja_JP">
  <meta property="og:image" content="${publicBaseUrl}site-icon.jpg">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${publicBaseUrl}site-icon.jpg">
  <link rel="icon" type="image/jpeg" href="../site-icon.jpg">
  <link rel="apple-touch-icon" href="../site-icon.jpg">
  <script defer src="../analytics.js?v=20261013-1"></script>
  <link rel="stylesheet" href="../styles.css?v=20261214-1">
  <link rel="stylesheet" href="../menu.css?v=20261216-1">
  <link rel="stylesheet" href="../personal-platform.css?v=20261121-4">
  <link rel="stylesheet" href="../pred-tabs.css?v=20261217-4">
  <link rel="stylesheet" href="../difficulty-pages.css?v=20261217-2">
  <script defer src="../menu.js?v=20261215-4"></script>
  <script defer src="../difficulty-pages-core.js?v=20261215-3"></script>
  <script defer src="charts.js?v=${dataVersion}"></script>
  <script defer src="../difficulty-pages.js?v=20261217-2"></script>
</head>
<body data-page="difficulty" data-platform="ac" data-difficulty-level="${level}">
  <main class="app difficulty-page">
    <header class="masthead">
      <div class="masthead__bar">
        <div class="site-menu" id="menuRoot">
          <button id="menuButton" class="menu-button" type="button" aria-label="メニューを開く" aria-controls="siteMenu" aria-expanded="false"><span></span><span></span><span></span></button>
          <div id="siteMenu" class="menu-popover" hidden></div>
        </div>
        <h1 id="difficultyPageHeading">IIDX SP ☆${level} 難易度表 <span class="difficulty-page__brand">| ${siteTitle}</span></h1>
      </div>
    </header>

    <section class="panel difficulty-page__panel">
      <fieldset class="difficulty-page__edition">
        <legend class="difficulty-page__edition-label">対象バージョン</legend>
        <div class="difficulty-page__edition-options" role="group" aria-label="対象バージョン">
          <button type="button" data-difficulty-platform="ac" aria-pressed="true">AC</button>
          <button type="button" data-difficulty-platform="inf" aria-pressed="false">INFINITAS</button>
        </div>
      </fieldset>

      <div class="pred-summary__filters">
        <fieldset class="pred-summary__filter pred-summary__filter--level">
          <legend>Level</legend>
          <div class="pred-summary__choices pred-summary__choices--level">${levelChoices}
          </div>
        </fieldset>
        <div class="pred-summary__filter-stack">
          <fieldset class="pred-summary__filter pred-summary__filter--lamp">
            <legend>クリアランプ <span class="pred-summary__selection-hint">1つ選択</span></legend>
            <div class="pred-summary__choices pred-summary__choices--lamp">
              <label class="pred-summary__choice"><input type="radio" name="predSummaryLamp" data-difficulty-mode="easy" value="easy">イージー</label>
              <label class="pred-summary__choice"><input type="radio" name="predSummaryLamp" data-difficulty-mode="normal" value="normal" checked>ノマゲ</label>
              <label class="pred-summary__choice"><input type="radio" name="predSummaryLamp" data-difficulty-mode="hard" value="hard">ハード</label>
            </div>
          </fieldset>
          <div class="pred-summary__individual-filter">
            <div class="pred-summary__individual-label">
              <span>⚠️個人差譜面</span>
              <details id="difficultyIndividualInfo" class="pred-summary__individual-info">
                <summary aria-label="個人差譜面について">i</summary>
                <span class="pred-summary__individual-message">顕著な譜面傾向を持ち、得意・不得意の影響を受けやすい可能性がある譜面</span>
              </details>
              <span>（β）</span>
            </div>
            <label class="pred-summary__correction pred-summary__individual-toggle">
              <input id="difficultyIncludeIndividualCharts" type="checkbox" role="switch" aria-label="個人差譜面を表示" checked>
              <span class="pred-summary__correction-track" aria-hidden="true"></span>
            </label>
          </div>
        </div>
      </div>

      <nav class="difficulty-page__help-links" aria-label="難易度表の関連情報">
        <a href="../about.html">この表の難易度基準について</a>
        <a href="../record.html" data-difficulty-record-link>クリアランプを登録して個人差傾向を反映させる</a>
      </nav>

      <div class="pred-summary__order">
        <div class="pred-summary__status"><span id="difficultyPageCount" class="pred-summary__count" role="status"></span></div>
        <button id="difficultyPageSort" class="pred-summary__sort" type="button" aria-pressed="false" aria-label="Predの並び順を降順に切り替える">Pred 昇順↑</button>
      </div>
      <p id="difficultyPageEmpty" class="pred-summary__empty" role="status" hidden></p>
      <div id="difficultyPageGroups" class="pred-summary__groups" aria-live="polite">${renderGroups(groups, new Set([level]))}
      </div>
    </section>
  </main>
  <button id="scrollTopButton" class="scroll-top-button" type="button" aria-label="ページ上部へ戻る" hidden>↑</button>
</body>
</html>
`);
}

function generateDifficultyPages(rows, rootDir = __dirname) {
  const outputDir = path.join(rootDir, "difficulty");
  fs.mkdirSync(outputDir, { recursive: true });
  const charts = toDifficultyCharts(rows);
  const dataJson = JSON.stringify(charts);
  const dataVersion = crypto.createHash("sha256").update(dataJson).digest("hex").slice(0, 12);
  fs.writeFileSync(path.join(outputDir, "charts.js"), `window.__DIFFICULTY_CHARTS__=${safeJson(charts)};\n`, "utf8");
  for (const level of levels) {
    fs.writeFileSync(path.join(outputDir, `sp${level}.html`), buildPage(rows, level, dataVersion), "utf8");
  }
  return levels.map(level => `difficulty/sp${level}.html`);
}

function updateSitemap(rootDir = __dirname) {
  const sitemapPath = path.join(rootDir, "sitemap.xml");
  const existing = fs.readFileSync(sitemapPath, "utf8");
  const withoutDifficulty = existing.replace(/^[ \t]*<url><loc>https:\/\/cpi-next\.com\/difficulty\/sp(?:8|9|10|11|12)\.html<\/loc><\/url>\r?\n/gm, "");
  const entries = levels.map(level => `  <url><loc>${publicBaseUrl}difficulty/sp${level}.html</loc></url>`).join("\n");
  fs.writeFileSync(sitemapPath, withoutDifficulty.replace("</urlset>", `${entries}\n</urlset>`), "utf8");
}

module.exports = { buildPage, generateDifficultyPages, toDifficultyCharts, updateSitemap };

if (require.main === module) {
  generateDifficultyPages(loadRows());
  updateSitemap();
  console.log("Generated five level-specific difficulty pages.");
}
