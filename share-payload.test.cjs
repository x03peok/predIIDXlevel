"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = {
  URL,
  TextEncoder,
  TextDecoder,
  Uint8Array,
  atob,
  btoa,
  encodeURIComponent,
  decodeURIComponent,
  escape,
  unescape,
  window: { location: { href: "https://cpi-next.com/share-history.html" } },
};
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "share-payload.js"), "utf8"),
  context,
);

const api = context.window.cpiSharePayload;
const cards = [
  { type: "best-clear", importance: "major", label: "ベストクリア更新！" },
  { type: "achievement", importance: "major", label: "☆12 HARD", value: 1 },
  { type: "achievement", importance: "regular", label: "☆11 EASY", value: 120 },
];
const payload = {
  d: "2026-11-25",
  a: cards.map((card) => api.history.encodeGrowthCard(card)),
};
const url = api.buildUrl("history", payload);
assert.match(url, /^[\x00-\x7f]+$/, "share URLs remain ASCII-only");
const decoded = api.decodeUrl(url).payload;
const decodedCards = Array.from(decoded.a, (entry) => api.history.decodeGrowthCard(entry));
assert.equal(JSON.stringify(decodedCards), JSON.stringify(cards));
assert.equal(api.history.decodeGrowthCard([1, 9, "invalid", 1]), null);
assert.equal(api.history.decodeGrowthCard([1, 0, "x".repeat(121), 1]), null);

console.log("Share payload tests passed.");
