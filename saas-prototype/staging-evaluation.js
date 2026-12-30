(() => {
  "use strict";

  const CONTRACT_VERSION = "1.0";
  const EVALUATION_PATH = "/api/v1/evaluations";
  const MAX_RESPONSE_CHARACTERS = 1_000_000;
  const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,100}$/;
  // Same character set as the server and Discover: eBay Browse item IDs look like v1|123456789012|0.
  const SAFE_EXTERNAL_ID = /^[A-Za-z0-9][A-Za-z0-9._:|-]{0,179}$/;
  const SAFE_OPPORTUNITY_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
  const PRODUCTION_HOST = /^(?:www\.)?goflipforge\.com$/i;
  const ALLOWED_HOST = /^(?:deploy-preview-\d+--goflipforge\.netlify\.app|localhost|127\.0\.0\.1)$/i;
  const APP_PATH = /^\/(?:app|saas-prototype|owner\/customer)(?:\/|$)/i;
  const DECISIONS = new Set(["BUY", "WATCH", "VERIFY", "PASS"]);
  const MARKETPLACES = Object.freeze([
    "EBAY",
    "COMC",
    "MYSLABS",
    "GOLDIN",
    "HERITAGE",
    "FANATICS_COLLECT",
    "DEALER",
    "CARD_SHOW",
    "FACEBOOK_GROUP",
    "OTHER"
  ]);

  const state = {
    submitting: false,
    submissionGeneration: 0,
    result: null,
    error: null,
    idempotencyKey: "",
    payloadFingerprint: "",
    draft: defaultDraft(),
    // The listing the form was last filled from: a completed evaluation or a saved decision. Null when there is none.
    evaluatedDraft: null
  };

  let currentMain = null;
  let currentSurface = "staging";
  // Saved Decisions & Tracking M1: "Re-evaluate this listing" opens #/evaluate/{savedDecisionId} prefilled with the
  // listing facts this account entered last time (GET /api/v1/reevaluation-draft/{id}). Reading it creates nothing.
  let reevaluation = null;

  function customerSurface() {
    return currentSurface === "customer";
  }

  function diagnosticEligibleHost() {
    return ALLOWED_HOST.test(String(window.location.hostname || ""));
  }

  function customerEligibleHost() {
    const host = String(window.location.hostname || "");
    if (PRODUCTION_HOST.test(host)) return APP_PATH.test(String(window.location.pathname || ""));
    return diagnosticEligibleHost();
  }

  function savedListRoute() {
    return customerSurface() ? "#/opportunities" : "#/staging";
  }

  function savedDetailRoute(id) {
    const prefix = customerSurface() ? "#/opportunities/" : "#/staging/";
    return `${prefix}${encodeURIComponent(id)}`;
  }

  function defaultDraft() {
    return {
      externalListingId: "",
      marketplace: "EBAY",
      cardIdentity: "",
      listingUrl: "",
      seller: "",
      itemPrice: "",
      shipping: "",
      buyerPremium: "",
      tax: "",
      listingFormat: "",
      endsAt: "",
      acknowledgeBoundary: false
    };
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // Display only: a score the API did not return is "Unavailable", never 0/100. A real 0 stays 0.
  function scoreOrUnavailable(value) {
    if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) return "Unavailable";
    return `${Number(value)}/100`;
  }

  // Plain meaning of each saved verdict, shown on the customer result (same sentences as the decision key elsewhere).
  const DECISION_COPY = Object.freeze({
    BUY: "The saved evidence supports this purchase at the evaluated price, within the stated risks and limits.",
    WATCH: "There may be an opportunity here, but the price or evidence is not strong enough yet.",
    VERIFY: "There is not enough matching evidence yet to make this purchase confidently.",
    PASS: "The current evidence does not justify this purchase at the evaluated price."
  });

  function betaSurface() {
    return window.FlipForgePrivateBetaEntry === true;
  }

  // Private Beta: the three-step card workflow under the page heading (Evaluate is step 1, as on Discover). Steps the
  // tester already completed (guided-mode progress) carry a check mark.
  function workflowStripMarkup() {
    if (!betaSurface()) return "";
    let completed = new Set();
    try { completed = new Set(window.FlipForgeGuidedMode?.getProgress?.()?.completed || []); } catch (_) { completed = new Set(); }
    const steps = [["discover", "Evaluate", "#/discover"], ["understand", "Decision", "#/opportunities"], ["track", "Track", "#/tracking"]];
    return `<nav class="ff-workflow-strip" data-ff-workflow-strip aria-label="Your FlipForge card workflow">${steps.map(([key, label, href], index) => {
      const done = completed.has(key);
      return `<a class="ff-workflow-step" href="${href}" data-done="${done}"${key === "discover" ? ' aria-current="step"' : ""}><span class="ff-workflow-step-number">${done ? "\u2713" : index + 1}</span><span>${label}</span></a>`;
    }).join("")}</nav>`;
  }

  // Display only: the saved risk score as a word plus the score; anything that is not a number is "Unavailable".
  function riskLabel(value) {
    if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) return { label: "Unavailable", score: "" };
    const score = Number(value);
    const bounded = Math.max(0, Math.min(100, score));
    return { label: bounded >= 70 ? "High" : bounded >= 35 ? "Moderate" : "Low", score: `${score}/100` };
  }

  function safeNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  function moneyFromCents(value) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2
    }).format(safeNumber(value) / 100);
  }

  // Supported value as the result shows it, from the server's decision.supportedValueCents. A value the server withheld
  // (Phase 5: one or a few data-provider sales) reads as its label; a missing value reads "Unavailable" and a recorded 0
  // (no evidence-supported value established) "Not established", never "$0.00".
  function supportedValueDisplay(data, decision) {
    const trust = window.FlipForgeTrustDisplay;
    if (trust?.valuesWithheld?.(data, decision)) return trust.withheldLabel(data, decision);
    const raw = decision?.supportedValueCents;
    const cents = Number(raw);
    if (raw === null || raw === undefined || raw === "" || !Number.isFinite(cents)) return "Unavailable";
    return cents > 0 ? moneyFromCents(cents) : "Not established";
  }

  // Licence credit the server attaches to an evaluation decided on licensed Hobby Card Index sales
  // (data.sourceAttributions, the same list saved with the decision). Only the one approved credit is shown, exactly as
  // agreed, as the saved-decision pages do; anything else the server might send is ignored, never rendered.
  const APPROVED_ATTRIBUTIONS = Object.freeze({ "https://hobbycardindex.com": "Prices from Hobby Card Index" });
  function resultAttributions(data) {
    const list = data?.sourceAttributions;
    if (!Array.isArray(list)) return [];
    return list.filter(a => a && typeof a === "object" && typeof a.url === "string" && typeof a.text === "string"
      && Object.prototype.hasOwnProperty.call(APPROVED_ATTRIBUTIONS, a.url) && APPROVED_ATTRIBUTIONS[a.url] === a.text);
  }
  function resultAttributionMarkup(data) {
    return resultAttributions(data).map(a => `<small class="ff-source-attribution" data-ff-source-attribution><a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.text)}</a></small>`).join("");
  }

  function correlationId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `staging-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function newIdempotencyKey() {
    const suffix = window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const key = `eval-${suffix}`;
    if (!SAFE_REQUEST_ID.test(key)) throw validationError("IDEMPOTENCY_KEY_INVALID", "A safe evaluation idempotency key could not be generated.");
    return key;
  }

  function validationError(code, message) {
    const error = new Error(message);
    error.code = code;
    error.status = 400;
    return error;
  }

  function dollarsToCents(value, required, fieldLabel) {
    const text = String(value ?? "").trim();
    if (!text) {
      if (required) throw validationError("EVALUATION_FIELD_REQUIRED", `${fieldLabel} is required.`);
      return 0;
    }
    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
      throw validationError("EVALUATION_MONEY_INVALID", `${fieldLabel} must be a non-negative dollar amount with no more than two decimal places.`);
    }
    const [whole, fraction = ""] = text.split(".");
    const cents = (BigInt(whole) * 100n) + BigInt((fraction + "00").slice(0, 2));
    if (cents > 10_000_000_000n) {
      throw validationError("EVALUATION_MONEY_OUT_OF_RANGE", `${fieldLabel} is outside the allowed range.`);
    }
    return Number(cents);
  }

  function validHttpUrl(value) {
    try {
      const url = new URL(String(value || ""));
      return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
    } catch (_) {
      return false;
    }
  }

  function cleanText(value, fieldLabel, maxLength, required = false) {
    const text = String(value ?? "").trim().replace(/\s+/g, " ");
    if (required && !text) throw validationError("EVALUATION_FIELD_REQUIRED", `${fieldLabel} is required.`);
    if (text.length > maxLength) throw validationError("EVALUATION_FIELD_TOO_LONG", `${fieldLabel} is too long.`);
    return text;
  }

  function payloadFromDraft(draft) {
    const externalListingId = cleanText(draft.externalListingId, "External listing ID", 180, true);
    const marketplace = cleanText(draft.marketplace, "Marketplace", 80, true).toUpperCase();
    if (!MARKETPLACES.includes(marketplace)) throw validationError("EVALUATION_MARKETPLACE_INVALID", "Marketplace is not supported.");
    if (!SAFE_EXTERNAL_ID.test(externalListingId)) throw validationError("EVALUATION_LISTING_ID_INVALID", "External listing ID must use only letters, numbers, periods, underscores, colons, pipes, or hyphens.");
    // The server owns the saved opportunity ID: it uses MARKETPLACE-id when that is route-safe and otherwise derives
    // MARKETPLACE-ext-<sha256> (SaaSTenantAuthoritativeEvaluationService). The browser does not pre-derive it.

    const cardIdentity = cleanText(draft.cardIdentity, "Card identity", 500, true);
    const listingUrl = cleanText(draft.listingUrl, "Listing URL", 2048, true);
    if (!validHttpUrl(listingUrl)) throw validationError("EVALUATION_URL_INVALID", "Listing URL must be a valid HTTP or HTTPS URL.");
    if (draft.acknowledgeBoundary !== true) throw validationError("EVALUATION_BOUNDARY_ACKNOWLEDGMENT_REQUIRED", "Confirm the authority boundary before submitting.");

    return {
      externalListingId,
      marketplace,
      cardIdentity,
      listingUrl,
      seller: cleanText(draft.seller, "Seller", 300),
      itemPriceCents: dollarsToCents(draft.itemPrice, true, "Item price"),
      shippingCents: dollarsToCents(draft.shipping, false, "Shipping"),
      buyerPremiumCents: dollarsToCents(draft.buyerPremium, false, "Buyer premium"),
      taxCents: dollarsToCents(draft.tax, false, "Tax"),
      listingFormat: cleanText(draft.listingFormat, "Listing format", 100),
      endsAt: cleanText(draft.endsAt, "Ends at", 100)
    };
  }

  function validValueIntelligence(valueIntelligence) {
    if (valueIntelligence == null) return true;
    if (typeof valueIntelligence !== "object" || Array.isArray(valueIntelligence)) return false;
    const nonNegativeFields = [
      "directSupportedValueCents",
      "referenceLowCents",
      "referenceMidpointCents",
      "referenceHighCents",
      "analogCompletedSaleCount"
    ];
    return typeof valueIntelligence.basis === "string"
      && typeof valueIntelligence.confidenceBand === "string"
      && typeof valueIntelligence.explanation === "string"
      && typeof valueIntelligence.version === "string"
      && valueIntelligence.recommendationAuthority === false
      && valueIntelligence.priceAdjustmentApplied === false
      && typeof valueIntelligence.exactEvidenceRequired === "boolean"
      && nonNegativeFields.every(field => Number.isFinite(Number(valueIntelligence[field])) && Number(valueIntelligence[field]) >= 0)
      && safeNumber(valueIntelligence.referenceLowCents) <= safeNumber(valueIntelligence.referenceMidpointCents)
      && safeNumber(valueIntelligence.referenceMidpointCents) <= safeNumber(valueIntelligence.referenceHighCents);
  }

  function validEnvelope(payload, expectedCorrelationId, expectedRequestId) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
    const meta = payload.meta;
    const data = payload.data;
    const decision = data && data.decision;
    const isolation = data && data.tenantIsolation;
    return Boolean(meta && data && decision && isolation)
      && meta.contractVersion === CONTRACT_VERSION
      && typeof meta.engineVersion === "string"
      && meta.engineVersion.length > 0
      && meta.authority === "Smart Opportunity"
      && meta.gradingAuthority === "Existing PSA intelligence"
      && meta.correlationId === expectedCorrelationId
      && data.kind === "evaluation"
      && data.requestId === expectedRequestId
      && SAFE_OPPORTUNITY_ID.test(String(data.opportunityId || ""))
      && data.persistedToSqlite === true
      && data.tenantOwned === true
      && data.requestCanVerifyEvidence === false
      && data.requestCanVerifyIdentity === false
      && data.evidenceAcceptedByRequest === false
      && data.psaRecalculated === false
      && data.transactionAuthorized === false
      && data.providerCredentialsExposed === false
      && DECISIONS.has(String(decision.recommendation || "").toUpperCase())
      && validValueIntelligence(data.valueIntelligence)
      && isolation.enforced === true
      && isolation.idempotencyScope === "TENANT"
      && isolation.opportunityOwnership === "GRANTED_ON_COMPLETION"
      && isolation.defaultAccess === "DENY";
  }

  async function parseResponse(response) {
    const text = await response.text();
    if (text.length > MAX_RESPONSE_CHARACTERS) {
      const error = new Error("The evaluation response exceeded the browser safety limit.");
      error.code = customerSurface() ? "EVALUATION_RESPONSE_TOO_LARGE" : "STAGING_RESPONSE_TOO_LARGE";
      throw error;
    }
    try {
      return text ? JSON.parse(text) : {};
    } catch (_) {
      const error = new Error("The evaluation gateway returned invalid JSON.");
      error.code = customerSurface() ? "EVALUATION_INVALID_JSON" : "STAGING_INVALID_JSON";
      throw error;
    }
  }

  async function submitEvaluation(payload, idempotencyKey) {
    const allowed = customerSurface() ? customerEligibleHost() : diagnosticEligibleHost();
    if (!allowed) {
      throw validationError(
        customerSurface() ? "CUSTOMER_EVALUATION_HOST_NOT_ALLOWED" : "STAGING_HOST_NOT_ALLOWED",
        customerSurface()
          ? "Customer evaluation is restricted to the authenticated FlipForge app and controlled previews."
          : "Staging evaluation is restricted to deploy previews and local development."
      );
    }
    if (!SAFE_REQUEST_ID.test(idempotencyKey)) throw validationError("IDEMPOTENCY_KEY_INVALID", "The evaluation idempotency key is invalid.");

    const requestCorrelationId = correlationId();
    const headers = {
      Accept: "application/json",
      "Content-Type": "application/json; charset=utf-8",
      "X-Correlation-Id": requestCorrelationId,
      "Idempotency-Key": idempotencyKey
    };
    const response = await fetch(EVALUATION_PATH, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error"
    });
    const responsePayload = await parseResponse(response);
    if (!response.ok) {
      const upstream = responsePayload && responsePayload.error ? responsePayload.error : {};
      const error = new Error(upstream.message || `Evaluation failed with status ${response.status}.`);
      error.code = upstream.code || "EVALUATION_FAILED";
      error.status = response.status;
      error.correlationId = upstream.correlationId || requestCorrelationId;
      throw error;
    }
    if (!validEnvelope(responsePayload, requestCorrelationId, idempotencyKey)) {
      const error = new Error("The evaluation response failed the FlipForge authority and tenant-ownership contract.");
      error.code = customerSurface() ? "EVALUATION_CONTRACT_INVALID" : "STAGING_EVALUATION_CONTRACT_INVALID";
      throw error;
    }
    return responsePayload;
  }

  function readDraft(form) {
    const data = new FormData(form);
    return {
      externalListingId: data.get("externalListingId") || "",
      marketplace: data.get("marketplace") || "OTHER",
      cardIdentity: data.get("cardIdentity") || "",
      listingUrl: data.get("listingUrl") || "",
      seller: data.get("seller") || "",
      itemPrice: data.get("itemPrice") || "",
      shipping: data.get("shipping") || "",
      buyerPremium: data.get("buyerPremium") || "",
      tax: data.get("tax") || "",
      listingFormat: data.get("listingFormat") || "",
      endsAt: data.get("endsAt") || "",
      acknowledgeBoundary: data.get("acknowledgeBoundary") === "yes"
    };
  }

  async function handleSubmit(form) {
    state.draft = readDraft(form);
    state.error = null;
    state.result = null;
    let payload;
    try {
      payload = payloadFromDraft(state.draft);
    } catch (error) {
      state.error = error;
      renderCurrent();
      return;
    }
    const fingerprint = JSON.stringify(payload);
    if (!state.idempotencyKey || state.payloadFingerprint !== fingerprint) {
      state.idempotencyKey = newIdempotencyKey();
      state.payloadFingerprint = fingerprint;
    }
    const submissionGeneration = ++state.submissionGeneration;
    state.submitting = true;
    renderCurrent();
    try {
      const result = await submitEvaluation(payload, state.idempotencyKey);
      // A request for card A cannot attach its verdict or saved link to card B.
      if (submissionGeneration !== state.submissionGeneration) return;
      state.result = result;
      state.evaluatedDraft = { ...state.draft };
    } catch (error) {
      if (submissionGeneration !== state.submissionGeneration) return;
      state.error = error;
      if (allowanceError(error)) describeAllowance(error);
    } finally {
      // Retired requests must not clear a newer card's pending-submit state.
      if (submissionGeneration === state.submissionGeneration) {
        state.submitting = false;
        if (evaluationOwnsSurface()) {
          renderCurrent();
          if (state.error) revealError();
        }
      }
    }
  }

  // The error panel is drawn above the form, so after a click on the (lower) submit button it can be off screen,
  // most of all on a phone. Bring it into view and move focus to it so the outcome is seen and announced.
  function revealError() {
    const reveal = () => {
      if (!evaluationOwnsSurface()) return false;
      const alert = currentMain.querySelector?.('.staging-error[role="alert"]');
      if (!alert) return false;
      if (!alert.hasAttribute?.("tabindex")) alert.setAttribute?.("tabindex", "-1");
      try { alert.scrollIntoView?.({ block: "center", behavior: "instant" }); } catch (_) { alert.scrollIntoView?.(); }
      try { alert.focus?.({ preventScroll: true }); } catch (_) {}
      return true;
    };
    if (!reveal()) return;
    // Route guidance may still adjust the page right after a render; settle once more, without taking focus from a
    // control the customer has since chosen.
    if (typeof window.setTimeout === "function") {
      window.setTimeout(() => {
        const active = document.activeElement;
        const alert = currentMain?.querySelector?.('.staging-error[role="alert"]');
        if (!alert || (active && active !== document.body && active !== alert && !alert.contains?.(active))) return;
        reveal();
      }, 150);
    }
  }

  // currentMain is the app's shared content area. Once another route has drawn into it, a late answer must never
  // draw the Evaluate page over that route. Only this page renders the evaluation form, so its presence is the test.
  function evaluationOwnsSurface() {
    return Boolean(currentMain && currentMain.isConnected !== false
      && currentMain.querySelector?.("[data-staging-evaluation-form]"));
  }

  // Only the server's EVALUATION_LIMIT_REACHED (429) means the evaluation allowance is used up: the request was
  // refused before anything was created, so nothing was evaluated, saved or charged against the allowance. Any other
  // 429 (for example a gateway rate limit) is a different failure and keeps the generic error panel.
  function allowanceError(error) {
    return error?.code === "EVALUATION_LIMIT_REACHED";
  }

  // Read-only: which allowance was reached (Private Beta lifetime allowance or a calendar-month plan limit) and the
  // server-reported usage. Never changes access; on any failure the message stays neutral. Same reading as Discover
  // (customer-discovery.js allowanceSnapshot).
  async function allowanceSnapshot() {
    try {
      const response = await fetch("/api/v1/entitlements", {
        method: "GET",
        headers: { Accept: "application/json", "X-Correlation-Id": correlationId() },
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error"
      });
      if (!response.ok) return null;
      const payload = await parseResponse(response);
      const data = payload?.data || {};
      const usage = data.usage || {};
      const scope = String(usage.evaluationAllowanceScope || data.current?.evaluationAllowanceScope || "");
      const accessState = String(data.current?.accessState || "");
      const number = value => (Number.isInteger(value) && value >= 0 ? value : null);
      const completed = number(usage.completedEvaluations);
      const inProgress = number(usage.inProgressReservations) ?? 0;
      return {
        privateBeta: scope === "PRIVATE_BETA_LIFETIME" || accessState === "PRIVATE_BETA_EVALUATION_ALLOWANCE_REACHED",
        monthly: scope === "UTC_CALENDAR_MONTH" || accessState === "MONTHLY_EVALUATION_LIMIT_REACHED",
        used: number(usage.admissionUsage) ?? (completed === null ? null : completed + inProgress),
        inProgress,
        limit: number(usage.evaluationAllowanceLimit ?? usage.monthlyEvaluationLimit),
        allowedNow: typeof usage.evaluationAllowedNow === "boolean"
          ? usage.evaluationAllowedNow
          : Number.isInteger(usage.remainingEvaluations) ? usage.remainingEvaluations > 0 : null
      };
    } catch (_) {
      return null;
    }
  }

  // Show the limit message at once; name the allowance (and usage) when the read-only lookup answers. The answer only
  // updates the alert that is on screen, in place: it never redraws the page, so it cannot replace another route the
  // customer moved to, or reset form fields edited since. If they left, the named allowance is kept for their return.
  async function describeAllowance(error) {
    const allowance = await allowanceSnapshot();
    // If evaluations are available again (a reservation was released or the allowance changed), never claim the
    // allowance is reached or print a usage line under it: the neutral message stays.
    if (!allowance || allowance.allowedNow === true || state.error !== error) return;
    error.allowance = allowance;
    if (!evaluationOwnsSurface()) return;
    const node = currentMain.querySelector("[data-evaluation-allowance-reached]");
    if (!node) return;
    const template = document.createElement("template");
    template.innerHTML = allowancePanel(error);
    const fresh = template.content.firstElementChild;
    // Swap the contents, not the element, so the alert keeps its position and focus.
    if (fresh) node.innerHTML = fresh.innerHTML;
  }

  function allowancePanel(error) {
    const allowance = error.allowance || null;
    const inProgress = allowance && allowance.inProgress > 0 ? `, including ${allowance.inProgress} still in progress` : "";
    const usage = allowance && allowance.used !== null && allowance.limit !== null
      ? ` You have used ${allowance.used} of ${allowance.limit}${inProgress}.` : "";
    const title = allowance?.privateBeta
      ? "You\u2019ve reached your Private Beta evaluation allowance."
      : allowance?.monthly ? "You\u2019ve reached this month\u2019s evaluation limit." : "Evaluation limit reached";
    const body = `No new evaluation was created for this listing and nothing was saved.${usage} Your existing saved decisions are unchanged.`;
    const reference = error.correlationId ? `<small>Reference: ${escapeHtml(error.correlationId)}</small>` : "";
    return `<section class="panel staging-error" role="alert" data-evaluation-allowance-reached><div class="panel-body"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(body)}</p><div class="customer-intelligence-actions"><a class="button button-primary" href="#/account">View Plan &amp; Usage</a><a class="button button-secondary" href="${savedListRoute()}">Open saved decisions</a></div>${reference}</div></section>`;
  }

  function errorPanel(error) {
    if (!error) return "";
    if (allowanceError(error)) return allowancePanel(error);
    const membershipError = ["TENANT_MEMBERSHIP_REQUIRED", "TENANT_MEMBERSHIP_INACTIVE", "TENANT_MEMBERSHIP_INVALID"].includes(String(error.code || ""));
    const guidance = error.status === 401
      ? (customerSurface() ? "Sign in with an invited FlipForge private-beta account." : "A configured authentication provider and signed-in preview user are required.")
      : error.code === "ENTITLEMENT_ACCESS_DENIED" || (error.status === 403 && !membershipError)
          ? "The server-owned plan/access state does not permit a new evaluation. Open Plan & Usage for the current entitlement state; billing and customer plan changes are not connected here."
          : membershipError
            ? "The signed-in account does not have an active FlipForge tenant membership."
            : error.code === "IDEMPOTENCY_CONFLICT"
              ? "Change the request fields or retry the unchanged request with its existing key."
              : "No mock result or browser-generated recommendation has been substituted.";
    const signIn = customerSurface() && error.status === 401
      ? `<div class="customer-intelligence-actions"><a class="button button-primary" href="${PRODUCTION_HOST.test(String(window.location.hostname || "")) ? "/production-auth.html?return=%2Fapp%2F%23%2Fevaluate" : "/staging-auth.html?returnTo=%2Fsaas-prototype%2F%23%2Fevaluate"}">Sign in securely</a></div>`
      : "";
    if (error.code === "CARD_NUMBER_CONFIRMATION_REQUIRED") {
      return `<section class="panel staging-error" role="alert" data-card-number-confirmation><div class="panel-body"><strong>Which one is the card number?</strong><p>${escapeHtml(error.message)}</p></div></section>`;
    }
    return `<section class="panel staging-error" role="alert"><div class="panel-body"><strong>${escapeHtml(error.code || "EVALUATION_UNAVAILABLE")}</strong><p>${escapeHtml(error.message)}</p><small>${escapeHtml(guidance)}</small>${signIn}</div></section>`;
  }

  function field(name, label, options = {}) {
    const value = state.draft[name] ?? "";
    const type = options.type || "text";
    const required = options.required ? " required" : "";
    const maxLength = options.maxLength ? ` maxlength="${options.maxLength}"` : "";
    const inputMode = options.inputMode ? ` inputmode="${options.inputMode}"` : "";
    const placeholder = options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : "";
    const hint = options.hint ? `<small>${escapeHtml(options.hint)}</small>` : "";
    return `<label class="staging-field"><span>${escapeHtml(label)}${options.required ? " *" : ""}</span><input name="${escapeHtml(name)}" type="${escapeHtml(type)}" value="${escapeHtml(value)}"${required}${maxLength}${inputMode}${placeholder} autocomplete="off">${hint}</label>`;
  }

  function evaluationForm() {
    if (customerSurface()) return customerEvaluationForm();
    const marketplaceOptions = MARKETPLACES.map(value => `<option value="${value}"${state.draft.marketplace === value ? " selected" : ""}>${value.replaceAll("_", " ")}</option>`).join("");
    const heading = customerSurface() ? "Evaluate and track a card" : "Submit a staging evaluation";
    const description = customerSurface()
      ? "Enter the listing, exact card identity, and complete acquisition cost. The existing Smart Opportunity service returns and saves the decision."
      : "Creates one tenant-owned saved evaluation through the existing Smart Opportunity service.";
    const submitLabel = customerSurface() ? "Evaluate and save" : "Submit staging evaluation";
    const listLabel = customerSurface() ? "View tracked cards" : "View saved staging data";
    const boundaryCopy = customerSurface()
      ? "I understand FlipForge provides decision support. This request does not verify evidence or identity, predict a grade, authorize a bid or purchase, or call a marketplace provider."
      : "I understand this is staging decision support. It does not verify evidence or identity, predict a grade, authorize a bid or purchase, or call a marketplace provider.";
    return `<section class="panel staging-evaluation-panel"><header class="panel-header"><div><h2>${heading}</h2><p>${description}</p></div><span class="staging-status staging-status-verify">Write boundary</span></header><form class="panel-body staging-evaluation-form" data-staging-evaluation-form novalidate><div class="customer-intake-step"><span>1</span><div><strong>Listing and exact card identity</strong><small>Describe the specific card and the listing you are considering.</small></div></div><div class="staging-form-grid">${field("externalListingId", "External listing ID", { required: true, maxLength: 180, placeholder: "e.g. 123456789012" })}<label class="staging-field"><span>Marketplace *</span><select name="marketplace" required>${marketplaceOptions}</select><small>Used to form the saved opportunity ID.</small></label><label class="staging-field staging-field-wide"><span>Exact card identity *</span><textarea name="cardIdentity" required maxlength="500" rows="3" placeholder="Year, set, player, card number, parallel, grade/condition">${escapeHtml(state.draft.cardIdentity)}</textarea><small>Identity remains NEEDS_VERIFICATION; this request cannot verify it.</small></label>${field("listingUrl", "Listing URL", { required: true, type: "url", maxLength: 2048, placeholder: "https://..." })}${field("seller", "Seller", { maxLength: 300, placeholder: "Optional" })}</div><div class="customer-intake-step"><span>2</span><div><strong>Complete acquisition cost</strong><small>Include every known cost so the authoritative service receives the real all-in ask.</small></div></div><div class="staging-form-grid">${field("itemPrice", "Item price", { required: true, inputMode: "decimal", placeholder: "0.00" })}${field("shipping", "Shipping", { inputMode: "decimal", placeholder: "0.00" })}${field("buyerPremium", "Buyer premium", { inputMode: "decimal", placeholder: "0.00" })}${field("tax", "Tax", { inputMode: "decimal", placeholder: "0.00" })}${field("listingFormat", "Listing format", { maxLength: 100, placeholder: "Fixed price, auction, offer..." })}${field("endsAt", "Ends at", { maxLength: 100, placeholder: "Optional ISO timestamp" })}</div><div class="customer-intake-step"><span>3</span><div><strong>Confirm the authority boundary</strong><small>The browser submits facts; it never chooses the recommendation.</small></div></div><label class="staging-boundary-check"><input type="checkbox" name="acknowledgeBoundary" value="yes"${state.draft.acknowledgeBoundary ? " checked" : ""}><span>${boundaryCopy}</span></label><div class="staging-form-actions"><a class="button button-secondary" href="${savedListRoute()}">${listLabel}</a><button class="button button-primary" type="submit"${state.submitting ? " disabled" : ""}>${state.submitting ? "Evaluating…" : submitLabel}</button></div><small class="staging-form-note">An idempotency key is generated and held only in memory. Retrying an unchanged form reuses that key; changing the payload generates a new key.</small></form></section>`;
  }

  // The customer Evaluate form (Private Beta and customer app), with its final labels: one listing-and-card step, one
  // all-in cost step, optional listing details folded away, then the decision-support acknowledgement.
  function customerEvaluationForm() {
    const marketplaceOptions = MARKETPLACES.map(value => `<option value="${value}"${state.draft.marketplace === value ? " selected" : ""}>${value.replaceAll("_", " ")}</option>`).join("");
    const step = (number, title, copy) => `<div class="customer-intake-step"><span>${number}</span><div><strong>${title}</strong><small>${copy}</small></div></div>`;
    return `<section class="panel staging-evaluation-panel"><header class="panel-header"><div><h2>Card and listing details</h2></div></header><form class="panel-body staging-evaluation-form" data-staging-evaluation-form novalidate>${step(1, "Card &amp; listing", "Use the exact listing and the card identity you actually mean.")}<div class="staging-form-grid">${field("externalListingId", "Listing ID", { required: true, maxLength: 180, placeholder: "e.g. 123456789012", hint: "Use the marketplace listing number or other stable listing identifier." })}<label class="staging-field"><span>Marketplace *</span><select name="marketplace" required>${marketplaceOptions}</select><small>Used to form the saved opportunity ID.</small></label><label class="staging-field staging-field-wide"><span>Exact card *</span><textarea name="cardIdentity" required maxlength="500" rows="3" placeholder="Year, set, player, card number, parallel, grade/condition">${escapeHtml(state.draft.cardIdentity)}</textarea><small>Include year, set, player, card number, parallel, and grade/condition when known.</small></label>${field("listingUrl", "Listing link", { required: true, type: "url", maxLength: 2048, placeholder: "https://..." })}</div>${step(2, "All-in cost", "Include the costs that affect what you would really pay.")}<div class="staging-form-grid">${field("itemPrice", "Price", { required: true, inputMode: "decimal", placeholder: "0.00" })}${field("shipping", "Shipping", { inputMode: "decimal", placeholder: "0.00" })}${field("buyerPremium", "Buyer premium", { inputMode: "decimal", placeholder: "0.00" })}${field("tax", "Tax", { inputMode: "decimal", placeholder: "0.00" })}</div><details class="ff-evaluate-optional" data-ff-evaluate-optional><summary>Optional listing details</summary><div class="staging-form-grid">${field("seller", "Seller", { maxLength: 300, placeholder: "Optional" })}${field("listingFormat", "Listing format", { maxLength: 100, placeholder: "Fixed price, auction, offer..." })}${field("endsAt", "Listing end", { maxLength: 100, placeholder: "Optional ISO timestamp" })}</div></details>${step(3, "Confirm &amp; evaluate", "FlipForge returns the saved decision from the governed engine.")}<label class="staging-boundary-check"><input type="checkbox" name="acknowledgeBoundary" value="yes"${state.draft.acknowledgeBoundary ? " checked" : ""}><span>I understand FlipForge provides decision support. It does not place bids or purchases, predict grades, or silently verify uncertain identity or evidence for me.</span></label><div class="staging-form-actions"><a class="button button-secondary" href="${savedListRoute()}">View tracked cards</a><button class="button button-primary" type="submit"${state.submitting ? " disabled" : ""}>${state.submitting ? "Evaluating…" : "Get FlipForge decision"}</button></div></form></section>`;
  }

  function valueIntelligencePanel(data) {
    const value = data && data.valueIntelligence;
    if (!value || value.basis !== "ANALOG_REFERENCE_RANGE") return "";
    if (safeNumber(value.referenceHighCents) <= 0 || safeNumber(value.analogCompletedSaleCount) <= 0) return "";
    const range = `${moneyFromCents(value.referenceLowCents)} – ${moneyFromCents(value.referenceHighCents)}`;
    return `<section class="staging-value-intelligence" aria-label="Value intelligence context"><div class="staging-value-intelligence-head"><div><span class="eyebrow">Value intelligence</span><h3>Observed analog reference range</h3></div><span class="staging-value-context-badge">Context only</span></div><div class="staging-value-intelligence-grid"><div><span>Observed range</span><strong>${escapeHtml(range)}</strong></div><div><span>Reference midpoint</span><strong>${escapeHtml(moneyFromCents(value.referenceMidpointCents))}</strong></div><div><span>Analog completed sales</span><strong>${escapeHtml(safeNumber(value.analogCompletedSaleCount))}</strong></div><div><span>Confidence band</span><strong>${escapeHtml(value.confidenceBand || "UNKNOWN")}</strong></div></div><p>${escapeHtml(value.explanation || "Governed analog completed-sale context is available.")}</p><div class="boundary-note"><strong>Not a supported value:</strong> This observed range is contextual only. Matched exact sales are still required before it can become supported value, and this range does not change the Smart Opportunity recommendation.</div></section>`;
  }

  function resultPanel() {
    const data = state.result && state.result.data;
    if (!data) return "";
    if (customerSurface()) return customerResultPanel(data);
    const decision = data.decision || {};
    const values = [
      ["Decision", decision.recommendation || "UNKNOWN"],
      ["Supported value", supportedValueDisplay(data, decision)],
      ["Matched exact comps", safeNumber(decision.exactTrustedCompCount)],
      ["Confidence", scoreOrUnavailable(decision.confidence)],
      ["Risk", scoreOrUnavailable(decision.risk)],
      ["Workflow status", decision.workflowStatus || "UNKNOWN"],
      ["All-in acquisition", moneyFromCents(data.normalizedRequest?.allInAskCents)],
      ["Tenant owned", data.tenantOwned === true ? "Yes" : "No"],
      ["Quota enforced", data.quotaEnforced === true ? "Yes" : "Server contract pending"],
      ["Idempotent replay", data.semanticReplay === true ? "Yes — already evaluated" : data.idempotentReplay === true ? "Yes" : "No"]
    ];
    const opportunityId = String(data.opportunityId || "");
    const canOpen = SAFE_OPPORTUNITY_ID.test(opportunityId);
    // Server-owned semantic replay: this exact listing, card and ask was already evaluated, so the
    // saved decision was returned and no evaluation was used.
    const alreadyEvaluated = data.semanticReplay === true;
    const resultTitle = alreadyEvaluated
      ? "Already evaluated — open saved decision"
      : customerSurface() ? "Authoritative decision saved" : "Authoritative staging result";
    const resultDescription = alreadyEvaluated
      ? "You already evaluated this exact listing, card and price. This is your saved decision; no evaluation was used."
      : customerSurface()
        ? "The result is now a tenant-owned tracked record with its evidence and PSA context available in Card Intelligence."
        : "Saved exactly through the existing Smart Opportunity and tenant ownership boundary.";
    const openLabel = alreadyEvaluated ? "Open saved decision" : customerSurface() ? "Open Card Intelligence" : "Open saved record";
    const returnLabel = customerSurface() ? "Tracked cards" : "Return to staging list";
    return `<section class="panel staging-evaluation-result" aria-live="polite"${alreadyEvaluated ? " data-ff-semantic-replay-result" : ""}><header class="panel-header"><div><h2>${resultTitle}</h2><p>${resultDescription}</p></div><span class="staging-status staging-status-${escapeHtml(String(decision.recommendation || "unknown").toLowerCase())}">${escapeHtml(decision.recommendation || "UNKNOWN")}</span></header><div class="panel-body"><div class="staging-key-grid">${values.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>${resultAttributionMarkup(data)}${valueIntelligencePanel(data)}<div class="staging-result-copy"><p><strong>Reason:</strong> ${escapeHtml(decision.reason || "No reason returned.")}</p><p><strong>Missing requirement:</strong> ${escapeHtml(decision.missingRequirement || "None returned.")}</p><p><strong>Next action:</strong> ${escapeHtml(decision.nextAction || "No next action returned.")}</p><p><strong>Saved opportunity ID:</strong> ${escapeHtml(opportunityId)}</p></div><div class="boundary-note"><strong>Authority result:</strong> This response persisted to SQLite and granted tenant ownership. It did not verify evidence or identity, recalculate PSA guidance, expose credentials, or authorize a transaction.</div>${canOpen ? `<div class="staging-form-actions"><a class="button button-secondary" href="${savedListRoute()}">${returnLabel}</a><a class="button button-primary" href="${savedDetailRoute(opportunityId)}">${openLabel}</a></div>` : ""}</div></section>`;
  }

  // The customer result: the answer first (decision, value, cost, risk, why, next step), the raw detail folded into
  // "More decision detail". The decision chip carries its plain meaning for assistive technology.
  function customerResultPanel(data) {
    const decision = data.decision || {};
    const recommendation = String(decision.recommendation || "").toUpperCase();
    const known = Object.prototype.hasOwnProperty.call(DECISION_COPY, recommendation);
    const opportunityId = String(data.opportunityId || "");
    const canOpen = SAFE_OPPORTUNITY_ID.test(opportunityId);
    const alreadyEvaluated = data.semanticReplay === true;
    const title = alreadyEvaluated ? "Already evaluated — open saved decision" : known ? "Your FlipForge decision" : "Authoritative decision saved";
    const description = alreadyEvaluated
      ? "You already evaluated this exact listing, card and price. This is your saved decision; no evaluation was used."
      : known ? "Read the answer first. Open Card Intelligence when you want the evidence behind it." : "The result is now saved to your account with its evidence and PSA context available in Card Intelligence.";
    const values = [
      ["Decision", decision.recommendation || "UNKNOWN"],
      ["Supported value", supportedValueDisplay(data, decision)],
      ["Matched exact comps", safeNumber(decision.exactTrustedCompCount)],
      ["Confidence", scoreOrUnavailable(decision.confidence)],
      ["Risk", scoreOrUnavailable(decision.risk)],
      ["Workflow status", decision.workflowStatus || "UNKNOWN"],
      ["All-in acquisition", moneyFromCents(data.normalizedRequest?.allInAskCents)],
      ["Saved to your account", data.tenantOwned === true ? "Yes" : "No"],
      ["Quota enforced", data.quotaEnforced === true ? "Yes" : "Server contract pending"],
      ["Idempotent replay", alreadyEvaluated ? "Yes — already evaluated" : data.idempotentReplay === true ? "Yes" : "No"]
    ];
    const reason = String(decision.reason || "").trim() || "No reason returned.";
    const missing = String(decision.missingRequirement || "").trim() || "None returned.";
    const next = String(decision.nextAction || "").trim() || "No next action returned.";
    const risk = riskLabel(decision.risk);
    const chipMeaning = known ? ` data-ff-decision="${recommendation}" title="${escapeHtml(DECISION_COPY[recommendation])}" aria-label="${escapeHtml(`${recommendation}. ${DECISION_COPY[recommendation]}`)}"` : "";
    // Supported value fact (every dynamic part escaped). Phase 5: a withheld value carries its label and the notice.
    const valueWithheld = Boolean(window.FlipForgeTrustDisplay?.valuesWithheld?.(data, decision));
    const supportedFact = valueWithheld
      ? `<div><span>Supported value</span><strong data-ff-value-withheld>${escapeHtml(supportedValueDisplay(data, decision))}</strong><small>${escapeHtml(window.FlipForgeTrustDisplay.withheldNotice(data, decision))}</small>${resultAttributionMarkup(data)}</div>`
      : `<div><span>Supported value</span><strong>${escapeHtml(supportedValueDisplay(data, decision))}</strong>${resultAttributionMarkup(data)}</div>`;
    const caution = /^none returned\.?$/i.test(missing) ? "" : `<div class="ff-evaluate-caution"><span>Still needed</span><strong>${escapeHtml(missing)}</strong></div>`;
    const summary = known
      ? `<div class="ff-evaluate-result-summary" data-ff-evaluate-result-summary><div class="ff-evaluate-answer"><span>Decision</span><strong>${escapeHtml(recommendation)}</strong><p>${escapeHtml(DECISION_COPY[recommendation])}</p></div><div class="ff-evaluate-result-facts">${supportedFact}<div><span>All-in cost</span><strong>${escapeHtml(moneyFromCents(data.normalizedRequest?.allInAskCents))}</strong></div><div><span>Risk</span><strong>${escapeHtml(risk.label)}</strong><small>${escapeHtml(risk.score ? `${risk.score} saved score` : "Saved score unavailable")}</small></div></div><div class="ff-evaluate-why"><span>Why</span><strong>${escapeHtml(reason)}</strong></div>${caution}<div class="ff-evaluate-next"><span>What to do next</span><strong>${escapeHtml(next)}</strong></div></div>`
      : "";
    const detail = `<div class="staging-key-grid">${values.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>${known ? "" : resultAttributionMarkup(data)}${valueIntelligencePanel(data)}<div class="staging-result-copy"><p><strong>Reason:</strong> ${escapeHtml(reason)}</p><p><strong>Missing requirement:</strong> ${escapeHtml(missing)}</p><p><strong>Next action:</strong> ${escapeHtml(next)}</p><p><strong>Saved opportunity ID:</strong> ${escapeHtml(opportunityId)}</p></div><div class="boundary-note"><strong>Authority result:</strong> This decision was saved to your account. It did not verify evidence or identity, recalculate PSA guidance, expose credentials, or authorize a transaction.</div>`;
    const body = known
      ? `${summary}<details class="ff-evaluate-result-details" data-ff-evaluate-result-details><summary><span><strong>More decision detail</strong><small>Raw scores, workflow status, requirements and authority notes</small></span><span aria-hidden="true">+</span></summary><div class="ff-evaluate-result-details-body">${detail}</div></details>`
      : detail;
    const actions = canOpen ? `<div class="staging-form-actions"><a class="button button-secondary" href="${savedListRoute()}">Tracked cards</a><a class="button button-primary" href="${savedDetailRoute(opportunityId)}">${alreadyEvaluated ? "Open saved decision" : "Open Card Intelligence"}</a></div>` : "";
    return `<section class="panel staging-evaluation-result" aria-live="polite"${alreadyEvaluated ? " data-ff-semantic-replay-result" : ""}><header class="panel-header"><div><h2>${title}</h2><p>${description}</p></div><span class="staging-status staging-status-${escapeHtml(String(decision.recommendation || "unknown").toLowerCase())}"${chipMeaning}>${escapeHtml(decision.recommendation || "UNKNOWN")}</span></header><div class="panel-body">${body}${actions}</div></section>`;
  }

  // Private Beta: after a failed evaluation (not the allowance alert, which states its own next steps), the next step.
  function recoveryMarkup() {
    if (!customerSurface() || !betaSurface() || !state.error || allowanceError(state.error)) return "";
    return `<section class="ff-recovery-coach" data-ff-recovery="evaluate-error"><div><span>I'm still with you</span><h3>The evaluation didn't complete here.</h3><p>If it finished on FlipForge's side, it is in your saved decisions. Review the card identity and listing facts, then try again. If you are unsure about the card, return to Discover instead of guessing.</p></div><div class="ff-recovery-actions"><a class="button button-primary" href="#/discover">Return to Discover</a><button class="button button-secondary" type="button" data-ff-new-card>Start a different card</button></div></section>`;
  }

  function renderCurrent() {
    if (!currentMain) return;
    const eyebrow = customerSurface() ? "Before you buy" : "Controlled deploy-preview write integration";
    const title = customerSurface() ? "Evaluate a Card" : "Staging Evaluation";
    const description = customerSurface()
      ? "Confirm the exact card, enter the real cost, and let FlipForge return the saved decision."
      : "Submit one authenticated, tenant-scoped manual opportunity to the authoritative FlipForge evaluation endpoint.";
    const action = customerSurface() ? "Tracked opportunities" : "Staging data";
    // The Private Beta page offers no page-level shortcut here (Saved Decisions is in its navigation).
    const pageActions = window.FlipForgePrivateBetaEntry === true
      ? ""
      : `<div class="page-actions"><a class="button button-secondary" href="${savedListRoute()}">${action}</a></div>`;
    const boundary = customerSurface()
      ? `<details class="ff-trust-note" data-ff-trust-converted="true"><summary>How FlipForge protects this decision</summary><p>Smart Opportunity provides the BUY/WATCH/VERIFY/PASS decision. Existing PSA intelligence remains the grading-guidance authority. The browser submits facts only; it cannot accept evidence, silently verify uncertain identity, predict a grade, or authorize a transaction.</p></details>`
      : `<div class="boundary-note"><strong>Write boundary:</strong> Smart Opportunity remains the sole BUY/WATCH/VERIFY/PASS authority. Existing PSA intelligence remains the grading-guidance authority. This screen cannot accept evidence, verify identity, predict a grade, or authorize any transaction.</div>`;
    // Bulk Evaluate (bulk-evaluation.js) fills its own container; it is not offered while re-evaluating one saved decision.
    const bulk = customerSurface() && !reevaluation ? '<section class="panel bulk-evaluation-panel" data-bulk-evaluation></section>' : "";
    currentMain.innerHTML = `<div class="page staging-page staging-evaluation-page customer-evaluation-page"><header class="page-heading"><div><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${description}</p></div>${pageActions}</header>${customerSurface() ? workflowStripMarkup() : ""}${boundary}${bulk}${reevaluationBanner()}${errorPanel(state.error)}${recoveryMarkup()}${evaluationForm()}${resultPanel()}</div>`;
    bindActions();
    if (bulk) window.FlipForgeBulkEvaluation?.mount?.();
  }

  function bindActions() {
    if (!currentMain) return;
    const form = currentMain.querySelector("[data-staging-evaluation-form]");
    if (!form) return;
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (!state.submitting) handleSubmit(form);
    });
    form.addEventListener("change", event => {
      if (event.target?.name === "externalListingId") clearPreviousListing(form);
    });
  }

  // The form keeps the last evaluated listing so it can be corrected and sent again. A different listing number is a
  // different listing: its price, shipping, fees, link, seller and end time must not carry over, because a leftover
  // shipping cost can change the verdict. Only values the customer has not changed since then are cleared.
  function clearPreviousListing(form) {
    const previous = state.evaluatedDraft;
    if (!previous || String(form.elements?.externalListingId?.value || "").trim() === previous.externalListingId.trim()) return;
    for (const name of ["listingUrl", "seller", "itemPrice", "shipping", "buyerPremium", "tax", "listingFormat", "endsAt"]) {
      const field = form.elements?.[name];
      if (field && previous[name] && field.value === previous[name]) field.value = "";
    }
    state.evaluatedDraft = null;
  }

  function render(main) {
    currentSurface = "staging";
    currentMain = main;
    if (!diagnosticEligibleHost()) {
      main.innerHTML = `<div class="page"><header class="page-heading"><div><span class="eyebrow">Unavailable route</span><h1>Staging Evaluation</h1><p>This write diagnostic is restricted to deploy previews and local development and cannot submit evaluations on production.</p></div></header><div class="boundary-note">Production customer evaluation is available only through the authenticated Evaluate route.</div></div>`;
      return;
    }
    renderCurrent();
  }

  function requestedReevaluationId() {
    const parts = String(window.location.hash || "").replace(/^#\/?/, "").split("/");
    if (parts[0] !== "evaluate" || !parts[1]) return "";
    let id = "";
    try {
      id = decodeURIComponent(parts[1]);
    } catch (_) {
      return "";
    }
    return SAFE_OPPORTUNITY_ID.test(id) ? id : "";
  }

  function centsToInput(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? (number / 100).toFixed(2) : "";
  }

  function validDraftEnvelope(payload, expectedCorrelationId, opportunityId) {
    const meta = payload && payload.meta;
    const data = payload && payload.data;
    return Boolean(meta && data)
      && meta.contractVersion === CONTRACT_VERSION
      && meta.authority === "Smart Opportunity"
      && meta.correlationId === expectedCorrelationId
      && data.kind === "reevaluation-draft"
      && String(data.opportunityId || "") === opportunityId
      && data.readOnly === true
      && data.evaluationCreated === false;
  }

  async function loadReevaluation(opportunityId) {
    const requestCorrelationId = correlationId();
    try {
      const response = await fetch(`/api/v1/reevaluation-draft/${encodeURIComponent(opportunityId)}`, {
        method: "GET",
        headers: { Accept: "application/json", "X-Correlation-Id": requestCorrelationId },
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error"
      });
      const payload = await parseResponse(response);
      if (!reevaluation || reevaluation.opportunityId !== opportunityId) return;
      if (!response.ok || !validDraftEnvelope(payload, requestCorrelationId, opportunityId)) throw new Error("unavailable");
      const data = payload.data;
      if (data.available !== true) {
        reevaluation = { opportunityId, status: "unavailable", explanation: String(data.explanation || "") };
      } else {
        const fields = data.fields || {};
        state.draft = {
          ...defaultDraft(),
          externalListingId: String(fields.externalListingId || ""),
          marketplace: MARKETPLACES.includes(String(fields.marketplace || "")) ? String(fields.marketplace) : "OTHER",
          cardIdentity: String(fields.cardIdentity || ""),
          listingUrl: String(fields.listingUrl || ""),
          seller: String(fields.seller || ""),
          itemPrice: centsToInput(fields.itemPriceCents),
          shipping: centsToInput(fields.shippingCents),
          buyerPremium: centsToInput(fields.buyerPremiumCents),
          tax: centsToInput(fields.taxCents),
          listingFormat: String(fields.listingFormat || ""),
          endsAt: String(fields.endsAt || ""),
          acknowledgeBoundary: false
        };
        state.evaluatedDraft = { ...state.draft };
        state.idempotencyKey = "";
        state.payloadFingerprint = "";
        reevaluation = {
          opportunityId,
          status: "ready",
          previousEvaluatedAt: String(data.previousEvaluatedAt || ""),
          previousAllInAskCents: fields.allInAskCents
        };
      }
    } catch (_) {
      if (!reevaluation || reevaluation.opportunityId !== opportunityId) return;
      reevaluation = { opportunityId, status: "unavailable", explanation: "" };
    }
    if (currentSurface === "customer" && requestedReevaluationId() === opportunityId) renderCurrent();
  }

  function reevaluationBanner() {
    if (!customerSurface() || !reevaluation) return "";
    const back = `<a class="button button-secondary" href="#/opportunities/${encodeURIComponent(reevaluation.opportunityId)}">Back to the saved decision</a>`;
    if (reevaluation.status === "loading") {
      return `<section class="panel ff-reevaluation-banner" data-reevaluation-state="loading" role="status"><div class="panel-body"><strong>Loading the listing details you entered last time…</strong></div></section>`;
    }
    if (reevaluation.status === "unavailable") {
      return `<section class="panel ff-reevaluation-banner" data-reevaluation-state="unavailable" role="status"><div class="panel-body"><strong>Re-evaluating a saved decision</strong><p>${escapeHtml(reevaluation.explanation || "FlipForge could not load the listing details you entered last time. Enter the listing below; your saved decision is unchanged.")}</p>${back}</div></section>`;
    }
    const when = reevaluation.previousEvaluatedAt && !Number.isNaN(Date.parse(reevaluation.previousEvaluatedAt))
      ? new Date(reevaluation.previousEvaluatedAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
      : "";
    return `<section class="panel ff-reevaluation-banner" data-reevaluation-state="ready" role="status"><div class="panel-body"><strong>Re-evaluating your saved decision</strong><p>These are the details you entered${when ? ` on ${escapeHtml(when)}` : " last time"}${reevaluation.previousAllInAskCents != null ? ` (all-in ask ${escapeHtml(moneyFromCents(reevaluation.previousAllInAskCents))})` : ""}. Update the price to what the listing asks now. An unchanged listing, card and price returns your existing decision without using an evaluation.</p><p>Your earlier decision and its receipt stay exactly as they were; a new evaluation is added to the card's history.</p>${back}</div></section>`;
  }

  function renderCustomer(main) {
    currentSurface = "customer";
    currentMain = main;
    if (!customerEligibleHost()) return false;
    const requested = requestedReevaluationId();
    if (requested && (!reevaluation || reevaluation.opportunityId !== requested)) {
      // Retire an outstanding request before the new card form is mounted.
      state.submissionGeneration += 1;
      state.submitting = false;
      state.idempotencyKey = "";
      state.payloadFingerprint = "";
      state.result = null;
      state.error = null;
      state.draft = defaultDraft();
      state.evaluatedDraft = null;
      reevaluation = { opportunityId: requested, status: "loading" };
      loadReevaluation(requested);
    } else if (!requested && reevaluation) {
      state.submissionGeneration += 1;
      state.submitting = false;
      state.idempotencyKey = "";
      state.payloadFingerprint = "";
      reevaluation = null;
      state.result = null;
      state.error = null;
      state.draft = defaultDraft();
      state.evaluatedDraft = null;
    }
    renderCurrent();
    return true;
  }

  function reset() {
    state.submissionGeneration += 1;
    state.submitting = false;
    state.result = null;
    state.error = null;
    state.idempotencyKey = "";
    state.payloadFingerprint = "";
    state.draft = defaultDraft();
    state.evaluatedDraft = null;
    renderCurrent();
  }

  const navLink = document.querySelector("[data-route='staging-evaluate']");
  if (navLink && diagnosticEligibleHost()) navLink.hidden = false;

  window.FlipForgeStagingEvaluationAdapter = Object.freeze({
    isEligible: customerEligibleHost,
    isDiagnosticEligible: diagnosticEligibleHost,
    render,
    renderCustomer,
    reset
  });
})();
