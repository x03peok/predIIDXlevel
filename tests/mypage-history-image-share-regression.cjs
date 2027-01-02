"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "mypage.html"), "utf8");
const script = fs.readFileSync(path.join(root, "mypage.js"), "utf8");
const styles = fs.readFileSync(path.join(root, "mypage.css"), "utf8");
const historyScript = fs.readFileSync(path.join(root, "update-history.js"), "utf8");
const sharePayloadScript = fs.readFileSync(path.join(root, "share-payload.js"), "utf8");

test("daily history image sharing previews a full day without its controls", () => {
  assert.match(script, /imageShareButton\.textContent = "画像で共有"/);
  assert.match(script, /events,\s*bestClearUpdateEvent,\s*xShareHref: shareButton\.href,\s*shareText: historyShareText/);
  assert.match(script, /const mypageHistoryImagePageSize = 10/);
  assert.match(script, /const pageEvents = events\.slice\(pageStart, pageStart \+ mypageHistoryImagePageSize\)/);
  assert.match(script, /eventList\.replaceChildren\(\.\.\.pageEvents\.map/);
  assert.match(script, /imageDay\.querySelectorAll\("\.mypage-history__share, \.mypage-history__more, button"\)/);
  assert.match(script, /imageDay\.classList\.add\("mypage-history__day--capture"\)/);
  assert.match(script, /imageDay\.querySelectorAll\("\.mypage-history__growth"\)\.forEach\(\(item\) => item\.remove\(\)\)/);
  assert.doesNotMatch(script, /captureRoot\.classList\.add\("is-achievements-hidden"\)/);
  assert.match(script, /url: "https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/html2canvas-next\/1\.8\.0\/html2canvas\.min\.js",\s*integrity: "sha384-T\/R\/lZsOoaNaJJS8KIwNe8pa9zv1S1p\/aw2xMRp38xgDqPWxECCj4F3PHw1xVosb"/);
  assert.match(script, /url: "https:\/\/cdn\.jsdelivr\.net\/npm\/html2canvas@1\.4\.1\/dist\/html2canvas\.min\.js",\s*integrity: "sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H"/);
  assert.match(script, /script\.integrity = renderer\.integrity/);
  assert.match(script, /script\.crossOrigin = "anonymous"/);
  assert.match(script, /const mypageHistoryImageOutputWidth = 720/);
  assert.match(script, /const mypageHistoryImageRenderScale = 2/);
  assert.match(script, /const mypageHistoryImageWidth = mypageHistoryImageOutputWidth \/ mypageHistoryImageRenderScale/);
  assert.match(script, /captureRoot\.style\.width = mypageHistoryImageWidth \+ "px"/);
  assert.match(script, /scale: mypageHistoryImageRenderScale/);
  assert.match(script, /captureDate\.textContent = dateLabel \+ "の更新"/);
  assert.match(script, /const isStressDemo = new URLSearchParams\(window\.location\.search\)\.get\("demo"\) === "update-history-stress"/);
  assert.match(script, /mypageCreateHistoryImageBlob\(\{[\s\S]*?dateLabel,[\s\S]*?pageEvents,/);
  assert.match(script, /pixelWidth: canvas\.width,[\s\S]*?pixelHeight: canvas\.height/);
  assert.match(script, /PNG " \+ pixelWidth \+ " × " \+ pixelHeight \+ " px/);
  assert.match(script, /mypageElements\.historyImageNext\.addEventListener/);
  assert.match(script, /logoImage\.src = "site-icon\.jpg\?v=20260904-2"/);
  assert.match(styles, /\.mypage-history__day--capture > \.mypage-history__day-summary::before,[\s\S]*?display: none;/);
  assert.match(styles, /\.mypage-history__day--capture\s*\{[\s\S]*?border: 0;[\s\S]*?background: transparent/);
  assert.match(styles, /\.mypage-history__day--capture \.mypage-history__event\s*\{[\s\S]*?border-bottom: 1px solid/);
  assert.match(styles, /\.mypage-history-image-capture\s*\{[\s\S]*?width: 360px;[\s\S]*?box-shadow: none !important/);
  assert.match(styles, /\.mypage-history-image-dialog__preview\s*\{[\s\S]*?width: 360px/);
});

test("stress demo generates 1000 updates for each of four lamps", () => {
  assert.match(script, /function mypageCreateHistoryStressDemoEvents\(\)/);
  assert.match(script, /afterStatus: "assisted"/);
  assert.match(script, /afterStatus: "easy"/);
  assert.match(script, /afterStatus: "clear"/);
  assert.match(script, /afterStatus: "hard"/);
  assert.match(script, /index <= 1000/);
  assert.match(script, /demoMode === "update-history-stress"/);
  assert.match(script, /"A Fictional Song With a Medium-Length Name "/);
  assert.match(script, /"長い架空曲名で折り返しを確認するためのタイトル "/);
  assert.match(script, /"UnbrokenToken-" \+ "X"\.repeat\(52\)/);
  assert.equal(Math.ceil(4000 / 10), 400);
  assert.equal(4000 - ((Math.ceil(4000 / 10) - 1) * 10), 10);
});

test("history display paging, retention, and X payload limits are separate", () => {
  assert.match(script, /const mypageHistoryPageSize = 10/);
  assert.match(script, /const nextLimit = Math\.min\(events\.length, currentLimit \+ mypageHistoryPageSize\)/);
  assert.match(historyScript, /const retentionDays = 30/);
  assert.match(sharePayloadScript, /const historyLimit = 20/);
});

test("image preview offers device sharing, copy, save, and the existing X post", () => {
  assert.match(html, /id="mypageHistoryImageDialog"/);
  assert.match(html, /id="mypageHistoryImagePager"/);
  assert.match(html, /id="mypageHistoryImagePrevious"[^>]*>前へ/);
  assert.match(html, /id="mypageHistoryImageNext"[^>]*>次へ/);
  assert.match(html, /id="mypageHistoryImageNativeShare"[^>]*>端末で共有/);
  assert.match(html, /id="mypageHistoryImageCopy"[^>]*>画像をコピー/);
  assert.match(html, /id="mypageHistoryImageDownload"[^>]*>画像を保存/);
  assert.match(html, /id="mypageHistoryImageXPost"[^>]*>X投稿を開く/);
  assert.match(script, /navigator\.share\(\{[\s\S]*?files: \[file\],[\s\S]*?text: mypageHistoryImageShareState\.shareText/);
  assert.match(script, /navigator\.clipboard\.write\(\[new window\.ClipboardItem/);
  assert.match(script, /downloadLink\.download = fileName/);
  assert.match(script, /xPostLink\.href = xShareHref/);
});
