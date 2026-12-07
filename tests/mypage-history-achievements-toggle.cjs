"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../mypage.js"), "utf8");
const start = source.indexOf('const mypageHistoryAchievementsPreferenceKey = "cpi-mypage-history-achievements-visible";');
assert.notEqual(start, -1);
const end = source.indexOf("\nfunction mypageBindEvents()", start);
assert.notEqual(end, -1);
const snippet = source.slice(start, end);

function createContext(initialValue = null) {
  const saved = new Map();
  if (initialValue) saved.set("cpi-mypage-history-achievements-visible", initialValue);
  const classes = new Set();
  let click;
  const state = { textContent: "" };
  const toggle = {
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name]; },
    querySelector(selector) {
      assert.equal(selector, ".mypage-history__display-state");
      return state;
    },
    addEventListener(type, listener) {
      assert.equal(type, "click");
      click = listener;
    },
  };
  const panel = {
    classList: {
      toggle(name, enabled) {
        if (enabled) classes.add(name);
        else classes.delete(name);
      },
    },
  };
  const context = vm.createContext({
    window: {
      localStorage: {
        getItem: key => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, value),
      },
    },
    mypageElements: { historyAchievementsToggle: toggle, historyPanel: panel },
  });
  vm.runInContext(snippet, context);
  return { context, saved, classes, state, toggle, click: () => click() };
}

const first = createContext();
vm.runInContext("mypageSetupHistoryAchievementsToggle()", first.context);
assert.equal(first.toggle.getAttribute("aria-checked"), "true");
assert.equal(first.state.textContent, "ON");
assert.equal(first.classes.has("is-achievements-hidden"), false);
first.click();
assert.equal(first.toggle.getAttribute("aria-checked"), "false");
assert.equal(first.state.textContent, "OFF");
assert.equal(first.classes.has("is-achievements-hidden"), true);
assert.equal(first.saved.get("cpi-mypage-history-achievements-visible"), "off");

const reload = createContext("off");
vm.runInContext("mypageSetupHistoryAchievementsToggle()", reload.context);
assert.equal(reload.toggle.getAttribute("aria-checked"), "false");
reload.click();
assert.equal(reload.toggle.getAttribute("aria-checked"), "true");
assert.equal(reload.saved.get("cpi-mypage-history-achievements-visible"), "on");

console.log("PASS: achievement visibility defaults on and persists across reloads.");
