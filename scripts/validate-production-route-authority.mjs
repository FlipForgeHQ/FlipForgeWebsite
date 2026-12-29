import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

const index = read("saas-prototype/index.html");
const hook = read("saas-prototype/staging-route-hook.js");
const lifecycle = read("saas-prototype/customer-lifecycle.js");
const management = read("saas-prototype/customer-management.js");
const decision = read("saas-prototype/decision-intelligence-v1.js");
const dashboardGuard = read("saas-prototype/production-dashboard-guard.js");
const commercialDashboard = read("saas-prototype/commercial-dashboard-v2.js");
const opportunities = read("saas-prototype/customer-opportunities.js");
const opportunitiesBridge = read("saas-prototype/customer-opportunities-bridge.js");
const discovery = read("saas-prototype/customer-discovery.js");
const saveFlow = read("saas-prototype/customer-save-flow-v1.js");
const betaFlow = read("saas-prototype/beta-customer-flow-v2.js");

const results = [];
const check = (name, condition) => results.push({ name, passed: Boolean(condition) });

const requiredScripts = [
  "production-dashboard-guard.js",
  "commercial-dashboard-v2.js",
  "staging-evaluation.js",
  "customer-opportunities.js",
  "customer-opportunities-bridge.js",
  "customer-compare.js",
  "customer-lifecycle.js",
  "customer-management.js",
  "customer-portfolio.js",
  "customer-export.js",
  "customer-discovery.js",
  "customer-forge-heat.js",
  "customer-market-view.js",
  "customer-entitlements.js",
  "decision-intelligence-v1.js",
  "staging-route-hook.js"
];

// commercial-dashboard-v2.js is added to the production app by the build (scripts/build-identity-client.mjs), not
// written into the source index.html. CI runs this check after that build, where the tag is present; run on its own,
// before the build, the check confirms the build will add it instead of reporting a false failure.
const build = read("scripts/build-identity-client.mjs");
const injectedAtBuild = {
  "commercial-dashboard-v2.js": build.includes(`const commercialDashboardScriptTag = '<script src="commercial-dashboard-v2.js"></script>';`)
    && build.includes("injectCommercialDashboard(appIndex);")
};

for (const script of requiredScripts) {
  check(`production app retains ${script}`, index.includes(`<script src="${script}"></script>`) || injectedAtBuild[script] === true);
}

check("Dashboard has a dedicated production prototype guard", dashboardGuard.includes("PRODUCTION_HOST") && dashboardGuard.includes("[data-commercial-dashboard-v2]") && dashboardGuard.includes("[data-production-dashboard-guard]"));
check("Commercial Dashboard fails closed when bridge is unavailable", commercialDashboard.includes("CUSTOMER_API_NOT_CONFIGURED") && commercialDashboard.includes("bridgeEnabled") && commercialDashboard.includes('credentials: "same-origin"'));
check("Commercial Dashboard validates Smart Opportunity authority", commercialDashboard.includes('meta.authority === "Smart Opportunity"') && commercialDashboard.includes('meta.gradingAuthority === "Existing PSA intelligence"'));
check("Discover is routed to the dedicated customer adapter", hook.includes('route === "discover"') && hook.includes("discoveryAdapter.render(main)"));
check("Discover releases the evaluation lock before opening saved Card Intelligence", discovery.includes('state.evaluatingIndex = -1;\n      window.location.hash = `#/opportunities/${encodeURIComponent(result.payload.data.opportunityId)}`;'));
check("Discover clears any stale evaluation lock whenever the route is rendered again", discovery.includes('async function render(main) {\n    state.main = main;\n    state.evaluatingIndex = -1;'));
check("Evaluate uses the shared customer renderer", hook.includes('route === "evaluate"') && hook.includes("evaluationAdapter.renderCustomer(main)"));
check("Saved Decisions / Card Intelligence uses the production opportunity bridge", hook.includes("FlipForgeCustomerOpportunitiesBridge || window.FlipForgeCustomerOpportunities") && hook.includes('route === "opportunities" && renderOpportunityRoute(id)'));
check("Opportunity detail renderer validates exact requested ids", opportunities.includes("state.requestedId") && opportunities.includes("/api/v1/opportunities/${encoded}") && opportunities.includes("SAFE_ID"));
check("Opportunity bridge does not require staging diagnostics in production", opportunitiesBridge.includes("const stagingAdapter = window.FlipForgeStagingReadAdapter") && opportunitiesBridge.includes("const customerAdapter = window.FlipForgeCustomerOpportunities") && !opportunitiesBridge.includes("if (!stagingAdapter || !customerAdapter) return"));
// The saved decision page's owner renders the explain action as the exact Evidence link (consolidation, Nov 3 2026).
const savedDecisionOwner = fs.readFileSync(new URL("../saas-prototype/customer-opportunities.js", import.meta.url), "utf8");
check("Understand decision CTA is present in the customer beta flow", savedDecisionOwner.includes("data-ff-show-why") && savedDecisionOwner.includes("Understand this decision →"));
check("All saved-decision explain actions deterministically open the exact Evidence Center", savedDecisionOwner.includes('data-ff-show-why data-ff-native-evidence-link="" href="#/evidence/${id}"') && saveFlow.includes("function openDecisionEvidence()") && saveFlow.includes("function isGuidedExplainAction(button)") && saveFlow.includes('[data-guide-action]') && saveFlow.includes("Show me what is missing") && saveFlow.includes("I understand this decision") && saveFlow.includes("event.stopImmediatePropagation()") && saveFlow.includes('window.location.hash = `#/evidence/${encodeURIComponent(id)}`'));
check("Tracking route is owned by lifecycle adapter", lifecycle.includes('const ROUTES = new Set(["tracking", "alerts"])') && hook.includes("lifecycleAdapter.handles(route)"));
check("Tracking lifecycle reads/writes stay server-owned", lifecycle.includes('"/api/v1/lifecycle"') && lifecycle.includes('/api/v1/lifecycle/${') && lifecycle.includes('credentials: "same-origin"'));
check("Portfolio has a dedicated customer adapter before generic lifecycle handling", hook.includes('route === "portfolio"') && hook.indexOf('route === "portfolio"') < hook.indexOf("lifecycleAdapter.handles(route)"));
check("Alerts has a server-owned lifecycle path", lifecycle.includes('"alerts"') && lifecycle.includes('"/api/v1/alerts"'));
check("PSA Advisor is owned by customer management", management.includes('"psa-advisor"') && hook.includes("managementAdapter.handles(route)") && management.includes('/api/v1/psa-advisor/${encoded}'));
check("Evidence is owned by customer management", management.includes('"evidence"') && management.includes('/api/v1/evidence/${encoded}'));
check("Compare is routed to the dedicated customer adapter", hook.includes('route === "compare"') && hook.includes("compareAdapter.render(main"));
check("Forge Heat is routed to the dedicated customer adapter", hook.includes('route === "forge-heat"') && hook.includes("forgeHeatAdapter.render(main)"));
check("Market View is routed to the dedicated customer adapter", hook.includes('route === "market-view"') && hook.includes("marketViewAdapter.render(main)"));
check("Audit Export is routed through the customer export adapter", hook.includes("exportAdapter.handles(route)") && hook.includes("exportAdapter.render(main, id)"));
check("Account / Plan & Usage is routed to customer entitlements", hook.includes('route === "account"') && hook.includes("entitlementsAdapter.render(main)"));
check("Decision Intelligence production host cannot fall back to prototype rows", decision.includes("if (productionHost())") && decision.includes('state.source = "error"') && decision.includes('state.source = "prototype"'));
check("Decision Intelligence validates Smart Opportunity authority", decision.includes('meta.authority === "Smart Opportunity"'));
check("Decision Intelligence validates PSA authority", decision.includes('meta.gradingAuthority === "Existing PSA intelligence"'));
check("Customer route hook has no transaction action", !/buy now|place bid|execute purchase/i.test(hook));

const sourceRoutes = [
  "dashboard",
  "discover",
  "evaluate",
  "opportunities",
  "tracking",
  "alerts",
  "portfolio",
  "forge-heat",
  "market-view",
  "decision-intelligence",
  "compare",
  "psa-advisor",
  "evidence",
  "export",
  "account"
];

// Every route stays reachable from an app page's navigation. The Private Beta page (index.html) lists only the founder's
// beta menu (Nov 3 2026); Evaluate, Market View, Decision Intelligence and the advanced tools are listed by customer.html.
const customerIndex = read("saas-prototype/customer.html");
for (const route of sourceRoutes) {
  check(`navigation route ${route} remains represented in production source`, [index, customerIndex].some(page => page.includes(`data-route="${route}"`) || page.includes(`href="#/${route}`)));
}
const betaNavRoutes = [...((index.match(/<nav class="primary-nav"[\s\S]*?<\/nav>/) || [""])[0]).matchAll(/data-route="([^"]+)"/g)].map(match => match[1]);
check("Private Beta navigation lists exactly the founder's beta menu", betaNavRoutes.join(",") === "dashboard,discover,evaluate,card-show,opportunities,tracking,alerts,portfolio,forge-heat,account");
check("Exit Review is absent from customer production navigation", !index.includes('data-route="sell"'));

const failures = results.filter(result => !result.passed);
console.log("ProductionRouteAuthorityValidation");
console.log(`PASSED: ${results.length - failures.length}`);
console.log(`FAILED: ${failures.length}`);
for (const failure of failures) console.error(`FAIL | ${failure.name}`);
if (failures.length) process.exitCode = 1;
