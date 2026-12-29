import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const exists = relative => fs.existsSync(path.join(root, relative));

const packageJson = JSON.parse(read("package.json"));
const netlify = read("netlify.toml");
const index = read("saas-prototype/index.html");
const beta = read("saas-prototype/private-beta.js");
const css = read("saas-prototype/private-beta.css");
const docs = read("docs/SAAS_PRIVATE_BETA_READINESS.md");

const results = [];
const check = (name, condition) => results.push({ name, passed: Boolean(condition) });

[
  ["001 private beta validator is registered", packageJson.scripts?.["validate:private-beta"]?.includes("node scripts/validate-saas-private-beta-readiness.mjs") && packageJson.scripts?.["validate:private-beta"]?.includes("node scripts/validate-private-beta-public-access.mjs")],
  ["002 Netlify build runs private beta validation", netlify.includes("npm run validate:private-beta")],
  ["003 private beta adapter exists", exists("saas-prototype/private-beta.js")],
  ["004 private beta styles exist", exists("saas-prototype/private-beta.css")],
  ["005 private beta documentation exists", exists("docs/SAAS_PRIVATE_BETA_READINESS.md")],
  ["006 app loads private beta stylesheet", index.includes('href="private-beta.css"')],
  ["007 app loads private beta adapter last", index.includes('src="private-beta.js"') && index.lastIndexOf('src="private-beta.js"') > index.lastIndexOf('src="account-lifecycle.js"')],
  // Founder decision (Nov 3 2026): the guide is reached from sign-in and Home, not listed in the beta navigation.
  ["008 Beta Guide route stays available outside the primary navigation", beta.includes('"beta-start"') && !index.includes('data-route="beta-start"')],
  ["009 sidebar identifies invitation-only private beta", index.includes("Private beta") && index.includes("Invitation only")],
  ["010 fake prototype usage allowance was removed", !index.includes("12 / 50") && index.includes("Usage meter") && index.includes("Not active")],
  ["011 feedback uses the signed same-origin server endpoint", beta.includes('const FEEDBACK_ENDPOINT = "/api/beta/feedback"')],
  ["012 feedback includes governed checkpoint and outcome inputs", beta.includes('name="checkpoint"') && beta.includes('name="outcome"') && beta.includes('value="DAY_30"')],
  ["013 legacy anonymous Netlify feedback form is removed", !index.includes('name="flipforge-private-beta-feedback"') && !index.includes('data-netlify="true"')],
  ["014 beta adapter is limited to approved preview and production hosts", beta.includes("PREVIEW_HOST") && beta.includes("PRODUCTION_HOST") && beta.includes("eligibleHost()")],
  ["015 first-run route is beta-start", beta.includes('const ROUTE = "beta-start"')],
  ["016 first-run uses only a named onboarding preference", beta.includes('const ONBOARDING_KEY = "flipforge.privateBeta.onboarding.v1"')],
  ["017 onboarding preference stores only complete", beta.includes('const ONBOARDING_VALUE = "complete"') && beta.includes("setItem(ONBOARDING_KEY, ONBOARDING_VALUE)")],
  ["018 onboarding preference can be reset", beta.includes("removeItem(ONBOARDING_KEY)")],
  ["019 no session storage is used", !beta.includes("sessionStorage")],
  ["020 no auth or business data is written to browser storage", !/localStorage\.(?:setItem|getItem)\([^\n]*(?:email|token|tenant|card|listing|evaluation|opportunity|recommendation)/i.test(beta)],
  ["021 first-run requires authenticated active membership", beta.includes("session.authenticated && session.membershipActive")],
  ["022 diagnostic staging routes are excluded from redirect", beta.includes('route === "staging" || route === "staging-evaluate"')],
  ["023 beta route reads sanitized Identity snapshot", beta.includes("FlipForgeIdentity.getSnapshot") && !beta.includes("getUser(")],
  ["024 beta route never reads Identity roles", !/appMetadata|app_metadata|\.roles\b/.test(beta)],
  ["025 live status reads same-origin gateway health", beta.includes('fetch("/api/v1/health"') && beta.includes('credentials: "same-origin"')],
  ["026 health request disables cache", beta.includes('cache: "no-store"')],
  ["027 health failure never substitutes mock data", beta.includes("no mock response was substituted")],
  ["028 disabled bridge is reported honestly", beta.includes("Safely offline") && beta.includes("disabled between controlled beta sessions")],
  ["029 available bridge requires configured and enabled", beta.includes('health.data?.status === "configured" && health.data?.bridgeEnabled')],
  ["030 production private-beta access remains invitation-only", beta.includes('statusCard("Customer access"') && beta.includes("Live private beta") && beta.includes("invited testers with active membership")],
  ["031 Smart Opportunity remains sole authority", beta.includes("Smart Opportunity remains the sole recommendation authority")],
  ["032 PSA authority remains explicit in customer words", beta.includes("Smart Opportunity remains the sole recommendation authority, PSA Advisor provides grading guidance")],
  ["033 the account (server record) remains the source of truth", beta.includes("your account remains the source of truth")],
  ["034 public signup remains unavailable", beta.includes("no public signup") && !beta.includes("signup(")],
  ["035 billing remains unavailable", beta.includes("No billing") && beta.includes("No paid limits")],
  ["036 transaction execution remains unavailable", beta.includes("checkout, payment, purchase, listing, sale")],
  ["037 provider-backed Discover is identified as real when configured", beta.includes("Start with Discover") && beta.includes("Discover → Evaluate → Intelligence")],
  ["038 Discover scope and unavailable-provider limits are disclosed", beta.includes("Connected-source scope") && beta.includes("Provider may be unavailable") && beta.includes("no sample fallback")],
  ["038a Discover rank is separated from recommendation authority", beta.includes("Discovery score") && beta.includes("not BUY/WATCH/VERIFY/PASS")],
  ["038b Discover search persistence is denied", beta.includes("searches are not saved")],
  ["039 tester walkthrough covers full customer loop", ["Search one exact card", "Submit one listing to Smart Opportunity", "Open Card Intelligence", "Challenge the Decision Traceback", "Compare two saved decisions", "Create a Decision Dossier", "Send focused feedback"].every(value => beta.includes(value))],
  ["039a feedback shortcut preserves the SPA route", beta.includes("data-private-beta-feedback-link") && beta.includes('querySelector("#beta-feedback")?.scrollIntoView') && !beta.includes('href="#beta-feedback"')],
  ["039b onboarding has a single first-session mission", beta.includes("Evaluate one card from start to finish.") && beta.includes("Do not try to learn every FlipForge feature today.")],
  ["039c onboarding collapses secondary capability detail", beta.includes('class="private-beta-v2-details"') && beta.includes("What is available now") && beta.includes("Known beta limits")],
  ["039d onboarding presents five ordered first-decision stages", ["FIND", "EVALUATE", "UNDERSTAND", "TRACK", "MANAGE"].every(value => beta.includes(`<span>${value}</span>`)) && beta.includes("data-private-beta-first-card open")],
  ["039e onboarding keeps feedback after the first-decision journey", beta.indexOf("private-beta-v2-feedback") > beta.indexOf("private-beta-v2-walkthrough")],
  ["039f onboarding visualizes one persistent structured decision record", beta.includes("data-private-beta-record-system") && beta.includes("One evaluation becomes a structured decision record.")],
  ["039g record system exposes identity evidence receipt and outcome history", ["IDENTITY RECORD", "EVIDENCE RECORD", "DECISION RECEIPT", "OUTCOME HISTORY"].every(value => beta.includes(value))],
  ["039h record system keeps server and browser authority boundary explicit", beta.includes("server-backed") && beta.includes("the browser does not become the authority")],
  ["039i record system is visibly database-like and responsive", css.includes(".private-beta-record-stack") && css.includes(".private-beta-record-map") && css.includes("@media(max-width:700px)")],
  ["040 feedback is restricted to active invited testers", beta.includes("!session.authenticated || !session.membershipActive")],
  ["041 feedback summary is required and bounded", beta.includes('maxlength="2000"') && beta.includes("summary.length > 2000")],
  ["042 expected feedback is bounded", beta.includes('maxlength="1200"')],
  ["043 feedback posts JSON to the same-origin signed endpoint", beta.includes("fetch(FEEDBACK_ENDPOINT") && beta.includes('"Content-Type": "application/json"')],
  ["044 feedback posts through same-origin credentials", beta.includes('credentials: "same-origin"')],
  ["045 feedback payload names are allowlisted", beta.includes('["category", "rating", "summary", "expected", "contactAllowed", "checkpoint", "outcome"]')],
  ["046 feedback payload includes route context only", beta.includes("payload.route = routeName()")],
  ["047 feedback email is never supplied by the browser", !beta.includes("testerEmail") && !beta.includes("payload.email") && !beta.includes("session.email")],
  ["048 feedback payload does not collect tenant ID", !/payload\.(?:tenant|tenantId)/i.test(beta)],
  ["049 feedback payload does not collect listing, opportunity, or evaluation data", !/payload\.(?:card(?!Reference\b)|listing|opportunity|evaluation|seller|price|sale)/i.test(beta)],
  ["049a card identity is sent only as the reviewed card reference of an evidence request", beta.includes('payload.requestType = "CARD_EVIDENCE"') && beta.includes("payload.cardReference = {") && beta.includes("cardReferenceProblem(cardReference)") && beta.includes('payload.category !== "evidence"')],
  ["049b card reference accepts only card-identity fields", (() => { const block = (beta.match(/CARD_REFERENCE_TEXT_FIELDS = Object\.freeze\(\[[\s\S]*?\]\);/) || [""])[0]; const names = [...block.matchAll(/\["([A-Za-z]+)",/g)].map(match => match[1]); return names.join(",") === "identity,year,player,set,cardNumber,parallel"; })()],
  ["049c tester sees, corrects, and can remove card details before sending", beta.includes("data-card-reference") && beta.includes("Check these details before you send") && beta.includes("data-card-reference-remove") && beta.includes("no listing link, seller, price, or sale details")],
  ["050 feedback warns against sensitive or card-specific content", ["passwords", "access tokens", "provider keys", "tenant IDs", "card listing URLs", "card identities"].every(value => beta.includes(value))],
  ["050a customer shell uses sanitized tester identity", beta.includes("function syncShell") && beta.includes("session.fullName") && !/syncShell[\s\S]{0,1000}session\.email/.test(beta)],
  ["051 feedback failure cannot claim evaluation loss", beta.includes("Your evaluation data was not affected")],
  ["052 responsive private beta layout exists", css.includes("@media (max-width: 1050px)") && css.includes("@media (max-width: 650px)")],
  ["053 reduced motion is respected", css.includes("prefers-reduced-motion")],
  ["054 docs define two SaaS experiences over one engine", docs.includes("two product experiences over the same engine") && docs.includes("Private Beta") && docs.includes("Customer") && docs.includes("not a DEV mode or third SaaS version")],
  ["055 docs define the single non-sensitive preference value", docs.includes("flipforge.privateBeta.onboarding.v1") && docs.includes("value `complete`")],
  ["056 docs define controlled production private-beta access", docs.includes("production private-beta path is active only for invited testers")],
  ["057 docs retain environment-gated customer API control", docs.includes("customer API can still be disabled between approved testing sessions")],
  ["058 docs enumerate feedback exclusions", docs.includes("password, raw JWT, refresh token, tenant ID, provider credential, service token")],
  ["058a docs make contact email server-owned and opt-in", docs.includes("server reads the invited account email") && docs.includes("only when the tester checks explicit follow-up permission")],
  ["059 docs identify Discover as real but scoped", docs.includes("Provider-backed Discover is a real customer path") && docs.includes("does not claim complete-market coverage") && docs.includes("search results are ephemeral")],
  ["059a docs retain manual Evaluate fallback", docs.includes("Manual Evaluate remains available")],
  ["059b docs retain current-value limits", docs.includes("Current value, gain/loss, fees, taxes, and liquidation value remain unavailable")],
  ["060 docs retain zero transaction authority", docs.includes("No evidence acceptance") && docs.includes("resale authority")]
].forEach(([name, condition]) => check(name, condition));

function makeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(String(key), String(value)); },
    removeItem(key) { values.delete(String(key)); }
  };
}

function runtime({ hash, authenticated, membershipActive, healthStatus = "disabled", bridgeEnabled = false, storage = makeStorage(), hostname = "deploy-preview-32--goflipforge.netlify.app", pathname = "/app/beta/" }) {
  const main = { innerHTML: "", focus() {} };
  const bannerTitle = { textContent: "NON-PRODUCTION PROTOTYPE" };
  const bannerCopy = { textContent: "Mock responses only" };
  const banner = { querySelector(selector) { return selector === "strong" ? bannerTitle : selector === "span" ? bannerCopy : null; } };
  const listeners = {};
  const window = {
    location: { hostname, pathname, hash },
    localStorage: storage,
    FlipForgeIdentity: {
      getSnapshot: () => ({ authenticated, email: authenticated ? "tester@example.com" : "", fullName: authenticated ? "Beta Tester" : "", membershipActive, membershipConfigured: membershipActive })
    },
    addEventListener(type, handler) { listeners[type] = handler; },
    requestAnimationFrame(handler) { handler(); },
    scrollTo() {}
  };
  const document = {
    querySelectorAll() { return []; },
    querySelector(selector) {
      if (selector === "#main-content") return main;
      if (selector === ".prototype-banner") return banner;
      return null;
    }
  };
  const fetch = async url => {
    if (url !== "/api/v1/health") throw new Error(`Unexpected runtime request: ${url}`);
    return new Response(JSON.stringify({ meta: { contractVersion: "1.0" }, data: { status: healthStatus, bridgeEnabled } }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const context = vm.createContext({ window, document, fetch, Response, FormData, URLSearchParams, Object, Array, String, Number, Boolean, RegExp, Promise, Error, CustomEvent: class {}, console, setTimeout, clearTimeout });
  vm.runInContext(beta, context, { filename: "private-beta.js" });
  return { window, main, bannerTitle, bannerCopy, storage, listeners };
}

const firstRun = runtime({ hash: "#/dashboard", authenticated: true, membershipActive: true });
check("061 active first-run tester is routed to Beta Guide", firstRun.window.location.hash === "#/beta-start");

const productionFirstRun = runtime({ hash: "#/dashboard", authenticated: true, membershipActive: true, hostname: "goflipforge.com" });
check("061a active production tester is routed to Beta Guide", productionFirstRun.window.location.hash === "#/beta-start");

// Authentication refreshes can arrive after the user explicitly selects
// Evaluate. First-run onboarding is allowed once, never a recurring hijack.
const guideThenEvaluate = runtime({ hash: "#/beta-start", authenticated: true, membershipActive: true });
guideThenEvaluate.window.location.hash = "#/discover";
guideThenEvaluate.listeners["flipforge:identity-change"]?.();
check("061b identity refresh cannot hijack Evaluate after Beta Guide",
  guideThenEvaluate.window.location.hash === "#/discover");

const redirectedThenEvaluate = runtime({ hash: "#/dashboard", authenticated: true, membershipActive: true });
redirectedThenEvaluate.window.location.hash = "#/discover";
redirectedThenEvaluate.listeners["flipforge:identity-change"]?.();
check("061c first-run guide redirect is performed only once per session",
  redirectedThenEvaluate.window.location.hash === "#/discover");

// #1125 (live, 2026-12-29): a returning customer without the preference could not reach Saved Decisions at all.
for (const asked of ["#/opportunities", "#/opportunities/saved-card", "#/tracking", "#/portfolio"]) {
  const returning = runtime({ hash: asked, authenticated: true, membershipActive: true, hostname: "goflipforge.com" });
  returning.listeners["flipforge:identity-change"]?.();
  check(`061d a page the customer asked for is not replaced by Beta Guide: ${asked}`, returning.window.location.hash === asked);
}

const newToDiscover = runtime({ hash: "#/discover", authenticated: true, membershipActive: true, hostname: "goflipforge.com" });
check("061e a new tester landing on Discover still starts with Beta Guide", newToDiscover.window.location.hash === "#/beta-start");

const signedOut = runtime({ hash: "#/dashboard", authenticated: false, membershipActive: false });
check("062 signed-out visitor is not redirected", signedOut.window.location.hash === "#/dashboard");

const staging = runtime({ hash: "#/staging", authenticated: true, membershipActive: true });
check("063 staging diagnostic route is not redirected", staging.window.location.hash === "#/staging");

const completedStorage = makeStorage({ "flipforge.privateBeta.onboarding.v1": "complete" });
const completed = runtime({ hash: "#/dashboard", authenticated: true, membershipActive: true, storage: completedStorage });
check("064 completed first-run preference suppresses redirect", completed.window.location.hash === "#/dashboard");
check("065 public API reports completed preference", completed.window.FlipForgePrivateBeta.preferenceComplete());

const betaRoute = runtime({ hash: "#/beta-start", authenticated: true, membershipActive: true, healthStatus: "configured", bridgeEnabled: true });
await new Promise(resolve => setTimeout(resolve, 20));
check("066 Beta Guide renders for eligible preview", betaRoute.main.innerHTML.includes("Private Beta Guide") && betaRoute.main.innerHTML.includes("Tester walkthrough"));
check("067 active session renders active tester state", betaRoute.main.innerHTML.includes("Active tester"));
check("068 configured health renders available evaluation system", betaRoute.main.innerHTML.includes("Evaluation system") && betaRoute.main.innerHTML.includes("Available"));
// The beta banner is final in index.html ("PRIVATE BETA"); the guide no longer rewrites it.
check("069 Beta Guide banner replaces prototype wording", /<div class="prototype-banner" role="status">\s*<strong>PRIVATE BETA<\/strong>/.test(index) && betaRoute.bannerTitle.textContent === "NON-PRODUCTION PROTOTYPE");
check("070 rendered guide contains no invited account email", !betaRoute.main.innerHTML.includes("tester@example.com"));
check("071 rendered guide offers provider-backed Discover", betaRoute.main.innerHTML.includes("Start with Discover") && betaRoute.main.innerHTML.includes("Search one exact card"));
check("072 rendered guide discloses connected-source scope", betaRoute.main.innerHTML.includes("Connected-source scope"));
check("072a rendered guide shows persistent decision record system", betaRoute.main.innerHTML.includes("STRUCTURED DECISION RECORD") && betaRoute.main.innerHTML.includes("Decision Receipt") && betaRoute.main.innerHTML.includes("Day 7 / 14 / 30"));

const productionBetaRoute = runtime({ hash: "#/beta-start", authenticated: true, membershipActive: true, healthStatus: "configured", bridgeEnabled: true, hostname: "goflipforge.com" });
await new Promise(resolve => setTimeout(resolve, 20));
check("073 production Beta Guide renders after invitation activation", productionBetaRoute.main.innerHTML.includes("Private Beta Guide") && productionBetaRoute.main.innerHTML.includes("Tester walkthrough"));
check("074 production guide reports live private-beta access", productionBetaRoute.main.innerHTML.includes("Live private beta") && productionBetaRoute.main.innerHTML.includes("invited testers with active membership"));
check("075 unapproved hosts remain ineligible", runtime({ hash: "#/beta-start", authenticated: true, membershipActive: true, hostname: "example.com" }).main.innerHTML === "");

const failures = results.filter(result => !result.passed);
console.log("SaaSPrivateBetaReadinessValidation");
console.log(`PASSED: ${results.length - failures.length}`);
console.log(`FAILED: ${failures.length}`);
for (const failure of failures) console.error(`FAIL | ${failure.name}`);
if (failures.length) process.exitCode = 1;
