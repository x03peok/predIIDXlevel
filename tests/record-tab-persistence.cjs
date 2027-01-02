"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "record.js"), "utf8");

function createRecordContext(platform, storage) {
  const makeTab = () => ({
    attributes: {},
    handlers: {},
    active: false,
    classList: {
      toggle(name, enabled) { if (name === "is-active") this.active = enabled; },
      contains(name) { return name === "is-active" && this.active; },
    },
    addEventListener(name, handler) { this.handlers[name] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; },
  });
  const elements = {
    recordManualTab: makeTab(),
    recordCsvTab: makeTab(),
    recordPackTab: makeTab(),
    recordManualPanel: { hidden: false },
    recordCsvPanel: { hidden: false },
    recordPackPanel: { hidden: false },
  };
  const context = vm.createContext({
    __testPlatform: platform,
    document: {
      addEventListener() {},
      getElementById(id) { return elements[id]; },
      querySelectorAll() { return []; },
    },
    window: {
      addEventListener() {},
      localStorage: {
        getItem(key) { return storage.get(key) ?? null; },
        setItem(key, value) { storage.set(key, String(value)); },
      },
    },
  });
  vm.runInContext(source, context);
  vm.runInContext("recordState.platform = __testPlatform; recordRenderPacks = () => {}; recordSetupTabs();", context);
  return { context, elements };
}

test("restores the last selected CSV tab after reload", () => {
  const storage = new Map([["cpi-next-record-active-tab", "csv"]]);
  const { elements } = createRecordContext("inf", storage);

  assert.equal(elements.recordCsvTab.classList.active, true);
  assert.equal(elements.recordCsvPanel.hidden, false);
  assert.equal(elements.recordManualPanel.hidden, true);
});

test("saves tab changes and falls back when the saved pack tab is unavailable", () => {
  const storage = new Map();
  const { elements } = createRecordContext("inf", storage);
  elements.recordManualTab.handlers.click();
  assert.equal(storage.get("cpi-next-record-active-tab"), "manual");

  storage.set("cpi-next-record-active-tab", "packs");
  const acContext = createRecordContext("ac", storage);
  assert.equal(acContext.elements.recordManualTab.classList.active, true);
  assert.equal(acContext.elements.recordPackPanel.hidden, true);
  assert.equal(storage.get("cpi-next-record-active-tab"), "manual");
});
