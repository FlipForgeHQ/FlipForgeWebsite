#!/usr/bin/env node
// Deploy-time stylesheet bundle for the public homepage (mobile first-paint performance, Nov 30, 2026).
//
// The homepage <head> loads 11 stylesheets, and brand-v2.css @imports four more, which the browser only discovers
// after brand-v2.css arrives. Lighthouse (mobile) counts all 15 as render-blocking. This step follows the proven app
// shell bundler (scripts/build-app-css-bundle.mjs) for the homepage: it replaces each run of consecutive plain
// <link rel="stylesheet" href="assets/css/..."> tags in <head> with ONE link to a content-hashed bundle in assets/css/
// holding exactly the same CSS, in the same order, with @import rules inlined where they stand. The bundle lives in
// assets/css/, so relative url(...) references (fonts, images) resolve exactly as before.
//
// It runs at the END of the Netlify build, after every validator. Source files in git are never modified; only the
// build output is. Links with extra attributes, absolute or external links, inline styles and scripts are left alone.
//
// Usage: node scripts/build-home-css-bundle.mjs [--site-dir <dir>] [page.html ...]   (default: index.html)
// Rollback: remove this step from the Netlify command.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dirFlag = args.indexOf("--site-dir");
const siteDir = dirFlag >= 0 ? path.resolve(args[dirFlag + 1]) : root;
const pages = args.filter((value, index) => !value.startsWith("--") && args[index - 1] !== "--site-dir");
const targets = pages.length ? pages : ["index.html"];
const CSS_DIR = "assets/css";
const cssDir = path.join(siteDir, CSS_DIR);
const LINK = /<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/i; // plain tags only
const IMPORT = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?\s*;/g;

function bundlableHref(href) {
  const clean = href.split(/[?#]/)[0];
  return clean.startsWith(`${CSS_DIR}/`) && !clean.slice(CSS_DIR.length + 1).includes("/") && clean.endsWith(".css");
}

function readCss(name, seen = []) {
  const file = path.join(cssDir, name);
  if (path.dirname(file) !== cssDir) throw new Error(`Stylesheet outside ${CSS_DIR}: ${name}`);
  if (seen.includes(name)) throw new Error(`Circular @import: ${[...seen, name].join(" -> ")}`);
  let css = fs.readFileSync(file, "utf8").replace(/^﻿/, "").replace(/@charset\s+"[^"]*"\s*;/gi, "");
  css = css.replace(IMPORT, (_, target) => {
    const clean = target.split(/[?#]/)[0];
    if (/^(?:[a-z]+:)?\/\//i.test(clean) || clean.startsWith("/") || clean.includes("/")) throw new Error(`Non-local @import in ${name}: ${target}`);
    return `\n/* @import ${target} (inlined) */\n${readCss(clean, [...seen, name])}\n`;
  });
  return css;
}

const results = [];
for (const page of targets) {
  const htmlPath = path.join(siteDir, page);
  const html = fs.readFileSync(htmlPath, "utf8");
  const headEnd = html.search(/<\/head>/i);
  if (headEnd < 0) throw new Error(`${page}: no </head>`);
  const lines = html.slice(0, headEnd).split("\n");
  const out = [];
  let run = [];
  let bundles = 0;
  let linksReplaced = 0;
  const flush = () => {
    if (run.length < 2) { out.push(...run.map(entry => entry.line)); run = []; return; }
    const css = run.map(entry => `/* ${entry.href} */\n${readCss(entry.name)}\n`).join("");
    const hash = crypto.createHash("sha256").update(css).digest("hex").slice(0, 12);
    const name = `home-css-bundle-${hash}.css`;
    fs.writeFileSync(path.join(cssDir, name), `/* FlipForge homepage stylesheet bundle: ${run.length} files, same order as the source <head>. Generated at deploy. */\n${css}`);
    const indent = run[0].line.match(/^\s*/)[0];
    const sources = run.map(entry => entry.href.split(/[?#]/)[0]).join(" ");
    out.push(`${indent}<link rel="stylesheet" href="${CSS_DIR}/${name}" data-ff-css-bundle="${run.length}" data-ff-css-bundle-sources="${sources}">`);
    bundles += 1;
    linksReplaced += run.length;
    run = [];
  };
  for (const line of lines) {
    const match = line.trim().match(LINK);
    if (match && line.trim() === match[0] && bundlableHref(match[1])) {
      run.push({ line, href: match[1], name: match[1].split(/[?#]/)[0].slice(CSS_DIR.length + 1) });
      continue;
    }
    if (run.length && !line.trim()) continue;
    flush();
    out.push(line);
  }
  flush();
  fs.writeFileSync(htmlPath, out.join("\n") + html.slice(headEnd));
  results.push(`${page}: ${linksReplaced} stylesheet links -> ${bundles} bundle${bundles === 1 ? "" : "s"}`);
}
console.log(`Homepage stylesheet bundle: ${results.join("; ")}`);
