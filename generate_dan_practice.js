"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { normalizeTitle } = require("./generate_chart_pages");
const core = require("./similar-search-core");
const difficultyPagesCore = require("./difficulty-pages-core");
const ranks = ["四段","五段","六段","七段","八段","九段","十段","中伝","皆伝"];
const slug = i => [4,5,6,7,8,9,10,"chuden","kaiden"][i];
const read = file => fs.readFileSync(path.join(__dirname,file),"utf8");
function bundle(file) {
  const lines = read(file + ".js").trim().split(/\r?\n/);
  const src = file === "feature-data" ? lines.at(-1) : lines[0];
  return JSON.parse(src.slice(src.indexOf("=")+1).trim().replace(/;$/, ""));
}
const esc = text => String(text).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

function selectPractice(rows, platform, charts, features, options = {}) {
  const targetMode = ["easy", "normal", "hard"].includes(options.targetMode) ? options.targetMode : "easy";
  const direction = ["easier", "same", "harder"].includes(options.direction) ? options.direction : "same";
  const featureWeight = ["low", "normal", "high"].includes(options.featureWeight) ? options.featureWeight : "normal";
  const excluded = new Set(rows.map(r => String(r.chart_id)));
  const stages = rows.map(r => {
    const base = charts.find(c => c.id === String(r.chart_id));
    const pred = String(r.pred ?? "").trim() ? Number(r.pred) : NaN;
    const pool = base && Number.isFinite(pred) ? core.search(charts, features, base, {
      platform, referencePred: pred, baseMode:targetMode, targetMode,
      levels:[8,9,10,11,12], direction, featureWeight
    }).filter(x => !excluded.has(x.chart.id)) : [];
    return {r, base, pred, pool, picks:[]};
  });
  const used = new Set();
  const order = [...stages].sort((a,b) => a.pool.length-b.pool.length);
  for (const limit of [5,20]) {
    for (const stage of order) {
      for (const hit of stage.pool) {
        if (stage.picks.length >= limit) break;
        if (used.has(hit.chart.id)) continue;
        used.add(hit.chart.id);
        stage.picks.push(hit);
      }
    }
  }
  for (const stage of stages) {
    for (const hit of stage.pool) {
      if (stage.picks.length >= 5) break;
      if (!stage.picks.includes(hit)) stage.picks.push(hit);
    }
  }
  return stages;
}

function page(platform, index, stages, datasetId) {
  const rank = ranks[index];
  const version = platform === "ac" ? "ZINRAI" : "INFINITAS";
  const versionLabel = platform === "ac" ? "AC ZINRAI" : "INFINITAS";
  const title = `IIDX SP ${rank}の段位対策・練習曲｜${versionLabel}`;
  const description = `beatmania IIDX SP ${rank}の段位対策譜面一覧。${version}の各Stage課題曲に対し、Stage適正Pred付近で譜面傾向が似た練習曲を掲載しています。`;
  const url = `https://cpi-next.com/dan-practice/${platform}-${slug(index)}.html`;
  const difficultyClass = c => ({ NORMAL: "difficulty--normal", HYPER: "difficulty--hyper", ANOTHER: "difficulty--another", LEGGENDARIA: "difficulty--leggendaria" })[c.difficulty] ?? "";
  const chartHref = c => `../chart-pages/${c.id}.html${platform === "inf" ? "?platform=inf" : ""}`;
  const link = c => `<a class="chart-link ${difficultyClass(c)}" href="${chartHref(c)}"><span class="chart-title-cell__name">${esc(c.title)}</span> <span class="chart-title-cell__difficulty">[${core.labels[c.difficulty]}]</span></a>`;
  const modeLabels = { easy: "イージー", normal: "ノマゲ", hard: "ハード" };
  const chips = c => {
    const descriptions = {
      "BPM変化": "激しいBPM変化と、変化周辺の難しい配置が特徴です。",
      "チャージノート": "CN/HCN/BSS/HBSS/MSSと、同時に来る難しい配置が特徴です。",
      "ラスト難": "ラスト数十秒の難易度がそれ以前の平均と比べて高いことが特徴です。",
      "皿複合": "スクラッチと同時に来る鍵盤の難しい配置が特徴です。",
      "単鍵ラッシュ": "1個～2個押し主体の細かい配置が特徴です。",
      "同時押し": "3個以上の横に広い同時押し主体の配置が特徴です。",
      "物量": "曲全体を平均した1秒あたりのノーツ数の多さが特徴です。",
      "連皿": "短い時間に連続するスクラッチの難しさが特徴です。",
      "連打": "同じ鍵盤に連続して降ってくるノーツの難しさが特徴です。",
    };
    return c.features.split("、").filter(x => x && x !== "特徴なし").map(feature => {
      const plusCount = Math.min(3, (feature.match(/\+/g) ?? []).length);
      const name = feature.replace(/\++$/, "");
      const tooltip = descriptions[name];
      return `<span class="feature-chip feature-chip--plus-${plusCount}"${tooltip ? ` data-tooltip="${esc(tooltip)}" tabindex="0" role="button" aria-label="特徴の説明"` : ""}>${esc(feature)}</span>`;
    }).join("");
  };
  const card = ({chart:c,pred,delta}, targetMode = "easy", isMore = false) => {
    const bpmValues = [...new Set([c.bpmMin,c.bpmMax].filter(Number.isFinite))];
    const bpm = bpmValues.length > 1
      ? `${esc(bpmValues[0])}–<wbr>${esc(bpmValues[1])}`
      : esc(bpmValues[0] ?? "");
    const roundedDelta = Math.round(delta * 100) / 100;
    const deltaText = (roundedDelta > 0 ? "+" : "") + roundedDelta.toFixed(2);
    const deltaClass = roundedDelta > 0 ? " similar-delta--higher" : roundedDelta < 0 ? " similar-delta--lower" : "";
    const featureMarkup = chips(c) || "特徴なし";
    return `<article class="similar-result-card dan-practice-candidate${isMore ? " dan-practice-more-item" : ""}"${isMore ? " data-practice-more-item hidden" : ""}><div class="similar-result-card__header"><span class="similar-suggestion-level">☆${c.level}</span><a class="similar-result-card__link" href="${chartHref(c)}"><span class="chart-link ${difficultyClass(c)}"><span class="chart-title-cell__name">${esc(c.title)}</span> <span class="chart-title-cell__difficulty">[${core.labels[c.difficulty]}]</span></span></a><span class="dan-practice-card-meta"><button class="dan-practice-memo-toggle" type="button" data-memo-toggle data-chart-id="${esc(c.id)}" aria-pressed="false" aria-label="手動メモに登録" title="手動メモに登録" disabled>☆</button></span></div><div class="similar-result-card__metrics"><span class="similar-result-card__pred">${modeLabels[targetMode]}Pred <strong class="numeric-value numeric-value--pred" style="--numeric-color:${difficultyPagesCore.getPredColor(pred)}">${pred.toFixed(2)}</strong></span><span class="similar-result-card__delta${deltaClass}">Pred差 ${deltaText}</span>${bpm ? `<span class="similar-result-card__bpm">BPM ${bpm}</span>` : ""}</div><div class="similar-result-card__footer"><div class="feature-chips similar-result-card__features">${featureMarkup}</div></div></article>`;
  };
  const fmt = n => Number.isFinite(n) ? n.toFixed(2) : "未算出";
  const predStyle = n => Number.isFinite(n) ? ` style="--numeric-color:${difficultyPagesCore.getPredColor(n)}"` : "";
  const sections = stages.map(({r,base,pred,picks},i)=>`<section class="danilabo-rank dan-practice-stage" id="s${i}" data-stage-chart-id="${esc(r.chart_id)}" data-stage-pred="${fmt(pred)}">
<article class="danilabo-stage-card"><div class="danilabo-stage-card__stage">${esc(r.stage)} Stage</div><div class="danilabo-stage-card__content"><div class="chart-title-cell danilabo-stage-card__title">${base ? link(base) : esc(r.title)}</div><div class="danilabo-stage-card__metrics"><span class="mono numeric-value numeric-value--level">☆${esc(r.level)}</span><span class="danilabo-stage-card__pred">Stage適正Pred <span class="mono numeric-value numeric-value--pred"${predStyle(pred)}>${fmt(pred)}</span></span></div>${base && chips(base) ? `<div class="danilabo-stage-card__feature"><div class="feature-chips">${chips(base)}</div></div>` : ""}</div></article>
<div class="dan-practice-results"><div class="dan-practice-results-heading"><span>類似練習譜面</span><span class="dan-practice-detail-control"><span>詳細</span><button class="dan-practice-detail-toggle" type="button" data-practice-details-toggle aria-pressed="false" aria-label="詳細表示 OFF"${picks.length ? "" : " disabled"}><span data-practice-detail-state>OFF</span></button></span></div>
<div class="similar-result-cards dan-practice-candidates" data-practice-list>${picks.slice(0,5).map(hit => card(hit,"easy")).join("\n") || '<p class="danilabo-coming-soon">条件に合う譜面がありません。</p>'}</div>
<div class="similar-result-cards dan-practice-more__items" id="practiceMore${i}" data-practice-more-list hidden>${picks.slice(5).map(hit => card(hit,"easy",true)).join("\n")}</div>
<div class="dan-practice-result-actions"${picks.length > 5 ? "" : " hidden"}><button class="dan-practice-action-button" type="button" data-practice-more-toggle aria-controls="practiceMore${i}">さらに表示</button></div>
</div>
</section>`).reverse().join("\n");
  const rankLinks = ranks.map((name,i) => `<a class="dan-practice-rank-option" href="${platform}-${slug(i)}.html" data-settings-link${i===index?' aria-current="page"':''}>${esc(name)}</a>`).join("");
  const platformLinks = `<a class="dan-practice-platform-option" href="ac-${slug(index)}.html" data-settings-link${platform === "ac" ? ' aria-current="page"' : ""}>AC</a><a class="dan-practice-platform-option" href="inf-${slug(index)}.html" data-settings-link${platform === "inf" ? ' aria-current="page"' : ""}>INFINITAS</a>`;
  return require("./sync_script_versions").scriptVersions()(`<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}｜CPI:Next</title><meta name="description" content="${description}"><link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:site_name" content="CPI:Next"><meta property="og:title" content="${title}｜CPI:Next"><meta property="og:description" content="${description}"><meta property="og:locale" content="ja_JP"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${title}｜CPI:Next"><meta name="twitter:description" content="${description}">
<link rel="icon" type="image/jpeg" href="../site-icon.jpg"><script defer src="../analytics.js?v=20261013-1"></script>
<link rel="stylesheet" href="../styles.css?v=20261214-1"><link rel="stylesheet" href="../menu.css?v=20261216-1"><link rel="stylesheet" href="../danilabo-table.css?v=20261220-11"><link rel="stylesheet" href="../record.css?v=20260904-1"><link rel="stylesheet" href="../personal-platform.css?v=20261220-1"><link rel="stylesheet" href="../similar-search.css?v=29"><link rel="stylesheet" href="../dan-practice.css?v=20261220-27">
<script defer src="../storage.js?v=20261121-1"></script><script defer src="../dan-practice.js?v=20261220-6"></script><script defer src="../menu.js?v=20261215-4"></script></head>
<body data-page="danilabo" data-static-chart-page="true" data-platform="${platform}" data-feature-data-id="${esc(datasetId)}"><main class="app">
<header class="masthead"><div class="masthead__bar"><div class="site-menu" id="menuRoot"><button id="menuButton" class="menu-button" type="button" aria-label="メニューを開く" aria-controls="siteMenu" aria-expanded="false"><span></span><span></span><span></span></button><div id="siteMenu" class="menu-popover" hidden></div></div><h1>段位認定ラボ</h1></div></header>
<section class="view view--danilabo"><div class="panel danilabo-panel dan-practice-panel">
<h2 class="danilabo-rank__title" data-rank="${esc(rank)}"><span class="danilabo-rank__name">${esc(rank)}</span> 練習曲・段位対策譜面</h2>
<div class="similar-intro dan-practice-intro"><span class="similar-intro__icon" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m12.5 12.5 4 4"/></svg></span><p>各Stageの課題曲と適正Predを基準に、近い難易度・譜面傾向の練習譜面を表示します。</p></div>
<form id="danPracticeForm" class="similar-condition-grid dan-practice-condition-grid" aria-labelledby="danPracticeConditionsTitle">
<details class="dan-practice-condition-disclosure" id="danPracticeConditions">
<summary id="danPracticeConditionsTitle">検索条件</summary>
<div class="dan-practice-condition-fields">
<fieldset class="similar-field similar-field--platform"><legend>対象バージョン</legend><nav class="similar-segment dan-practice-platform-options" aria-label="対象バージョン">${platformLinks}</nav></fieldset>
<fieldset class="similar-field similar-field--levels"><legend>対象段位 <small>1つ選択</small></legend><nav class="similar-levels dan-practice-rank-options" aria-label="対象段位">${rankLinks}</nav></fieldset>
<div class="similar-condition-subheading">比較条件</div>
<div class="similar-field"><div class="similar-field__heading">基準Pred</div><div class="dan-practice-fixed-value">段位</div></div>
<label class="similar-field" for="danPracticeTargetMode">対象ランプ<select id="danPracticeTargetMode" name="targetMode"><option value="easy" selected>イージー</option><option value="normal">ノマゲ</option><option value="hard">ハード</option></select></label>
<div class="similar-field"><div class="similar-field__heading"><label for="danPracticeDirection">難易度</label></div><select id="danPracticeDirection" name="direction"><option value="easier">易しめ</option><option value="same" selected>同程度</option><option value="harder">難しめ</option></select></div>
<label class="similar-field" for="danPracticeFeatureWeight">譜面傾向の重視度<select id="danPracticeFeatureWeight" name="featureWeight"><option value="low">低め</option><option value="normal" selected>標準</option><option value="high">高め</option></select></label>
<div class="similar-submit dan-practice-submit"><button class="similar-primary" type="submit">類似練習譜面を更新</button><p id="danPracticeSearchStatus" class="dan-practice-search-status" role="status" aria-live="polite" hidden></p></div>
</div>
</details>
</form>
<p id="danPracticeMemoError" class="dan-practice-memo-error" role="status" aria-live="polite" hidden></p>
<div class="danilabo-tables dan-practice-stages">${sections}</div>
<a class="dan-practice-back" href="../danilabo.html">段位認定ラボへ戻る</a>
</div></section></main></body></html>\n`);
}

function generate() {
  const charts = core.parseCharts(bundle("data"),normalizeTitle);
  const features = bundle("feature-data");
  const rows = bundle("danilabo-data");
  const dir = path.join(__dirname,"dan-practice");
  fs.mkdirSync(dir,{recursive:true});
  const entries = [];
  for (const platform of ["ac","inf"]) {
    ranks.forEach((rank,i)=>{
      const course = rows.filter(r=>r.version===(platform==="ac"?"ZINRAI":"INFINITAS") && r.class===rank);
      if (course.length!==4 || course[3].stage!=="FINAL") throw Error("Invalid course: "+platform+rank);
      const file = platform+"-"+slug(i)+".html";
      fs.writeFileSync(path.join(dir,file),page(platform,i,selectPractice(course,platform,charts,features),features.id));
      entries.push("  <url><loc>https://cpi-next.com/dan-practice/"+file+"</loc></url>");
    });
  }
  const xml = read("sitemap.xml").replace(/^ *<url><loc>https:\/\/cpi-next\.com\/dan-practice\/[^\n]+\n/gm,"");
  fs.writeFileSync(path.join(__dirname,"sitemap.xml"),xml.replace("</urlset>",entries.join("\n")+"\n</urlset>"));
}
module.exports = {generate,selectPractice};
if (require.main === module) generate();
