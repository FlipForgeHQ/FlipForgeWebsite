// Evaluation-result provider credit (HCI decision path). Display only: every value comes from a synthetic fixture
// shaped like the production API. An evaluation decided on licensed Hobby Card Index sales carries
// data.sourceAttributions; the licence requires "Prices from Hobby Card Index", linked, wherever a figure derived from
// those sales is shown. The saved-decision pages already show it (audit-saved-decision-attribution-ci.mjs); this
// covers the result shown right after Evaluate.
//
//   E1  A result with the approved attribution shows the credit once, beside the supported value, as a link to
//       hobbycardindex.com that opens in a new tab with rel="noopener noreferrer".
//   E2  A result without an attribution shows no credit (no provider is named for other evidence).
//   E3  Anything other than the one approved credit (another text, another link, a javascript: link, markup in the
//       text, a missing text, an inherited key, a non-string link) is never rendered.
//   E4  Desktop and phone: no page errors, no sideways scroll.
//
// Requires the local SaaS server (node saas-prototype/serve.mjs) on FLIPFORGE_LAYOUT_AUDIT_URL.
import { chromium } from "playwright";

const baseUrl = process.env.FLIPFORGE_LAYOUT_AUDIT_URL || "http://127.0.0.1:4173/app";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
const passes = [];
const failures = [];
const check = (name, condition, detail = "") => (condition ? passes : failures).push(detail ? `${name} [${String(detail).slice(0, 300)}]` : name);
const QUERY = "2020 Upper Deck Young Guns Kirill Kaprizov #451 PSA 10";
const CREDIT = "Prices from Hobby Card Index";
const CREDIT_URL = "https://hobbycardindex.com";
const HOSTILE = [
  { text: "Prices from Some Other Site", url: "https://example.com" },
  { text: CREDIT, url: "javascript:alert(1)" },
  { text: "<img src=x onerror=alert(1)>", url: CREDIT_URL },
  { url: "javascript:alert(2)" }, {}, { url: "toString" }, { url: "__proto__" },
  { text: CREDIT, url: [CREDIT_URL] }
];
let attributions = [];

function envelope(correlationId, data) {
  return {
    meta: { contractVersion: "1.0", engineVersion: "evaluation-attribution-audit", authority: "Smart Opportunity",
      gradingAuthority: "Existing PSA intelligence", correlationId, generatedAt: "2026-12-24T15:00:00Z",
      evidenceFreshness: "QA_FIXTURE", limitations: ["Synthetic evaluation attribution audit fixture only."] },
    data
  };
}

function evaluationData(requestId) {
  return {
    kind: "evaluation", requestId, opportunityId: "EBAY-QA-KAPRIZOV-451",
    persistedToSqlite: true, tenantOwned: true, quotaEnforced: true,
    requestCanVerifyEvidence: false, requestCanVerifyIdentity: false, evidenceAcceptedByRequest: false,
    psaRecalculated: false, transactionAuthorized: false, providerCredentialsExposed: false, idempotentReplay: false,
    decision: { recommendation: "PASS", supportedValueCents: 19336, exactTrustedCompCount: 80, confidence: 90, risk: 35,
      reason: "PASS: synthetic reason.", missingRequirement: "", nextAction: "Wait for a lower price." },
    normalizedRequest: { allInAskCents: 22833 },
    licensedEvidence: { used: attributions.length > 0, qualifiedSales: attributions.length ? 80 : 0, saleLevelRecordsIncluded: false, storedProviderSales: false },
    ...(attributions.length ? { sourceAttributions: attributions } : {}),
    tenantIsolation: { enforced: true, idempotencyScope: "TENANT", opportunityOwnership: "GRANTED_ON_COMPLETION", defaultAccess: "DENY" }
  };
}

const browser = await chromium.launch({ headless: true, executablePath });
async function evaluate(label, viewport, list) {
  attributions = list;
  const context = await browser.newContext({ viewport });
  await context.addInitScript(() => {
    try {
      localStorage.setItem("flipforge.privateBeta.onboarding.v1", "complete");
      for (const key of Object.keys(localStorage)) if (key.startsWith("flipforge.guidedMode")) localStorage.removeItem(key);
    } catch (_) {}
  });
  await context.route("**/assets/js/flipforge-identity.js", route => route.fulfill({
    status: 200, contentType: "text/javascript; charset=utf-8",
    body: `window.FlipForgeIdentity = Object.freeze({ getUser: () => ({ email: "attribution-audit@flipforge.test" }),
      getSnapshot: () => ({ authenticated: true, email: "attribution-audit@flipforge.test", fullName: "Attribution Audit", membershipActive: true, membershipConfigured: true }) });`
  }));
  await context.route("**/assets/js/flipforge-production-signin.js", route => route.fulfill({ status: 200, contentType: "text/javascript", body: "(() => {})();" }));
  await context.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const correlationId = request.headers()["x-correlation-id"] || "attribution-audit";
    const json = (status, body) => route.fulfill({ status, contentType: "application/json; charset=utf-8", body: JSON.stringify(body) });
    if (url.pathname === "/api/v1/health") return json(200, envelope(correlationId, { status: "configured" }));
    if (url.pathname === "/api/v1/evaluations") return json(200, envelope(correlationId, evaluationData(request.headers()["idempotency-key"])));
    return json(404, { error: { code: "QA_NOT_MOCKED", message: url.pathname, correlationId } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message.slice(0, 160)));
  page.on("dialog", d => { errors.push(`dialog ${d.message()}`); d.dismiss().catch(() => {}); });
  try {
    await page.goto(`${baseUrl}/#/evaluate`, { waitUntil: "domcontentloaded" });
    const form = page.locator("[data-staging-evaluation-form]");
    await form.waitFor({ state: "visible", timeout: 10000 });
    await form.locator('input[name="externalListingId"]').fill("QA-KAPRIZOV-451");
    await form.locator('textarea[name="cardIdentity"]').fill(QUERY);
    await form.locator('input[name="listingUrl"]').fill("https://www.ebay.com/itm/900000000002");
    await form.locator('input[name="itemPrice"]').fill("228.33");
    await form.locator('input[name="acknowledgeBoundary"]').check();
    await form.evaluate(node => node.requestSubmit());
    const result = page.locator(".staging-evaluation-result");
    await result.waitFor({ state: "visible", timeout: 10000 });
    await page.evaluate(() => document.querySelectorAll(".staging-evaluation-result details").forEach(d => { d.open = true; }));
    const credits = await page.evaluate(() => [...document.querySelectorAll(".staging-evaluation-result [data-ff-source-attribution]")].map(block => {
      const links = [...block.querySelectorAll("a")];
      return { text: block.textContent.trim(), links: links.map(a => ({ text: a.textContent.trim(), href: a.getAttribute("href"), target: a.getAttribute("target"), rel: a.getAttribute("rel") })),
        besideValue: Boolean(block.closest(".ff-evaluate-result-facts > div, .staging-evaluation-result .panel-body")) };
    }));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const scriptsRan = await page.evaluate(() => window.__ffAttrXss === true);
    if (list === HOSTILE) {
      check(`E3 ${label}: no unapproved credit, link or markup is rendered`, credits.length === 0 && !scriptsRan, JSON.stringify(credits));
    } else if (list.length) {
      const c = credits[0];
      check(`E1 ${label}: the approved credit appears once beside the supported value, linked to hobbycardindex.com in a new tab`,
        credits.length === 1 && c.text === CREDIT && c.links.length === 1 && c.links[0].href === CREDIT_URL
          && c.links[0].target === "_blank" && /noopener/.test(c.links[0].rel || "") && /noreferrer/.test(c.links[0].rel || "") && c.besideValue,
        JSON.stringify(credits));
    } else {
      check(`E2 ${label}: a result without an attribution names no provider`, credits.length === 0, JSON.stringify(credits));
    }
    check(`E4 ${label}${list === HOSTILE ? " (hostile)" : list.length ? " (credit)" : " (none)"}: no page errors and no sideways scroll`, errors.length === 0 && overflow <= 1, `errors=${errors.join("; ")}; overflow=${overflow}`);
  } catch (error) {
    check(`E0 ${label}: evaluation result rendered`, false, String(error?.message || error));
  } finally {
    await context.close();
  }
}

for (const [label, viewport] of [["desktop", { width: 1366, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
  await evaluate(label, viewport, [{ text: CREDIT, url: CREDIT_URL, required: true }]);
  await evaluate(label, viewport, []);
  await evaluate(label, viewport, HOSTILE);
}
await browser.close();

for (const line of passes) console.log(`PASS ${line}`);
for (const line of failures) {
  console.log(`FAIL ${line}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Evaluation result attribution audit::${line.replace(/[\r\n]+/g, " ").slice(0, 900)}`);
}
console.log(`\nEvaluation result attribution audit: ${passes.length} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
