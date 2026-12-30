import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const source = fs.readFileSync(new URL("../saas-prototype/customer-discovery.js", import.meta.url), "utf8");

const checks = [
  ["successful candidate searches clear the exact-card input", 'state.draft = { exactCardQuery: "", targetMaxBuy: "", limit: String(draft.limit) };'],
  ["the reset only happens when candidates were returned", "if (state.data.candidateCount > 0)"],
  ["the selected result limit is preserved", 'limit: String(draft.limit)'],
  ["submitted values are retained before the request for retry/error correction", 'state.draft = { exactCardQuery: draft.exactCardQuery, targetMaxBuy: draft.targetMaxBuy, limit: String(draft.limit) };'],
  ["a search whose sold prices are still loading asks again by itself", "schedulePricesRetry(draft, searchSerial, 0);"],
  ["the price retry is limited", "if (attempt >= PRICES_LOADING_RETRY_LIMIT)"],
  ["a newer search or a new card always wins over a price retry", "if (searchSerial !== state.discoverSerial || !state.data || !discoverOwnsSurface()) return;"],
  ["the list never changes while a listing is being evaluated", "if (state.evaluatingIndex >= 0) return;"],
];

let failures = 0;
for (const [label, needle] of checks) {
  if (!source.includes(needle)) {
    failures += 1;
    console.error(`FAIL: ${label}`);
  } else {
    console.log(`PASS: ${label}`);
  }
}

try {
  new Function(source);
  console.log("PASS: customer-discovery.js parses as JavaScript");
} catch (error) {
  failures += 1;
  console.error(`FAIL: customer-discovery.js syntax: ${error.message}`);
}

// Exercise the real Discover request, retry, and filter handlers offline. Only the
// transport and DOM rendering boundary are replaced; production exports are unchanged.
const window = { location: { hash: "#/discover" }, setTimeout() {} };
class FormData {
  constructor(form) { this.form = form; }
  get(name) { return this.form.elements.namedItem(name)?.value; }
}
vm.runInNewContext(source.replace("  window.FlipForgeCustomerDiscovery = Object.freeze({",
  `  window.testHooks = { state, runDiscover, search, refreshResults, refreshPrices, bindPriceLimit, priceLimitPanel,
    resetWorkspace, setRequest(fn) { request = fn; }, setRenderer(fn) { renderCurrent = fn; } };
  window.FlipForgeCustomerDiscovery = Object.freeze({`), { window, FormData });
const h = window.testHooks;
const item = (ask, complete = true, quality = "EXACT_MATCH") => ({
  allInAskCents: ask, allInCostComplete: complete, matchQuality: quality,
  evaluationEligible: true, activeListingOnly: true, completedSaleEvidence: false,
  transactionAuthority: false
});
const items = [item(5000), item(15000), item(5000, false), item(5000, true, "REVIEW")];
const requests = [];
h.setRequest(async (path, options) => {
  requests.push(options.body.targetMaxBuyCents);
  return { correlationId: "test", payload: {
    meta: { contractVersion: "1.0", engineVersion: "test", authority: "Smart Opportunity",
      gradingAuthority: "Existing PSA intelligence", correlationId: "test" },
    data: { kind: "discover", readOnly: true, items, candidateCount: items.length,
      discoveryPersisted: false, evaluationRequiredToSave: true,
      activeListingsAreCompletedSaleEvidence: false, transactionAuthority: false,
      tenantOwnedPersistenceCreated: false, tenantOwnershipCreatedOnlyByEvaluation: true,
      tenantIsolation: { enforced: true, defaultAccess: "DENY" },
      provider: { providerCredentialsExposed: false, customerCanConfigureProvider: false },
      soldEvidenceRefresh: { inProgress: requests.length === 1 } }
  }};
});
let input, cards, clear, status;
const fields = Object.fromEntries(["exactCardQuery", "targetMaxBuy", "limit"].map(name => [name, { value: "" }]));
const form = { elements: { namedItem: name => fields[name] } };
h.state.main = { querySelector: selector => selector === "[data-price-limit]" ? input :
  selector === "[data-customer-discovery-form]" ? form : null };
h.setRenderer(() => {
  input = null;
  if (!h.state.data) return;
  cards = items.map((_, index) => ({ dataset: { priceIndex: String(index) } }));
  status = {};
  const events = {};
  const results = {
    querySelectorAll: () => cards,
    querySelector: selector => selector === "[data-price-count]" ? status :
      { addEventListener: (_, callback) => { clear = callback; } }
  };
  input = { value: h.priceLimitPanel().match(/data-price-limit value="([^"]*)"/)[1],
    dataset: {}, closest: () => results, setAttribute() {}, focus() {},
    addEventListener: (event, callback) => { events[event] = callback; },
    edit(value) { this.value = value; events.input(); } };
  h.bindPriceLimit(h.state.main);
});
const draft = { exactCardQuery: "test card #1 PSA 10", targetMaxBuy: "200", targetMaxBuyCents: 20000, limit: 25 };
const visible = () => cards.map(card => !card.hidden);
const verify = (label, fn) => {
  try { fn(); console.log("PASS: " + label); }
  catch (error) { failures++; console.error("FAIL: " + label + ": " + error.message); }
};
await h.runDiscover(draft);
const serial = h.state.discoverSerial;
verify("initial submitted budget filters exact, cost-complete listings", () => {
  assert.equal(input.value, "200");
  assert.deepEqual(visible(), [true, true, false, false]);
});
input.edit("100");
await h.refreshPrices(draft, serial, 1);
verify("edited budget survives automatic price refresh", () => {
  assert.equal(input.value, "100");
  assert.deepEqual(visible(), [true, false, false, false]);
  assert.equal(requests.at(-1), 20000);
});
clear();
await h.refreshPrices(draft, serial, 2);
verify("cleared budget survives automatic price refresh", () => {
  assert.equal(input.value, "");
  assert.deepEqual(visible(), [true, true, true, true]);
});
input.edit("75");
h.refreshResults();
await new Promise(setImmediate);
verify("same-search refresh through owner search preserves the local filter", () => {
  assert.equal(input.value, "75");
  assert.equal(requests.at(-1), 20000);
  assert.deepEqual(visible(), [true, false, false, false]);
});
clear();
h.refreshResults();
await new Promise(setImmediate);
verify("manual refresh also preserves a cleared limit", () => assert.equal(input.value, ""));
fields.exactCardQuery.value = draft.exactCardQuery;
fields.targetMaxBuy.value = "125";
fields.limit.value = "25";
await h.search(form);
verify("new search uses its own submitted budget", () => assert.equal(input.value, "125"));
const currentInput = input;
await h.refreshPrices(draft, serial, 3);
verify("stale retry cannot replace the current filter", () => assert.equal(input, currentInput));
h.resetWorkspace();
verify("new-card reset clears local filter", () => assert.equal(h.state.resultsPriceLimit, ""));

if (failures) process.exit(1);
console.log("Discover search reset and budget retention assurance passed.");
