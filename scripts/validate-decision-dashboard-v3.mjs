// Static contract for Dashboard V3 Slice 2 (behind the flag): Decision Command Center +
// Decision Dossier sections 2-7. Executes the renderer's pure markup functions against
// fixtures in a sandbox (no DOM, no network) and checks the source for authority rules.
// The fixtures are exported for the Playwright audit (scripts/audit-decision-dashboard-v3-ci.mjs).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

/* ------------------------------ fixtures ------------------------------ */

const G1 = "governed-decision-read-v1";

function governed(overrides = {}) {
  return {
    available: true, status: "GOVERNED_SNAPSHOT", source: "IMMUTABLE_DECISION_SNAPSHOT", readModelVersion: G1,
    recommendation: "WATCH", baseRecommendation: "WATCH", guardrailApplied: true, profitabilityCappedBuy: false,
    profitabilityGateStatus: "MARGIN_OF_SAFETY_NOT_MET", allInAskCents: 64000, maximumBuyPriceCents: 60879,
    expectedNetProfitCents: 5520, conservativeNetProfitCents: 2210, stressNetProfitCents: -4100,
    expectedRoiBasisPoints: 863, conservativeRoiBasisPoints: 345, stressRoiBasisPoints: -641,
    modeledEstimate: true, profitGuaranteed: false, supportedValueStatus: "ESTABLISHED", supportedValueCents: 81250,
    exactTrustedCompCount: 12, confidence: 82, risk: 35,
    reason: "WATCH: expected and conservative modeled net economics stay positive but miss the margin of safety.",
    nextAction: "Track the listing and wait for a better price or stronger evidence.",
    missingRequirement: "None - evidence is ready for review",
    whatWouldChange: ["An all-in ask at or below the Max Buy would meet the margin of safety."],
    whatWouldChangeSource: "DECISION_RECEIPT", evaluatedAt: "2026-10-06T23:54:50Z", snapshotCount: 2,
    workflowStatus: "ACTIVE_WATCHLIST", transactionAuthority: false, immutable: true,
    exactIdentityBasis: "CONFIRMED", exactIdentityConfirmed: true,
    ...overrides
  };
}

function item(id, overrides = {}, governedOverrides = {}) {
  const gd = governed(governedOverrides);
  return {
    id, databaseId: 1, platform: "EBAY",
    title: "2018 Topps Chrome Shohei Ohtani #150 PSA 9", cardIdentity: "2018 Topps Chrome Shohei Ohtani #150 PSA 9",
    recommendation: gd.recommendation, baseRecommendation: gd.baseRecommendation, recommendationSource: "GOVERNED_SNAPSHOT",
    ask: gd.allInAskCents === null ? null : gd.allInAskCents / 100,
    supportedValue: gd.supportedValueCents === null ? null : gd.supportedValueCents / 100,
    supportedValueCents: gd.supportedValueCents, supportedValueStatus: gd.supportedValueStatus, supportedValueStatusReason: null,
    confidence: gd.confidence, risk: gd.risk, liquidity: 75, rank: 72, mappingState: "CONFIRMED",
    evidence: { acceptedSales: 12, earliestSaleDate: "2026-05-24T01:06:00Z", latestSaleDate: "2026-10-03T03:13:01Z", marketplaces: ["CARDSIGHT_EBAY"] },
    governedDecision: gd,
    ...overrides
  };
}

export const FIXTURE_IDS = Object.freeze({ capped: "EBAY-QA-CAPPED-001", verify: "EBAY-QA-VERIFY-002", pass: "EBAY-QA-PASS-003" });

export function g1Items() {
  return [
    item(FIXTURE_IDS.capped, {}, {
      recommendation: "WATCH", baseRecommendation: "BUY", profitabilityCappedBuy: true, profitabilityGateStatus: "MARGIN_OF_SAFETY_NOT_MET"
    }),
    item(FIXTURE_IDS.verify, {
      title: "2024 Panini Prizm #301 Caleb Williams PSA 10", cardIdentity: "2024 Panini Prizm #301 Caleb Williams PSA 10",
      supportedValueStatusReason: "NO_EXACT_EVIDENCE", mappingState: "NOT_CONFIRMED",
      evidence: { acceptedSales: 0, earliestSaleDate: null, latestSaleDate: null, marketplaces: [] }
    }, {
      recommendation: "VERIFY", baseRecommendation: "VERIFY", guardrailApplied: false, supportedValueStatus: "NOT_ESTABLISHED",
      supportedValueCents: null, maximumBuyPriceCents: null, expectedNetProfitCents: null, conservativeNetProfitCents: null,
      stressNetProfitCents: null, expectedRoiBasisPoints: null, conservativeRoiBasisPoints: null, stressRoiBasisPoints: null,
      exactIdentityBasis: "NOT_CONFIRMED", exactIdentityConfirmed: false,
      exactTrustedCompCount: 0, confidence: 40, risk: 80, missingRequirement: "exact completed-sale evidence for this card",
      reason: "VERIFY: no exact completed-sale evidence is accepted for this card yet.",
      nextAction: "Confirm the exact card identity before relying on this listing.", whatWouldChange: []
    }),
    item(FIXTURE_IDS.pass, {
      title: "2022 Topps Update #US44 Julio Rodriguez PSA 10", cardIdentity: "2022 Topps Update #US44 Julio Rodriguez PSA 10"
    }, {
      recommendation: "PASS", baseRecommendation: "PASS", allInAskCents: 75995, profitabilityGateStatus: "NEGATIVE_NET_ECONOMICS",
      expectedNetProfitCents: -5520, conservativeNetProfitCents: -9779, stressNetProfitCents: -15116,
      expectedRoiBasisPoints: -726, conservativeRoiBasisPoints: -1287, stressRoiBasisPoints: -1989,
      reason: "PASS: modeled net economics are negative at this ask.", nextAction: "Skip this listing."
    })
  ];
}

/*
 * Sanitized production-shaped fixture. Fictional card and values; the SCHEMA and the edge cases
 * mirror the governed read model verified in production on 2026-10-08:
 *  - governed WATCH from GOVERNED_SNAPSHOT, guardrail applied, not capped, gate VERIFY_REQUIRED
 *  - governed exact comp count (62) differs from current saved accepted sales (40)
 *  - governed confidence/risk differ from item-level values (governed must win)
 *  - negative modeled economics; snapshotCount 2 with snapshot/receipt versions
 *  - no structured exclusion data (only prose in the reason), partial provider context,
 *    unconfirmed provider catalog link while the saved exact-card check is confirmed (as in production, 2026-12-30),
 *    no population data, no transaction authority
 */
export const PRODUCTION_SHAPED_ID = "EBAY-ext-qa0000000000000000000000000000000000000000000000000000000000ff";

export function productionShapedItem() {
  const gd = governed({
    recommendation: "WATCH", baseRecommendation: "WATCH", guardrailApplied: true, profitabilityCappedBuy: false,
    profitabilityGateStatus: "VERIFY_REQUIRED", allInAskCents: 75995, maximumBuyPriceCents: 60879,
    expectedNetProfitCents: -5520, conservativeNetProfitCents: -9779, stressNetProfitCents: -15116,
    expectedRoiBasisPoints: -726, conservativeRoiBasisPoints: -1287, stressRoiBasisPoints: -1989,
    supportedValueStatus: "ESTABLISHED", supportedValueCents: 85000, exactTrustedCompCount: 62, confidence: 83, risk: 70,
    reason: "WATCH is based on an all-in ask of $759.95, a trusted exact median of $850.00, and 62 accepted exact comps. 438 near-match candidates were excluded from direct value evidence. Evidence quality is ready for final review. Population is supply context only; it is not sold evidence, price proof, slab authentication, or transaction authority.",
    nextAction: "Track the listing and wait for a better price or stronger evidence.",
    missingRequirement: "None - evidence is ready for review",
    whatWouldChange: ["Track the listing and wait for a better price or stronger evidence."], whatWouldChangeSource: "DECISION_RECEIPT",
    evaluatedAt: "2026-10-06T23:54:50.493244019Z", snapshotCount: 2,
    snapshotVersion: "v7.00+v14.83+v16.05+v16.06", receiptVersion: "v1.4.0", workflowStatus: "ACTIVE_WATCHLIST",
    recommendationAuthorityChanged: false, modeledEstimate: true, profitGuaranteed: false, transactionAuthority: false
  });
  return {
    id: PRODUCTION_SHAPED_ID, databaseId: 369, platform: "EBAY",
    title: "2019 Prism Series J. Carver #48 Silver PSA 9", cardIdentity: "2019 Prism Series J. Carver #48 Silver PSA 9",
    recommendation: "WATCH", baseRecommendation: "WATCH", recommendationSource: "GOVERNED_SNAPSHOT",
    ask: 759.95, supportedValue: 850, supportedValueCents: 85000, supportedValueStatus: "ESTABLISHED", supportedValueStatusReason: null,
    // Item-level values deliberately differ from the governed snapshot.
    confidence: 55, risk: 20, liquidity: 75, rank: 72, evidenceCount: 62, discountPercent: 10.59,
    mappingState: "NOT_CONFIRMED", contextStatus: "PARTIAL_CONTEXT", workflowStatus: "ACTIVE_WATCHLIST",
    observedAt: "2026-10-06T23:54:44.991749091Z", changeSummary: "NO PRICE CHANGE",
    evidence: { acceptedSales: 40, earliestSaleDate: "2026-05-24T01:06:00Z", latestSaleDate: "2026-10-03T03:13:01Z", marketplaces: ["CARDSIGHT_EBAY"], averagePrice: 847.24 },
    population: { displayOnly: true, available: false, scarcityStatus: "UNKNOWN", freshnessStatus: "UNAVAILABLE", message: "No confirmed exact-card provider mapping is saved." },
    governedDecision: gd
  };
}

export function envelope(correlationId, data, extra = {}) {
  return {
    meta: {
      contractVersion: "1.0", engineVersion: "dashboard-v3-qa", authority: "Smart Opportunity",
      gradingAuthority: "Existing PSA intelligence", correlationId, generatedAt: "2026-10-07T02:00:00Z",
      evidenceFreshness: "QA_FIXTURE", limitations: ["Synthetic Dashboard V3 audit fixture only."], ...extra
    },
    data
  };
}

export function opportunitiesData(items, { g1 = true } = {}) {
  return { kind: "opportunities", ...(g1 ? { governedDecisionReadModelVersion: G1 } : {}), count: items.length, readOnly: true,
    tenantIsolation: { enforced: true, defaultAccess: "DENY", visibleOpportunityCount: items.length }, items };
}

export function dashboardData(items, { g1 = true, needsVerification = 1 } = {}) {
  return { kind: "dashboard", ...(g1 ? { governedDecisionReadModelVersion: G1 } : {}), readOnly: true,
    tenantIsolation: { enforced: true, defaultAccess: "DENY", visibleOpportunityCount: items.length },
    metrics: { trackedOpportunities: items.length, needsVerification, evidenceReady: 0, populationContextAvailable: 0 },
    opportunities: items };
}

export function detailData(source) {
  return {
    kind: "opportunity", readOnly: true, governedDecisionReadModelVersion: G1,
    // Internally consistent per state: a decision without an established supported value
    // never carries a direct exact-sold basis.
    opportunity: { ...source, valueIntelligence: source.supportedValueStatus === "NOT_ESTABLISHED"
      ? { basis: "NO_EXACT_EVIDENCE", explanation: "No supported value is established without accepted exact completed-sale evidence.", directSupportedValueCents: null, recommendationAuthority: false }
      : { basis: "DIRECT_EXACT_SOLD", explanation: "Supported value is backed by trusted exact completed-sale evidence.", directSupportedValueCents: source.supportedValueCents, recommendationAuthority: false } },
    priceIntelligence: {
      kind: "counterfactual-price-intelligence", readOnly: true, thresholdsInvented: false, changesRecommendationAuthority: false,
      transitions: source.id === FIXTURE_IDS.capped ? [{ allInAskCents: 60800, recommendation: "BUY" }] : []
    }
  };
}

export function snapshotFor(items) {
  return {
    dashboard: envelope("qa-dashboard", dashboardData(items)),
    opportunities: envelope("qa-opportunities", opportunitiesData(items))
  };
}

/* ------------------------------ checks ------------------------------ */

function loadRenderer() {
  const source = read("saas-prototype/decision-dashboard-v3.js");
  const window = { location: { hostname: "example.invalid", pathname: "/", search: "", hash: "" } };
  const context = vm.createContext({ window, Intl, Date, Number, String, Object, Array, Math, JSON, URLSearchParams, console });
  vm.runInContext(source, context, { filename: "decision-dashboard-v3.js" });
  if (!window.FlipForgeDashboardV3) throw new Error("Renderer did not publish window.FlipForgeDashboardV3");
  return { api: window.FlipForgeDashboardV3, source, window };
}

function runChecks() {
  const passes = [];
  const failures = [];
  const check = (name, condition, detail = "") => (condition ? passes : failures).push(detail ? `${name} [${detail}]` : name);

  const { api, source, window } = loadRenderer();
  const css = read("saas-prototype/decision-dashboard-v3.css");
  const v2 = read("saas-prototype/commercial-dashboard-v2.js");
  const guard = read("saas-prototype/production-dashboard-guard.js");
  const build = read("scripts/build-identity-client.mjs");
  const pages = read("saas-prototype/index.html") + read("saas-prototype/customer.html") + read("scripts/inject-discovery-request-guard.mjs");
  const guided = read("saas-prototype/guided-mode-v1.js");

  check("S01 renderer does not claim the route outside the customer app", window.FlipForgeDashboardRenderer === undefined);

  const items = g1Items();
  const snapshot = snapshotFor(items);
  const view = api.viewFromSnapshot(snapshot, "", "ready", {});
  const html = api.markupForView(view);
  check("S02 default selected decision is items[0].id", view.selectedId === items[0].id && html.includes(`data-ffv3-selected="${items[0].id}"`));
  check("S03 ledger keeps server order", (() => {
    const order = [...html.matchAll(/data-ffv3-select="([^"]+)"/g)].map(match => match[1]);
    return JSON.stringify(order) === JSON.stringify(items.map(entry => entry.id));
  })());
  // Exercise the same disclosure helper the customer shell provides.
  const trust = { window: {} };
  vm.runInNewContext(read("saas-prototype/customer-trust-display-v1.js"), trust);
  window.FlipForgeTrustDisplay = trust.window.FlipForgeTrustDisplay;
  const withheld = api.decisionModel({ ...items[0], valuesWithheld: "SINGLE_PROVIDER_SALE_BASIS" });
  for (const market of [false, true]) {
    const record = api.dossierMarkup(withheld, "ready", market);
    check(`Withheld values stay hidden in ${market ? "Market" : "Decision"} View`,
      record.includes("value withheld") && !/\$(812\.50|608\.79|55\.20|31\.21)/.test(record));
  }
  const historical = api.decisionModel({ ...items[0], recommendation: "BUY", currentlySupported: false });
  const historicalMarket = api.dossierMarkup(historical, "ready", true);
  check("Market View labels historical values and suppresses legacy BUY",
    historicalMarket.includes("Historical value") && historicalMarket.includes('data-verdict="legacy"')
    && !historicalMarket.includes(">BUY<"));
  const ungoverned = api.decisionModel({ ...items[0], governedDecision: null });
  check("No receipt link without a governed decision", !api.dossierMarkup(ungoverned, "ready", true).includes("ffv3-receipt"));
  delete window.FlipForgeTrustDisplay;
  check("S04 capped BUY renders governed WATCH plus guardrail tag", /data-ffv3-section="verdict"[\s\S]*?data-verdict="watch"[\s\S]*?data-ffv3-guardrail[^>]*>Profit protection applied/.test(html));
  check("S05 capped dossier lists margin-of-safety hold under unknowns", /data-unknown="capped"/.test(html));
  check("S06 'Modeled estimate' label present on modeled economics", html.includes(">Modeled estimate<"));
  /* S07 (Oct 13): the default dossier still shows no break-even and no browser "sell number" anywhere. Break-even is
   * allowed only in the opt-in focused Economics tab, as exact arithmetic on saved server values (F04/F05). */
  check("S07 default dossier has no break-even; no sell number anywhere", !/break-?even/i.test(html) && !/sell number/i.test(html) && !/sell number/i.test(source));
  window.location.search = "?dashboard=v3&focus=1";
  const focusHtml = api.markupForView(api.viewFromSnapshot(snapshot, "", "ready", {}));
  const noSnapshotAsk = g1Items();
  noSnapshotAsk[0].governedDecision.allInAskCents = null;
  noSnapshotAsk[0].ask = 640;
  const focusNoAskHtml = api.markupForView(api.viewFromSnapshot(snapshotFor(noSnapshotAsk), "", "ready", {}));
  window.location.search = "";
  check("F04 Break-even Buy Price equals saved all-in ask plus saved base-case profit ($640.00 + $55.20 = modeled net selling proceeds)",
    focusHtml.includes('data-ffv3-breakeven-buy><dt>Break-even Buy Price</dt><dd>$695.20</dd>') && focusHtml.includes("<dt>Risk score</dt><dd>35/100</dd>")
    && /data-ffv3-breakeven>\s*<div class="ffv3-fact"[^>]*><dt>Exact-sale value \(before costs\)<\/dt><dd>\$812\.50<\/dd>/.test(focusHtml)
    && !/sell number/i.test(focusHtml));
  check("F05 no Break-even Buy Price when the saved profit did not use a snapshot ask",
    focusNoAskHtml.includes("data-ffv3-breakeven") && !focusNoAskHtml.includes("$695.20")
    && !focusNoAskHtml.includes("data-ffv3-breakeven-explainer")
    && /<dt>Break-even Buy Price<\/dt><dd>[^<$]*<\/dd>/.test(focusNoAskHtml));
  const pipeItems = g1Items();
  pipeItems[0].id = "EBAY-v1|117425668889|0";
  window.location.search = "?dashboard=v3&focus=1";
  const pipeHtml = api.markupForView(api.viewFromSnapshot(snapshotFor(pipeItems), "", "ready", {}));
  window.location.search = "";
  check("F09 evidence link kept for governed eBay Browse IDs containing |",
    pipeHtml.includes('href="#/evidence/EBAY-v1%7C117425668889%7C0"') && pipeHtml.includes("data-ffv3-evidence-page"));
  check("F07 Break-even Buy Price is explained as a purchase ceiling for $0 profit, not a resale price, and never as Max Buy",
    /data-ffv3-breakeven-explainer>Break-even Buy Price is the most you could pay and make \$0 profit/.test(focusHtml)
    && focusHtml.includes("It is not the price the card has to resell for.")
    && focusHtml.includes("Your Max Buy ($608.79) is lower because it also keeps a minimum profit and a cushion for a price drop.")
    && !/Break-even[^<]*Max Buy<\/dt>|Max Buy[^<]*Break-even<\/dt>/.test(focusHtml)
    && !/<dt>Break-even price/i.test(focusHtml));
  check("F08 every fixture with a Break-even Buy Price shows it above Max Buy (Max Buy keeps profit and cushion)",
    g1Items().every(entry => {
      const g = entry.governedDecision;
      if (g.allInAskCents === null || g.expectedNetProfitCents === null || g.maximumBuyPriceCents === null) return true;
      const breakEven = g.allInAskCents + g.expectedNetProfitCents;
      return breakEven <= 0 || breakEven > g.maximumBuyPriceCents;
    }));
  check("F06 focused evidence tab links to the per-sale evidence page and uses not-counted wording",
    focusHtml.includes(`href="#/evidence/${FIXTURE_IDS.capped}"`) && focusHtml.includes("counted, excluded, held or not used")
    && !focusHtml.includes("Excluded current sales"));
  const classTokens = markup => [...markup.matchAll(/class="([^"]*)"/g)].flatMap(match => match[1].split(/\s+/).filter(Boolean));
  const V2_CLASS = /^(?:ff-commercial|ff-kpi|ff-v2|ff-dashboard|ff-decision-spotlight|ff-recommendation-pill|ff-factor|ff-distribution|ff-donut|ff-attention|ff-market)|^(?:page|button|button-primary|button-secondary)$/;
  check("S08 V3 root carries no V2 classes", classTokens(html).length > 0 && classTokens(html).every(token => token.startsWith("ffv3-") || token === "is-selected") && !classTokens(html).some(token => V2_CLASS.test(token)));

  const verifyView = api.viewFromSnapshot(snapshot, items[1].id, "ready", {});
  const verifyHtml = api.markupForView(verifyView);
  const verifyDossier = verifyHtml.slice(verifyHtml.indexOf('data-ffv3-section="dossier"'), verifyHtml.indexOf('data-ffv3-section="ledger"'));
  check("S09 VERIFY with no supported value shows 'Not established', never $0", verifyDossier.includes("Not established") && !/\$0(?![\d,])/.test(verifyDossier));
  const notCalculated = (verifyDossier.match(/Not calculated for this decision/g) || []).length;
  check("S10 null economics say 'Not calculated for this decision' without repetition", notCalculated >= 1 && notCalculated <= 2 && verifyDossier.includes("data-ffv3-modeled-unavailable"), `${notCalculated} occurrence(s)`);
  check("S11 VERIFY framed as intelligence outcome", verifyDossier.includes("FlipForge needs exact completed-sale evidence for this card before it will commit."));
  check("S12 unknowns derive from server facts (supported, sales, identity)", ['data-unknown="supported"', 'data-unknown="sales"', 'data-unknown="identity"'].every(token => verifyDossier.includes(token)));

  // Card match = the exact-card check saved with the decision (same as the Decision Receipt), never the provider catalog link.
  const matchHtml = (governedDecision, market) => {
    const source = productionShapedItem();
    source.governedDecision = { ...source.governedDecision, ...governedDecision };
    const model = api.viewFromSnapshot({ dashboard: snapshot.dashboard, opportunities: { data: opportunitiesData([source]) } }, source.id, "ready", {}).models[0];
    return api.dossierMarkup(model, "ready", market);
  };
  for (const market of [false, true]) {
    const label = market ? "Market View" : "Decision View";
    const confirmed = matchHtml({}, market);
    check(`S35 ${label}: saved card match confirmed is shown even when the catalog link is not`,
      confirmed.includes("Confirmed when saved") && !confirmed.includes("Not confirmed") && !confirmed.includes('data-unknown="identity"'));
    check(`S36 ${label}: a card match not confirmed when saved is still disclosed`,
      matchHtml({ exactIdentityBasis: "NOT_CONFIRMED", exactIdentityConfirmed: false }, market).includes("Not confirmed when saved"));
    check(`S37 ${label}: earlier-rules and missing card checks are never shown as confirmed`,
      matchHtml({ exactIdentityBasis: "NOT_RECORDED", exactIdentityConfirmed: null }, market).includes("Not recorded (earlier rules)")
      && matchHtml({ exactIdentityBasis: undefined, exactIdentityConfirmed: undefined }, market).includes("Unavailable"));
  }

  const passView = api.viewFromSnapshot(snapshot, items[2].id, "ready", {});
  const passHtml = api.markupForView(passView);
  check("S13 PASS renders governed PASS and negative modeled economics without $0", /data-ffv3-section="verdict"[\s\S]*?data-verdict="pass"/.test(passHtml) && passHtml.includes("-$55") && !/\$0(?![\d,])/.test(passHtml));

  const detailed = api.viewFromSnapshot(snapshot, items[0].id, "ready", { [items[0].id]: detailData(items[0]) });
  const detailedHtml = api.markupForView(detailed);
  check("S14 'Read-only price check' labels server price boundary", /data-ffv3-price-check[\s\S]*?Read-only price check/.test(detailedHtml));
  check("S15 governed whatWouldChange shown before price boundary", detailedHtml.indexOf("An all-in ask at or below") < detailedHtml.indexOf("Read-only price check"));
  check("S16 supported-value basis from lazy-loaded detail, as display label", detailedHtml.includes("Exact completed sales of this card") && !detailedHtml.includes("DIRECT_EXACT_SOLD"));
  const verifyDetail = detailData(items[1]);
  check("S16b VERIFY fixture is internally consistent", verifyDetail.opportunity.valueIntelligence.basis !== "DIRECT_EXACT_SOLD" && !/backed by trusted exact/i.test(verifyDetail.opportunity.valueIntelligence.explanation));
  const visibleText = markup => markup.replace(/<[^>]+>/g, " ");
  const verifyDetailedHtml = api.markupForView(api.viewFromSnapshot(snapshot, items[1].id, "ready", { [items[1].id]: verifyDetail }));
  check("S16c no raw server enum codes in rendered decision text", [detailedHtml, verifyDetailedHtml, passHtml].every(markup => !/\b[A-Z]{2,}(?:_[A-Z0-9]+)+\b/.test(visibleText(markup))));
  check("S16d unknown enums fall back to neutral sentence case", api.humanize("PARTIAL_CONTEXT") === "Partial context");
  // Saved decision made under earlier rules beside a current-rule price check: labelled, never re-scored.
  const earlierItem = item("EBAY-QA-EARLIER-004", {}, {
    decisionRules: { savedPolicyVersion: "profitability-margin-of-safety-v1.1", currentPolicyVersion: "profitability-margin-of-safety-v1.2-expected-loss",
      decidedUnderEarlierRules: true, decidedAt: "2026-10-06T23:54:50Z", savedDecisionRescored: false, label: "Decided under earlier rules",
      disclosure: "Decided on Oct 6, 2026 under earlier rules. This saved decision, its Max Buy and its receipt are kept exactly as they were made. Today's rules can give a different result at the same price; any analysis under today's rules is shown separately." }
  });
  const earlierDetail = detailData(earlierItem);
  earlierDetail.priceIntelligence = { ...earlierDetail.priceIntelligence, rulesBasis: "CURRENT_RULES",
    rulesDisclosure: "This price analysis uses today's rules, which give PASS at the saved price. The saved decision (WATCH) is kept as it was made; it may have been decided under earlier rules or earlier evidence.",
    transitions: [{ allInAskCents: 60800, recommendation: "WATCH" }] };
  const earlierSnapshot = snapshotFor([...items, earlierItem]);
  const earlierHtml = api.markupForView(api.viewFromSnapshot(earlierSnapshot, earlierItem.id, "ready", { [earlierItem.id]: earlierDetail }));
  check("S20 a saved decision under earlier rules is labelled with its original date, verdict unchanged",
    /data-ffv3-earlier-rules[^>]*>Decided under earlier rules/.test(earlierHtml) && earlierHtml.includes("Decided on Oct 6, 2026 under earlier rules")
      && /data-ffv3-section="verdict"[\s\S]*?data-verdict="watch"/.test(earlierHtml));
  check("S21 the current-rule price check says it uses today's rules and that the saved decision is not changed",
    /data-ffv3-price-rules[^>]*>[^<]*today(?:'|&#0?39;)s rules[^<]*The saved decision above was made under earlier rules and is not changed\./.test(earlierHtml));
  check("S22 a decision under today's rules carries no earlier-rules label",
    !detailedHtml.includes("data-ffv3-earlier-rules") && !detailedHtml.includes("data-ffv3-rules-disclosure"));
  check("S16e V3 Evaluate action is marked for shell de-duplication", /data-ffv3-evaluate/.test(html) && /function reconcileEvaluateAction/.test(source));

  const failed = api.markupForView(api.viewFromSnapshot(snapshot, items[0].id, "failed", {}));
  check("S17 partial evidence failure keeps verdict/economics/next action", failed.includes("data-ffv3-evidence-unavailable") && failed.includes('data-ffv3-section="economics"') && failed.includes('data-ffv3-section="next-action"'));

  const emptyHtml = api.markupForView(api.viewFromSnapshot(snapshotFor([]), "", "ready", {}));
  check("S18 empty state shows four-checks first-decision panel", emptyHtml.includes('data-ffv3-state="empty"') && (emptyHtml.match(/<li><b>0[1-4]<\/b>/g) || []).length === 4);

  const loading = api.loadingMarkup();
  check("S19 loading is skeleton-shaped and never first-use", loading.includes('data-ffv3-skeleton="dossier"') && loading.includes('data-ffv3-skeleton="ledger"') && !/first card|first decision|four checks/i.test(loading));

  const e401 = api.errorMarkup({ status: 401, code: "AUTH_REQUIRED" }, "/production-auth.html");
  const e403 = api.errorMarkup({ status: 403, code: "SEAT", reason: "BETA_FULL" }, "/x");
  const e403b = api.errorMarkup({ status: 403, code: "SEAT", reason: "NOT_ADMITTED" }, "/x");
  const e5xx = api.errorMarkup({ status: 503, code: "UPSTREAM_UNAVAILABLE", correlationId: "corr-123" }, "/x");
  const offline = api.errorMarkup({ code: "CUSTOMER_API_NOT_CONFIGURED" }, "/x");
  check("S20 401 shows sign-in", e401.includes('data-ffv3-state-panel="401"') && e401.includes("Sign in securely"));
  check("S21 403 seat uses existing NOT_ADMITTED / BETA_FULL messaging", e403.includes("Beta full: the FlipForge Private Beta has no open seats right now.") && e403b.includes("Not admitted: your invitation is active"));
  check("S22 5xx shows load failure + Retry + correlation id", e5xx.includes("data-ffv3-refresh") && e5xx.includes("corr-123") && e5xx.includes(">Retry<"));
  check("S23 bridge disabled: offline, no sample data", offline.includes("Decision data is offline.") && !offline.includes("data-ffv3-select"));
  check("S24 error/loading states carry no first-use content", [e401, e403, e5xx, offline, loading].every(markup => !/Evaluate your first card|four checks/i.test(markup)));

  /* ---------------- P: production-shaped governed authority ---------------- */
  const prod = productionShapedItem();
  const prodSnapshot = snapshotFor([prod, ...items]);
  const prodView = api.viewFromSnapshot(prodSnapshot, PRODUCTION_SHAPED_ID, "ready", { [PRODUCTION_SHAPED_ID]: detailData(prod) });
  const prodHtml = api.markupForView(prodView);
  const prodDossier = prodHtml.slice(prodHtml.indexOf('data-ffv3-section="dossier"'), prodHtml.indexOf('data-ffv3-section="ledger"'));
  const prodText = visibleText(prodDossier).replace(/\s+/g, " ");
  const prodModel = api.decisionModel(prod, null);
  check("P01 the saved decision carries 62 exact sales, separately from current saved sales",
    /data-ffv3-decision-evidence[\s\S]*?Exact sales used for this decision[\s\S]*?62 exact sales/.test(prodDossier));
  check("P02 current saved sales (40) shown separately, never as the decision evidence",
    /data-ffv3-current-sales[\s\S]*?Current saved sales[\s\S]*?<dd>40<\/dd>/.test(prodDossier)
      && !/data-ffv3-decision-evidence[\s\S]{0,400}?\b40 exact comp/.test(prodDossier) && prodDossier.includes("data-ffv3-evidence-differs"));
  check("P03 decision evidence precedes current saved sales", prodDossier.indexOf("data-ffv3-decision-evidence") < prodDossier.indexOf("data-ffv3-current-sales"));
  const prodRow = (prodHtml.match(new RegExp(`data-ffv3-select="${PRODUCTION_SHAPED_ID}"[\\s\\S]*?</button>`)) || [""])[0];
  check("P04 ledger row shows decision comps (62), not current saved sales (40)", /data-ffv3-row-evidence="decision"[\s\S]*?Exact sales at decision<\/small><b>62</.test(prodRow) && !/Saved sales<\/small><b>40/.test(prodRow));
  check("P05 governed confidence/risk win over item-level values", prodModel.confidence === 83 && prodModel.risk === 70
    && /Confidence score[\s\S]*?<strong>83\/100<\/strong>/.test(prodDossier) && /Risk score[\s\S]*?<strong>70\/100<\/strong>/.test(prodDossier)
    && !/<strong>55<\/strong>/.test(prodDossier) && !/<strong>20<\/strong>/.test(prodDossier));
  const noSnapshot = api.decisionModel({ ...prod, recommendationSource: "BASE_SMART_OPPORTUNITY", governedDecision: { available: false, status: "NO_GOVERNED_SNAPSHOT" } }, null);
  check("P06 without a governed snapshot, item-level confidence/risk are the fallback", noSnapshot.confidence === 55 && noSnapshot.risk === 20 && noSnapshot.decisionEvidenceCount === null);
  check("P07 no structured exclusion count invented from reason prose",
    !prodDossier.includes("data-ffv3-excluded") && !/Excluded evidence/.test(prodDossier)
      && (prodText.match(/438/g) || []).length === 1 && !/near-match/.test(source));
  check("P08 governed WATCH shown; no BUY verdict rendered for this decision", /data-ffv3-section="verdict"[\s\S]*?data-verdict="watch"/.test(prodDossier) && !/data-verdict="buy"/.test(prodDossier));
  check("P09 no fake zero: no $0, no '0 comps', no '0 ROI'", !/\$0(?![\d,])/.test(prodText) && !/\b0 (?:exact )?comps?\b/i.test(prodText) && !/ROI 0(?:\.0)?%/.test(prodText));
  check("P10 modeled economics labelled 'Modeled estimate' with negative values intact", prodDossier.includes(">Modeled estimate<") && prodText.includes("-$55.20") && prodText.includes("-$97.79") && prodText.includes("-$151.16"));
  check("P11 ⑧ lifecycle: latest governed decision, 2 immutable snapshots, versions, observation, price change",
    /data-ffv3-section="lifecycle"/.test(prodDossier) && /data-ffv3-lifecycle-evaluated[\s\S]*?Oct 6, 2026, 11:54 PM UTC/.test(prodDossier)
      && /data-ffv3-lifecycle-count[\s\S]*?2 immutable snapshots/.test(prodDossier)
      && /data-ffv3-lifecycle-versions[^>]*>Snapshot v7\.00\+v14\.83\+v16\.05\+v16\.06 · Receipt v1\.4\.0/.test(prodDossier)
      && prodText.includes("No price change") && prodText.includes("On your watchlist"));
  check("P12 ⑧ lifecycle never fabricates per-snapshot history", !/snapshot (?:1|2) of|previous decision|earlier decision was/i.test(prodText) && !/\/api\/v1\/lifecycle/.test(source));
  const noSnapshotHtml = api.dossierMarkup({ ...noSnapshot }, "ready");
  check("P13 ⑧ lifecycle without a governed snapshot says so and invents no count", noSnapshotHtml.includes("No governed snapshot recorded") && /data-ffv3-lifecycle-count[\s\S]*?Not established/.test(noSnapshotHtml));
  const analytics = prodHtml.slice(prodHtml.indexOf('data-ffv3-section="analytics"'));
  check("P14 ⑨ analytics sits after the ledger + dossier layout", prodHtml.indexOf('data-ffv3-section="analytics"') > prodHtml.indexOf('data-ffv3-section="ledger"') && prodHtml.indexOf('data-ffv3-section="analytics"') > prodHtml.indexOf('data-ffv3-section="dossier"'));
  const mixCount = verdict => Number((analytics.match(new RegExp(`data-verdict-count="${verdict}">[\\s\\S]*?<b>(\\d+)</b>`)) || [])[1]);
  check("P15 ⑨ verdict counts equal the server verdicts returned", mixCount("watch") === 2 && mixCount("verify") === 1 && mixCount("pass") === 1 && mixCount("buy") === 0,
    ["buy", "watch", "verify", "pass"].map(v => `${v}:${mixCount(v)}`).join(" "));
  check("P16 ⑨ analytics has no ranking, priority, urgency, top-opportunity or trend language",
    !/\b(?:rank|ranking|priority|urgent|urgency|top opportunit|best deal|trend|hot)\b/i.test(visibleText(analytics)));
  check("P17 primary next step is governed nextAction, not guessed browser advice",
    /data-ffv3-key-unknown[^>]*><span>Next step<\/span> Track the listing and wait for a better price or stronger evidence\./.test(prodDossier));
  check("P18 long governed reason is clamped behind an accessible disclosure", /class="ffv3-reason is-clamped"/.test(prodDossier) && /data-ffv3-reason-toggle aria-expanded="false" aria-controls="ffv3-reason-/.test(prodDossier));
  check("P19 dossier ends with ⑧ lifecycle after ⑦ next action", prodDossier.indexOf('data-ffv3-section="next-action"') < prodDossier.indexOf('data-ffv3-section="lifecycle"'));
  check("P20 no transaction affordances", !/buy now|place bid|checkout|make offer|add to cart/i.test(prodText));
  /* Buyer clarity: display-only math; the governed verdict and evidence remain authoritative. */
  check("B01 WATCH lead shows precise cents and no rounded Max Buy",
    html.includes("data-ffv3-price-signal") && html.includes("$31.21 more than your modeled Max Buy")
    && html.includes("<dt>All-in ask</dt><dd>$640.00</dd>")
    && html.includes("<dt>Modeled Max Buy</dt><dd>$608.79</dd>")
    && !html.includes("<dt>Value gap</dt>"));
  /* Financial transparency (Oct 9): wording and emphasis only; no browser-derived cost components. */
  check("F01 amount over Max Buy is labelled as an overpayment and marked negative",
    html.includes('data-ffv3-delta="over"><dt>Over your Max Buy</dt><dd>$31.21</dd>')
    && !html.includes("Above Max Buy")
    && /\.ffv3-fact\[data-ffv3-delta="over"\] dd \{ color: var\(--ffv3-pass\)/.test(css)
    && /\.ffv3-price-signal\[data-ffv3-over-max\] strong \{ color: var\(--ffv3-pass\)/.test(css));
  check("F02 sale value is labelled as before costs, with a qualitative note and no invented cost figures",
    html.includes("<dt>Exact-sale value (before costs)</dt>") && html.includes("data-ffv3-cost-note")
    && !/data-ffv3-cost-note>[^<]*\$\d/.test(html) && !/data-ffv3-cost-note>[^<]*\d+(\.\d+)?%/.test(html));
  check("F03 score direction legend uses engine definitions and keeps server values",
    html.includes("data-ffv3-score-legend") && html.includes("Higher risk means a greater chance of losing money.")
    && /Risk score[\s\S]*?<strong>70\/100<\/strong>/.test(prodDossier));
  check("B02 evidence preview comes directly after economics, ahead of deeper analysis",
    html.includes("data-ffv3-evidence-preview") && html.includes("12 exact sales used for this saved decision")
    && html.indexOf("data-ffv3-evidence-preview") < html.indexOf("data-ffv3-section=\"why\"")
    && html.indexOf("data-ffv3-evidence-preview") < html.indexOf("Estimated profit after costs"));
  check("B03 preview does not invent exclusions or mix current with snapshot sales",
    prodDossier.includes("62 exact sales used for this saved decision")
    && prodDossier.includes("Which sales were left out, and why, is not shown in this view yet")
    && !prodDossier.includes("438 excluded from current saved sales"));
  check("B04 negative outcome explicitly marked and scenario names understandable",
    html.includes('data-outcome="negative"') && html.includes("Downside scenario")
    && html.includes("Base case") && html.includes("Cautious case")
    && /\.ffv3-modeled-row\[data-outcome="negative"\] strong/.test(css));
  check("B04b saved next action is visible ahead of economics and sourced from the saved decision",
    html.indexOf("<span>Next step</span>") > html.indexOf("ffv3-verdict-line")
    && html.indexOf("<span>Next step</span>") < html.indexOf("data-ffv3-section=\"economics\"")
    && html.includes("Track the listing and wait for a better price or stronger evidence."));
  check("B05 scaled model scores visible but no invented high/moderate rating",
    html.includes("82/100") && html.includes("35/100")
    && !/Confidence:\s*High|Risk:\s*Moderate/i.test(html));
  check("B06 user interface has no developer ordering text or unconditional buy command",
    !html.includes("Server order preserved") && !html.includes("Buy at $609 or less"));
  check("B07 verify cannot invent a supported value, Max Buy, or price gap",
    verifyDossier.includes("<dt>Modeled Max Buy</dt><dd>—</dd>")
    && !verifyDossier.includes("data-ffv3-price-signal")
    && verifyDossier.includes("Exact-sale count") === false);


  check("S25 G1 contract detection", api.isG1Contract({ data: { governedDecisionReadModelVersion: G1 } }) && !api.isG1Contract({ data: {} }));
  check("S26 renderer source performs no sort/rank on items", !/\.sort\s*\(|\.toSorted\s*\(|\.reverse\s*\(/.test(source));
  check("S27 renderer fetches only allowlisted endpoints", (() => {
    const literals = [...source.matchAll(/["'`](\/api\/v1\/[^"'`$]*)/g)].map(match => match[1]);
    const allowed = new Set(["/api/v1/health", "/api/v1/dashboard", "/api/v1/opportunities", "/api/v1/opportunities/"]);
    return literals.length >= 4 && literals.every(literal => allowed.has(literal)) && /function allowlisted/.test(source) && /method: "GET"/.test(source) && !/method: "(?:POST|PUT|PATCH|DELETE)"/.test(source);
  })());
  check("S28 browser computes no verdict/Max Buy/profitability", !/maximumBuyPriceCents\s*=|recommendation\s*=\s*["'](?:BUY|WATCH|VERIFY|PASS)/.test(source) && !/profitabilityCappedBuy\s*=(?!=)/.test(source));
  check("S29 V3 is the default, with the ?dashboard=v2 and stored v2 opt-outs, disable switch and G1 gate", source.includes('if (choice === "v2") return false;') && source.includes('getItem(RENDERER_KEY) !== "v2"') && source.includes('"flipforge.dashboard.renderer"') && source.includes("window.FlipForgeDashboardV3Disabled") && /!isG1Contract\(dashboard\) \|\| !isG1Contract\(opportunities\)/.test(source));
  check("S30 pre-G1 falls back to V2", /function fallBackToV2[\s\S]*FlipForgeDashboardRenderer = "v2"[\s\S]*FlipForgeDashboardV2Reload/.test(source));
  check("S31 Re-evaluate uses the normal Evaluate path", /href="#\/evaluate" data-ffv3-action="re-evaluate"/.test(source) && !/\/api\/v1\/evaluations/.test(source));

  const cssRules = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blueish = [...cssRules.matchAll(/#([0-9a-f]{6})\b/gi)].map(match => match[1]).filter(hex => {
    const [r, g, b] = [0, 2, 4].map(index => parseInt(hex.slice(index, index + 2), 16));
    return b > r + 40 && b > g + 20;
  });
  check("C01 CSS: no gradients, no blue, no neon", !/gradient\(/i.test(cssRules) && !/\b(?:blue|cyan|magenta|aqua|fuchsia)\b/i.test(cssRules) && blueish.length === 0, blueish.join(","));
  check("C02 CSS: Geist Sans", /font-family:\s*"Geist Sans"/.test(css));
  check("C03 CSS: confidence bar gold, other factor bars silver", /\.ffv3-bar-fill\s*\{[^}]*var\(--ffv3-silver\)/.test(css) && /data-tone="gold"\]\s*\.ffv3-bar-fill\s*\{[^}]*var\(--ffv3-gold\)/.test(css));
  check("C04 CSS: desktop 34% ledger + sticky dossier, mobile dossier first", /min-width:\s*1200px[\s\S]*minmax\(\d+px,\s*34%\)[\s\S]*position:\s*sticky/.test(css) && /grid-template-areas:\s*"dossier"\s*"ledger"/.test(css));
  const contrast = (foreground, background) => {
    const luminance = hex => {
      const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
        .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const [a, b] = [luminance(foreground), luminance(background)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  const token = name => (css.match(new RegExp(`--ffv3-${name}:\\s*(#[0-9a-f]{6})`, "i")) || [])[1];
  const ratios = ["buy", "watch", "verify", "pass"].map(name => [name, contrast(token(name), token("panel")), contrast(token(name), token("root"))]);
  const brandTokens = { white: "#ffffff", silver: "#888f98", gold: "#d4af37", "deep-gold": "#b8860b", line: "#2a2e33" };
  check("C06 locked Brand Sheet v2.1 token values", Object.entries(brandTokens).every(([name, value]) => (token(name) || "").toLowerCase() === value)
    && !/#d4b16a|#b8913d|#f3f1ec|#b9bdc3|#8f939a|#141414|#1c1c1c/i.test(cssRules));
  const inRange = (hex, low, high) => { const value = parseInt(hex.slice(1), 16); return value >= parseInt(low, 16) && value <= parseInt(high, 16); };
  check("C07 black-first surface (root #000000–#0A0B0D, panels #0B0D10–#121418)", inRange(token("root"), "000000", "0a0b0d") && inRange(token("panel"), "0b0d10", "121418") && inRange(token("inset"), "0b0d10", "121418"));
  check("C08 heading weights: verdict Black 52/54, card title Bold 26 (owner-selected treatment C), page heading Bold+",
    /\.ffv3-verdict-word\s*\{[^}]*font-size:\s*52px;[^}]*line-height:\s*54px;[^}]*font-weight:\s*900/.test(cssRules)
    && /\.ffv3-dossier-title\s*\{[^}]*font-size:\s*26px;[^}]*font-weight:\s*700/.test(cssRules)
    && /\.ffv3-command-title h1\s*\{[^}]*font-weight:\s*(?:700|800|900)/.test(cssRules));
  check("C10 treatment C: decision hero (verdict + economics) on hero token with gold rule, key uncertainty gold-ruled, compact ruled facts",
    inRange(token("hero"), "0b0d10", "121418")
    && /\[data-ffv3-section="verdict"\][^{]*\{[^}]*border-top:\s*2px solid var\(--ffv3-gold\)/.test(cssRules)
    && /\.ffv3-key-unknown\s*\{[^}]*border-left:\s*2px solid var\(--ffv3-gold\)/.test(cssRules)
    && /\.ffv3-why-grid > \.ffv3-fact, \.ffv3-lifecycle-grid > \.ffv3-fact, \.ffv3-analytics-grid > \.ffv3-fact\s*\{[^}]*border-top/.test(cssRules));
  check("C09 no mid-word breaking on values", !/overflow-wrap:\s*anywhere|word-break:\s*break-all/.test(cssRules));
  check("C05 semantic colors meet WCAG AA on the V3 black surface", ratios.every(([, panel, charcoal]) => panel >= 4.5 && charcoal >= 4.5), ratios.map(([name, panel]) => `${name}:${panel.toFixed(2)}`).join(" "));

  check("V01 V2 stand-down guard present in every V2 render path", (v2.match(/if \(window\.FlipForgeDashboardRenderer === "v3"\) return;/g) || []).length >= 4);
  check("V02 V2 stays available as the fallback (not deleted)", /data-commercial-dashboard-v2/.test(v2) && /queueMicrotask\(apply\)/.test(v2));
  check("V03 production guard recognizes V3 root", guard.includes('main.querySelector("[data-decision-dashboard-v3]")'));
  check("V04 build injects V3 before V2", /injectDashboardV3\(appIndex\);\s*\ninjectCommercialDashboard\(appIndex\);/.test(build));
  // The route-ownership repair layer is retired: owners drop late responses themselves, so no script re-renders V3.
  check("V05 no route-ownership repair layer can replace the V3 dashboard root", !pages.includes("customer-route-ownership-v1.js"));
  check("V07 guided mode suppresses only the launcher, only while V3 renders the Dashboard (renderer claim + kill switch + V3 root)",
    /function dashboardV3Active\(\)\s*\{[^}]*routeName\(\) === "dashboard"[^}]*window\.FlipForgeDashboardRenderer === "v3"[^}]*!window\.FlipForgeDashboardV3Disabled[^}]*#main-content \[data-decision-dashboard-v3\]/.test(guided)
    && /markup = dashboardV3Active\(\) \? "" : '<button type="button" class="ff-guide-launcher" data-guide-open>Guide me<\/button>';/.test(guided)
    && (guided.match(/dashboardV3Active\(\)/g) || []).length === 2);
  check("C11 mobile section headings wrap (no clipping) below 560px", /@media \(max-width: 560px\)[\s\S]*\.ffv3-section-head h2, \.ffv3-section-head h3 \{ white-space: normal; \}/.test(cssRules));
  check("V06 guided mode reads V3 tracked count", guided.includes("[data-decision-dashboard-v3][data-ffv3-tracked]"));

  for (const line of passes) console.log(`PASS ${line}`);
  for (const line of failures) console.log(`FAIL ${line}`);
  console.log(`Dashboard V3 static contract: ${passes.length}/${passes.length + failures.length} passed.`);
  if (failures.length) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runChecks();
