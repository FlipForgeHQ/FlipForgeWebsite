// Proves the deploy-time homepage stylesheet bundle (scripts/build-home-css-bundle.mjs) changes nothing but the
// request count. It builds an unbundled copy and a bundled copy of the homepage, loads each in Chromium with scripts
// blocked (static CSS only), and requires the browser's full ordered CSS rule list - with @import sheets expanded - to
// be identical. It also checks the bundled <head> shape, that everything after </head> is untouched, that the bundle
// carries no @import, and that a second run changes nothing. Follows scripts/audit-app-css-bundle-ci.mjs.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = "index.html";
if (fs.readdirSync(path.join(root, "assets/css")).some(name => /^home-css-bundle-.*\.css$/.test(name))) {
  console.error("FAIL assets/css/ is already bundled. Run this audit before scripts/build-home-css-bundle.mjs (as the workflow does).");
  process.exit(1);
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), "ff-home-css-bundle-"));
const plain = path.join(work, "plain");
const bundled = path.join(work, "bundled");
for (const dir of [plain, bundled]) {
  fs.mkdirSync(dir);
  for (const entry of [PAGE, "site.webmanifest", "assets"]) fs.cpSync(path.join(root, entry), path.join(dir, entry), { recursive: true });
}
const bundler = path.join(root, "scripts/build-home-css-bundle.mjs");
const firstRun = execFileSync(process.execPath, [bundler, "--site-dir", bundled], { encoding: "utf8" }).trim();

const passes = [];
const failures = [];
const check = (name, ok, detail = "") => (ok ? passes : failures).push(detail ? `${name} [${detail}]` : name);

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const [, variant, ...rest] = url.pathname.split("/");
  const base = variant === "plain" ? plain : variant === "bundled" ? bundled : null;
  const file = base ? path.join(base, decodeURIComponent(rest.join("/"))) : "";
  if (!base || !file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ headless: true });
async function cssRules(variant, viewport) {
  const page = await browser.newPage({ viewport });
  await page.route(/\.js(\?|$)|fonts\.googleapis|fonts\.gstatic/, route => route.abort());
  const sheetRequests = [];
  page.on("request", request => { if (request.resourceType() === "stylesheet") sheetRequests.push(request.url()); });
  await page.goto(`${origin}/${variant}/${PAGE}`, { waitUntil: "load" });
  const rules = await page.evaluate(() => {
    const out = [];
    const walk = sheet => {
      let list;
      try { list = sheet.cssRules; } catch (_) { out.push(`UNREADABLE ${sheet.href}`); return; }
      for (const rule of list) {
        if (rule.type === CSSRule.IMPORT_RULE) { if (rule.styleSheet) walk(rule.styleSheet); else out.push(`MISSING IMPORT ${rule.href}`); }
        else out.push(rule.cssText);
      }
    };
    for (const sheet of document.styleSheets) walk(sheet);
    return out;
  });
  // Same rendered result: the computed font, colors and box of the key homepage sections.
  const layout = await page.evaluate(() => ["#main", ".ff10-hero", "#research", "#beyond-price", "#demo", "#inside-the-app", "#who-its-for", ".ff10-final"]
    .map(sel => { const el = document.querySelector(sel); if (!el) return `${sel}: missing`; const s = getComputedStyle(el); const r = el.getBoundingClientRect();
      return `${sel}: ${Math.round(r.width)}x${Math.round(r.height)} ${s.fontFamily} ${s.color} ${s.backgroundColor}`; }));
  await page.close();
  return { rules, layout, requests: sheetRequests.length };
}

for (const [label, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
  const before = await cssRules("plain", viewport);
  const after = await cssRules("bundled", viewport);
  const firstDiff = before.rules.findIndex((rule, index) => rule !== after.rules[index]);
  check(`${label}: identical ordered CSS rule list (${before.rules.length} rules, @import expanded)`,
    before.rules.length > 300 && before.rules.length === after.rules.length && firstDiff === -1,
    firstDiff === -1 ? "" : `first difference at ${firstDiff}`);
  check(`${label}: no missing or unreadable stylesheets`, !after.rules.some(rule => /^(MISSING IMPORT|UNREADABLE)/.test(rule)));
  check(`${label}: identical computed layout of every homepage section`, JSON.stringify(before.layout) === JSON.stringify(after.layout),
    before.layout.find((line, index) => line !== after.layout[index]) || "");
  check(`${label}: stylesheet requests reduced (${before.requests} -> ${after.requests})`, after.requests < before.requests && after.requests <= 2);
}

const html = fs.readFileSync(path.join(bundled, PAGE), "utf8");
const head = html.slice(0, html.search(/<\/head>/i));
const localLinks = [...head.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/gi)].map(match => match[1]).filter(href => !href.startsWith("/") && !/^[a-z]+:/i.test(href));
check("<head> has exactly one local stylesheet, the hashed bundle in assets/css/", localLinks.length === 1 && /^assets\/css\/home-css-bundle-[0-9a-f]{12}\.css$/.test(localLinks[0]), localLinks.join(","));
const plainHtml = fs.readFileSync(path.join(plain, PAGE), "utf8");
const plainLocal = [...plainHtml.slice(0, plainHtml.search(/<\/head>/i)).matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*>/gi)].map(match => match[1].split(/[?#]/)[0]);
const listed = (head.match(/data-ff-css-bundle-sources="([^"]*)"/) || [])[1] || "";
check("bundle link lists every bundled source in order", listed === plainLocal.join(" "), `${listed.split(" ").length} listed`);
const bundleCss = fs.readFileSync(path.join(bundled, localLinks[0] || "missing"), "utf8");
check("bundle contains no @import (all inlined)", !/@import\s/i.test(bundleCss.replace(/\/\*[\s\S]*?\*\//g, "")));
check("everything after </head> is untouched", html.slice(html.search(/<\/head>/i)) === plainHtml.slice(plainHtml.search(/<\/head>/i)));
check("the head outside the stylesheet links is untouched",
  head.replace(/<link rel="stylesheet" href="assets\/css\/home-css-bundle-[^>]*>\n?/, "") === plainHtml.slice(0, plainHtml.search(/<\/head>/i)).replace(/<link rel="stylesheet" href="assets\/css\/[^"]+">\n?/g, ""));
const secondRun = execFileSync(process.execPath, [bundler, "--site-dir", bundled], { encoding: "utf8" }).trim();
check("a second run changes nothing (idempotent)", /0 stylesheet links -> 0 bundles/.test(secondRun), secondRun);
await browser.close();
server.close();
fs.rmSync(work, { recursive: true, force: true });

console.log(firstRun);
for (const line of passes) console.log(`PASS ${line}`);
for (const line of failures) console.log(`FAIL ${line}`);
console.log(`Homepage stylesheet bundle audit: ${passes.length}/${passes.length + failures.length} passed.`);
if (failures.length) process.exit(1);
