"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../menu.js"), "utf8");

function element() {
  const classes = new Set();
  return {
    children: [],
    dataset: {},
    attributes: {},
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
      toggle() {},
    },
    append(...nodes) { this.children.push(...nodes); },
    setAttribute(name, value) { this.attributes[name] = value; },
    querySelectorAll() { return []; },
    addEventListener() {},
  };
}

function load(url, dataset, saved, showMenu = true) {
  const elements = { menuRoot: element(), menuButton: element(), siteMenu: element() };
  const body = Object.assign(element(), { dataset });
  let onReady;
  let update;
  const listeners = {};
  const timers = new Map();
  let timerId = 0;
  vm.runInNewContext(source, {
    URL,
    location: { href: url },
    localStorage: { getItem: () => saved },
    MutationObserver: class { constructor(callback) { update = callback; } observe() {} },
    window: {
      matchMedia: () => ({ matches: true }),
      addEventListener: (type, fn) => { listeners[type] = fn; },
    },
    setTimeout: (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; },
    clearTimeout: id => timers.delete(id),
    document: {
      body,
      addEventListener(type, handler) { if (type === "DOMContentLoaded") onReady = handler; },
      getElementById: id => showMenu ? elements[id] : null,
      createElement: element,
      createElementNS: (namespaceURI) => Object.assign(element(), { namespaceURI }),
    },
  });
  onReady();
  return { nav: body.children[0], body, update, elements, listeners, timers };
}

const recordDataset = { page: "record", platform: "inf" };
const record = load("https://example.test/record.html?platform=inf", recordDataset, "ac");
assert.deepEqual(record.nav.children.map(link => link.children[1].textContent),
  ["難易度表", "選曲", "マイページ", "クリア登録"]);
assert.equal(record.nav.children[3].attributes["aria-current"], "page");
const menuItems = record.elements.siteMenu.children.flatMap(group => group.children.slice(1));
assert.equal(menuItems.length, 14);
const daniIndex = menuItems.findIndex(item => item.dataset.page === "danilabo");
assert.equal(menuItems[daniIndex + 1].dataset.page, "similar");
assert.equal(menuItems[daniIndex + 1].dataset.href, "similar.html");
assert.equal(menuItems[daniIndex + 2].dataset.page, "recognition-trainer");
assert.equal(menuItems[daniIndex + 2].dataset.href, "recognition-trainer.html");
assert.equal(menuItems[daniIndex + 2].textContent, "譜面認識トレーナー");
assert.equal(menuItems[daniIndex + 3].dataset.page, "infinitas-packs");
assert.equal(menuItems[daniIndex + 3].dataset.href, "infinitas-packs.html");
assert.equal(menuItems[daniIndex + 3].textContent, "INF楽曲パック検索");
const diagnosis = menuItems.find(item => item.dataset.page === "diagnosis");
assert.equal(diagnosis.dataset.href, "report.html?mode=simple");
const targetIndex = menuItems.findIndex(item => item.dataset.page === "target");
assert.equal(menuItems[targetIndex + 1].dataset.page, "report");
assert.equal(menuItems[targetIndex + 1].dataset.href, "report.html");
assert.equal(menuItems[targetIndex + 2].dataset.page, "settings");
const trainer = load("https://example.test/recognition-trainer.html", { page: "recognition-trainer" }, "ac");
assert.equal(trainer.nav, undefined);
assert.equal(trainer.body.classList.contains("has-mobile-bottom-nav"), false);
assert.ok(record.nav.children.every(link => new URL(link.href).searchParams.get("platform") === "inf"));
recordDataset.platform = "ac";
record.update();
assert.ok(record.nav.children.every(link => new URL(link.href).searchParams.get("platform") === "ac"));
assert.equal(record.nav.classList.contains("is-scrolling"), false);
record.listeners.scroll();
assert.equal(record.nav.classList.contains("is-scrolling"), true);
const firstTimer = [...record.timers.keys()][0];
record.listeners.scroll();
assert.equal(record.timers.has(firstTimer), false);
assert.equal(record.timers.size, 1);
const [idle] = record.timers.values();
assert.equal(idle.ms, 2500);
idle.fn();
assert.equal(record.nav.classList.contains("is-scrolling"), false);
record.listeners.scroll();
record.listeners.pageshow();
assert.equal(record.nav.classList.contains("is-scrolling"), false);
assert.equal(record.timers.size, 0);

const chart = load("https://example.test/chart-pages/1.html", {
  page: "chart", staticChartPage: "true", chartPlatform: "ac",
}, "inf");
assert.deepEqual(chart.nav.children.map(link => new URL(link.href).pathname),
  ["/pred.html", "/target.html", "/mypage.html", "/record.html"]);
assert.ok(chart.nav.children.every(link => new URL(link.href).searchParams.get("platform") === "ac"));
assert.equal(chart.elements.siteMenu.children.flatMap(group => group.children.slice(1))
  .find(item => item.dataset.page === "similar").dataset.href, "../similar.html");
const about = load("https://example.test/about.html", { page: "about" }, "inf");
assert.ok(about.nav.children.every(link => new URL(link.href).searchParams.get("platform") === "inf"));
assert.equal(load("https://example.test/share-history.html", { page: "share" }, "ac", false).nav, undefined);

console.log("PASS: mobile navigation links, current page, platform changes and shared page exclusion.");
