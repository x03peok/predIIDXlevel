"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..");
const page = fs.readFileSync(path.join(root, "support.html"), "utf8");
const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");

test("support page keeps the development link and adds the red membership link below it", () => {
  const widget = page.match(/<div class="support-widget">([\s\S]*?)<\/div>/)?.[1] || "";
  assert.match(widget, /href="https:\/\/ofuse\.me\/cpinext\/letter"[^>]*>開発支援<\/a>/);
  assert.match(widget, /href="https:\/\/ofuse\.me\/memberships\/5430"[^>]*>メンバーとして継続支援<\/a>/);
  assert.ok(widget.indexOf("開発支援</a>") < widget.indexOf("メンバーとして継続支援</a>"));
  assert.match(styles, /\.support-widget\s*\{[^}]*flex-direction:\s*column/s);
  assert.match(styles, /\.support-widget__link--membership\s*\{[^}]*background:\s*#c23b58/s);
});
