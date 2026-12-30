(() => {
  "use strict";

  if (window.FlipForgeDecisionIntelligenceUxV2) return;
  window.FlipForgeDecisionIntelligenceUxV2 = true;

  const CONTRACT_VERSION = "1.0";
  const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
  const routeName = () => String(window.location.hash || "#/dashboard")
    .replace(/^#\/?/, "")
    .split(/[/?]/)[0] || "dashboard";

  const state = {
    queued: false,
    loading: false,
    activeId: "",
    detail: null,
    evidence: null,
    meta: null,
    requestSerial: 0
  };

  // Display only: a manufacturer repeated in a legacy saved title is shown once (card-brand-display.js); the record is unchanged.
  function displayCardTitle(value) {
    const collapse = window.FlipForgeCardBrandDisplay?.collapseRepeatedManufacturer;
    return typeof collapse === "function" ? collapse(value) : value;
  }
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function safeNumber(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function correlationId() {
    return window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `decision-intelligence-v2-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function money(value) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0
    }).format(safeNumber(value));
  }

  function selectedOpportunityId() {
    const select = document.querySelector("#ff-di-primary");
    const value = String(select?.value || "").trim();
    return SAFE_ID.test(value) ? value : "";
  }

  function isServerSurface() {
    return document.querySelector(".ff-di-page")?.dataset.decisionIntelligenceSource === "server";
  }

  async function request(path) {
    const requestCorrelationId = correlationId();
    const response = await fetch(path, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      headers: {
        Accept: "application/json",
        "X-Correlation-Id": requestCorrelationId
      }
    });
    const payload = await response.json();
    const meta = payload?.meta;
    if (!response.ok
        || !meta
        || meta.contractVersion !== CONTRACT_VERSION
        || meta.authority !== "Smart Opportunity"
        || meta.gradingAuthority !== "Existing PSA intelligence"
        || meta.correlationId !== requestCorrelationId
        || !Object.prototype.hasOwnProperty.call(payload, "data")) {
      throw new Error("Decision Intelligence v2 authority contract failed.");
    }
    return payload;
  }

  function normalizeReason(reason) {
    const raw = String(reason || "").trim();
    const text = raw.toLowerCase();
    if (!raw) return "Not counted (no detailed reason reported)";
    if (/wrong parallel|parallel|variation|refractor|silver prizm|checker|autograph|auto/.test(text)) return "Wrong parallel / variation";
    if (/wrong grade|grade mismatch/.test(text)) return "Wrong grade";
    if (/wrong grader|grader mismatch/.test(text)) return "Wrong grader";
    if (/wrong card number|card number/.test(text)) return "Wrong card number";
    if (/wrong player|wrong subject|player|subject/.test(text)) return "Wrong player / subject";
    if (/wrong year/.test(text)) return "Wrong year";
    if (/wrong product|wrong set|product|set mismatch/.test(text)) return "Wrong product / set";
    if (/active listing|not completed sale|not sold/.test(text)) return "Not a completed sale";
    if (/low match confidence/.test(text)) return "Low match confidence";
    if (/partner ready|partner-ready/.test(text)) return "Evidence not partner-ready";
    if (/missing sale date/.test(text)) return "Missing sale date";
    if (/invalid source url|invalid source/.test(text)) return "Invalid source";
    if (/current exact-comparable authority rules|identity not exact/.test(text)) return "Fails current exact-comparable rules";
    return raw.length > 76 ? `${raw.slice(0, 73)}…` : raw;
  }

  function reasonBreakdown(evidence) {
    const linked = Array.isArray(evidence?.linkedEvidence) ? evidence.linkedEvidence : [];
    const counts = new Map();
    for (const item of linked) {
      if (item?.authorityEligible === true) continue;
      const status = String(item?.currentAdmissionStatus || "").toUpperCase();
      const codes = Array.isArray(item?.currentAdmissionReasons)
        ? item.currentAdmissionReasons.map(code => String(code).replace(/_/g, " ").toLowerCase()).join(", ")
        : "";
      // Only a checked, failed row is grouped under its failure reason; held and unused rows are never called rejections.
      const label = status === "HELD" ? "Held for review (not rejected)"
        : status === "NOT_USED" ? "Not used for the current price"
        : status === "EXCLUDED" ? `Excluded: ${normalizeReason(codes || item?.rejectionReason)}`
        : normalizeReason(item?.rejectionReason);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  function riskLabel(score) {
    if (score === null || score === undefined || score === "" || !Number.isFinite(Number(score))) return "Unavailable";
    const value = safeNumber(score);
    if (value >= 70) return "High";
    if (value >= 35) return "Moderate";
    return "Low";
  }

  // Display only: scores as the API returned them; a missing score is "Unavailable", never 0/100.
  function scoreText(value) {
    if (window.FlipForgeTrustDisplay) return window.FlipForgeTrustDisplay.scoreText(value);
    return value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? "Unavailable" : `${Number(value)}/100`;
  }

  function savedRisk(detail) {
    return window.FlipForgeTrustDisplay ? window.FlipForgeTrustDisplay.riskValue(detail) : detail?.risk;
  }

  function evidenceGateMarkup(detail, evidence) {
    const accepted = Math.max(0, safeNumber(evidence?.acceptedExactCompletedSales));
    const excluded = Math.max(0, safeNumber(evidence?.visibleButAuthorityIneligible));
    const mapping = String(detail?.mappingState || "UNKNOWN").toUpperCase();
    const supported = safeNumber(detail?.supportedValue);
    const gates = [
      ["Exact identity", mapping === "CONFIRMED" ? "Exact match" : "Needs review", mapping === "CONFIRMED" ? "good" : "warn"],
      ["Matched exact sales", accepted > 0 ? `${accepted} accepted` : "None accepted", accepted > 0 ? "good" : "warn"],
      ["Value authority", accepted > 0 && supported > 0 ? "Available" : "Withheld", accepted > 0 && supported > 0 ? "good" : "warn"],
      ["Not counted now", excluded > 0 ? `${excluded} visible` : "None", excluded > 0 ? "context" : "good"]
    ];
    return `<div class="ff-di-v2-gates">${gates.map(([label, value, tone]) => `
      <div class="ff-di-v2-gate" data-tone="${tone}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>`;
  }

  function whyStoppedCopy(detail, evidence) {
    const decision = String(detail?.recommendation || "UNKNOWN").toUpperCase();
    const accepted = Math.max(0, safeNumber(evidence?.acceptedExactCompletedSales));
    const supported = safeNumber(detail?.supportedValue);
    const breakdown = reasonBreakdown(evidence);
    const topReason = breakdown[0];

    if (decision === "VERIFY" && accepted === 0) {
      if (topReason) return `No completed sale currently satisfies the exact-card evidence standard. The largest not-counted group is ${topReason[0].toLowerCase()} (${topReason[1]} row${topReason[1] === 1 ? "" : "s"}).`;
      return "No completed sale currently satisfies the exact-card evidence standard, so FlipForge withholds supported value instead of manufacturing certainty.";
    }
    if (supported <= 0 || accepted === 0) {
      return "FlipForge does not currently have enough authority-eligible exact completed-sale evidence to support a value.";
    }
    if (decision === "PASS") return "The exact evidence supports a value, but the evaluated price/risk relationship does not justify the purchase.";
    if (decision === "WATCH") return "The evidence is usable, but the current price or risk profile is not strong enough for BUY.";
    if (decision === "BUY") return "The saved exact evidence, supported value and risk profile cleared the current decision gates at the evaluated price.";
    return "FlipForge preserved the saved recommendation and exposes the evidence conditions that support it.";
  }

  function whatChangesCopy(detail, evidence) {
    const decision = String(detail?.recommendation || "UNKNOWN").toUpperCase();
    const accepted = Math.max(0, safeNumber(evidence?.acceptedExactCompletedSales));
    const changeSummary = String(detail?.changeSummary || "").trim();
    // changeSummary is sometimes a status code (e.g. "NO PRICE CHANGE", "NO_PRICE_CHANGE") describing what changed since the
    // last evaluation. A code is never shown to customers here: the plain guidance for the saved decision is used instead.
    if (changeSummary && !/^[A-Z0-9]+(?:[ _][A-Z0-9]+)*$/.test(changeSummary)) return changeSummary;
    if (decision === "VERIFY" && accepted === 0) {
      return "A completed sale for the exact card, grade and parallel that passes current FlipForge evidence checks.";
    }
    if (decision === "PASS") return "A materially lower all-in cost, stronger exact-sale support, or lower risk would justify reevaluation.";
    if (decision === "WATCH") return "A better price or stronger exact evidence could move this opportunity into a more actionable state.";
    if (decision === "BUY") return "A material change in price, evidence quality, seller/listing facts, liquidity or risk should trigger a fresh evaluation.";
    return "Any material change in price, exact evidence, identity or risk should trigger a fresh evaluation.";
  }

  function reasonListMarkup(evidence) {
    const breakdown = reasonBreakdown(evidence);
    if (!breakdown.length) {
      return `<div class="ff-di-v2-reason-empty"><strong>Nothing to explain.</strong><span>Every linked row is counted now, or no other rows are linked.</span></div>`;
    }
    return `<div class="ff-di-v2-reasons">${breakdown.map(([label, count]) => `
      <div><span>${escapeHtml(label)}</span><strong>${count}</strong></div>`).join("")}</div>`;
  }

  function receiptMarkup(detail, evidence, meta) {
    const accepted = Math.max(0, safeNumber(evidence?.acceptedExactCompletedSales));
    const excluded = Math.max(0, safeNumber(evidence?.visibleButAuthorityIneligible));
    const supported = safeNumber(detail?.supportedValue);
    const decision = String(detail?.recommendation || "UNKNOWN").toUpperCase();
    const mapping = String(detail?.mappingState || "UNKNOWN").toUpperCase();
    const identityState = mapping === "CONFIRMED" ? "Exact card matched" : "Identity review required";
    const supportedLabel = accepted > 0 && supported > 0 ? money(supported) : "Withheld";
    const decisionTime = evidence?.decisionTime && evidence.decisionTime.available === true ? evidence.decisionTime : null;
    const atDecision = decisionTime && Number.isFinite(Number(decisionTime.salesCountAtDecision))
      ? `${Number(decisionTime.salesCountAtDecision)} sales`
      : "Saved sales";
    const observed = escapeHtml(String(decisionTime?.evaluatedAt || detail?.observedAt || "Unavailable").slice(0, 10));
    // Only a server-reported decisionTime is a save date; older responses keep the listing observation label.
    const savedLabel = decisionTime?.evaluatedAt ? `decision saved ${observed}` : `observed ${observed}`;
    const engine = escapeHtml(meta?.engineVersion || "Server-owned");
    const authority = escapeHtml(meta?.authority || "Smart Opportunity");
    const change = escapeHtml(whatChangesCopy(detail, evidence));

    return `<details class="ff-di-v2-receipt ff-di-v3-receipt" data-ff-decision-receipt data-decision="${escapeHtml(decision)}">
      <summary>
        <span class="ff-di-v3-receipt-summary">
          <span class="ff-di-v3-receipt-summary-copy">
            <span class="ff-di-v2-kicker">DECISION RECEIPT</span>
            <strong>Preserve the reason trail.</strong>
            <small>Open the server-owned snapshot behind this decision.</small>
          </span>
        </span>
        <span class="ff-di-v3-receipt-open"><span>View receipt</span><b aria-hidden="true">＋</b></span>
      </summary>

      <div class="ff-di-v3-receipt-object">
        <header class="ff-di-v3-receipt-brand">
          <img src="/assets/brand/flipforge-logo-horizontal.svg" alt="FlipForge — Card Decision Intelligence — Before you buy. Know Why.">
          <div class="ff-di-v3-receipt-seal">
            <span>SERVER-OWNED RECORD</span>
            <strong>${escapeHtml(decision)}</strong>
          </div>
        </header>

        <section class="ff-di-v3-receipt-identity" aria-label="Receipt identity">
          <span>EXACT CARD</span>
          <h4>${escapeHtml(detail?.cardIdentity || "Unavailable")}</h4>
          <p>${escapeHtml(identityState)} · ${savedLabel}</p>
        </section>

        <div class="ff-di-v3-receipt-layers" aria-label="Decision Receipt layers">
          <article class="ff-di-v3-receipt-layer" data-layer="identity">
            <span class="ff-di-v3-receipt-layer-number">01</span>
            <div><small>IDENTITY</small><strong>${escapeHtml(identityState)}</strong><p>The exact card identity controls which evidence is allowed to support the decision.</p></div>
          </article>
          <article class="ff-di-v3-receipt-layer" data-layer="evidence">
            <span class="ff-di-v3-receipt-layer-number">02</span>
            <div><small>EVIDENCE</small><strong>${atDecision} at decision · ${accepted} counted now · ${excluded} not counted now</strong><p>The saved value used the sales available when it was saved. Today's count uses today's evidence rules. Sale prices are provider-reported and not independently confirmed. FlipForge matches each sale to the exact card but does not confirm payment or settlement.</p></div>
          </article>
          <article class="ff-di-v3-receipt-layer" data-layer="economics">
            <span class="ff-di-v3-receipt-layer-number">03</span>
            <div><small>ECONOMICS</small><strong>${money(detail?.ask)} ask · ${escapeHtml(supportedLabel)} supported</strong><p>Supported value is shown only when the governed evidence permits it.</p></div>
          </article>
          <article class="ff-di-v3-receipt-layer" data-layer="risk">
            <span class="ff-di-v3-receipt-layer-number">04</span>
            <div><small>RISK + UNCERTAINTY</small><strong>${escapeHtml(scoreText(savedRisk(detail)))} risk · ${escapeHtml(scoreText(detail?.confidence))} confidence</strong><p>Uncertainty remains visible rather than being converted into false precision.</p></div>
          </article>
          <article class="ff-di-v3-receipt-layer" data-layer="decision">
            <span class="ff-di-v3-receipt-layer-number">05</span>
            <div><small>DECISION</small><strong>${escapeHtml(decision)}</strong><p>This is the governed BUY / WATCH / VERIFY / PASS result returned for the saved evaluation context.</p></div>
          </article>
          <article class="ff-di-v3-receipt-layer" data-layer="provenance">
            <span class="ff-di-v3-receipt-layer-number">06</span>
            <div><small>TRACEBACK</small><strong>${authority} · ${engine}</strong><p>The receipt preserves the authority and engine context that returned the decision.</p></div>
          </article>
        </div>

        <aside class="ff-di-v3-receipt-support" aria-label="Decision Receipt supporting context">
          <div>
            <span>WHAT THIS RECEIPT PRESERVES</span>
            <p>Identity, governed evidence, economics, risk, decision state, observation time, and engine context are kept together so the reason trail can be inspected later.</p>
          </div>
          <div>
            <span>WHAT WOULD CHANGE THE DECISION</span>
            <p>${change}</p>
          </div>
        </aside>

        <footer class="ff-di-v3-receipt-footer">
          <div><span>Authority</span><strong>${authority}</strong></div>
          <div><span>Engine</span><strong>${engine}</strong></div>
          <p>This receipt does not authorize a purchase, predict an outcome, accept evidence in the browser, calculate a new value, or rewrite the saved decision after later events.</p>
        </footer>

        <div class="ff-di-v2-receipt-grid ff-di-v3-receipt-machine-values" aria-hidden="true">
          <div><span>Evaluated ask</span><strong>${money(detail?.ask)}</strong></div>
          <div><span>Supported value</span><strong>${escapeHtml(supportedLabel)}</strong></div>
          <div><span>Observed</span><strong>${observed}</strong></div>
        </div>
      </div>
    </details>`;
  }

  function renderServerV2() {
    if (routeName() !== "decision-intelligence" || !isServerSurface()) return;
    const root = document.querySelector(".ff-di-page");
    const controls = root?.querySelector(".ff-di-controls");
    if (!root || !controls || !state.detail || !state.evidence) return;

    const detail = state.detail?.data?.opportunity;
    const evidence = state.evidence?.data;
    if (!detail || !evidence) return;

    root.dataset.ffDecisionIntelligenceUx = "v2";
    const heroTitle = root.querySelector(".ff-di-hero-copy h1");
    const heroCopy = root.querySelector(".ff-di-hero-copy p");
    if (heroTitle && heroTitle.textContent !== "Know why before you buy.") heroTitle.textContent = "Know why before you buy.";
    const heroMessage = "FlipForge shows what it counted, what it did not count and why, why value was allowed or withheld, and what would need to change before the decision changes.";
    if (heroCopy && heroCopy.textContent !== heroMessage) heroCopy.textContent = heroMessage;

    let command = root.querySelector("[data-ff-di-v2-command]");
    if (!command) {
      command = document.createElement("section");
      command.className = "ff-di-v2-command";
      command.dataset.ffDiV2Command = "";
      controls.insertAdjacentElement("afterend", command);
    }

    const accepted = Math.max(0, safeNumber(evidence.acceptedExactCompletedSales));
    const excluded = Math.max(0, safeNumber(evidence.visibleButAuthorityIneligible));
    const supported = safeNumber(detail.supportedValue);
    const supportedLabel = accepted > 0 && supported > 0 ? money(supported) : "WITHHELD";
    const decision = String(detail.recommendation || "UNKNOWN").toUpperCase();
    const breakdown = reasonBreakdown(evidence);
    const signature = JSON.stringify([
      state.activeId,
      decision,
      supported,
      scoreText(detail.confidence),
      scoreText(savedRisk(detail)),
      detail.evidenceProvenanceStatus || "",
      accepted,
      excluded,
      String(detail.changeSummary || ""),
      breakdown
    ]);
    if (command.dataset.ffDiV2Signature === signature) return;
    command.dataset.ffDiV2Signature = signature;

    command.innerHTML = `
      <article class="ff-di-v2-verdict" data-decision="${escapeHtml(decision)}">
        <div class="ff-di-v2-verdict-main">
          <span class="ff-di-v2-kicker">${window.FlipForgeTrustDisplay?.isLegacy(detail) ? "SAVED DECISION (HISTORICAL)" : "CURRENT DECISION"}</span>
          <strong class="ff-di-v2-decision" data-ff-saved-verdict="${escapeHtml(decision)}">${escapeHtml(window.FlipForgeTrustDisplay?.verdictLabel?.(detail) || decision)}</strong>
          <h2>${escapeHtml(displayCardTitle(detail.cardIdentity || "Saved opportunity"))}</h2>
          ${window.FlipForgeTrustDisplay ? window.FlipForgeTrustDisplay.legacyMarkup(detail) : ""}
          <p>${escapeHtml(whyStoppedCopy(detail, evidence))}</p>
        </div>
        <div class="ff-di-v2-verdict-metrics">
          <div><span>Supported value</span><strong>${escapeHtml(supportedLabel)}</strong></div>
          <div><span>Confidence</span><strong>${escapeHtml(scoreText(detail.confidence))}</strong></div>
          <div><span>Risk</span><strong>${riskLabel(savedRisk(detail))} · ${escapeHtml(scoreText(savedRisk(detail)))}</strong></div>
        </div>
      </article>

      <div class="ff-di-v2-intelligence-grid">
        <article class="ff-di-v2-integrity">
          <header><div><span class="ff-di-v2-kicker">EVIDENCE INTEGRITY</span><h3>What FlipForge counted — and what it did not</h3></div><strong>${accepted} counted now · ${excluded} not counted now</strong></header>
          ${evidenceGateMarkup(detail, evidence)}
          ${reasonListMarkup(evidence)}
          <a class="ff-di-v2-evidence-link" href="#/evidence/${encodeURIComponent(state.activeId)}">Open full evidence trail →</a>
        </article>

        <article class="ff-di-v2-change">
          <span class="ff-di-v2-kicker">WHAT CHANGES THIS DECISION?</span>
          <h3>${escapeHtml(whatChangesCopy(detail, evidence))}</h3>
          <p>FlipForge will not loosen the evidence standard just to produce a value. New exact evidence or materially different price/risk inputs require a fresh evaluation.</p>
          ${receiptMarkup(detail, evidence, state.meta)}
        </article>
      </div>`;
  }

  function renderPrototypeV2() {
    if (routeName() !== "decision-intelligence" || isServerSurface()) return;
    const root = document.querySelector('.ff-di-page[data-decision-intelligence-source="prototype"]');
    const controls = root?.querySelector(".ff-di-controls");
    if (!root || !controls) return;
    root.dataset.ffDecisionIntelligenceUx = "v2";
    const heroTitle = root.querySelector(".ff-di-hero-copy h1");
    const heroCopy = root.querySelector(".ff-di-hero-copy p");
    if (heroTitle && heroTitle.textContent !== "Know why before you buy.") heroTitle.textContent = "Know why before you buy.";
    const previewMessage = "Preview mode demonstrates the Decision Intelligence layout only. Production uses server-owned evidence and recommendations.";
    if (heroCopy && heroCopy.textContent !== previewMessage) heroCopy.textContent = previewMessage;
    if (root.querySelector("[data-ff-di-v2-command]")) return;
    const command = document.createElement("section");
    command.className = "ff-di-v2-command ff-di-v2-preview";
    command.dataset.ffDiV2Command = "";
    command.innerHTML = `<article class="ff-di-v2-verdict"><div class="ff-di-v2-verdict-main"><span class="ff-di-v2-kicker">DECISION INTELLIGENCE UX V2</span><strong class="ff-di-v2-decision">PREVIEW</strong><h2>Evidence integrity becomes the product story.</h2><p>Production will show what FlipForge counted, what it excluded, why value was available or withheld, and what would need to change before the decision changes.</p></div></article>`;
    controls.insertAdjacentElement("afterend", command);
  }

  async function loadForSelection(id) {
    if (!id || (id === state.activeId && state.detail && state.evidence)) return;
    const serial = ++state.requestSerial;
    state.loading = true;
    state.activeId = id;
    try {
      const encoded = encodeURIComponent(id);
      const [detail, evidence] = await Promise.all([
        request(`/api/v1/opportunities/${encoded}`),
        request(`/api/v1/evidence/${encoded}`)
      ]);
      if (serial !== state.requestSerial || selectedOpportunityId() !== id) return;
      state.detail = detail;
      state.evidence = evidence;
      state.meta = detail.meta;
      renderServerV2();
    } catch (_) {
      if (serial === state.requestSerial) {
        state.detail = null;
        state.evidence = null;
      }
    } finally {
      if (serial === state.requestSerial) state.loading = false;
    }
  }

  function sync() {
    state.queued = false;
    if (routeName() !== "decision-intelligence") return;
    if (!isServerSurface()) {
      state.activeId = "";
      state.detail = null;
      state.evidence = null;
      renderPrototypeV2();
      return;
    }
    const id = selectedOpportunityId();
    if (!id) return;
    if (id === state.activeId && state.detail && state.evidence) {
      renderServerV2();
      return;
    }
    void loadForSelection(id);
  }

  function queue() {
    if (state.queued) return;
    state.queued = true;
    window.requestAnimationFrame(sync);
  }

  window.addEventListener("hashchange", () => {
    state.activeId = "";
    state.detail = null;
    state.evidence = null;
    window.setTimeout(queue, 30);
  });
  window.addEventListener("pageshow", queue);
  window.addEventListener("load", queue);
  document.addEventListener("change", event => {
    if (event.target?.id === "ff-di-primary") {
      state.activeId = "";
      state.detail = null;
      state.evidence = null;
      window.setTimeout(queue, 30);
    }
  });
  const main = document.getElementById("main-content");
  if (main) new MutationObserver(queue).observe(main, { childList: true, subtree: true });
  queue();
})();
