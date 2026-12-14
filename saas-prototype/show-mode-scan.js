/*
 * FlipForge Show Mode: "Scan the slab label".
 *
 * "Take a photo" opens the phone camera; "Choose a photo" opens the photo library (a slab shot earlier, or one a
 * dealer sent). Either way it reads the label text on the phone with the vendored open-source
 * reader (saas-prototype/vendor/tesseract, loaded only when the button is tapped), and fills the card fields for
 * the customer to check. The photo never leaves the device: no upload, no provider call. It never ticks "I checked
 * the slab in my hand" — a priced verdict still needs the customer's own confirmation — and it never sends a quote.
 */
(() => {
  "use strict";
  // OFF until its accuracy and identity safeguards are independently validated (founder directive, Dec 14, 2026).
  // The section stays hidden and the reader is never wired or downloaded unless this exact switch is set before the
  // page loads; no URL, cookie or setting on the live site sets it. Only the validation scripts turn it on.
  if (window.FLIPFORGE_SHOW_MODE_SCAN_ENABLED !== true) return;
  const section = document.getElementById("scanSection");
  if (section) section.hidden = false;
  const BASE = "/saas-prototype/vendor/tesseract/";
  const MAX_SIDE = 2000; // pixels: enough for label text, small enough for an older phone
  const FIELDS = ["year", "set", "player", "number", "parallel", "grade"];
  const LABELS = { year: "year", set: "set", player: "player", number: "card #", grade: "grade", grader: "grader" };
  const $ = id => document.getElementById(id);
  let workerPromise = null;
  let onProgress = null;

  function status(message, isError) {
    const box = $("scanStatus");
    box.textContent = message;
    box.classList.toggle("sm-scan-error", Boolean(isError));
    box.hidden = !message;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (window.Tesseract) return resolve();
      const tag = document.createElement("script");
      tag.src = src;
      tag.onload = () => resolve();
      tag.onerror = () => reject(new Error("reader script failed to load"));
      document.head.append(tag);
    });
  }

  function reader() {
    if (!workerPromise) {
      workerPromise = loadScript(BASE + "tesseract.min.js").then(() => window.Tesseract.createWorker("eng", 1, {
        workerPath: BASE + "worker.min.js",
        corePath: BASE + "core",
        langPath: BASE + "lang",
        gzip: true,
        workerBlobURL: false,
        logger: message => { if (onProgress) onProgress(message); }
      }));
      workerPromise.catch(() => { workerPromise = null; });
    }
    return workerPromise;
  }

  // Draw the photo at a readable size in greyscale; the image stays in this page's memory only.
  function prepare(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext("2d");
        ctx.filter = "grayscale(1) contrast(1.35)";
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("not an image")); };
      img.src = url;
    });
  }

  function set(id, value) {
    const el = $(id);
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true })); // lets Show Mode drop any answer for the old card
    el.classList.add("sm-filled");
  }

  // Fill the form from parsed label fields; returns what was and wasn't read. Exposed for the browser check.
  function fill(fields) {
    document.querySelectorAll(".sm-filled").forEach(el => el.classList.remove("sm-filled"));
    if ($("tabFields").getAttribute("aria-selected") !== "true") $("tabFields").click();
    const filled = [];
    // Every card field is replaced, so nothing from the previous card can survive: a field the label doesn't show is
    // cleared (parallel goes back to Base, the default for a label with no variety line).
    FIELDS.forEach(key => {
      if (fields[key]) { set(key, fields[key]); filled.push(key); }
      else {
        const el = $(key);
        el.value = key === "parallel" ? "Base" : "";
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.classList.remove("sm-filled");
      }
    });
    const grader = $("grader");
    if (fields.grader && [...grader.options].some(o => o.value === fields.grader)) {
      grader.value = fields.grader;
      grader.dispatchEvent(new Event("input", { bubbles: true }));
      grader.classList.add("sm-filled");
      filled.push("grader");
    }
    const confirmed = $("confirmed");
    if (confirmed.checked) {
      confirmed.checked = false; // a scan is never the customer's confirmation
      confirmed.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const missing = ["year", "set", "player", "number", "grade", "grader"].filter(k => !fields[k]).map(k => LABELS[k]);
    return { filled, missing, parallelAssumed: !fields.parallel };
  }

  function report(fields) {
    const { filled, missing, parallelAssumed } = fill(fields);
    if (filled.length < 2 || !fields.player) {
      status("Couldn't read enough of the label. Try again closer, with the label filling the photo and no glare, "
        + "or enter the card yourself.", true);
      return;
    }
    let text = "Filled from the photo. Check each highlighted field against the slab, then tick the box.";
    if (missing.length) text += " Not read: " + missing.join(", ") + ". Enter " + (missing.length > 1 ? "them" : "it") + " yourself.";
    if (parallelAssumed) text += " No parallel on the label, so Parallel is set to Base: change it if the card is a parallel.";
    if (fields.cert) text += " Cert #" + fields.cert + " (from the label).";
    status(text, false);
  }

  async function scan(file) {
    const buttons = [$("scanButton"), $("chooseButton")];
    buttons.forEach(b => { b.disabled = true; });
    status("Getting the label reader ready…", false);
    onProgress = message => {
      if (message.status === "recognizing text") status("Reading the label… " + Math.round((message.progress || 0) * 100) + "%", false);
      else if (/loading|initializ/.test(message.status || "")) status("Getting the label reader ready (first time can take a moment)…", false);
    };
    try {
      const [canvas, worker] = await Promise.all([prepare(file), reader()]);
      status("Reading the label…", false);
      const { data } = await worker.recognize(canvas);
      canvas.width = canvas.height = 0; // release the image
      report(window.FlipForgeSlabLabel.parse(data && data.text));
    } catch (error) {
      status(error && error.message === "not an image"
        ? "That file isn't a photo this phone can open. Try taking the picture again."
        : "Couldn't start the label reader. Check your signal and try again, or enter the card yourself.", true);
    } finally {
      onProgress = null;
      buttons.forEach(b => { b.disabled = false; });
      $("scanInput").value = "";
      $("chooseInput").value = "";
    }
  }

  $("scanButton").addEventListener("click", () => $("scanInput").click());
  $("chooseButton").addEventListener("click", () => $("chooseInput").click());
  ["scanInput", "chooseInput"].forEach(id => $(id).addEventListener("change", event => {
    const file = event.target.files && event.target.files[0];
    if (file) scan(file);
  }));
  // A field the customer edits is theirs now, not the photo's.
  FIELDS.concat("grader").forEach(id => $(id).addEventListener("input", event => {
    if (event.isTrusted) event.target.classList.remove("sm-filled");
  }));

  window.FlipForgeShowModeScan = Object.freeze({ fill, report });
})();
