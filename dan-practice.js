"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("danPracticeForm");
  if (!form) return;

  const targetMode = form.elements.namedItem("targetMode");
  const direction = form.elements.namedItem("direction");
  const featureWeight = form.elements.namedItem("featureWeight");
  const submit = form.querySelector('[type="submit"]');
  const status = document.getElementById("danPracticeSearchStatus");
  const memoError = document.getElementById("danPracticeMemoError");
  const stages = [...document.querySelectorAll(".dan-practice-stage")];
  const storagePlatform = document.body.dataset.platform === "inf" ? "inf" : "ac";
  const memoStoreName = "manual-targets";
  const valid = {
    targetMode: ["easy", "normal", "hard"],
    direction: ["easier", "same", "harder"],
    featureWeight: ["low", "normal", "high"],
  };
  const defaults = { targetMode: "easy", direction: "same", featureWeight: "normal" };
  const fields = { targetMode, direction, featureWeight };
  const query = new URLSearchParams(window.location.search);
  let runtimePromise;
  let memoDatabase = null;
  let memoIds = new Set();
  let memoReady = false;
  let memoLoadPromise = null;

  for (const [name, values] of Object.entries(valid)) {
    const value = query.get(name);
    if (values.includes(value)) fields[name].value = value;
  }

  function currentOptions() {
    return Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.value]));
  }

  function updateLinks() {
    const options = currentOptions();
    for (const link of form.querySelectorAll("[data-settings-link]")) {
      const url = new URL(link.href, window.location.href);
      for (const [name, value] of Object.entries(options)) {
        if (value === defaults[name]) url.searchParams.delete(name);
        else url.searchParams.set(name, value);
      }
      link.href = url.href;
    }
  }

  function updateQuery() {
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries(currentOptions())) {
      if (value === defaults[name]) url.searchParams.delete(name);
      else url.searchParams.set(name, value);
    }
    try { window.history.replaceState({}, "", url); } catch { /* Local files may not allow history changes. */ }
    updateLinks();
  }

  for (const field of Object.values(fields)) field.addEventListener("change", updateLinks);
  updateLinks();

  function syncMemoButtons() {
    for (const button of document.querySelectorAll("[data-memo-toggle]")) {
      const chartId = String(button.dataset.chartId ?? "").trim();
      const registered = memoIds.has(chartId);
      button.textContent = registered ? "★" : "☆";
      button.setAttribute("aria-pressed", String(registered));
      button.setAttribute("aria-label", registered ? "手動メモから削除" : "手動メモに登録");
      button.title = registered ? "手動メモから削除" : "手動メモに登録";
      button.disabled = !memoReady || button.dataset.saving === "true";
    }
  }

  function readAllManualMemos(database) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(memoStoreName, "readonly");
      const request = transaction.objectStore(memoStoreName).getAll();
      request.onsuccess = () => resolve(request.result ?? []);
      request.onerror = () => reject(request.error ?? new Error("手動メモを読み込めませんでした。"));
    });
  }

  async function refreshManualMemos() {
    if (memoLoadPromise) return memoLoadPromise;
    memoLoadPromise = (async () => {
      if (!window.cpiStorage) throw new Error("手動メモ保存を初期化できませんでした。再読み込みしてください。");
      memoDatabase = await window.cpiStorage.open(storagePlatform);
      const memos = await readAllManualMemos(memoDatabase);
      memoIds = new Set(memos.map(memo => String(memo?.chartId ?? "").trim()).filter(id => /^\d+$/.test(id)));
      memoReady = true;
      memoError.hidden = true;
      syncMemoButtons();
    })().catch(error => {
      memoReady = false;
      memoError.textContent = error instanceof Error ? error.message : "手動メモを読み込めませんでした。";
      memoError.hidden = false;
      syncMemoButtons();
      throw error;
    }).finally(() => { memoLoadPromise = null; });
    return memoLoadPromise;
  }

  function writeManualMemo(chartId, registered) {
    return new Promise((resolve, reject) => {
      const transaction = memoDatabase.transaction(memoStoreName, "readwrite");
      const store = transaction.objectStore(memoStoreName);
      if (registered) store.put({ chartId, updatedAt: new Date().toISOString() });
      else store.delete(chartId);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error ?? new Error("手動メモを保存できませんでした。"));
      transaction.onabort = () => reject(transaction.error ?? new Error("手動メモを保存できませんでした。"));
    });
  }

  async function toggleManualMemo(button) {
    const chartId = String(button.dataset.chartId ?? "").trim();
    if (!/^\d+$/.test(chartId)) return;
    button.dataset.saving = "true";
    button.disabled = true;
    try {
      if (!memoReady) await refreshManualMemos();
      memoDatabase = await window.cpiStorage.open(storagePlatform);
      const registered = !memoIds.has(chartId);
      await writeManualMemo(chartId, registered);
      if (registered) memoIds.add(chartId);
      else memoIds.delete(chartId);
      memoError.hidden = true;
      window.dispatchEvent(new CustomEvent("cpi:manual-memo-changed", {
        detail: { source: "dan-practice", chartId, registered },
      }));
    } catch (error) {
      memoError.textContent = error instanceof Error ? error.message : "手動メモを保存できませんでした。";
      memoError.hidden = false;
    } finally {
      delete button.dataset.saving;
      syncMemoButtons();
    }
  }

  document.addEventListener("click", event => {
    const detailsButton = event.target.closest?.("[data-practice-details-toggle]");
    if (detailsButton) {
      const section = detailsButton.closest(".dan-practice-stage");
      const detailed = section.classList.toggle("dan-practice-stage--detailed");
      detailsButton.setAttribute("aria-pressed", String(detailed));
      detailsButton.setAttribute("aria-label", `詳細表示 ${detailed ? "ON" : "OFF"}`);
      detailsButton.querySelector("[data-practice-detail-state]").textContent = detailed ? "ON" : "OFF";
      return;
    }

    const moreButton = event.target.closest?.("[data-practice-more-toggle]");
    if (moreButton) {
      const section = moreButton.closest(".dan-practice-stage");
      const moreList = section.querySelector("[data-practice-more-list]");
      const actions = moreButton.closest(".dan-practice-result-actions");
      moreList.hidden = false;
      for (const card of [...moreList.querySelectorAll("[data-practice-more-item][hidden]")].slice(0, 5)) {
        card.hidden = false;
      }
      const hasMore = Boolean(moreList.querySelector("[data-practice-more-item][hidden]"));
      moreButton.hidden = !hasMore;
      if (actions) actions.hidden = !hasMore;
      return;
    }

    const memoButton = event.target.closest?.("[data-memo-toggle]");
    if (memoButton && !memoButton.disabled) void toggleManualMemo(memoButton);
  });
  const storageChangeEvent = storagePlatform === "inf" ? "cpi:storage-changed-inf" : "cpi:storage-changed";
  window.addEventListener("cpi:manual-memo-changed", () => { void refreshManualMemos().catch(() => {}); });
  window.addEventListener(storageChangeEvent, () => { void refreshManualMemos().catch(() => {}); });
  window.addEventListener("pageshow", () => { void refreshManualMemos().catch(() => {}); });
  window.addEventListener("focus", () => { void refreshManualMemos().catch(() => {}); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void refreshManualMemos().catch(() => {});
  });
  void refreshManualMemos().catch(() => {});

  function loadScript(relativePath) {
    const src = new URL(relativePath, window.location.href).href;
    const existing = [...document.scripts].find(script => script.src === src);
    if (existing) {
      if (existing.dataset.loaded === "true") return Promise.resolve();
      return new Promise((resolve, reject) => {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
      });
    }
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => { script.dataset.loaded = "true"; resolve(); };
      script.onerror = () => reject(new Error("譜面データを読み込めませんでした。"));
      document.head.append(script);
    });
  }

  function decodeTitle(value) {
    const decoder = document.createElement("textarea");
    decoder.innerHTML = value;
    const stripped = decoder.value.replace(/<\/?[A-Za-z][^>]*>/g, "");
    decoder.innerHTML = stripped;
    return decoder.value.trim();
  }

  function getRuntime() {
    if (!runtimePromise) {
      const datasetId = encodeURIComponent(document.body.dataset.featureDataId || "20261220-1");
      runtimePromise = Promise.all([
        loadScript("../data.js?v=" + datasetId),
        loadScript("../feature-data.js?v=" + datasetId),
        loadScript("../similar-search-core.js?v=3"),
        loadScript("../difficulty-pages-core.js?v=1"),
      ]).then(() => {
        if (!window.cpiSimilarSearch || typeof window.__CSV_BUNDLE__ !== "string"
          || !window.__FEATURE_DATA__ || !window.CpiDifficultyPagesCore) {
          throw new Error("譜面データを読み込めませんでした。再読み込みしてください。");
        }
        return {
          core: window.cpiSimilarSearch,
          charts: window.cpiSimilarSearch.parseCharts(window.__CSV_BUNDLE__, decodeTitle),
          features: window.__FEATURE_DATA__,
          difficultyCore: window.CpiDifficultyPagesCore,
        };
      }).catch(error => {
        runtimePromise = null;
        throw error;
      });
    }
    return runtimePromise;
  }

  function selectPicks(runtime, options) {
    const platform = document.body.dataset.platform === "inf" ? "inf" : "ac";
    const excluded = new Set(stages.map(stage => stage.dataset.stageChartId));
    const results = stages.map(section => {
      const base = runtime.charts.find(chart => chart.id === section.dataset.stageChartId);
      const referencePred = Number(section.dataset.stagePred);
      const pool = base && Number.isFinite(referencePred) ? runtime.core.search(runtime.charts, runtime.features, base, {
        platform,
        referencePred,
        baseMode: options.targetMode,
        targetMode: options.targetMode,
        levels: [8, 9, 10, 11, 12],
        direction: options.direction,
        featureWeight: options.featureWeight,
      }).filter(hit => !excluded.has(hit.chart.id)) : [];
      return { section, pool, picks: [] };
    });

    const used = new Set();
    const order = [...results].sort((a, b) => a.pool.length - b.pool.length);
    for (const limit of [5, 20]) {
      for (const stage of order) {
        for (const hit of stage.pool) {
          if (stage.picks.length >= limit) break;
          if (used.has(hit.chart.id)) continue;
          used.add(hit.chart.id);
          stage.picks.push(hit);
        }
      }
    }
    for (const stage of results) {
      for (const hit of stage.pool) {
        if (stage.picks.length >= 5) break;
        if (!stage.picks.includes(hit)) stage.picks.push(hit);
      }
    }
    return results;
  }

  const escapeHtml = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const difficultyClasses = { NORMAL: "difficulty--normal", HYPER: "difficulty--hyper", ANOTHER: "difficulty--another", LEGGENDARIA: "difficulty--leggendaria" };
  const modeLabels = { easy: "イージー", normal: "ノマゲ", hard: "ハード" };
  const featureDescriptions = {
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

  function makeCard(runtime, hit, mode, isMore = false) {
    const chart = hit.chart;
    const delta = Math.round(hit.delta * 100) / 100;
    const deltaText = (delta > 0 ? "+" : "") + delta.toFixed(2);
    const deltaClass = delta > 0 ? " similar-delta--higher" : delta < 0 ? " similar-delta--lower" : "";
    const chartHref = "../chart-pages/" + encodeURIComponent(chart.id) + ".html" + (document.body.dataset.platform === "inf" ? "?platform=inf" : "");
    const bpmValues = [...new Set([chart.bpmMin, chart.bpmMax].filter(Number.isFinite))];
    const bpm = bpmValues.length > 1
      ? `${escapeHtml(bpmValues[0])}–<wbr>${escapeHtml(bpmValues[1])}`
      : escapeHtml(bpmValues[0] ?? "");
    const featureList = String(chart.features ?? "").split("、").filter(feature => feature && feature !== "特徴なし");
    const featureMarkup = featureList.map(feature => {
      const plus = feature.match(/\+{1,2}$/)?.[0].length ?? 0;
      const name = feature.replace(/\++$/, "");
      const description = featureDescriptions[name];
      const tooltip = description ? ` data-tooltip="${escapeHtml(description)}" tabindex="0" role="button" aria-label="特徴の説明"` : "";
      return `<span class="feature-chip feature-chip--plus-${plus}"${tooltip}>${escapeHtml(feature)}</span>`;
    }).join("") || "特徴なし";
    const predColor = runtime.difficultyCore.getPredColor(hit.pred);
    return `<article class="similar-result-card dan-practice-candidate${isMore ? " dan-practice-more-item" : ""}"${isMore ? " data-practice-more-item hidden" : ""}><div class="similar-result-card__header"><span class="similar-suggestion-level">☆${chart.level}</span><a class="similar-result-card__link" href="${chartHref}"><span class="chart-link ${difficultyClasses[chart.difficulty] ?? ""}"><span class="chart-title-cell__name">${escapeHtml(chart.title)}</span> <span class="chart-title-cell__difficulty">[${runtime.core.labels[chart.difficulty]}]</span></span></a><span class="dan-practice-card-meta"><button class="dan-practice-memo-toggle" type="button" data-memo-toggle data-chart-id="${escapeHtml(chart.id)}" aria-pressed="false" aria-label="手動メモに登録" title="手動メモに登録" disabled>☆</button></span></div><div class="similar-result-card__metrics"><span class="similar-result-card__pred">${modeLabels[mode]}Pred <strong class="numeric-value numeric-value--pred" style="--numeric-color:${predColor}">${hit.pred.toFixed(2)}</strong></span><span class="similar-result-card__delta${deltaClass}">Pred差 ${deltaText}</span>${bpm ? `<span class="similar-result-card__bpm">BPM ${bpm}</span>` : ""}</div><div class="similar-result-card__footer"><div class="feature-chips similar-result-card__features">${featureMarkup}</div></div></article>`;
  }

  function renderResults(results, runtime, options) {
    for (const { section, picks } of results) {
      const list = section.querySelector("[data-practice-list]");
      const actions = section.querySelector(".dan-practice-result-actions");
      const detailsToggle = section.querySelector("[data-practice-details-toggle]");
      const moreToggle = section.querySelector("[data-practice-more-toggle]");
      const moreList = section.querySelector("[data-practice-more-list]");
      list.innerHTML = picks.slice(0, 5).map(hit => makeCard(runtime, hit, options.targetMode)).join("")
        || '<p class="danilabo-coming-soon">条件に合う譜面がありません。</p>';
      actions.hidden = picks.length <= 5;
      section.classList.remove("dan-practice-stage--detailed");
      detailsToggle.disabled = picks.length === 0;
      detailsToggle.setAttribute("aria-pressed", "false");
      detailsToggle.setAttribute("aria-label", "詳細表示 OFF");
      detailsToggle.querySelector("[data-practice-detail-state]").textContent = "OFF";
      moreList.innerHTML = picks.slice(5).map(hit => makeCard(runtime, hit, options.targetMode, true)).join("");
      moreList.hidden = true;
      moreToggle.hidden = picks.length <= 5;
      moreToggle.textContent = "さらに表示";
    }
    syncMemoButtons();
  }

  async function search() {
    submit.disabled = true;
    status.hidden = false;
    status.textContent = "譜面データを読み込んでいます…";
    try {
      const runtime = await getRuntime();
      const options = currentOptions();
      renderResults(selectPicks(runtime, options), runtime, options);
      updateQuery();
      status.textContent = "練習譜面を更新しました。";
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "譜面データを読み込めませんでした。";
    } finally {
      submit.disabled = false;
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    search();
  });

  if (Object.keys(valid).some(name => query.has(name))) search();
});
