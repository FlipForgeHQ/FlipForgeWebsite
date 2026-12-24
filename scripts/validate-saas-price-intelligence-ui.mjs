import fs from "node:fs";

const html = fs.readFileSync("saas-prototype/index.html", "utf8");
const js = fs.readFileSync("saas-prototype/price-intelligence.js", "utf8");
const css = fs.readFileSync("saas-prototype/price-intelligence.css", "utf8");
const owner = fs.readFileSync("saas-prototype/customer-opportunities.js", "utf8");
const betaGate = js.indexOf('if (!document.documentElement.classList.contains("ff-full-customer-app")) return;');

const checks = [
  ["price intelligence stylesheet is loaded", html.includes('href="price-intelligence.css"')],
  ["price intelligence script is loaded", html.includes('src="price-intelligence.js"')],
  ["script loads before customer opportunity fetch begins", html.indexOf('src="price-intelligence.js"') < html.indexOf('src="customer-opportunities.js"')],
  ["opportunity detail API is observed", js.includes('/^\\/api\\/v1\\/opportunities\\/([^/?#]+)$/')],
  ["server sibling priceIntelligence is observed", js.includes("data?.priceIntelligence") && js.includes("data?.opportunity")],
  ["normalizer receives saved opportunity and sibling intelligence", js.includes("normalizePriceIntelligence(opportunity, raw)")],
  ["nested backend thresholds are supported", js.includes("raw.thresholds") && js.includes("thresholds.watchAtOrBelowCents") && js.includes("thresholds.buyAtOrBelowCents")],
  ["WATCH threshold is displayed", js.includes("watchAtOrBelowCents") && js.includes("WATCH at or below")],
  ["BUY threshold is displayed", js.includes("buyAtOrBelowCents") && js.includes("BUY at or below")],
  ["full decision ladder is rendered", js.includes("price-intelligence-ladder") && js.includes("derivedByReevaluation")],
  ["read-only server contract is enforced", js.includes("raw.readOnly !== true") && js.includes("raw.canonicalWritesPerformed !== false")],
  ["evaluation quota isolation is enforced", js.includes("raw.evaluationQuotaConsumed !== false")],
  ["outcome and lifecycle isolation are enforced", js.includes("raw.outcomeLedgerMutation !== false") && js.includes("raw.customerLifecycleMutation !== false")],
  ["transaction authority stays false", js.includes("raw.transactionAuthority !== false")],
  ["VERIFY no-price-fix state is explained", js.includes('snapshot.currentRecommendation === "VERIFY"') && js.includes("Price alone cannot repair")],
  ["missing backend intelligence is visible instead of silent", js.includes("BACKEND_PRICE_INTELLIGENCE_NOT_RETURNED") && js.includes("current backend response did not return governed Price Intelligence")],
  ["failed safety contract is visible instead of silently rendered", js.includes("SAFETY_CONTRACT_NOT_SATISFIED") && js.includes("did not satisfy FlipForge's read-only safety contract")],
  ["unavailable state does not invent thresholds", js.includes("No WATCH or BUY threshold was invented")],
  ["no threshold fabrication is disclosed", js.includes("FlipForge does not invent a threshold")],
  ["reconciliation metadata is consumed", js.includes("savedRecommendationReproduced") && js.includes("historicalSavedDecisionPreserved") && js.includes("currentEvidenceReconciled")],
  ["historical mismatch requires explicit server evidence", js.includes("snapshot.historicalSavedDecisionPreserved === true") && js.includes("snapshot.savedRecommendationReproduced === false")],
  ["saved and current decisions are labeled separately", js.includes("Saved historical decision") && js.includes("Current reproducible decision")],
  ["historical decision is not silently rewritten", js.includes("FlipForge does not rewrite the saved record") && js.includes("Historical snapshot only")],
  ["traceback is visibly marked historical when not reproducible", js.includes("Saved Decision Traceback") && js.includes("SAVED ${snapshot.savedRecommendation}")],
  ["current decision-support boundary is updated", js.includes("Current reproducible decision: ${snapshot.currentRecommendation}") && js.includes("current decision-support state")],
  ["a saved decision under earlier rules is explained, not attributed to evidence", js.includes("snapshot.savedUnderEarlierRules") && js.includes("decidedUnderEarlierRules === true") && js.includes("data-earlier-rules-note") && js.includes("was decided under earlier rules and is kept as it was made")],
  ["the analysis states it uses today's rules", js.includes('raw.rulesBasis === "CURRENT_RULES"') && js.includes("This price analysis uses today's rules.")],
  ["the saved decision owner renders the saved-vs-current hero badge and decision boundary", owner.includes("window.FlipForgePriceIntelligence?.savedDecisionReconciliation?.(state.detail?.data)") && owner.includes("${heroDecisionBadge(item, reconciliation)}") && owner.includes("reconciliation.heroBadge") && owner.includes("reconciliation ? reconciliation.boundaryHeading") && owner.includes("reconciliation ? reconciliation.boundaryText")],
  ["price intelligence never writes into the saved decision owner's markup", !js.includes("reconcileHistoricalDisplay") && !/customer-hero-title|customer-decision-boundary|\.textContent\s*=|setAttribute\(/.test(js)],
  ["the Private Beta gets no fetch wrapper or page observer (no panel there)", betaGate > 0 && js.indexOf("window.fetch = ") > betaGate && js.indexOf("new MutationObserver") > betaGate && js.indexOf("window.FlipForgePriceIntelligence = ") < betaGate],
  ["old live prices ask for a new evaluation instead of showing a verdict", js.includes('"LIVE_PRICES_NEED_REFRESH"') && js.includes("PRICES NEED A REFRESH") && js.includes("Evaluate the card again to see which prices would change it")],
  ["panel has an accessibility label", js.includes('aria-label="Counterfactual price intelligence"')],
  ["responsive price grid exists", css.includes("@media (max-width: 760px)") && css.includes("grid-template-columns: 1fr")]
];

let failed = 0;
for (const [label, passed] of checks) {
  if (passed) console.log(`PASS: ${label}`);
  else {
    failed++;
    console.error(`FAIL: ${label}`);
  }
}

console.log(`SaaS Price Intelligence UI validation: ${checks.length - failed} passed, ${failed} failed`);
if (failed) process.exit(1);
