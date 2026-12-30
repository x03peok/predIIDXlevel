"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..");
const values = new Map();
const context = { window: { localStorage: {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: key => values.delete(key),
} } };
vm.runInNewContext(fs.readFileSync(path.join(root, "report-storage.js"), "utf8"), context);
const storage = context.window.cpiReportStorage;

test("simple and detailed analysis are saved and removed independently", () => {
  values.clear();
  const simple = JSON.stringify({ platform: "ac", state: { simple: true, step: "report" } });
  const detailed = JSON.stringify({ platform: "inf", state: { simple: false, step: "report" } });
  storage.write(true, simple);
  storage.write(false, detailed);

  assert.equal(storage.read(true), simple);
  assert.equal(storage.read(false), detailed);
  storage.remove(true);
  assert.equal(storage.read(true), null);
  assert.equal(storage.read(false), detailed);
});

test("the previous shared key is restored only by the matching analysis mode", () => {
  values.clear();
  const simple = JSON.stringify({ platform: "ac", state: { simple: true, step: "report" } });
  values.set("cpi-next-report-saved-v1", simple);

  assert.equal(storage.read(false), null);
  assert.equal(storage.read(true), simple);
});

test("the simple entry is allowed to restore its own saved report", () => {
  const report = fs.readFileSync(path.join(root, "report.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "report.html"), "utf8");
  assert.match(report, /if\s*\(profiles\s*&&\s*restoreReport\(\)\)\s*return/);
  assert.match(report, /Boolean\(s\?\.simple\)\s*!==\s*simpleEntry/);
  assert.ok(html.indexOf('src="report-storage.js"') < html.indexOf('src="report.js?'));
  assert.match(report, /function enableSimpleMode\(\)[\s\S]*?searchParams\.set\("mode", "simple"\)/);
  assert.match(report, /if \(simple\) enableSimpleMode\(\)/);
});

test("simple analysis has an explicit transition to registered-lamp analysis", () => {
  const report = fs.readFileSync(path.join(root, "report.js"), "utf8");
  const view = fs.readFileSync(path.join(root, "report-view.js"), "utf8");
  assert.match(view, /登録状況を読み込んで詳細分析/);
  assert.match(report, /if \(wasSimple\) simpleEntry = false/);
  assert.match(report, /url\.searchParams\.delete\("mode"\)/);
  assert.match(report, /if \(wasSimple\) \{[\s\S]*?openPlatform\(platform\)/);
});

test("lamp selectors disable modes whose personal model is unavailable", () => {
  const view = fs.readFileSync(path.join(root, "report-view.js"), "utf8");
  assert.match(view, /\[mode,range\][\s\S]*?range \? "" : " disabled title=/);
});
