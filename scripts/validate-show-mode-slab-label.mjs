// Show Mode "Scan the slab": checks that label text becomes the right card fields, and that nothing is guessed.
// Sample labels use invented players. Run: node scripts/validate-show-mode-slab-label.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { parse } = require("../saas-prototype/show-mode-slab-label.js");

const cases = [
  ["L01 PSA two-column label with a parallel",
    "2019 TOPPS CHROME #204\nJORDAN REYES GEM MT\nREFRACTOR 10\n51234567",
    { year: "2019", set: "Topps Chrome", number: "204", player: "Jordan Reyes", parallel: "Refractor", grader: "PSA", grade: "10", cert: "51234567" }],
  ["L02 PSA base card, grade alone on its line",
    "2018 TOPPS UPDATE #US250\nCASEY MORGAN MINT\n9\n43218765",
    { year: "2018", set: "Topps Update", number: "US250", player: "Casey Morgan", grader: "PSA", grade: "9", cert: "43218765", parallel: undefined }],
  ["L03 PSA with typical misreads (O for 0, l for 1)",
    "2O19 TOPPS CHR0ME #2O4\nJORDAN REYES GEM MT\nREFRACTOR 1O\n5l234567",
    { year: "2019", set: "Topps Chrome", number: "204", player: "Jordan Reyes", grade: "10", cert: "51234567" }],
  ["L04 BGS single-line label: subgrades never become the grade",
    "BECKETT\n2019 TOPPS CHROME #204 JORDAN REYES RC\nGEM MINT 9.5\nCENTERING 10 CORNERS 9.5\nEDGES 10 SURFACE 9\n0012345678",
    { year: "2019", set: "Topps Chrome", number: "204", player: "Jordan Reyes", grader: "BGS", grade: "9.5", cert: "0012345678", parallel: undefined }],
  ["L05 SGC: grade number before the word, parallel on its own line",
    "SGC\n2020 PANINI PRIZM #278 SAMPLE PLAYER\nSILVER PRIZM\n10 PRISTINE\n1234567",
    { year: "2020", set: "Panini Prizm", number: "278", player: "Sample Player", parallel: "Silver Prizm", grader: "SGC", grade: "10", cert: "1234567" }],
  ["L06 CGC label",
    "CGC TRADING CARDS\n2021 TOPPS CHROME #100 ALEX KIM\nGEM MINT 10\n4012345001",
    { year: "2021", set: "Topps Chrome", number: "100", player: "Alex Kim", grader: "CGC", grade: "10", cert: "4012345001" }],
  ["L07 season year like 2019-20",
    "2019-20 PANINI PRIZM #248\nTAYLOR BROOKS GEM MT\n10\n61234567",
    { year: "2019-20", set: "Panini Prizm", number: "248", player: "Taylor Brooks", grade: "10", cert: "61234567" }],
  ["L08 unreadable photo gives nothing, never a guess", "~~ ]] blur\n?", {}],
  ["L09 empty text gives nothing", "", {}],
  ["L10 no grade words: no grade is invented",
    "2019 TOPPS CHROME #204\nJORDAN REYES\n51234567",
    { year: "2019", grade: undefined, player: "Jordan Reyes" }],
  // Codex review on #677: real letters in card numbers are kept.
  ["L11 card number with a letter prefix is kept (#S1)",
    "2019 TOPPS #S1\nSAMPLE PLAYER GEM MT\n10\n51234567",
    { year: "2019", set: "Topps", number: "S1", player: "Sample Player", grade: "10" }],
  ["L12 card number with a letter prefix is kept (#B12)",
    "2021 BOWMAN CHROME #B12\nALEX KIM MINT\n9\n61234567",
    { number: "B12", player: "Alex Kim", grade: "9" }],
];

let failed = 0;
for (const [name, text, expected] of cases) {
  const got = parse(text);
  const wrong = Object.entries(expected).filter(([k, v]) => got[k] !== v).map(([k, v]) => `${k}: expected ${v}, got ${got[k]}`);
  if (Object.keys(expected).length === 0 && Object.keys(got).length) wrong.push(`expected nothing, got ${JSON.stringify(got)}`);
  console.log((wrong.length ? "FAIL " : "PASS ") + name + (wrong.length ? "  -> " + wrong.join("; ") : ""));
  if (wrong.length) failed++;
}
console.log(failed ? `${failed} failed` : `${cases.length}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
