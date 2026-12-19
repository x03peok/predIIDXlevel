"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(__dirname, "..");

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
    res.setHeader("Content-Type", ({ ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" })[path.extname(file)] || "application/octet-stream");
    res.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    browser = await chromium.launch({ channel: process.env.TEST_BROWSER || "msedge", headless: true });
    const context = await browser.newContext();
    const base = "http://127.0.0.1:" + server.address().port;
    await context.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const homePage = await context.newPage();
    const homeErrors = [];
    homePage.on("pageerror", error => homeErrors.push(error.message));
    await homePage.goto(base + "/main.html?tab=detail");
    await homePage.waitForSelector("#predSummaryGroups a:visible");
    assert.equal(await homePage.locator(".pred-tabs, #predDetailTab, #predDetailPanel, #tableBody").count(), 0,
      "the main page should render only the summary table");
    assert.equal(await homePage.locator("#predSummaryIndividualCharts").isChecked(), true,
      "individual-difference charts should be included by default on the home page");
    await homePage.locator(".pred-summary__individual-label > span").first().click();
    assert.equal(await homePage.locator("#predSummaryIndividualCharts").isChecked(), true,
      "clicking the label should not toggle individual-difference filtering");
    await homePage.locator("#predSummaryIndividualInfo > summary").click();
    assert.equal(await homePage.locator("#predSummaryIndividualInfo .pred-summary__individual-message").isVisible(), true);
    await homePage.locator("#predSummaryIndividualInfo > summary").click();
    const homeToggleBounds = await homePage.locator(".pred-summary__individual-toggle").boundingBox();
    assert.ok(homeToggleBounds.width <= 59, "the switch hit area should be limited to its own control");
    const homeCountsMatchRenderedCharts = async () => homePage.evaluate(() =>
      [...document.querySelectorAll("#predSummaryGroups .pred-summary__group")].every(group =>
        Number(group.querySelector(".pred-summary__bin-count")?.textContent.replace(/[^0-9]/g, ""))
          === group.querySelectorAll(".pred-summary__songs > li").length));
    assert.equal(await homeCountsMatchRenderedCharts(), true, "main-page Pred bins should show their current chart counts");
    const homeTotalCharts = await homePage.locator("#predSummaryGroups a").count();
    const homeIndividualCharts = await homePage.locator("#predSummaryGroups [data-feature-warning]").count();
    await homePage.locator("#predSummaryIndividualCharts").uncheck();
    assert.equal(await homePage.locator("#predSummaryGroups a").count(), homeTotalCharts - homeIndividualCharts,
      "turning the toggle off should hide charts with strong Features");
    assert.equal(await homePage.locator("#predSummaryGroups [data-feature-warning]").count(), 0);
    assert.equal(await homeCountsMatchRenderedCharts(), true, "main-page Pred counts should update when individual-difference charts are hidden");
    await homePage.locator("#predSummaryIndividualCharts").check();
    assert.equal(await homePage.locator("#predSummaryGroups a").count(), homeTotalCharts,
      "turning the toggle on should restore individual-difference charts");
    assert.equal(await homeCountsMatchRenderedCharts(), true, "main-page Pred counts should update when individual-difference charts are restored");
    assert.equal(new URL(homePage.url()).searchParams.has("tab"), false, "remove the obsolete detail-tab URL state");
    assert.deepEqual(homeErrors, []);
    await homePage.close();
    const difficultyPage = await context.newPage();
    const difficultyErrors = [];
    difficultyPage.on("pageerror", error => difficultyErrors.push(error.message));
    await difficultyPage.goto(base + "/difficulty/sp12.html");
    await difficultyPage.waitForSelector("#difficultyPageGroups a:visible");
    assert.equal(await difficultyPage.locator("#difficultyIncludeIndividualCharts").isChecked(), true,
      "level pages should include individual-difference charts by default");
    await difficultyPage.locator("#difficultyIndividualInfo > summary").click();
    assert.equal(await difficultyPage.locator("#difficultyIndividualInfo .pred-summary__individual-message").isVisible(), true);
    await difficultyPage.locator("#difficultyIndividualInfo > summary").click();
    const levelTotalCharts = await difficultyPage.locator("#difficultyPageGroups a").count();
    const levelIndividualCharts = await difficultyPage.locator("#difficultyPageGroups [data-feature-warning]").count();
    const countsMatchRenderedCharts = async () => difficultyPage.evaluate(() =>
      [...document.querySelectorAll("#difficultyPageGroups .pred-summary__group")].every(group =>
        Number(group.querySelector(".pred-summary__bin-count")?.textContent.replace(/[^0-9]/g, ""))
          === group.querySelectorAll(".pred-summary__songs > li").length));
    assert.equal(await countsMatchRenderedCharts(), true, "each Pred bin should show its current displayed chart count");
    assert.ok(levelIndividualCharts > 0, "the level-page fixture should contain flagged charts");
    await difficultyPage.locator("#difficultyIncludeIndividualCharts").uncheck();
    assert.equal(await difficultyPage.locator("#difficultyPageGroups a").count(), levelTotalCharts - levelIndividualCharts,
      "turning the level-page toggle off should hide charts with strong Features");
    assert.equal(await difficultyPage.locator("#difficultyPageGroups [data-feature-warning]").count(), 0);
    assert.equal(await countsMatchRenderedCharts(), true, "bin counts should update when individual-difference charts are hidden");
    await difficultyPage.locator("#difficultyIncludeIndividualCharts").check();
    assert.equal(await difficultyPage.locator("#difficultyPageGroups a").count(), levelTotalCharts,
      "turning the level-page toggle on should restore individual-difference charts");
    assert.equal(await countsMatchRenderedCharts(), true, "bin counts should update when individual-difference charts are restored");
    assert.deepEqual(difficultyErrors, []);
    await difficultyPage.close();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + "/" + (process.env.PRED_TEST_PAGE || "pred.html"));
    await page.waitForSelector("#predSummaryGroups a:visible");
    assert.equal(await page.locator("#predSummaryGroups .pred-summary__bin-count").count(),
      await page.locator("#predSummaryGroups .pred-summary__group").count(),
      "the dedicated Pred page should show a count for each Pred bin");
    assert.equal(await page.locator("#predSummaryGroups [data-feature-warning]").count(), 0,
      "the dedicated Pred page should not show individual-difference warning marks");
    assert.equal(await page.locator("#tableBody tr").count(), 0, "The hidden detail table is not rendered on startup");
    await page.locator("#predDetailTab").click();
    await page.waitForSelector("#tableBody tr:visible");
    await page.locator("#predSummaryTab").click();
    assert.deepEqual(await page.locator('input[name="predSummaryLevel"]:checked').evaluateAll(inputs => inputs.map(input => input.value)), ["8"]);
    assert.equal(await page.locator('input[name="predSummaryLamp"]:checked').inputValue(), "normal");
    assert.equal(await page.locator("#predSummaryGroups [data-feature-warning]").count(), 0,
      "switching back to the summary should keep warning marks hidden on the dedicated Pred page");
    const verifyGroups = async (levels, mode) => {
      const result = await page.evaluate(({ levels, mode }) => {
        const key = { easy: "easy_pred_skill", normal: "calibrated_pred_skill", hard: "hard_pred_skill" }[mode];
        const collator = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });
        const groups = [...document.querySelectorAll(".pred-summary__group")];
        const headings = groups.map(group => group.querySelector("h2").textContent);
        const selected = new Map(state.rows.map(row => [String(row.chart_id), row]));
        const rendered = groups.flatMap(group => [...group.querySelectorAll("a")].map(link => ({
          row: selected.get(link.dataset.chartId), heading: group.querySelector("h2").textContent,
        })));
        return {
          count: rendered.length,
          expectedCount: state.rows.filter(row => levels.includes(Number(row.original_level))).length,
          binsCorrect: rendered.every(({ row, heading }) => {
            const bin = predSummaryGetBin(row[key]);
            return heading === (bin === null ? "\u672a\u7b97\u51fa" : (bin / 10).toFixed(1));
          }),
          namesSorted: [...document.querySelectorAll(".pred-summary__songs")].every(list => {
            const names = [...list.querySelectorAll("a")].map(link => link.textContent);
            return names.every((name, index) => !index || collator.compare(names[index - 1], name) <= 0);
          }),
          levelGroupsCorrect: levels.length === 1
            ? document.querySelectorAll(".pred-summary__level-group").length === 0
            : groups.every(group => {
              const sections = [...group.querySelectorAll(".pred-summary__level-group")];
              return sections.length > 0 && sections.every((section, index) => {
                const level = Number(section.dataset.level);
                return (!index || Number(sections[index - 1].dataset.level) < level)
                  && [...section.querySelectorAll("a")].every(link => Number(selected.get(link.dataset.chartId).original_level) === level);
              });
            }),
          headingsSorted: headings.every((heading, index) => !index || heading === "\u672a\u7b97\u51fa" || Number(headings[index - 1]) <= Number(heading)),
        };
      }, { levels, mode });
      assert.equal(result.count, result.expectedCount);
      assert.equal(result.binsCorrect && result.namesSorted && result.headingsSorted && result.levelGroupsCorrect, true);
    };
    await verifyGroups([8], "normal");
    await page.locator('input[name="predSummaryLevel"][value="10"]').check();
    await verifyGroups([8, 10], "normal");
    for (const mode of ["easy", "hard", "normal"]) {
      await page.locator('input[name="predSummaryLamp"][value="' + mode + '"]').check();
      assert.equal(await page.locator('input[name="predSummaryLamp"]:checked').count(), 1);
      await verifyGroups([8, 10], mode);
    }
    const beforeSort = await page.locator(".pred-summary__group").evaluateAll(groups => groups.map(group => ({
      heading: group.querySelector("h2").textContent,
      ids: [...group.querySelectorAll("a")].map(link => link.dataset.chartId),
    })));
    await page.locator("#predSummarySort").click();
    assert.equal(await page.locator("#predSummarySort").getAttribute("aria-pressed"), "true");
    assert.deepEqual(await page.locator(".pred-summary__group").evaluateAll(groups => groups.map(group => ({
      heading: group.querySelector("h2").textContent,
      ids: [...group.querySelectorAll("a")].map(link => link.dataset.chartId),
    }))), [
      ...beforeSort.filter(group => group.heading !== "\u672a\u7b97\u51fa").reverse(),
      ...beforeSort.filter(group => group.heading === "\u672a\u7b97\u51fa"),
    ]);
    await page.locator("#predSummarySort").click();
    await verifyGroups([8, 10], "normal");
    assert.deepEqual(await page.evaluate(() => {
      const charts = [
        { chart_id: "1", title: "Z", difficulty: "ANOTHER", original_level: 10, calibrated_pred_skill: "10.31" },
        { chart_id: "2", title: "A", difficulty: "HYPER", original_level: 10, calibrated_pred_skill: "10.39" },
        { chart_id: "3", title: "Missing", difficulty: "NORMAL", original_level: 10, calibrated_pred_skill: "" },
      ];
      return {
        boundaries: ["8.2", "8.29", "10.30", "10.39", "10.40", "", null].map(predSummaryGetBin),
        groups: predSummaryBuildGroups(charts, new Set([10]), "normal").map(group => ({ bin: group.bin, ids: group.charts.map(row => row.chart_id) })),
        descending: predSummaryBuildGroups([...charts, { ...charts[0], chart_id: "4", calibrated_pred_skill: "10.40" }], new Set([10]), "normal", "desc").map(group => group.bin),
      };
    }), {
      boundaries: [82, 82, 103, 103, 104, null, null],
      groups: [{ bin: 103, ids: ["2", "1"] }, { bin: null, ids: ["3"] }],
      descending: [104, 103, null],
    });
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "Overflow at " + width);
    }
    await page.locator('input[name="predSummaryLevel"][value="8"]').uncheck();
    await page.locator('input[name="predSummaryLevel"][value="10"]').uncheck();
    assert.equal(await page.locator(".pred-summary__group").count(), 0);
    assert.equal(await page.locator("#predSummaryEmpty").isVisible(), true);
    await page.locator("#predDetailTab").click();
    await page.locator(".filter-group > summary").click();
    await page.locator("#searchInput").fill("ADAMANT");
    await page.waitForFunction(() => state.query === "ADAMANT");
    await page.locator("#predSummaryTab").click();
    await page.locator('input[name="predSummaryLevel"][value="8"]').check();
    await verifyGroups([8], "normal");
    await page.locator("#predDetailTab").click();
    assert.equal(await page.locator("#searchInput").inputValue(), "ADAMANT");
    await page.locator("#predSummaryTab").click();
    await page.locator('input[name="predSummaryLevel"][value="10"]').check();
    await page.locator('input[name="predSummaryLamp"][value="hard"]').check();
    await page.reload();
    await page.waitForSelector(".pred-summary__group");
    assert.equal(await page.locator("#predSummaryTab").textContent(), "\u96e3\u6613\u5ea6\u8868");
    assert.equal(await page.locator("#predDetailTab").textContent(), "\u8a73\u7d30\u4e00\u89a7");
    assert.deepEqual(await page.locator('input[name="predSummaryLevel"]:checked').evaluateAll(inputs => inputs.map(input => input.value)), ["8", "10"]);
    assert.equal(await page.locator('input[name="predSummaryLamp"]:checked').inputValue(), "hard");
    await verifyGroups([8, 10], "hard");
    await page.locator('input[name="predSummaryLevel"][value="8"]').uncheck();
    await page.locator('input[name="predSummaryLevel"][value="10"]').uncheck();
    await page.reload();
    assert.equal(await page.locator('input[name="predSummaryLevel"]:checked').count(), 0);
    assert.equal(await page.locator("#predSummaryEmpty").isVisible(), true);
    await page.evaluate(() => localStorage.setItem(predSummarySelectionStorageKey, '{"version":1,"levels":[99],"lamp":"invalid"}'));
    await page.reload();
    assert.deepEqual(await page.locator('input[name="predSummaryLevel"]:checked').evaluateAll(inputs => inputs.map(input => input.value)), ["8"]);
    assert.equal(await page.locator('input[name="predSummaryLamp"]:checked').inputValue(), "normal");
    await page.locator("#predSummarySettingsButton").click();
    assert.equal(await page.locator("#predSummarySettings").isVisible(), true);
    assert.equal(await page.locator("#predSummarySettings input[data-pred-difficulty]").count(), 4);
    const selectedFeatureDots = page.locator('#predSummarySettings .pred-summary-settings__feature-dot[aria-pressed="true"]');
    const allFeatureDots = await page.locator("#predSummarySettings .pred-summary-settings__feature-dot").count();
    assert.ok(allFeatureDots > 0);
    const featureAll = page.locator('input[data-pred-feature-all]');
    assert.equal(await featureAll.isChecked(), true);
    await featureAll.uncheck();
    assert.equal(await selectedFeatureDots.count(), 0);
    await featureAll.check();
    assert.equal(await selectedFeatureDots.count(), allFeatureDots);
    for (const code of ["N", "H", "L"]) await page.locator('input[data-pred-difficulty="' + code + '"]').uncheck();
    const bpmRange = page.locator('[data-pred-feature-range-group][data-feature-name="BPM\u5909\u5316"]');
    for (const value of [3, 2, 1]) await bpmRange.locator('[data-range-value="' + value + '"]').click();
    assert.equal(await bpmRange.getAttribute("data-max"), "0");
    assert.equal(await featureAll.evaluate(input => input.indeterminate), true);
    await page.locator("#predSummarySettings [data-settings-save]").click();
    const verifySettings = async () => {
      const result = await page.evaluate(() => {
        const expected = state.rows.filter(row => Number(row.original_level) === 8
          && normalizeDifficulty(row.difficulty) === "ANOTHER"
          && !getRowFeatures(row).includes("BPM\u5909\u5316"));
        return {
          actual: [...document.querySelectorAll("#predSummaryGroups a")].map(link => link.dataset.chartId).sort(),
          expected: expected.map(row => String(row.chart_id)).sort(),
          count: document.getElementById("predSummaryCount").textContent,
          expectedCount: expected.length.toLocaleString() + "\u4ef6\u8868\u793a / "
            + state.rows.filter(row => Number(row.original_level) === 8).length.toLocaleString() + "\u4ef6\u4e2d",
        };
      });
      assert.deepEqual(result.actual, result.expected);
      assert.equal(result.count, result.expectedCount);
    };
    await verifySettings();
    await page.reload();
    await page.waitForSelector("#predSummarySettingsButton");
    await verifySettings();
    await page.locator("#predSummarySettingsButton").click();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.locator("#predSummarySettings").evaluate(dialog => {
        const rect = dialog.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0
          && rect.bottom <= innerHeight && dialog.scrollWidth <= dialog.clientWidth;
      }), true);
    }
    await page.locator("#predSummarySettings [data-settings-reset]").click();
    await page.keyboard.press("Escape");
    await verifySettings();
    await page.locator("#predSummarySettingsButton").click();
    await page.locator("#predSummarySettings [data-settings-reset]").click();
    await page.locator("#predSummarySettings [data-settings-save]").click();
    await verifyGroups([8], "normal");
    await page.locator("#predSummarySettingsButton").click();
    for (const code of ["N", "H", "A", "L"]) await page.locator('input[data-pred-difficulty="' + code + '"]').uncheck();
    await page.locator("#predSummarySettings [data-settings-save]").click();
    assert.equal(await page.locator("#predSummaryGroups a").count(), 0);
    assert.equal(await page.locator("#predSummaryEmpty").isVisible(), true);
    await page.locator("#predSummarySettingsButton").click();
    await page.locator("#predSummarySettings [data-settings-reset]").click();
    await page.locator("#predSummarySettings [data-settings-save]").click();
    await verifyGroups([8], "normal");
    const checkPlatform = async (platform) => {
      await page.waitForFunction(() => state.rows.length > 0);
      assert.deepEqual(await page.evaluate(platform => {
        const allRows = normalizeRows(getBundledCsvText());
        const expected = allRows.filter(row => !row.platforms || row.platforms.split("|").includes(platform));
        const ids = new Set(state.rows.map(row => String(row.chart_id)));
        const linkMatches = link => {
          const url = new URL(link.href);
          const id = decodeURIComponent(url.pathname.split("/").pop().replace(/\.html$/, ""));
          return ids.has(id) && (url.searchParams.get("platform") ?? "ac") === platform;
        };
        const links = [...document.querySelectorAll("#predSummaryGroups a, #tableBody a.chart-link")];
        return {
          platform: document.body.dataset.platform,
          exactRows: state.rows.map(row => row.chart_id).join(",") === expected.map(row => row.chart_id).join(","),
          linksMatch: links.length > 0 && links.every(linkMatches),
        };
      }, platform), { platform, exactRows: true, linksMatch: true });
    };
    await checkPlatform("ac");
    await page.locator("#predDetailTab").click();
    await page.locator("#personalPlatformBadge").click();
    await page.waitForURL(url => url.searchParams.get("platform") === "inf");
    await checkPlatform("inf");
    assert.equal(await page.locator("#predDetailTab").getAttribute("aria-selected"), "true");
    await page.waitForSelector("#tableBody tr:visible");
    await page.goto(base + "/" + (process.env.PRED_TEST_PAGE || "pred.html"));
    await checkPlatform("inf");
    assert.deepEqual(errors, []);
    console.log("PASS: default level/lamp, multi-level selection, single lamp, truncation boundaries, title ordering, missing Pred, responsive layout and independent detail filters.");
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
