/*
 * FlipForge Show Mode v1 (dealer table).
 *
 * Presentation only. The verdict, market value, Max Buy, resale, profit, ROI, negotiation target and evidence all come
 * from POST /api/v1/show-mode/quote. This file never calculates or changes a verdict or a price limit; a missing value
 * is shown as "Not established", never $0. Changing the price asks the server again over the same evidence. While the
 * server is still checking recent sales, no answer is shown and this page asks again by itself. With no asking price it
 * shows the server's Max Buy only, never a verdict. The show log stays on this device (localStorage).
 */
(() => {
  "use strict";
  const ROUTE = "/api/v1/show-mode/quote";
  const VERDICTS = new Set(["BUY", "WATCH", "VERIFY", "PASS"]);
  const LOG_KEY = "flipforge.showMode.log.v1";
  const NOT_ESTABLISHED = "Not established";
  const HEADLINES = {
    BUY: "Good price. The evidence supports buying at this price.",
    WATCH: "Close. Try to get the price down to the offer below.",
    PASS: "Too expensive at this price.",
    VERIFY: "Not enough proof to judge this price yet."
  };
  const $ = id => document.getElementById(id);
  let mode = "fields";
  let lastQuote = null;   // the answer for the inputs on screen right now; null whenever they lack one
  let autoRecheck = false; // after a successful check, price/tax/confirmation changes ask the server again
  let sequence = 0;       // each request remembers its number; an answer counts only if no later change happened
  let inFlight = false;   // a request for the inputs on screen is on its way
  let recheckQueued = false; // a recheck for the newest inputs is waiting to start
  let timer = null;
  let salesWaits = 0;     // how many times this check has waited for recent sales
  const MAX_SALES_WAITS = 8;
  let bringIntoView = false; // after a tap on the button, scroll the phone to the answer once
  const PRICE_NOT_GIVEN_CENTS = 100; // the server needs a price; Max Buy does not depend on it

  const dollars = cents => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  function toCents(text) {
    const cleaned = String(text || "").replace(/[$,\s]/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
    return Math.round(Number(cleaned) * 100);
  }

  // The same choices as Discover's guided search (customer-discovery.js); scripts/validate-show-mode-v1.py keeps them equal.
  const GUIDED_YEARS = (() => { const top = new Date().getFullYear() + 1, out = []; for (let y = top; y >= 1880; y -= 1) { if (y < top && y >= 1950) out.push(y + "-" + String((y + 1) % 100).padStart(2, "0")); out.push(String(y)); } return out; })();
  const GUIDED_MAKERS = ["Topps", "Bowman", "Panini", "Upper Deck", "Donruss", "Fleer", "Score", "Leaf", "O-Pee-Chee", "Other"];
  const GUIDED_GRADERS = ["PSA", "BGS", "SGC", "CGC", "CSG", "TAG", "BCCG"];
  const GUIDED_GRADES = ["10", "9.5", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"];
  const addOptions = (id, items) => items.forEach(item => $(id).add(new Option(item, item)));
  addOptions("year", GUIDED_YEARS);
  addOptions("maker", GUIDED_MAKERS);
  addOptions("grader", [...GUIDED_GRADERS, "Raw"]);
  addOptions("grade", GUIDED_GRADES);

  const startsWithMaker = (set, maker) => (set.toLowerCase() + " ").startsWith(maker.toLowerCase() + " ");

  // "Other" shows its own box; a raw card has no grade.
  function syncChoices() {
    $("otherMaker").hidden = $("maker").value !== "Other";
    $("grade").disabled = $("grader").value === "Raw";
  }

  // What still has to be chosen before a check, or "" when the card is complete enough to ask.
  function missingChoice() {
    if (mode === "text") return "";
    if (!$("year").value) return "Select the year.";
    const set = $("set").value.trim();
    if ($("maker").value === "Other" && !$("other").value.trim()) return "Enter the manufacturer's name.";
    if (!$("maker").value && !GUIDED_MAKERS.some(maker => startsWithMaker(set, maker))) return "Select the manufacturer.";
    if (!set || !$("player").value.trim()) return "Enter the set and the player.";
    if ($("grader").value !== "Raw" && !$("grade").value) return "Select the grade, or choose Raw for an ungraded card.";
    return "";
  }

  function identity() {
    if (mode === "text") return $("identityText").value.trim().replace(/\s+/g, " ");
    const parts = [];
    const year = $("year").value;
    const maker = ($("maker").value === "Other" ? $("other").value : $("maker").value).trim();
    const set = $("set").value.trim();
    const player = $("player").value.trim();
    const number = $("number").value.trim().replace(/^#/, "");
    const parallel = $("parallel").value.trim();
    const grader = $("grader").value;
    const grade = $("grade").value;
    if (year) parts.push(year);
    if (maker && !startsWithMaker(set, maker)) parts.push(maker); // "Topps" + "Topps Chrome" is one Topps
    if (set) parts.push(set);
    if (player) parts.push(player);
    if (number) parts.push("#" + number);
    if (parallel && !/^base$/i.test(parallel)) parts.push(parallel);
    if (grader === "Raw") parts.push("Raw");
    else if (grade) parts.push(grader + " " + grade);
    return parts.join(" ");
  }

  function refreshPreview() {
    const text = identity();
    $("identityPreview").textContent = text ? "Checking: " + text : "";
  }

  function setTab(next) {
    if (next !== mode) { cancelPending(); autoRecheck = false; clearResult(); $("waiting").hidden = true; }
    mode = next;
    $("tabFields").setAttribute("aria-selected", String(next === "fields"));
    $("tabText").setAttribute("aria-selected", String(next === "text"));
    $("fieldsPanel").hidden = next !== "fields";
    $("textPanel").hidden = next !== "text";
    refreshPreview();
  }

  function showError(message) {
    const box = $("error");
    box.textContent = message;
    box.hidden = false;
  }

  // Drop any request still on its way (its answer will be ignored) and give the button back.
  function cancelPending() {
    clearTimeout(timer);
    recheckQueued = false;
    sequence++;
    inFlight = false;
    $("check").disabled = false;
  }

  function setLogging(enabled) {
    document.querySelectorAll("[data-outcome]").forEach(b => { b.disabled = !enabled; });
  }

  // The inputs changed: the answer on screen no longer belongs to them. It can't be logged until a new one arrives.
  function markStale() {
    lastQuote = null;
    setLogging(false);
    if (!$("result").hidden) {
      $("result").classList.add("sm-stale");
      $("speed").textContent = "Rechecking this price…";
    }
  }

  // No successful answer for the current inputs: take the old one off the screen entirely.
  function clearResult() {
    lastQuote = null;
    setLogging(false);
    $("result").hidden = true;
    $("result").classList.remove("sm-stale");
  }

  function failCheck(message) {
    clearResult();
    $("waiting").hidden = true;
    showError(message);
  }

  function figure(id, cents, signed) {
    const el = $(id);
    if (cents === null || cents === undefined) {
      el.textContent = NOT_ESTABLISHED;
      el.classList.add("sm-na");
      return;
    }
    el.classList.remove("sm-na");
    el.textContent = (signed && cents > 0 ? "+" : "") + dollars(cents);
  }

  function validQuote(payload) {
    const data = payload && payload.data;
    return data && data.kind === "showModeQuote" && VERDICTS.has(data.verdict)
      && data.transactionAuthorized === false && data.profitGuaranteed === false && data.persisted === false;
  }

  // Where the sales behind this answer came from, in the server's words, and how many new cards are left today.
  function showSales(sales) {
    const parts = [];
    if (sales && typeof sales.message === "string" && sales.message) parts.push(sales.message);
    const left = sales ? sales.newCardsLeftToday : null;
    if (Number.isInteger(left) && left >= 0) parts.push(left + " new card" + (left === 1 ? "" : "s") + " left today.");
    $("sales").textContent = parts.join(" ");
  }

  // The server is still checking recent sales: no price or verdict yet. Ask again shortly, a limited number of times.
  function waitForSales(sales) {
    clearResult();
    if (salesWaits >= MAX_SALES_WAITS) {
      $("waiting").hidden = true;
      return showError("Recent sales are taking longer than usual. Tap the button to try again.");
    }
    salesWaits++;
    $("error").hidden = true;
    $("waiting").textContent = (sales && sales.message) || "Still checking recent sales.";
    $("waiting").hidden = false;
    const seconds = Math.min(15, Math.max(2, Number(sales && sales.retryAfterSeconds) || 3));
    recheckQueued = true;
    timer = setTimeout(() => { recheckQueued = false; check(true); }, seconds * 1000);
  }

  // No asking price: only the most to pay. The verdict and profit belong to a price nobody named, so they stay hidden.
  function renderWalkAway(q) {
    const known = q.maximumBuyPriceCents !== null && q.maximumBuyPriceCents !== undefined;
    lastQuote = null;
    setLogging(false);
    $("verdict").textContent = known ? dollars(q.maximumBuyPriceCents) : "NO LIMIT YET";
    $("verdict").className = "sm-verdict " + (known ? "WATCH" : "VERIFY");
    $("headline").textContent = known
      ? "The most to pay, including any sales tax. Walk away above this."
      : "Not enough proof to set a walk-away price yet.";
    if (known) { $("why").textContent = ""; $("change").textContent = ""; }
  }

  function render(q, roundTripMs, walkAway) {
    lastQuote = q;
    $("waiting").hidden = true;
    $("result").classList.toggle("sm-no-ask", walkAway);
    showSales(q.sales);
    autoRecheck = true;
    $("error").hidden = true;
    $("result").hidden = false;
    $("result").classList.remove("sm-stale");
    setLogging(true);
    const verdict = $("verdict");
    verdict.textContent = q.verdict;
    verdict.className = "sm-verdict " + q.verdict;
    $("speed").textContent = "Answered in " + (roundTripMs / 1000).toFixed(1) + " s";
    $("headline").textContent = HEADLINES[q.verdict];
    figure("fAsk", q.askingPriceCents);
    figure("fValue", q.marketValueCents);
    figure("fMax", q.maximumBuyPriceCents);
    if (q.negotiationTargetCents !== null && q.negotiationTargetCents !== undefined) {
      figure("fTarget", q.negotiationTargetCents);
    } else {
      const el = $("fTarget");
      el.classList.add("sm-na");
      el.textContent = q.maximumBuyPriceCents !== null && q.maximumBuyPriceCents !== undefined
        ? "Already at or under Max Buy" : NOT_ESTABLISHED;
    }
    figure("fNet", q.estimatedNetResaleCents);
    figure("fProfit", q.estimatedProfitCents, true);
    const roi = $("fRoi");
    if (q.estimatedRoiBasisPoints === null || q.estimatedRoiBasisPoints === undefined) {
      roi.textContent = NOT_ESTABLISHED;
      roi.classList.add("sm-na");
    } else {
      roi.classList.remove("sm-na");
      roi.textContent = (q.estimatedRoiBasisPoints / 100).toFixed(1) + "%";
    }
    const ev = q.evidence || {};
    $("fEvidence").textContent = (ev.exactCompletedSales || 0) + " exact sale" + (ev.exactCompletedSales === 1 ? "" : "s")
      + " · " + String(ev.strength || "INSUFFICIENT").toLowerCase();
    $("fLiquidity").textContent = ev.liquidity || NOT_ESTABLISHED;
    $("why").textContent = q.explanation || "";
    const change = q.missingRequirement && !/^None/.test(q.missingRequirement) ? q.missingRequirement : q.nextAction;
    $("change").textContent = change ? "What would change this: " + change : "";
    $("receipt").textContent = q.decisionReceipt ? JSON.stringify(q.decisionReceipt, null, 2) : "No receipt for this check.";
    if (walkAway) renderWalkAway(q);
    if (bringIntoView) $("result").scrollIntoView({ block: "start" });
    bringIntoView = false;
  }

  async function check(waited) {
    const card = identity();
    const walkAway = !$("ask").value.trim();
    const ask = walkAway ? PRICE_NOT_GIVEN_CENTS : toCents($("ask").value);
    if (waited !== true) salesWaits = 0;
    const taxText = $("tax").value.trim();
    const tax = taxText && !walkAway ? toCents(taxText) : 0;
    cancelPending(); // any answer still on its way belongs to older inputs
    const mine = sequence;
    if (card.length < 3) return failCheck("Enter the card first: year, set, player, card number and grade.");
    if (missingChoice()) return failCheck(missingChoice());
    if (!ask) return failCheck("Enter the asking price as a dollar amount, or leave it empty to see the most to pay.");
    if (tax === null) return failCheck("Enter the sales tax as a dollar amount, or leave it empty.");
    markStale();
    const started = performance.now();
    inFlight = true;
    $("check").disabled = true;
    try {
      const response = await fetch(ROUTE, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ cardIdentity: card, askingPriceCents: ask, salesTaxCents: tax,
          identityConfirmed: $("confirmed").checked }),
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error"
      });
      let payload = null;
      try { payload = await response.json(); } catch (ignored) { payload = null; }
      if (mine !== sequence) return; // a newer price was asked for; drop this answer
      if (!response.ok) {
        const code = payload && payload.error && payload.error.code;
        if (response.status === 404) return failCheck("Card Show Mode isn't switched on for your account yet.");
        if (response.status === 401 || response.status === 403) return failCheck("Please sign in to FlipForge again, then retry.");
        return failCheck((payload && payload.error && payload.error.message) || ("FlipForge couldn't check this price (" + (code || response.status) + ")."));
      }
      if (!validQuote(payload)) return failCheck("FlipForge returned an answer this screen can't trust, so it isn't shown.");
      const sales = payload.data.sales;
      if (sales && sales.status === "LOADING") return waitForSales(sales);
      render(payload.data, performance.now() - started, walkAway);
    } catch (error) {
      if (mine === sequence) failCheck("No connection to FlipForge. Check your signal and try again.");
    } finally {
      if (mine === sequence) { inFlight = false; $("check").disabled = false; }
    }
  }

  // Price, tax or confirmation changed: whatever is on screen or on its way belongs to the old inputs.
  function scheduleRecheck() {
    const wasPending = inFlight || recheckQueued; // typing several keys keeps the queued recheck alive
    cancelPending();
    markStale();
    // Ask again for the new inputs after a successful check, or if a check was already under way or queued.
    if (autoRecheck || wasPending) {
      recheckQueued = true;
      timer = setTimeout(() => { recheckQueued = false; check(); }, 350);
    }
  }

  // ---- Show log (this device only) ----
  function readLog() {
    try { return JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch (ignored) { return []; }
  }
  function writeLog(entries) {
    try { localStorage.setItem(LOG_KEY, JSON.stringify(entries)); return true; } catch (ignored) { return false; }
  }
  // The log stores UTC (ISO) so the CSV is unambiguous; the list shows the phone's own clock time, e.g. "1:59 PM".
  function localTime(iso) {
    const when = new Date(iso);
    return isNaN(when) ? "" : when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  function renderLog() {
    const list = $("log");
    list.replaceChildren();
    readLog().slice().reverse().forEach(e => {
      const li = document.createElement("li");
      li.textContent = `${localTime(e.time)} · ${e.card} · ask ${dollars(e.askCents)} · ${e.verdict}`
        + (e.maxBuyCents ? ` · Max Buy ${dollars(e.maxBuyCents)}` : "")
        + (e.agreedCents ? ` · agreed ${dollars(e.agreedCents)}` : "") + ` · ${e.outcome.toLowerCase()}`;
      list.append(li);
    });
  }
  function logOutcome(outcome) {
    if (!lastQuote) return;
    const agreedText = $("agreed").value.trim();
    const agreed = agreedText ? toCents(agreedText) : null;
    if (agreedText && agreed === null) return showError("Enter the agreed price as a dollar amount.");
    const entries = readLog();
    entries.push({
      time: new Date().toISOString(), card: lastQuote.cardIdentity || identity(),
      identityConfirmed: lastQuote.identityConfirmedByCustomer === true,
      askCents: lastQuote.askingPriceCents, verdict: lastQuote.verdict,
      maxBuyCents: lastQuote.maximumBuyPriceCents, targetCents: lastQuote.negotiationTargetCents,
      marketValueCents: lastQuote.marketValueCents, agreedCents: agreed, outcome,
      policyVersion: lastQuote.policyVersion
    });
    if (!writeLog(entries)) return showError("This browser won't save the log. Write it down for now.");
    $("agreed").value = "";
    renderLog();
  }
  function exportLog() {
    const rows = [["time", "card", "identity_confirmed", "ask", "verdict", "max_buy", "offer_target", "market_value",
      "agreed_price", "outcome", "policy_version"]];
    const money = c => (c === null || c === undefined ? "" : (c / 100).toFixed(2));
    readLog().forEach(e => rows.push([e.time, e.card, e.identityConfirmed, money(e.askCents), e.verdict,
      money(e.maxBuyCents), money(e.targetCents), money(e.marketValueCents), money(e.agreedCents), e.outcome,
      e.policyVersion || ""]));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    link.download = "flipforge-show-log-" + new Date().toISOString().slice(0, 10) + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }

  // ---- Wiring ----
  $("tabFields").addEventListener("click", () => setTab("fields"));
  $("tabText").addEventListener("click", () => setTab("text"));
  ["maker", "grader"].forEach(id => $(id).addEventListener("change", syncChoices));
  syncChoices();
  ["year", "maker", "other", "set", "player", "number", "parallel", "grader", "grade", "identityText"].forEach(id =>
    $(id).addEventListener("input", () => {
      // A different card needs a deliberate new check; the old card's answer must not stay on screen.
      refreshPreview(); cancelPending(); autoRecheck = false; clearResult(); $("waiting").hidden = true;
    }));
  $("confirmed").addEventListener("change", scheduleRecheck);
  $("ask").addEventListener("input", scheduleRecheck);
  $("tax").addEventListener("input", scheduleRecheck);
  document.querySelectorAll(".sm-step").forEach(button => button.addEventListener("click", () => {
    const current = toCents($("ask").value) || 0;
    const next = Math.max(100, current + Number(button.dataset.step));
    $("ask").value = (next / 100).toFixed(2).replace(/\.00$/, "");
    scheduleRecheck();
  }));
  $("check").addEventListener("click", () => { bringIntoView = true; check(); });
  document.querySelectorAll("[data-outcome]").forEach(b => b.addEventListener("click", () => logOutcome(b.dataset.outcome)));
  $("exportLog").addEventListener("click", exportLog);
  $("clearLog").addEventListener("click", () => {
    if (writeLog([])) renderLog();
  });
  setLogging(false);
  refreshPreview();
  renderLog();
})();
