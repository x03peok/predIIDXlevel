"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const scripts = new Set([
  "data", "feature-data", "infinitas-packs-data", "danilabo-data", "target-analysis",
  "menu", "storage", "analytics", "record", "chart", "target", "daily-target",
  "settings", "mypage", "report", "data-contribution",
]);

function scriptVersions() {
  const versions = new Map();
  return html => html.replace(/(<script\b[^>]*\bsrc="(?:\.\.\/)?)([\w-]+)\.js(?:\?v=[\w-]+)?"/g,
    (original, prefix, name) => {
      if (!scripts.has(name)) return original;
      if (!versions.has(name)) {
        const source = fs.readFileSync(path.join(__dirname, name + ".js"), "utf8").replace(/\r\n/g, "\n");
        versions.set(name, createHash("sha256").update(source).digest("hex").slice(0, 12));
      }
      return prefix + name + '.js?v=' + versions.get(name) + '"';
    });
}

function syncScripts(check = false, directories = ["", "chart-pages", "difficulty", "dan-practice"]) {
  const version = scriptVersions();
  let changed = 0;
  for (const dir of directories) {
    const base = path.join(__dirname, dir);
    for (const file of fs.readdirSync(base)) {
      if (!file.endsWith(".html") || file === "about.html") continue;
      const target = path.join(base, file);
      const html = fs.readFileSync(target, "utf8");
      const next = version(html);
      if (next === html) continue;
      if (check) throw Error("Stale scripts in " + file + ": run node sync_script_versions.js");
      fs.writeFileSync(target, next);
      changed++;
    }
  }
  return changed;
}

module.exports = { scriptVersions, syncScripts };
if (require.main === module) console.log("Script versions updated:", syncScripts(process.argv.includes("--check")));
