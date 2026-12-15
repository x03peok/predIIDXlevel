"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(__dirname, "..");

(async () => {
  const server = http.createServer((request, response) => {
    const file = path.resolve(root, "." + decodeURIComponent(new URL(request.url, "http://localhost").pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader("Content-Type", ({
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
    })[path.extname(file)] || "application/octet-stream");
    response.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));

  let browser;
  try {
    browser = await chromium.launch({ channel: process.env.TEST_BROWSER || "msedge", headless: true });
    const context = await browser.newContext();
    const base = "http://127.0.0.1:" + server.address().port;
    await context.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));

    const inspect = async ({ level = 11, platform = "ac", mode = "normal", sort = "asc" } = {}) => {
      const actual = await page.evaluate(() => {
        const core = window.CpiDifficultyPagesCore;
        const level = Number(document.body.dataset.difficultyLevel);
        const platform = document.body.dataset.platform;
        const mode = document.querySelector("[data-difficulty-mode]:checked")?.dataset.difficultyMode;
        const selectedLevel = Number(document.querySelector("[data-difficulty-level]:checked")?.value);
        const sort = document.getElementById("difficultyPageSort").getAttribute("aria-pressed") === "true" ? "desc" : "asc";
        const charts = window.__DIFFICULTY_CHARTS__.filter(chart => Number(chart.level) === level);
        const groups = core.buildGroups(charts, platform, mode, sort);
        const actualGroups = [...document.querySelectorAll("#difficultyPageGroups > .pred-summary__group")].map(section => ({
          bin: section.querySelector(".pred-summary__heading").textContent === "未算出"
            ? null : Math.round(Number(section.querySelector(".pred-summary__heading").textContent) * 10),
          ids: [...section.querySelectorAll(".pred-summary__song")].map(link => link.pathname.match(/\/chart-pages\/(\d+)\.html$/)?.[1]),
          linkPlatformsCorrect: [...section.querySelectorAll(".pred-summary__song")].every(link => {
            const url = new URL(link.href);
            return platform === "inf" ? url.searchParams.get("platform") === "inf" : !url.searchParams.has("platform");
          }),
          returnContextsCorrect: [...section.querySelectorAll(".pred-summary__song")].every(link => {
            const url = new URL(link.href);
            return url.searchParams.get("list") === "sp" + level
              && url.searchParams.get("listPlatform") === platform
              && url.searchParams.get("listLamp") === mode
              && url.searchParams.get("listSort") === sort;
          }),
          featureWarningsCorrect: [...section.querySelectorAll(".pred-summary__song")].every(link => {
            const id = link.pathname.match(/\/chart-pages\/(\d+)\.html$/)?.[1];
            const chart = charts.find(item => String(item.id) === id);
            const expected = core.getStrongFeatures(chart?.features).join(" | ");
            const warning = link.parentElement.querySelector("[data-feature-warning]");
            const tooltip = warning?.nextElementSibling;
            return expected
              ? Boolean(warning && tooltip?.textContent === expected
                && warning.getAttribute("aria-label") === "Feature: " + expected)
              : !warning;
          }),
        }));
        const available = core.filterCharts(charts, platform).length;
        return {
          level,
          selectedLevel,
          platform,
          mode,
          sort,
          actualBins: actualGroups.map(group => group.bin),
          expectedBins: groups.map(group => group.bin),
          actualIds: actualGroups.flatMap(group => group.ids),
          expectedIds: groups.flatMap(group => group.charts.map(chart => String(chart.id))),
          actualCount: [...document.querySelectorAll(".pred-summary__song")].length,
          expectedCount: groups.reduce((count, group) => count + group.charts.length, 0),
          available,
          countText: document.getElementById("difficultyPageCount").textContent,
          linkPlatformsCorrect: actualGroups.every(group => group.linkPlatformsCorrect),
          returnContextsCorrect: actualGroups.every(group => group.returnContextsCorrect),
          featureWarningsCorrect: actualGroups.every(group => group.featureWarningsCorrect),
          sortLabel: document.getElementById("difficultyPageSort").textContent,
          aboutLink: document.querySelector('.difficulty-page__help-links a[href="../about.html"]')?.href,
          recordLink: document.querySelector("[data-difficulty-record-link]")?.href,
          unexpectedContent: document.querySelectorAll(".difficulty-page__stats, .difficulty-page__selection, .difficulty-page__level-nav").length,
        };
      });
      assert.equal(actual.level, level);
      assert.equal(actual.selectedLevel, level);
      assert.equal(actual.platform, platform);
      assert.equal(actual.mode, mode);
      assert.equal(actual.sort, sort);
      assert.deepEqual(actual.actualBins, actual.expectedBins);
      assert.deepEqual(actual.actualIds, actual.expectedIds);
      assert.equal(actual.actualCount, actual.expectedCount);
      assert.equal(actual.countText, actual.expectedCount.toLocaleString() + "件表示 / " + actual.available.toLocaleString() + "件中");
      assert.equal(actual.linkPlatformsCorrect, true);
      assert.equal(actual.returnContextsCorrect, true);
      assert.equal(actual.featureWarningsCorrect, true);
      assert.equal(actual.unexpectedContent, 0);
      assert.equal(actual.sortLabel, sort === "asc" ? "Pred 昇順↑" : "Pred 降順↓");
      assert.equal(new URL(actual.aboutLink).pathname, "/about.html");
      assert.equal(new URL(actual.recordLink).pathname, "/record.html");
      assert.equal(new URL(actual.recordLink).searchParams.get("platform"), platform);
    };

    await page.goto(base + "/difficulty/sp11.html");
    await page.waitForSelector(".pred-summary__song");
    await inspect();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction(() => window.scrollY > 0 && !document.getElementById("scrollTopButton").hidden);
    await page.locator("#scrollTopButton").click();
    await page.waitForFunction(() => window.scrollY === 0);
    assert.equal(await page.locator("#scrollTopButton").isHidden(), true);
    await page.locator("#menuButton").click();
    const localNavigation = await page.evaluate(() => ({
      menu: document.querySelector('#siteMenu [data-page="mypage"]')?.dataset.href,
      bottomNav: [...document.querySelectorAll(".mobile-bottom-nav a")]
        .find(link => link.textContent.includes("マイページ"))?.href,
    }));
    assert.equal(localNavigation.menu, "../mypage.html");
    assert.equal(new URL(localNavigation.bottomNav).pathname, "/mypage.html");
    await page.locator("#menuButton").click();

    await page.locator('[data-difficulty-platform="inf"]').click();
    await page.locator('[data-difficulty-mode="easy"]').check();
    assert.equal(new URL(page.url()).searchParams.get("platform"), "inf");
    assert.equal(new URL(page.url()).searchParams.get("mode"), "easy");
    await inspect({ platform: "inf", mode: "easy" });

    await page.locator('[data-difficulty-level][value="10"]').check();
    await page.waitForURL(/sp10\.html/);
    assert.equal(new URL(page.url()).searchParams.has("levels"), false);
    await page.waitForSelector(".pred-summary__song");
    await inspect({ level: 10, platform: "inf", mode: "easy" });

    await page.locator("#difficultyPageSort").click();
    assert.equal(new URL(page.url()).searchParams.get("sort"), "desc");
    await inspect({ level: 10, platform: "inf", mode: "easy", sort: "desc" });
    await page.reload();
    await page.waitForSelector(".pred-summary__song");
    await inspect({ level: 10, platform: "inf", mode: "easy", sort: "desc" });

    await page.goto(base + "/difficulty/sp8.html?levels=9&platform=inf&mode=hard");
    await page.waitForURL(/sp9\.html\?platform=inf&mode=hard$/);
    await page.waitForSelector(".pred-summary__song");
    await inspect({ level: 9, platform: "inf", mode: "hard" });

    await page.locator(".pred-summary__song").first().click();
    await page.waitForURL(url => url.pathname.includes("/chart-pages/")
      && url.searchParams.get("list") === "sp9");
    await page.waitForFunction(() => {
      const link = document.querySelector(".chart-back-link");
      return link && new URL(link.href).pathname.endsWith("/difficulty/sp9.html");
    });
    const backUrl = new URL(await page.locator(".chart-back-link").evaluate(link => link.href));
    assert.equal(backUrl.searchParams.get("platform"), "inf");
    assert.equal(backUrl.searchParams.get("mode"), "hard");
    assert.equal(backUrl.searchParams.get("sort"), null);
    await page.locator(".chart-back-link").click();
    await page.waitForURL(url => url.pathname.endsWith("/difficulty/sp9.html")
      && url.searchParams.get("platform") === "inf"
      && url.searchParams.get("mode") === "hard");

    const warning = page.locator("[data-feature-warning]").first();
    const tooltipId = await warning.getAttribute("aria-controls");
    await warning.hover();
    assert.equal(await page.locator("#" + tooltipId).isVisible(), true);
    await page.mouse.move(0, 0);
    assert.equal(await page.locator("#" + tooltipId).isVisible(), false);
    await warning.click();
    assert.equal(await warning.getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#" + tooltipId).isVisible(), true);
    await page.mouse.move(0, 0);
    assert.equal(await warning.getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#" + tooltipId).isVisible(), true);
    await page.keyboard.press("Escape");
    assert.equal(await warning.getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("#" + tooltipId).isVisible(), false);

    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "Horizontal overflow at " + width + "px");
    }
    assert.deepEqual(errors, []);
    console.log("PASS: level navigation, edition/lamp state, Pred sorting, feature warnings, and responsive widths.");
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
