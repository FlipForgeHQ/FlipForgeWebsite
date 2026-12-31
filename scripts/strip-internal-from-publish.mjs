// Final build step: remove internal-only files from the publish directory (the repository root).
//
// Runs last in the netlify.toml build command, after every validator has read what it needs. It never touches
// netlify/ (the function bundler reads it after the build), node_modules/, or anything a served page references.
// netlify/modern-functions/internal-path-guard.mjs answers 404 for internal folders that cannot be deleted here.
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
if (!fs.existsSync(path.join(root, "netlify.toml"))) {
  console.error("strip-internal-from-publish: run from the repository root");
  process.exit(1);
}
// Safety: only strip inside a Netlify build, or when explicitly asked, so a local run never deletes a working copy.
if (process.env.NETLIFY !== "true" && process.env.FLIPFORGE_STRIP_INTERNAL !== "1") {
  console.log("strip-internal-from-publish: skipped (not a Netlify build; set FLIPFORGE_STRIP_INTERNAL=1 to run)");
  process.exit(0);
}

const removed = [];
const remove = rel => {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) return;
  fs.rmSync(full, { recursive: true, force: true });
  removed.push(rel);
};

// contracts/ holds the research source with every unpublished figure; it is also 404 at the edge (internal-path-guard).
for (const dir of ["docs", "deploy-triggers", "legal", "research-preview", "contracts"]) remove(dir);
for (const name of fs.readdirSync(root)) {
  if (/\.md$/i.test(name)) remove(name);
  else if (/^(deploy|force|trigger)[-\w.]*\.txt$/i.test(name)) remove(name);
}
// Design previews and the finished Day-0 operator guide (it lists internal server commands). Kept in the repository for
// their validators; no served page links to them.
for (const name of ["font-options", "website-preview", "customer-journey-preview", "customer-evaluate-ux-preview",
  "landing-decision-preview", "cdi-signal-stack-preview", "phase7-day0-run"]) remove(`${name}.html`);
for (const dir of ["brand", "marketing"]) {
  for (const name of ["README.md"]) remove(path.join(dir, name));
}

console.log(`strip-internal-from-publish: removed ${removed.length} internal paths`);
for (const rel of removed) console.log(`  - ${rel}`);


// Card-show release contract: check the actual post-build publish tree, not only source files.
const showPublicFiles = [
  "index.html", "show/index.html", "survey/index.html", "survey/thanks/index.html",
  "beta-application.html", "deploy-meta.json", "assets/css/card-show-v1.css",
  "assets/css/card-show-survey-v1.css", "assets/js/card-show-survey-v1.js",
  "assets/brand/flipforge-logo-horizontal.svg", "assets/brand/flipforge-app-icon-dark.svg",
  "assets/fonts/geist-latin-wght-normal.woff2", "assets/images/ff10-hero.webp",
  "assets/images/ff10-hero-520.webp",
  "assets/images/ff10-hero@1.5x.webp"
];
for (const rel of showPublicFiles) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile() || fs.statSync(file).size === 0) {
    throw new Error("card-show publish contract: missing or empty " + rel);
  }
  console.log("card-show publish contract: PASS " + rel + " (" + fs.statSync(file).size + " bytes)");
}
const showHtml = fs.readFileSync(path.join(root, "show/index.html"), "utf8");
const surveyHtml = fs.readFileSync(path.join(root, "survey/index.html"), "utf8");
if (!showHtml.includes('href="/survey/"') || !showHtml.includes('href="/beta-application.html?') ||
    !surveyHtml.includes('name="flipforge-card-show-feedback-v1"') ||
    !surveyHtml.includes('action="/survey/thanks/"')) {
  throw new Error("card-show publish contract: required route or form marker missing");
}
console.log("card-show publish contract: PASS all required files and route markers");
