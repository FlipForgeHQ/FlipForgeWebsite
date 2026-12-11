/*
 * FlipForge Show Mode: read card fields from the text on a grading-company slab label.
 *
 * Input is the plain text that on-device text recognition produced from a photo of the label (PSA, BGS/Beckett,
 * SGC or CGC). Output is a best-effort set of fields for the customer to check: year, set, player, card number,
 * parallel, grader, grade and cert number. Anything not read confidently is left out (never guessed), and the
 * customer must still confirm the slab in hand before any priced verdict. Pure function, no network, no storage.
 */
(function (root) {
  "use strict";

  // Label words that describe the grade, longest first so "GEM MT" wins over "MT".
  const GRADE_WORDS = [
    "BLACK LABEL", "GOLD LABEL", "PRISTINE", "GEM MINT", "GEM MT", "MINT+", "MINT", "NM-MT+", "NM-MT", "NM MT+",
    "NM MT", "NMMT", "NM+", "NM", "EX-MT", "EX MT", "EX", "VG-EX", "VG EX", "VG", "GOOD", "FAIR", "FR", "POOR", "PR",
    "AUTHENTIC", "ALTERED"
  ];
  const SUBGRADE = /\b(CENTERING|CORNERS|EDGES|SURFACE|AUTOGRAPH|AUTO GRADE)\b/;
  const NOISE = /\b(PSA|BGS|BECKETT|BECKETT GRADING SERVICES|SGC|CGC|CGC TRADING CARDS|CERT(IFICATION)?( NO\.?| #)?|GRADE)\b/g;
  const GRADE_NUMBER = /^(10|[1-9](\.5)?)$/;

  function clean(line) {
    return String(line || "")
      .toUpperCase()
      .replace(/[|\\_~`"'“”‘’]/g, " ")
      .replace(/[^A-Z0-9#.+\-/& ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Fix the letters text recognition most often confuses with digits, only inside number-like tokens.
  function fixDigits(token) {
    // Card numbers keep their letters (#S1, #B12, #US250 are real); only an O between digits is repaired (#2O4).
    if (token.startsWith("#")) return token.replace(/(?<=\d)O(?=\d)/g, "0");
    // A word with a zero between letters is a misread O (CHR0ME -> CHROME).
    if (/[A-Z]{2}/.test(token)) return token.replace(/(?<=[A-Z])0(?=[A-Z])/g, "O");
    // A number with one stray letter is a misread digit (2O19 -> 2019, 5l234567 -> 51234567). Card numbers such as
    // US250 have two or more letters and are left alone.
    if (!/\d/.test(token) || (token.match(/[A-Z]/g) || []).length > 1) return token;
    return token.replace(/O/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/B/g, "8");
  }

  function titleCase(text) {
    return text.toLowerCase().replace(/\b([a-z])/g, (m, c) => c.toUpperCase())
      .replace(/\b(Rc|Sp|Ssp|Psa|Bgs|Sgc|Cgc|Nba|Nfl|Mlb|Nhl|Ii|Iii|Iv|Jr|Sr)\b/g, w => w.toUpperCase())
      .replace(/\bJR\b/, "Jr.").replace(/\bSR\b/, "Sr.");
  }

  function gradeWordIn(line) {
    for (const word of GRADE_WORDS) {
      const at = new RegExp("(^|[^A-Z])" + word.replace(/[+]/g, "\\+").replace(/ /g, "[ -]?") + "(?=$|[^A-Z])").exec(line);
      if (at) return { word, index: at.index + at[1].length, length: at[0].length - at[1].length };
    }
    return null;
  }

  function stripGradeWords(line) {
    let out = line;
    for (const word of GRADE_WORDS) {
      out = out.replace(new RegExp("(^|[^A-Z])" + word.replace(/[+]/g, "\\+").replace(/ /g, "[ -]?") + "(?=$|[^A-Z])", "g"), "$1 ");
    }
    return out.replace(/\s+/g, " ").trim();
  }

  function detectGrader(text, cert) {
    if (/\bBECKETT\b|\bBGS\b|\bBVG\b/.test(text)) return "BGS";
    if (/\bSGC\b/.test(text)) return "SGC";
    if (/\bCGC\b/.test(text)) return "CGC";
    if (/\bPSA\b/.test(text)) return "PSA";
    // PSA labels carry the name as a logo, not text: an 8-9 digit cert with PSA's grade words is a PSA label.
    if (cert && (cert.length === 8 || cert.length === 9) && /\b(GEM MT|NM-MT|EX-MT|VG-EX|MINT)\b/.test(text)
        && !/\bGEM MINT\b|\bPRISTINE\b/.test(text)) return "PSA";
    return null;
  }

  function parse(rawText) {
    const lines = String(rawText || "").split(/\r?\n/).map(clean).filter(l => l.length > 1 || /\d/.test(l));
    const result = {};
    if (!lines.length) return result;
    const tokenLines = lines.map(l => l.split(" ").map(fixDigits).join(" "));
    const all = tokenLines.join("\n");

    // Cert number: a run of 7-10 digits that is not a year span. The last one on the label is the cert.
    let cert = null;
    for (const line of tokenLines) {
      for (const m of line.matchAll(/(?:^|[^0-9])(\d{7,10})(?![0-9])/g)) cert = m[1];
    }
    if (cert) result.cert = cert;

    const grader = detectGrader(all, cert);
    if (grader) result.grader = grader;

    // Grade: a grade number next to a grade word (same line, or alone on the next line for PSA), never a subgrade.
    let grade = null;
    let gradeLine = -1;
    tokenLines.forEach((line, i) => {
      if (grade || SUBGRADE.test(line)) return;
      const word = gradeWordIn(line);
      if (!word) return;
      const after = line.slice(word.index + word.length).trim().split(" ")[0] || "";
      const before = line.slice(0, word.index).trim().split(" ").pop() || "";
      const next = (tokenLines[i + 1] || "").trim();
      if (GRADE_NUMBER.test(after)) grade = after;
      else if (GRADE_NUMBER.test(before)) grade = before;
      else if (GRADE_NUMBER.test(next.split(" ").pop() || "") && !SUBGRADE.test(next)) {
        grade = next.split(" ").pop();
        gradeLine = i + 1;
      } else if (word.word === "AUTHENTIC") grade = "Authentic";
      if (grade && gradeLine < 0) gradeLine = i;
    });
    if (grade) result.grade = grade;

    // Year, set and card number come from the first line that starts with a year (1880-2099, or a span like 2019-20).
    const yearAt = tokenLines.findIndex(l => /^(18[89]\d|19\d\d|20\d\d)(-\d{2})?\b/.test(l));
    if (yearAt >= 0) {
      let line = tokenLines[yearAt];
      const year = /^(\d{4}(?:-\d{2})?)/.exec(line)[1];
      result.year = year;
      line = line.slice(year.length).trim();
      let player = "";
      const num = /#\s?([A-Z0-9][A-Z0-9-]*)/.exec(line);
      if (num) {
        result.number = num[1];
        // Single-line labels (BGS, SGC, CGC) continue with the player after the card number.
        player = line.slice(num.index + num[0].length).trim();
        line = line.slice(0, num.index).trim();
      }
      const set = stripGradeWords(line.replace(NOISE, " ")).replace(/\s+/g, " ").trim();
      if (set) result.set = titleCase(set);

      // Two-column labels (PSA) put the player on the next line, beside the grade words.
      const rest = [];
      for (let i = yearAt + 1; i < tokenLines.length; i++) {
        const l = tokenLines[i];
        if (SUBGRADE.test(l)) continue;
        let text = stripGradeWords(l.replace(NOISE, " "))
          .replace(/(?:^|\s)(10|[1-9](\.5)?)(?=\s|$)/g, " ")
          .replace(/\d{7,10}/g, " ")
          .replace(/#\s?[A-Z0-9-]+/g, m => { if (!result.number) result.number = m.replace(/#\s?/, ""); return " "; })
          .replace(/\s+/g, " ").trim();
        if (text.length > 1 && /[A-Z]{2}/.test(text)) rest.push(text);
      }
      player = stripGradeWords(player.replace(NOISE, " ")).replace(/(?:^|\s)(10|[1-9](\.5)?)(?=\s|$)/g, " ")
        .replace(/\d{7,10}/g, " ").replace(/\s+/g, " ").trim();
      if (!player && rest.length) player = rest.shift();
      if (player) result.player = titleCase(player.replace(/\b(RC|ROOKIE)\b$/, "").trim() || player);
      // The line after the player on a PSA label is the variety (parallel), e.g. REFRACTOR or PRIZM-SILVER.
      if (rest.length && rest[0].length <= 30 && !/\b(ROOKIE|RC)\b$/.test(rest[0])) result.parallel = titleCase(rest[0]);
    }
    return result;
  }

  const api = Object.freeze({ parse });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FlipForgeSlabLabel = api;
})(typeof window !== "undefined" ? window : globalThis);
