"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { loadRows } = require("../generate_chart_pages.js");
const root = path.resolve(__dirname, "..");
// Intercept every request locally, including the production-only analytics queue.
const origin = "https://cpi-next.com";
const date = "2026-10-01T00:00:00.000Z";

(async () => {
  const browser = await chromium.launch({ channel: process.env.TEST_BROWSER || "msedge", headless: true });
  try {
    const context = await browser.newContext();
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      const file = path.resolve(root, "." + url.pathname);
      if (url.origin !== origin || !file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
      const mime = { ".html": "text/html", ".css": "text/css", ".js": "application/javascript" };
      return route.fulfill({ body: fs.readFileSync(file), contentType: (mime[path.extname(file)] ?? "application/octet-stream") + "; charset=utf-8" });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", dialog => dialog.accept());
    const ready = () => page.waitForFunction(() => settingsDatabase && !settingsBusy);
    await page.goto(origin + "/settings.html?platform=ac");
    await ready();
    await page.evaluate(() => localStorage.setItem("cpi-next-platform-migration-v1", "ac"));
    const sharedId = loadRows().find(row => row.platforms.length === 2)?.chart_id;
    assert.ok(sharedId, "fixture must use a shared chart");
    const seed = async (platform, status) => page.evaluate(async ({ platform, status, chartId, updatedAt }) => {
      const db = await cpiStorage.open(platform);
      const tx = db.transaction(["chart-statuses", "manual-targets"], "readwrite");
      tx.objectStore("chart-statuses").put({ chartId, status, updatedAt });
      tx.objectStore("manual-targets").put({ chartId, updatedAt });
      await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    }, { platform, status, chartId: sharedId, updatedAt: date });
    await seed("ac", "easy");
    await seed("inf", "hard");
    const packKey = "cpi-next-inf-pack:inf-standard-01";
    await page.evaluate(key => localStorage.setItem(key, "owned"), packKey);
    const read = (platform, includeOptions = false) => page.evaluate(async ([platform, includeOptions]) =>
      cpiBackupData.readSnapshot(await cpiStorage.open(platform), includeOptions), [platform, includeOptions]);
    const initialInf = await read("inf");
    await page.goto(origin + "/chart-pages/" + sharedId + ".html?platform=ac");
    await page.waitForFunction(() => chartState.statusReady);
    await page.locator("#chartCurrentStatus").selectOption("failed");
    await page.waitForFunction(() => !chartState.statusBusy && chartState.currentStatus === "failed");

    await page.goto(origin + "/settings.html?platform=ac");
    await ready();
    assert.deepEqual(await read("inf"), initialInf);
    assert.equal((await read("ac")).records[0].status, "failed");
    const restore = async (payload, message) => {
      await page.locator("#settingsImportInput").setInputFiles({
        name: "legacy.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(payload)),
      });
      await page.waitForFunction(message => !settingsBusy && document.getElementById("settingsMessage").textContent.includes(message), message);
    };
    for (const version of [1, 2, 3, 4]) {
      const status = version % 2 ? "clear" : "easy";
      const payload = {
        format: "cpi-next-clear-status-backup", version,
        records: [{ chartId: sharedId, status, updatedAt: date }],
        ...(version >= 2 ? { manualMemos: [] } : {}),
        ...(version >= 3 ? { dailyTargets: [], updateHistory: [] } : {}),
        ...(version >= 4 ? { optionMemos: [{ chartId: sharedId, options: ["mirror"], updatedAt: date }] } : {}),
      };
      await restore(payload, "データをインポートしました。");
      const ac = await read("ac", true);
      assert.deepEqual(ac.records, payload.records, "restore v" + version);
      assert.equal(ac.manualMemos.length, version === 1 ? 1 : 0);
      assert.deepEqual(await read("inf"), initialInf, "legacy restore is AC-only");
      if (version === 4) assert.deepEqual(ac.optionMemos, payload.optionMemos);
    }
    await page.goto(origin + "/settings.html?platform=inf");
    await ready();
    await restore({ format: "cpi-next-clear-status-backup", version: 1, records: [] }, "このバックアップはAC版です");
    assert.deepEqual(await read("inf"), initialInf);
    const packState = () => page.evaluate(key => localStorage.getItem(key), packKey);
    assert.equal(await packState(), "owned");
    const download = page.waitForEvent("download");
    await page.evaluate(() => settingsHandleExport());
    const payload = JSON.parse(fs.readFileSync(await (await download).path(), "utf8"));
    assert.deepEqual(payload.packOwnership, { "inf-standard-01": "owned" });
    const incomplete = { ...payload };
    delete incomplete.manualMemos;
    await restore(incomplete, "手動メモが欠落");
    assert.deepEqual(await read("inf"), initialInf);
    await page.evaluate(key => localStorage.setItem(key, "unowned"), packKey);
    const legacy = { ...payload };
    delete legacy.packOwnership;
    await restore(legacy, "インポートしました");
    assert.equal(await packState(), "unowned");
    await restore(payload, "インポートしました");
    assert.equal(await packState(), "owned");
    await restore({ ...payload, packOwnership: {} }, "インポートしました");
    assert.equal(await packState(), null);

    const openRecord = async (tab, platform) => {
      await tab.goto(origin + "/record.html?platform=" + platform);
      await tab.waitForFunction(platform => recordState.db && !recordState.busy && recordState.platform === platform, platform);
    };
    await openRecord(page, "ac");
    const other = await context.newPage();
    await openRecord(other, "ac");
    const id = await page.locator('.record-status-select[data-status="unregistered"]').first().getAttribute("data-chart-id");
    const change = async (tab, status) => {
      await tab.locator('.record-status-select[data-chart-id="' + id + '"]').selectOption(status);
      await tab.waitForFunction(() => !recordState.busy);
    };
    const savedLamp = async () => page.evaluate(async id => (await recordReadAll()).find(r => r.chartId === id)?.status, id);
    await change(other, "hard");
    await change(page, "easy");
    assert.equal(await savedLamp(), "hard", "stale editor cannot replace a newer lamp");
    await change(page, "easy");
    assert.equal(await savedLamp(), "easy");
    const events = await page.evaluate(() => window.dataLayer.map(x => Array.from(x)).filter(x => x[1] === "status_change"));
    assert.equal(events.length, 1);
    assert.ok(!("status" in events[0][2]) && !("chart_id" in events[0][2]));
    await openRecord(other, "ac");
    await change(other, "clear");
    await page.locator(".status-toast__undo").click();
    await page.waitForFunction(() => !recordState.busy);
    assert.equal(await savedLamp(), "clear", "undo cannot replace a later edit");
    await other.close();
    const csv = await page.evaluate(id => {
      const row = recordState.rowsByChartId.get(id);
      const quote = value => '"' + value.replaceAll('"', '""') + '"';
      const line = [quote(row.officialVersion), quote(row.officialTitleAc || row.officialTitle || row.title), row.level].join(",");
      const heading = "バージョン,タイトル," + row.difficulty + " 難易度," + row.difficulty + " クリアタイプ";
      return { heading, line };
    }, id);
    await page.click("#recordCsvTab");
    const paste = async lines => {
      await page.fill("#recordCsvText", [csv.heading, ...lines.map(status => csv.line + "," + status)].join("\n"));
      await page.click("#recordCsvImportButton");
      await page.waitForFunction(() => !recordState.busy);
    };
    await paste(["HARD CLEAR", "NO PLAY"]);
    assert.match(await page.innerText("#recordCsvImportMessage"), /異なるランプ/);
    assert.equal(await savedLamp(), "clear");
    await paste(["NO PLAY"]);
    assert.equal(await savedLamp(), "no-play");
    await page.locator(".status-toast__undo").click();
    await page.waitForFunction(() => !recordState.busy);
    assert.equal(await savedLamp(), "clear");

    await openRecord(page, "inf");
    await page.evaluate(async () => {
      await recordWriteStatuses(new Map(recordState.rows.map(row => [row.chartId, "no-play"])), {recordHistory:false});
    });
    await page.goto(origin + "/report.html");
    await page.click("#startQuestions");
    await page.click(".environment-choices__inf");
    await page.click("#quick");
    // Make the adaptive questionnaire reproducible, including the lamp estimates.
    await page.evaluate(() => { Math.random = () => 0.99; });
    await page.click("#beginSamples");
    assert.equal(new URL(page.url()).searchParams.get("mode"), "simple");
    assert.ok(await page.isDisabled("#finishSamples"));
    assert.ok(await page.locator("#sampleCard [data-answer]").count() > 0);
    for (let i = 0; i < 10; i++) await page.click('[data-answer="hard"]');
    await page.click('[data-answer="failed"]');
    await page.click("#finishSamples");
    const modes = page.locator("[data-mode]:enabled");
    assert.ok(await modes.count() >= 2);
    await modes.first().click();
    await modes.last().click();
    const countEvent = name => page.evaluate(name =>
      window.dataLayer.filter(item => item[1] === name).length, name);
    assert.equal(await countEvent("report_analysis_start"), 1);
    assert.equal(await countEvent("report_result_view"), 1);
    assert.deepEqual(errors, []);
    console.log("PASS: AC chart writes and legacy backup restorations preserve the INFINITAS profile.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
