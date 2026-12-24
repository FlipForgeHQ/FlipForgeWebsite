(() => {
  "use strict";

  const CONTRACT_VERSION = "1.0";
  const HEAT_VERSION = "FORGE_HEAT_V1";
  const MAX_RESPONSE_CHARACTERS = 1_000_000;
  const PRODUCTION_HOST = /^(?:www\.)?goflipforge\.com$/i;
  const PREVIEW_HOST = /^(?:deploy-preview-\d+--goflipforge\.netlify\.app|localhost|127\.0\.0\.1)$/i;
  const APP_PATH = /^\/(?:app|saas-prototype|owner\/customer)(?:\/|$)/i;
  const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
  // The page heading as customers see it (formerly rewritten after render by customer-professional-polish.js and
  // consumer-ux-refinement.js, which alternated with each other on every frame).
  const EYEBROW = "Beta intelligence";
  const TITLE = 'Forge Heat<sup class="ff-trademark">™</sup>';

  const state = {
    main: null,
    loading: false,
    payload: null,
    error: null,
    tab: "top5",
    maxBuyRanking: false,
    generation: 0
  };

  function productionHost() {
    return PRODUCTION_HOST.test(String(window.location.hostname || ""));
  }

  function eligibleHost() {
    const host = String(window.location.hostname || "");
    return (PRODUCTION_HOST.test(host) || PREVIEW_HOST.test(host))
      && APP_PATH.test(String(window.location.pathname || ""));
  }

  function routeName() {
    return String(window.location.hash || "#/dashboard")
      .replace(/^#\/?/, "")
      .split(/[/?]/)[0] || "dashboard";
  }

  function activeGeneration(generation) {
    return generation === state.generation && routeName() === "forge-heat";
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function safeArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function correlationId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return `forge-heat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function moneyCents(value) {
    if (!Number.isSafeInteger(value)) return "Unavailable";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value / 100);
  }

  function signedMoneyCents(value) {
    if (!Number.isSafeInteger(value)) return "Unavailable";
    const formatted = moneyCents(Math.abs(value));
    return value > 0 ? `+${formatted}` : value < 0 ? `-${formatted}` : formatted;
  }

  function signedPercent(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return "Unavailable";
    return `${parsed > 0 ? "+" : ""}${parsed.toFixed(1)}%`;
  }

  function validEnvelope(payload, expectedCorrelationId) {
    const meta = payload && typeof payload === "object" && !Array.isArray(payload) ? payload.meta : null;
    return Boolean(meta)
      && meta.contractVersion === CONTRACT_VERSION
      && typeof meta.engineVersion === "string"
      && meta.engineVersion.length > 0
      && meta.authority === "Smart Opportunity"
      && meta.gradingAuthority === "Existing PSA intelligence"
      && meta.correlationId === expectedCorrelationId
      && Object.prototype.hasOwnProperty.call(payload, "data");
  }

  function validOpportunity(item) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    if (!SAFE_ID.test(String(item.requestId || "")) || !SAFE_ID.test(String(item.opportunityId || ""))) return false;
    if (typeof item.cardIdentity !== "string" || !item.cardIdentity.trim()) return false;
    if (!Number.isInteger(item.heat) || item.heat < 0 || item.heat > 100) return false;
    if (!Number.isInteger(item.confidence) || item.confidence < 0 || item.confidence > 100) return false;
    if (!Number.isInteger(item.risk) || item.risk < 0 || item.risk > 100) return false;
    if (!Number.isInteger(item.acceptedExactSales) || item.acceptedExactSales < 3) return false;
    if (!Number.isSafeInteger(item.allInAskCents) || item.allInAskCents <= 0) return false;
    if (!Number.isSafeInteger(item.supportedValueCents) || item.supportedValueCents <= item.allInAskCents) return false;
    if (!Number.isSafeInteger(item.supportedValueGapCents) || item.supportedValueGapCents <= 0) return false;
    if (!Number.isFinite(Number(item.supportedValueGapPct)) || Number(item.supportedValueGapPct) <= 0) return false;
    if (!Array.isArray(item.whyHot) || !Array.isArray(item.couldCool) || !Array.isArray(item.invalidates)) return false;
    if (item.transactionAuthority !== false) return false;
    return item.recommendation === "BUY" || item.recommendation === "WATCH";
  }

  function validData(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return false;
    if (data.kind !== "forge-heat" || data.heatVersion !== HEAT_VERSION || data.proFeature !== true) return false;
    if (!data.access || typeof data.access.allowed !== "boolean" || data.access.requiredPlan !== "PRO") return false;
    if (!data.authority || data.authority.recommendationAuthority !== "Smart Opportunity") return false;
    if (data.authority.forgeHeatRecommendationAuthority !== false || data.authority.clientComputed !== false || data.authority.transactionAuthority !== false) return false;
    if (!data.scope || data.scope.code !== "SAVED_EVALUATED_UNIVERSE" || data.scope.marketWide !== false || data.scope.continuousMarketScannerActive !== false) return false;
    if (!Array.isArray(data.top5) || !Array.isArray(data.hiddenGems) || !Array.isArray(data.highestEdge)) return false;
    if (data.locked === true) return data.top5.length === 0 && data.hiddenGems.length === 0 && data.highestEdge.length === 0;
    return [...data.top5, ...data.hiddenGems, ...data.highestEdge].every(validOpportunity);
  }

  async function parseResponse(response) {
    const text = await response.text();
    if (text.length > MAX_RESPONSE_CHARACTERS) {
      throw Object.assign(new Error("The Forge Heat response exceeded the browser safety limit."), { code: "FORGE_HEAT_RESPONSE_TOO_LARGE" });
    }
    try {
      return text ? JSON.parse(text) : {};
    } catch (_) {
      throw Object.assign(new Error("The Forge Heat gateway returned invalid JSON."), { code: "FORGE_HEAT_INVALID_JSON" });
    }
  }

  async function load() {
    const requestCorrelationId = correlationId();
    const response = await fetch("/api/v1/forge-heat?limit=500", {
      method: "GET",
      headers: { Accept: "application/json", "X-Correlation-Id": requestCorrelationId },
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error"
    });
    const payload = await parseResponse(response);
    if (!response.ok) {
      const upstream = payload?.error || {};
      throw Object.assign(new Error(upstream.message || `Forge Heat request failed with status ${response.status}.`), {
        code: upstream.code || "FORGE_HEAT_REQUEST_FAILED",
        status: response.status,
        correlationId: upstream.correlationId || requestCorrelationId
      });
    }
    // Phase 5: a decision whose values the server withheld (one or a few data-provider sales) has no value to rank by,
    // so it is never ranked here, even if an older read path lists it; it stays in the server's unscored preview.
    const trustDisplay = window.FlipForgeTrustDisplay;
    if (payload?.data && typeof payload.data === "object" && trustDisplay?.valuesWithheld) {
      for (const key of ["top5", "hiddenGems", "highestEdge"]) {
        if (Array.isArray(payload.data[key])) payload.data[key] = payload.data[key].filter(item => !trustDisplay.valuesWithheld(item));
      }
    }
    if (!validEnvelope(payload, requestCorrelationId) || !validData(payload.data)) {
      throw Object.assign(new Error("The Forge Heat response failed the FlipForge authority contract."), { code: "FORGE_HEAT_CONTRACT_INVALID" });
    }
    return payload;
  }

  function bandLabel(value) {
    return ({
      WHITE_HOT: "WHITE HOT",
      HOT: "HOT",
      HEATING_UP: "HEATING UP",
      WARM: "WARM"
    })[String(value || "")] || "HEAT";
  }

  function list(items) {
    const values = safeArray(items).filter(value => typeof value === "string" && value.trim());
    if (!values.length) return `<li>No additional factor was reported.</li>`;
    return values.map(value => `<li>${escapeHtml(value)}</li>`).join("");
  }

  // What the customer would keep at the supported value after their own saved selling costs (from Sell Watch). The
  // server computes every figure; rows that are not exactly as expected are not shown.
  // Same channel names as the server and Sell Watch (DEALER_DIRECT, not DEALER, which silently dropped dealer rows).
  const AFTER_COST_CHANNELS = ["MARKETPLACE", "AUCTION_HOUSE", "CONSIGNMENT", "DEALER_DIRECT", "PRIVATE_SALE", "OTHER"];
  function afterCostRows(item) {
    if (!Array.isArray(item?.afterYourCosts)) return [];
    return item.afterYourCosts.filter(row => row && typeof row === "object"
      && AFTER_COST_CHANNELS.includes(row.channel) && typeof row.channelName === "string" && row.channelName.trim()
      && row.atPriceCents === item.supportedValueCents
      && [row.keepCents, row.yourCostsCents, row.differenceFromAskCents].every(Number.isSafeInteger)
      && row.yourCostsCents >= 0 && row.keepCents + row.yourCostsCents === row.atPriceCents
      && row.differenceFromAskCents === row.keepCents - item.allInAskCents);
  }

  function afterCostsBlock(item) {
    const rows = afterCostRows(item);
    if (!rows.length) return "";
    return `<div class="forge-heat-after-costs" data-forge-heat-after-costs><span class="forge-heat-section-label">After your selling costs</span><ul>${rows.map(row =>
      `<li><strong>${escapeHtml(row.channelName)}:</strong> at the supported value of ${moneyCents(row.atPriceCents)}, you would keep ${moneyCents(row.keepCents)} after ${moneyCents(row.yourCostsCents)} of your costs, ${row.differenceFromAskCents >= 0 ? `${moneyCents(row.differenceFromAskCents)} more` : `${moneyCents(-row.differenceFromAskCents)} less`} than the all-in ask.</li>`
    ).join("")}</ul><small>From the costs you saved in Sell Watch. For reference only: Heat and the decision do not use it.</small></div>`;
  }

  // The ranked view ("control room"), rendered from the server's data. It replaces forge-heat-control-room-v2.js,
  // which rebuilt this view by reading the text of rendered cards back out of the page.
  function heatTone(heat) {
    const n = Number(heat);
    if (!Number.isFinite(n)) return "neutral";
    if (n >= 90) return "white";
    if (n >= 80) return "hot";
    if (n >= 70) return "heating";
    if (n >= 60) return "warm";
    return "cool";
  }

  function factors(items) {
    const values = safeArray(items).filter(value => typeof value === "string" && value.trim());
    return values.length ? values : ["No additional factor was reported."];
  }

  function confidenceText(item) {
    return item.confidence === null || item.confidence === undefined || item.confidence === "" || !Number.isFinite(Number(item.confidence))
      ? "Unavailable" : `${item.confidence}/100`;
  }

  function firstAfterCosts(item) {
    const row = afterCostRows(item)[0];
    if (!row) return "—";
    return `${row.differenceFromAskCents >= 0 ? "+" : "−"}${moneyCents(Math.abs(row.differenceFromAskCents))} vs ask <small>${escapeHtml(row.channelName)}</small>`;
  }

  // Forge Heat ranks saved evaluations (FlipForge2 SaaSForgeHeatService): every amount and count is as evaluated.
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function evaluatedText(item) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(item?.evaluatedAt || ""));
    return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : "";
  }
  function salesText(item) {
    const n = item?.acceptedExactSales;
    return Number.isSafeInteger(n) && n >= 0 ? `${n} exact sale${n === 1 ? "" : "s"}` : "Unavailable";
  }

  function controlRoom(items) {
    const rows = safeArray(items);
    const lead = rows[0];
    const withCosts = rows.some(item => afterCostRows(item).length);
    const withMaxBuy = rows.some(hasMaxBuy);
    const gap = item => `${signedMoneyCents(item.supportedValueGapCents)} ${signedPercent(item.supportedValueGapPct)}`;
    const id = item => SAFE_ID.test(String(item.opportunityId || "")) ? item.opportunityId : "";
    return `<section class="ff-heat-control-room" data-ff-heat-control-room-source="data" aria-label="Forge Heat ranked opportunity intelligence">
      <div class="ff-heat-console-head">
        <div><span class="eyebrow">RANKED FROM YOUR SAVED EVALUATIONS</span><h2>🔥 Forge Heat — ${escapeHtml(rows.length > 5 ? "Top Opportunities" : `Top ${rows.length}`)}</h2></div>
        <span class="ff-heat-live-dot" data-forge-heat-scope="saved">SAVED</span>
      </div>
      <div class="ff-heat-console-grid">
        <div class="ff-heat-table-wrap">
          <table class="ff-heat-table">
            <thead><tr><th>Rank</th><th>Card</th><th>Heat</th><th>Ask when evaluated</th>${withMaxBuy ? "<th>Max Buy</th><th>Under Max Buy</th>" : ""}<th>Supported at decision</th><th>Value Gap</th>${withCosts ? "<th>After your costs</th>" : ""}<th>Confidence</th><th>Evidence</th><th>Risk</th></tr></thead>
            <tbody>${rows.map(item => `<tr>
              <td class="ff-heat-rank-cell">#${escapeHtml(item.rank)}</td>
              <td><strong>${id(item) ? `<a href="#/opportunities/${escapeHtml(id(item))}" data-forge-heat-card-link>${escapeHtml(item.cardIdentity)}</a>` : escapeHtml(item.cardIdentity)}</strong><small>${escapeHtml(item.recommendation)}${evaluatedText(item) ? ` · evaluated ${escapeHtml(evaluatedText(item))}` : ""}</small></td>
              <td><span class="ff-heat-score-pill" data-tone="${heatTone(item.heat)}">🔥 ${escapeHtml(item.heat)}</span></td>
              <td>${moneyCents(item.allInAskCents)}</td>${withMaxBuy ? `<td>${hasMaxBuy(item) ? moneyCents(item.maximumBuyPriceCents) : "—"}</td><td class="ff-heat-positive">${escapeHtml(headroomText(item))}</td>` : ""}<td>${moneyCents(item.supportedValueCents)}</td><td class="ff-heat-positive">${escapeHtml(gap(item))}</td>
              ${withCosts ? `<td>${firstAfterCosts(item)}</td>` : ""}
              <td>${escapeHtml(confidenceText(item))}</td><td>${escapeHtml(salesText(item))}</td><td>${escapeHtml(item.risk)}/100</td>
            </tr>`).join("")}</tbody>
          </table>
        </div>
        <aside class="ff-heat-band-panel">
          <span class="eyebrow">HEAT SCORE</span><strong>Evidence-adjusted rank</strong><small>0–100 Forge Heat score from your saved evaluations.</small>
          <div class="ff-heat-bands">
            <div><b>90–100</b><span>WHITE HOT 🔥🔥🔥</span></div>
            <div><b>80–89</b><span>HOT 🔥🔥</span></div>
            <div><b>70–79</b><span>HEATING UP 🔥</span></div>
            <div><b>60–69</b><span>WARM</span></div>
            <div><b>&lt;60</b><span>LOWER HEAT</span></div>
          </div>
        </aside>
      </div>
      <div class="ff-heat-deep-grid">
        <article class="ff-heat-deep-dive">
          <span class="eyebrow">DEEP DIVE TRACEBACK · #${escapeHtml(lead.rank)}</span>
          <h3>${escapeHtml(lead.cardIdentity)}</h3>
          <div class="ff-heat-deep-metrics">${hasMaxBuy(lead) ? `<div><span>Under saved Max Buy</span><strong>${escapeHtml(headroomText(lead))}</strong></div>` : ""}<div><span>Value gap</span><strong>${escapeHtml(gap(lead))}</strong></div><div><span>Confidence</span><strong>${escapeHtml(confidenceText(lead))}</strong></div><div><span>Risk</span><strong>${escapeHtml(lead.risk)}/100</strong></div><div><span>Evidence at decision</span><strong>${escapeHtml(salesText(lead))}</strong></div></div>${evaluatedText(lead) ? `<p class="ff-heat-evaluated" data-forge-heat-evaluated>Evaluated ${escapeHtml(evaluatedText(lead))}. Forge Heat ranks saved evaluations; it does not re-check listings or prices.</p>` : ""}
          ${afterCostsBlock(lead)}
          ${id(lead) ? `<a class="button button-secondary" href="#/opportunities/${escapeHtml(id(lead))}">Open Smart Opportunity decision →</a>` : ""}
        </article>
        <article class="ff-heat-gates">
          <span class="eyebrow">QUALIFICATION TRACE</span><h3>Why it surfaced</h3><ul>${factors(lead.whyHot).map(value => `<li>${escapeHtml(value)}</li>`).join("")}</ul>
        </article>
        <article class="ff-heat-cool">
          <span class="eyebrow">RISK CHECK</span><h3>What could cool it</h3><ul>${factors(lead.couldCool).map(value => `<li>${escapeHtml(value)}</li>`).join("")}</ul>
        </article>
      </div>
      <div class="ff-heat-authority-strip"><strong>Smart Opportunity remains the decision authority.</strong><span>Forge Heat ranks qualified saved evaluations; it does not create a second BUY/WATCH/VERIFY/PASS authority or authorize transactions.${withCosts ? " Amounts after your selling costs are for reference only." : " It does not estimate profit."}</span></div>
    </section>`;
  }

  // Plain-language versions of the server's reasons a saved evaluation was not ranked. The server decides; the browser
  // only groups and counts the reasons it was given. Unknown reasons are shown under "Other".
  const REASON_GROUPS = [
    ["legacy", "Based on earlier sales FlipForge no longer uses", reason => /^LEGACY:/.test(reason)],
    ["sales", "Fewer than 3 exactly matched completed sales", reason => /exact (trusted )?completed sales are required/i.test(reason)],
    ["decision", "The decision is not BUY or WATCH", reason => /^Smart Opportunity is /i.test(reason)],
    ["value", "No evidence-supported value", reason => /Evidence-supported value is unavailable/i.test(reason)],
    ["gap", "Supported value is not above the asking price", reason => /does not exceed the all-in ask/i.test(reason)],
    ["ask", "No asking price was saved", reason => /positive all-in ask is required/i.test(reason)],
    ["confidence", "Confidence is below the minimum", reason => /Confidence is below/i.test(reason)],
    ["risk", "Risk is above the maximum", reason => /Risk exceeds/i.test(reason)],
    ["identity", "The exact card is not identified", reason => /identity is unavailable/i.test(reason)],
    ["identityUnconfirmed", "The saved decision did not confirm the exact card", reason => /did not confirm the exact card/i.test(reason)],
    ["maxBuy", "No Max Buy was saved with the decision", reason => /No Max Buy was saved/i.test(reason)],
    ["aboveMaxBuy", "Priced above your saved Max Buy", reason => /above the saved Max Buy/i.test(reason)],
    ["age", "Evaluated more than 30 days ago", reason => /freshness window/i.test(reason)]
  ];

  function unscoredReasons(item) {
    if (!item || typeof item !== "object") return [];
    const reasons = Array.isArray(item.reasons) ? item.reasons.filter(reason => typeof reason === "string") : [];
    return item.evidenceProvenanceStatus === "LEGACY_PROVIDER_DERIVED" || item.legacyNotice ? ["LEGACY:", ...reasons] : reasons;
  }

  // The server's own counts over every evaluation that was not ranked (newer backends). Each code maps to the same
  // plain-language label as the preview grouping below; a code this page does not know is counted under "Other".
  const REASON_CODES = {
    LEGACY_DERIVED_EXCLUDED: "legacy",
    THIN_EXACT_EVIDENCE: "sales",
    DECISION_NOT_BUY_OR_WATCH: "decision",
    SUPPORTED_VALUE_UNAVAILABLE: "value",
    SUPPORTED_VALUE_NOT_ABOVE_ASK: "gap",
    ASK_MISSING: "ask",
    LOW_CONFIDENCE: "confidence",
    HIGH_RISK: "risk",
    CARD_IDENTITY_MISSING: "identity",
    OUTSIDE_FRESHNESS_WINDOW: "age",
    EXACT_IDENTITY_NOT_CONFIRMED: "identityUnconfirmed",
    MAX_BUY_UNAVAILABLE: "maxBuy",
    ASK_ABOVE_MAX_BUY: "aboveMaxBuy"
  };

  // Forge Heat v2 (FlipForge2 #968): ranked by headroom under the saved Max Buy. Older backends omit these fields.
  function maxBuyRanking(data) {
    return data?.rankingBasis === "MAX_BUY_HEADROOM" || data?.scope?.rankingBasis === "MAX_BUY_HEADROOM";
  }

  function hasMaxBuy(item) {
    return Number.isSafeInteger(item?.maximumBuyPriceCents) && item.maximumBuyPriceCents > 0
      && Number.isFinite(Number(item?.maxBuyHeadroomPct));
  }

  function headroomText(item) {
    if (!hasMaxBuy(item)) return "—";
    const cents = Number(item.maxBuyHeadroomCents);
    return `${moneyCents(Number.isSafeInteger(cents) ? cents : 0)} (${Number(item.maxBuyHeadroomPct).toFixed(1)}%)`;
  }

  // Saved decisions that fail only on price, at most 10% above the saved Max Buy. Listed, never ranked or scored.
  function nearLimitSection(data) {
    const rows = safeArray(data?.nearBuyingLimit).filter(item => item && SAFE_ID.test(String(item.opportunityId || ""))
      && (item.recommendation === "BUY" || item.recommendation === "WATCH") && item.ranked === false && item.heatAvailable === false
      && Number.isSafeInteger(item.allInAskCents) && Number.isSafeInteger(item.maximumBuyPriceCents) && item.maximumBuyPriceCents > 0);
    if (!rows.length) return "";
    return `<section class="forge-heat-near-limit" data-forge-heat-near-limit>
      <div><span class="forge-heat-section-label">Near your buying limit · not ranked</span><p>These saved decisions passed every check except price: the saved all-in ask was above the saved Max Buy by 10% or less. Forge Heat does not rank them. A lower price at a new evaluation could qualify them.</p></div>
      <ul>${rows.map(item => `<li data-forge-heat-near-card="${escapeHtml(item.opportunityId)}"><div><strong>${escapeHtml(item.cardIdentity || "Saved card")}</strong><small>${escapeHtml(item.recommendation)} · ask ${moneyCents(item.allInAskCents)} · Max Buy ${moneyCents(item.maximumBuyPriceCents)} · ${moneyCents(Math.max(0, item.allInAskCents - item.maximumBuyPriceCents))} above (${escapeHtml(Number(item.aboveMaxBuyPct).toFixed(1))}%)</small></div><div class="forge-heat-near-actions"><a class="button button-secondary" href="#/opportunities/${encodeURIComponent(item.opportunityId)}">Open decision</a><a class="button button-secondary" href="#/evaluate/${encodeURIComponent(item.opportunityId)}">Re-evaluate</a></div></li>`).join("")}</ul>
    </section>`;
  }

  function serverReasonRows(data) {
    const total = Number(data?.summary?.unscored);
    const counts = data?.summary?.unscoredReasonCounts;
    if (!Array.isArray(counts) || !counts.length || !Number.isInteger(total) || total <= 0) return null;
    const rows = new Map();
    for (const entry of counts) {
      const count = Number(entry?.count);
      // Malformed counts fall back to the preview grouping rather than showing numbers that cannot be right.
      if (!entry || typeof entry.code !== "string" || !Number.isInteger(count) || count <= 0 || count > total) return null;
      const group = REASON_GROUPS.find(([key]) => key === REASON_CODES[entry.code]);
      const label = group ? group[1] : "Other";
      const row = rows.get(label) || { count: 0, cards: [], notListed: 0, ids: new Set() };
      row.count += count;
      // The saved cards this reason affects (newer backends). Only well-formed entries are shown; the rest are
      // counted under "and N more" so the list never claims to be complete when it is not.
      const listed = Array.isArray(entry.cards) ? entry.cards : [];
      let shown = 0;
      for (const card of listed) {
        const id = String(card?.opportunityId || "");
        const name = typeof card?.cardIdentity === "string" ? card.cardIdentity.trim() : "";
        if (!SAFE_ID.test(id) || row.ids.has(id)) continue;
        row.ids.add(id);
        row.cards.push({ id, name: name || "Saved card" });
        shown += 1;
      }
      const notListed = Number(entry.cardsNotListed);
      row.notListed += Math.max(0, count - shown, Number.isInteger(notListed) && notListed > 0 ? notListed : 0);
      rows.set(label, row);
    }
    const order = [...REASON_GROUPS.map(([, label]) => label), "Other"];
    return { total, rows: [...rows.entries()].sort((a, b) => b[1].count - a[1].count || order.indexOf(a[0]) - order.indexOf(b[0])) };
  }

  // A reason with its cards: each opens that card's saved decision. Display only; nothing here changes Heat.
  function serverReasonList(scope, rows) {
    const item = ([label, row]) => {
      const head = `<span>${escapeHtml(label)}</span><strong>${escapeHtml(row.count)}</strong>`;
      if (!row.cards.length) return `<li>${head}</li>`;
      const more = row.notListed > 0 ? `<li class="forge-heat-why-more">and ${escapeHtml(row.notListed)} more</li>` : "";
      return `<li class="forge-heat-why-reason"><details data-forge-heat-why-reason><summary>${head}</summary><ul class="forge-heat-why-cards">${row.cards.map(card =>
        `<li><a href="#/opportunities/${encodeURIComponent(card.id)}" data-forge-heat-why-card>${escapeHtml(card.name)}</a></li>`).join("")}${more}</ul></details></li>`;
    };
    return `<div class="forge-heat-why" data-forge-heat-why data-forge-heat-why-source="server"><span class="forge-heat-section-label">Why nothing qualifies yet</span><p>${escapeHtml(scope)}, by reason. A card can have more than one reason. Open a reason to see its cards.</p><ul>${rows.map(item).join("")}</ul></div>`;
  }

  function reasonList(scope, rows) {
    return `<div class="forge-heat-why" data-forge-heat-why><span class="forge-heat-section-label">Why nothing qualifies yet</span><p>${escapeHtml(scope)}, by reason. A card can have more than one reason.</p><ul>${rows.map(([label, count]) => `<li><span>${escapeHtml(label)}</span><strong>${escapeHtml(count)}</strong></li>`).join("")}</ul></div>`;
  }

  function reasonSummary(data) {
    const server = serverReasonRows(data);
    if (server) {
      const scope = `All ${server.total} of your evaluation${server.total === 1 ? "" : "s"} that ${server.total === 1 ? "was" : "were"} not ranked`;
      return serverReasonList(scope, server.rows);
    }
    const preview = safeArray(data?.unscoredPreview).filter(item => item && typeof item === "object");
    if (!preview.length) return "";
    const counts = new Map();
    for (const item of preview) {
      const groups = new Set();
      for (const reason of unscoredReasons(item)) {
        const group = REASON_GROUPS.find(([, , matches]) => matches(reason));
        groups.add(group ? group[1] : "Other");
      }
      if (!groups.size) groups.add("Other");
      // A legacy result is explained by that alone.
      const labels = groups.has(REASON_GROUPS[0][1]) ? [REASON_GROUPS[0][1]] : [...groups];
      for (const label of labels) counts.set(label, (counts.get(label) || 0) + 1);
    }
    const order = [...REASON_GROUPS.map(([, label]) => label), "Other"];
    const rows = [...counts.entries()].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]));
    const total = Number(data?.summary?.unscored);
    const scope = Number.isFinite(total) && total > preview.length
      ? `Your ${preview.length} most recent of ${total} evaluations that were not ranked`
      : `Your ${preview.length} evaluation${preview.length === 1 ? "" : "s"} that ${preview.length === 1 ? "was" : "were"} not ranked`;
    return reasonList(scope, rows);
  }

  function emptyState(tab, data) {
    const considered = Number(data?.summary?.latestEvaluationsConsidered);
    // No evaluations at all: say how to start. Evaluations that were scored and did not qualify: say why (threshold).
    const title = considered === 0 ? "No qualifying opportunities yet." : "No opportunity reaches the Forge Heat surface threshold yet.";
    const copy = considered === 0
      ? "Forge Heat ranks the cards you evaluate. Evaluate a card to start."
      : "Forge Heat scores eligible decisions first, then surfaces only those with a score of 60 or higher.";
    return `<section class="forge-heat-empty consumer-state consumer-state-empty"${considered === 0 ? ' data-forge-heat-empty="none-evaluated"' : ""}><strong>${escapeHtml(title)}</strong><p>${escapeHtml(copy)}</p>${considered === 0 ? "" : reasonSummary(data)}<a class="button button-primary" href="#/discover">Discover cards</a></section>`;
  }

  function historyBuilding(data) {
    const reason = data?.componentAvailability?.momentum?.reason || "Heat history is not yet sufficient.";
    return `<section class="forge-heat-history">
      <span class="forge-heat-history-icon" aria-hidden="true">↗</span>
      <div><span class="eyebrow">History building</span><h2>Heating Up is evidence-gated.</h2><p>${escapeHtml(reason)}</p><p>FlipForge will not manufacture momentum from a single snapshot. This view activates after governed Heat history exists.</p></div>
    </section>`;
  }

  function tabs() {
    const options = [
      ["top5", "Top 5"],
      ["hiddenGems", "Hidden Gems"],
      ["highestEdge", "Highest Edge"],
      ["heatingUp", "Heating Up"]
    ];
    return `<div class="forge-heat-tabs" role="tablist" aria-label="Forge Heat views">${options.map(([key, label]) =>
      `<button type="button" role="tab" data-heat-tab="${key}" aria-selected="${state.tab === key ? "true" : "false"}" class="${state.tab === key ? "is-active" : ""}">${label}</button>`
    ).join("")}</div>`;
  }

  function tabDescription(tab) {
    if (tab === "hiddenGems") return "High-confidence, lower-risk opportunities with deeper exact-sale support that simple discount sorting can overlook.";
    if (tab === "highestEdge") return state.maxBuyRanking
      ? "Most room under the saved Max Buy among Heat-eligible decisions: how far the saved all-in ask sits below the price at which the decision still holds its margin of safety. This is not net profit or ROI."
      : "Largest positive gap between the saved all-in ask and evidence-supported value among Heat-eligible decisions. This is not net profit or ROI.";
    if (tab === "heatingUp") return "Opportunity acceleration requires governed Heat history and is intentionally unavailable until those snapshots exist.";
    return "The strongest evidence-adjusted opportunities in your saved evaluated universe.";
  }

  function lockedView(data) {
    return `<div class="forge-heat-shell">
      ${heading(data)}
      <section class="forge-heat-lock">
        <span class="forge-heat-lock-mark" aria-hidden="true">BETA</span>
        <div><span class="eyebrow">Beta access</span><h2>Forge Heat beta access is not enabled for this account.</h2><p>${escapeHtml(data.upgradeMessage && !/upgrade to Pro/i.test(data.upgradeMessage) ? data.upgradeMessage : "Forge Heat remains in beta while its ranking and history signals are validated.")}</p><p>Your current plan: <strong>${escapeHtml(data.access?.currentPlan || "Unknown")}</strong></p><a class="button button-primary" href="#/account">View Plan &amp; Usage</a></div>
      </section>
    </div>`;
  }

  function heading(data) {
    const summary = data?.summary || {};
    return `<header class="forge-heat-hero">
      <div>
        <div class="forge-heat-title-row"><span class="eyebrow">${EYEBROW}</span></div>
        <h1>${TITLE}</h1>
        <p class="forge-heat-lead">Evidence-backed opportunity intelligence. FlipForge does not just find the gap—it tests whether the opportunity deserves to be trusted.</p>
      </div>
      <div class="forge-heat-boundary"><strong>Current scope</strong><span>Your saved, completed evaluation universe</span><small>Ranks saved evaluations · Not market-wide yet · Decision support only</small></div>
      ${data && data.locked === false ? `<div class="forge-heat-summary">
        <div><span>Evaluations considered</span><strong>${escapeHtml(summary.latestEvaluationsConsidered ?? 0)}</strong></div>
        <div><span>Eligible for scoring</span><strong>${escapeHtml(summary.heatEligible ?? 0)}</strong></div>
        <div><span>Heat 60 or higher</span><strong>${escapeHtml(summary.surfaced ?? 0)}</strong></div>
        ${Number(summary.legacyDerivedExcluded) > 0 ? `<div data-ff-legacy-excluded><span>Legacy results not scored</span><strong>${escapeHtml(summary.legacyDerivedExcluded)}</strong></div>` : ""}
        <div><span>Ranked by</span><strong>${maxBuyRanking(data) ? "Room under Max Buy" : "Value gap (V1)"}</strong></div>
      </div>` : ""}
    </header>`;
  }

  // Use only server-ranked results in the current account. Never infer a fresh BUY.
  function savedDeals(data) {
    if (data.locked !== false || data.access?.allowed !== true || !maxBuyRanking(data)) return "";
    const seen = new Set();
    const rows = [...data.top5, ...data.hiddenGems, ...data.highestEdge].filter(item => {
      if (!hasMaxBuy(item) || !Number.isSafeInteger(item.allInAskCents) || item.allInAskCents <= 0
          || item.allInAskCents >= item.maximumBuyPriceCents || seen.has(item.opportunityId)
          || item.ranked === false || item.heatAvailable === false) return false;
      seen.add(item.opportunityId);
      return true;
    });
    const list = rows.map(item => {
      const id = encodeURIComponent(item.opportunityId);
      return `<li><div><strong>${escapeHtml(item.cardIdentity)}</strong>
        <small>${escapeHtml(item.recommendation)} · Saved all-in ask ${moneyCents(item.allInAskCents)} · Max Buy ${moneyCents(item.maximumBuyPriceCents)}</small>
        <strong>${moneyCents(item.maximumBuyPriceCents - item.allInAskCents)} below the limit when evaluated</strong></div>
        <div class="forge-heat-near-actions"><a class="button button-secondary" href="#/opportunities/${id}">View decision</a>
        <a class="button button-secondary" href="#/evaluate/${id}">Re-evaluate</a></div></li>`;
    }).join("");
    return `<section class="forge-heat-near-limit" data-saved-deals>
      <h2>Saved cards below Max Buy</h2>
      ${list ? `<p>These ranked cards were below your limit when saved. Check the current price, shipping and evidence before acting. A WATCH stays a WATCH.</p>
      <details><summary>Review saved matches (${rows.length})</summary><ul>${list}</ul></details>`
      : '<p>No ranked cards here have a saved ask below Max Buy. Check the reasons below or evaluate another listing.</p>'}
      <a class="button button-secondary" href="#/discover">Find another listing</a></section>`;
  }

  function page(data) {
    if (data.locked) return lockedView(data);
    state.maxBuyRanking = maxBuyRanking(data);
    const selected = state.tab === "hiddenGems" ? data.hiddenGems
      : state.tab === "highestEdge" ? data.highestEdge
        : data.top5;
    const ranked = state.tab !== "heatingUp" && safeArray(selected).length > 0;
    const content = state.tab === "heatingUp"
      ? historyBuilding(data)
      : ranked ? "" : emptyState(state.tab, data);

    return `<div class="forge-heat-shell"${ranked ? ' data-ff-heat-control-room="true"' : ""}>
      ${heading(data)}
      ${savedDeals(data)}
      ${ranked ? `${controlRoom(selected)}${tabs()}` : ""}
      <details class="forge-heat-intelligence-bar ff-trust-note">
        <summary>How a card becomes Heat-eligible</summary>
        <div><span>Identity</span><strong>Saved evaluated card</strong></div>
        <div><span>Evidence gate</span><strong>≥ 3 matched exact sales</strong></div>
        ${maxBuyRanking(data) ? `<div><span>Price gate</span><strong>Ask at or under the saved Max Buy</strong></div><div><span>Card match</span><strong>Exact identity confirmed at decision</strong></div>` : ""}
        <div><span>Authority</span><strong>Smart Opportunity</strong></div>
        <div><span>Heat calculation</span><strong>Calculated by FlipForge, not in your browser</strong></div>
      </details>
      ${ranked ? "" : tabs()}
      <div class="forge-heat-tab-copy"><strong>${escapeHtml(state.tab === "top5" ? "Top 5" : state.tab === "hiddenGems" ? "Hidden Gems" : state.tab === "highestEdge" ? "Highest Edge" : "Heating Up")}</strong><span>${escapeHtml(tabDescription(state.tab))}</span></div>
      ${content}
      ${withheldSection(data)}
      ${nearLimitSection(data)}
      ${costsNote(data)}
      <section class="forge-heat-roadmap-boundary"><strong>What V1 does not fake</strong><p>Momentum, price stability, governed scarcity, ${data?.componentAvailability?.netEconomics?.available === true ? "" : "configurable selling-cost economics, "}market-wide scanning, and historical Heat performance remain unavailable until their server-side inputs are implemented and validated.</p></section>
    </div>`;
  }

  // Phase 5: saved decisions whose values were withheld are listed by name with the server's label: no value, no rank,
  // and Forge Heat never changes their saved verdict.
  function withheldSection(data) {
    const trustDisplay = window.FlipForgeTrustDisplay;
    if (!trustDisplay?.valuesWithheld) return "";
    const rows = safeArray(data?.unscoredPreview).filter(item => item && typeof item === "object" && trustDisplay.valuesWithheld(item)
      && SAFE_ID.test(String(item.opportunityId || "")) && typeof item.cardIdentity === "string" && item.cardIdentity.trim());
    if (!rows.length) return "";
    return `<section class="forge-heat-withheld" data-forge-heat-withheld><h2>Not ranked: value withheld</h2><p>These saved decisions rest on too few sales to show a value, so Forge Heat does not rank them. Their saved verdict stays exactly as FlipForge decided it; Forge Heat never overrides a decision.</p>
      <ul>${rows.map(item => `<li data-forge-heat-withheld-card="${escapeHtml(item.opportunityId)}"><a href="#/opportunities/${encodeURIComponent(item.opportunityId)}"><strong>${escapeHtml(item.cardIdentity)}</strong></a><span>${escapeHtml(String(item.recommendation || "").toUpperCase())}</span><small data-ff-value-withheld>${escapeHtml(trustDisplay.withheldLabel(item))}</small></li>`).join("")}</ul></section>`;
  }

  // Sell Watch is on but no selling costs are saved yet: say how to see amounts after costs (the server's own words).
  function costsNote(data) {
    const net = data?.componentAvailability?.netEconomics;
    if (!net || net.available !== false || net.affectsHeat !== false || typeof net.reason !== "string" || !net.reason.trim()) return "";
    return `<p class="forge-heat-costs-note" data-forge-heat-costs-note>${escapeHtml(net.reason)}</p>`;
  }

  function loading() {
    return `<div class="forge-heat-shell"><header class="forge-heat-hero"><div><span class="eyebrow">${EYEBROW}</span><h1>${TITLE}</h1><p class="forge-heat-lead">Loading your Forge Heat ranking…</p></div></header><div class="staging-loading consumer-state consumer-state-loading" role="status">Challenging saved decisions against Forge Heat gates…</div></div>`;
  }

  function errorView(error) {
    const signIn = error?.status === 401
      ? `<a class="button button-primary" href="${productionHost() ? "/production-auth.html?return=%2Fapp%2F%23%2Fforge-heat" : "/staging-auth.html?returnTo=%2Fsaas-prototype%2F%23%2Fforge-heat"}">Sign in securely</a>`
      : `<button class="button button-primary" type="button" data-forge-heat-retry>Retry</button>`;
    return `<div class="forge-heat-shell"><header class="forge-heat-hero"><div><span class="eyebrow">${EYEBROW}</span><h1>${TITLE}</h1></div></header><section class="panel staging-error consumer-state consumer-state-error" role="alert"><div class="panel-body">${(() => { const said = window.FlipForgeTrustDisplay?.customerErrorText ? window.FlipForgeTrustDisplay.customerErrorText(error, "Forge Heat") : { title: "Forge Heat is unavailable.", detail: "", reference: error?.code || "" }; return `<strong data-error-code="${escapeHtml(error?.code || "")}">${escapeHtml(said.title)}</strong><p>${escapeHtml(said.detail)}</p>${said.reference ? `<small>Reference: ${escapeHtml(said.reference)}</small>` : ""}`; })()}<small>No Heat score was calculated in the browser or substituted from mock data.</small><div class="page-actions">${signIn}</div></div></section></div>`;
  }

  function wire(generation = state.generation) {
    if (!state.main || !activeGeneration(generation)) return;
    state.main.querySelectorAll("[data-heat-tab]").forEach(button => {
      button.addEventListener("click", () => {
        if (!activeGeneration(generation)) return;
        state.tab = button.getAttribute("data-heat-tab") || "top5";
        renderState(generation);
      });
    });
    const retry = state.main.querySelector("[data-forge-heat-retry]");
    if (retry) retry.addEventListener("click", () => refresh(generation));
  }

  function renderState(generation = state.generation) {
    if (!state.main || !activeGeneration(generation)) return;
    if (state.loading) state.main.innerHTML = loading();
    else if (state.error) state.main.innerHTML = errorView(state.error);
    else if (state.payload) state.main.innerHTML = page(state.payload.data);
    else state.main.innerHTML = loading();
    wire(generation);
  }

  async function refresh(generation = state.generation) {
    if (!activeGeneration(generation)) return;
    state.loading = true;
    state.error = null;
    renderState(generation);
    try {
      const payload = await load();
      if (!activeGeneration(generation)) return;
      state.payload = payload;
    } catch (error) {
      if (!activeGeneration(generation)) return;
      state.payload = null;
      state.error = error;
    } finally {
      if (!activeGeneration(generation)) return;
      state.loading = false;
      renderState(generation);
    }
  }

  function render(main) {
    state.main = main;
    state.generation += 1;
    state.tab = "top5";
    state.payload = null;
    state.error = null;
    refresh(state.generation);
  }

  window.FlipForgeCustomerForgeHeat = Object.freeze({
    isEligible: eligibleHost,
    render,
    refresh
  });
})();
