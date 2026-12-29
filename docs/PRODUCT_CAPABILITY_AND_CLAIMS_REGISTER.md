# FlipForge product capability and claims register

**Version:** 2026-12-10.1 · **Verified by:** Claude (engineering), read-only · **Next update:** after each production
release, and when each Pilot 100 checkpoint window closes, for the research section.

This is the single engineering record of what FlipForge actually does today, and of which customer-facing statements
the product and the research can support. It is an input, not website copy.

| Role | Responsibility for this register |
|---|---|
| Claude (engineering) | Keeps the capability status, the evidence behind it and the research figures accurate. Flags live statements that the product no longer supports. |
| ChatGPT (creative and strategy) | Writes the website, promotional and social wording from this register. |
| Claude + ChatGPT (joint) | Check every new or changed customer-facing claim against this register before it goes to the founder. |
| Todd (founder) | Approves wording, research publication and anything that goes live. Nothing in this file publishes anything. |

How the register is kept in step with development: [`WEBSITE_PRODUCT_SYNC_PROCESS.md`](WEBSITE_PRODUCT_SYNC_PROCESS.md).

## 1. Verified state on Dec 9, 2026

Sources, all read-only: the production startup log of Dec 9, 2026 15:50 UTC (10:50 AM ET), the production deploy list,
the FlipForge2 repository (`main` at `d7dae77`, release branch `release/restoration-2026-12`), the staging Pilot 100 run
logs for Waves 1-4 and the Pilot 100 registration.

| Item | State |
|---|---|
| Production build | `35e3370` (FlipForge2 #1034), live since Dec 1, 2026. 16 commits on `main` are not in production. The service restarted on the same build at 10:50 AM ET on Dec 9 (no new deploy). |
| Licensed sales-data provider in production | **Suspended** (0 requests this month; follow-ups off). Name withheld on all public and repository surfaces until licensing and attribution are settled. |
| Other evidence providers | The development-only sales adapter on the release branch is **off**. No provider is described as a partner. |
| PSA population and cert context | Available in production, inside the existing evidence and recommendation rules. |
| Customer accuracy claims | **Not authorized.** The production accountability check reports `customerAccuracyClaimAuthorized=false`. |
| Paid checkout | Not authorized. The Private Beta is $0. |
| Automated buying or selling | Not available and not authorized. |
| Private-beta use (production, all accounts including founder and operator) | 6 accounts have completed an evaluation, 4 tracked a card, 3 marked a card owned, 1 saved Sell Watch costs, 0 reported a sale. **0 accounts took any of these steps in the last 30 days.** |
| Coordinated restoration release | `release/restoration-2026-12` (FlipForge2 #1061) is not merged. Its acceptance run is scheduled for Fri Dec 11, 10:15 AM ET, pending founder approval. Nothing on it may be described as live. |

The repository's own capability file (`docs/FLIPFORGE_IMPLEMENTATION_STATUS.json` in FlipForge2) was last baselined on
Sep 16, 2026 and is out of date. This register supersedes it for marketing purposes until it is refreshed.

## 2. Capability status

Status tiers, used for the website's Product Progress section:

- **Verified customer-ready:** in production, switched on, verified working, and correct whether or not provider evidence is available.
- **Limited beta:** in production for invited private-beta accounts only, or working with a stated limitation.
- **Staging validation:** built and being validated on staging; not available to customers.
- **Development:** code exists but is incomplete, switched off, or not yet validated.
- **Planned:** not built.

| Capability | Status | Evidence | Technically supportable | Not supportable today |
|---|---|---|---|---|
| Exact-card identity gate | Verified customer-ready | Production; fail-closed identity rules; identity census at startup | Only sales of the exact card (number, parallel, serial) count. An unconfirmed identity cannot produce a buying limit. | "Always identifies the card." The production census shows 1 saved BUY (of 228 latest decisions, any account) with no confirmed identity on record, from an older record format. |
| Four-verdict decisions: BUY / WATCH / VERIFY / PASS | Verified customer-ready | Production decision engine | Every evaluation ends in one of four decisions with its reasons. VERIFY abstains and sets no buying limit when evidence is too thin. | Any hit rate or accuracy figure. |
| Max Buy and risk | Verified customer-ready | Production; Pilot 100 stop rule never triggered | Max Buy is the most to pay while keeping the margin after fees. It is never above the supported value (0 of 93 Pilot 100 decisions, see section 3). | "Max Buy is the right price." |
| Decision Receipt (Day-0 record) | Verified customer-ready | Production; append-only history | Each decision is frozen with identity, evidence, economics, risk and engine version, and later events do not rewrite it. | |
| Evaluations with completed-sale evidence (supported value) | Limited beta | Production; provider evidence suspended | Evaluations run; where qualified evidence is missing the result says so (VERIFY) instead of guessing. | That beta evaluations currently use live provider sales data. Most production evaluations cannot show a supported value while the provider is suspended. |
| Discover (find the exact listing) | Limited beta | Production code; on staging Discover reads live marketplace listings for the research run | Discover lines up listings against the exact card asked for. | That Discover scans the whole market or runs on its own. |
| Saved Decisions and Day 7/14/30 tracking | Limited beta | Production checkpoint census runs daily (counts only) | Saved decisions are frozen and can be reviewed at Days 7, 14 and 30. | That outcomes are measured automatically for customers. |
| Portfolio (owned cards, cost basis, sold cards) | Limited beta | Production; 3 accounts marked cards owned | Tracked cards keep lifecycle state and cost basis; value stays unavailable where the evidence gates fail. | Live portfolio valuation. Portfolio visits are not measured. |
| Sell Watch (selling costs, price check) | Limited beta | Production; 1 account saved costs. Browser journey checked on DEV (website #670) | Saves selling costs per channel and checks a price against them. | Market-wide sell signals or timing advice. |
| Mark as Sold (user-reported sale on the receipt) | Limited beta | Switched on in production per website #670; 0 sales reported | A customer can record their own sale; it is labeled user-reported. | That a reported sale proves payment settled, or that it is verified. |
| Forge Heat™ | Limited beta (preview, partial V1) | Production code gives private-beta accounts preview access; the capability file marks it partial | A discovery and ranking view over saved, evidence-qualified evaluations. It never creates or changes a recommendation. | A finished or paid feature, a market-wide scanner, or a buy signal. With provider evidence suspended it has little to rank. |
| In-app collection alerts | Limited beta | Capability file: customer alerts live in production; external delivery not active | Reminders and changes inside the app. | Email, text or push alerts. |
| Independently verified outcomes (Outcome Intelligence research) | Staging validation | Pilot 100 on staging; the founder records checkpoints as the named verifier | A prospectively registered study compares frozen decisions with later sales of the exact card. Early results are individual results, not a rate (section 3). | Any accuracy, win rate, or "proven" claim. Production does not authorize one. |
| Restoration release items: single-sale withholding, checkpoint reliability, identity remediation, staging browser acceptance | Staging validation | `release/restoration-2026-12` (#1061), unmerged | Can be described only as in testing. | As live. |
| Forge Monitor (scheduled re-checks of tracked cards) | Development | Runtime deployed; production proof on 1 card completed; scheduler off | | That FlipForge watches tracked cards automatically. |
| Automated deal discovery (continuous market scanning) | Development | No continuous scanner is active | | That FlipForge finds deals for you automatically. |
| Customer-facing outcome reconstruction | Development | Behind its own switch; not verified in production | | |
| Second sales-data source (development adapter) | Development | Release branch only, off | | Any provider name or partnership. |
| Market Radar | Planned | Not built (the name appears only as a reserved source label) | Can be called planned. | Any availability. |
| Forge Score, owned-position score, exit (sell/hold) guidance | Planned | Contracts not written | Can be called planned. | Any availability. |
| Launch plans: Scout, Collector, Pro | Planned | Paid checkout not authorized | Planned levels; pricing after the beta. | Any purchase path. |

## 3. Research results for marketing use

Every figure below is recorded in `contracts/research-findings-v1.json` with its classification, sample, method,
limitations and publication status. Only `APPROVED` findings can appear on a public page; the build and validator
enforce this.

**Approved and already public (unchanged):** 3 of 4 apparent bargains modeled as unprofitable, $117.59 modeled loss on
$951.43 (Nov 20, 2026; modeled economics); 1,952 synthetic acceptance checks (methodology only).

**Added in this update, internal preview only.** These need founder approval, and the Pilot 100 figures also need the
current sales-data provider's terms for public display of derived aggregates. Pilot 100 figures cover all four waves
(run Dec 3, 6, 8 and 10, 2026): the complete Day-0 set. Outcome checkpoints follow.

| Finding | Figure | Classification | What it is | What it is not |
|---|---|---|---|---|
| Pilot 100 decisions evaluated | 93 of 100 cards tested | Measured research | Cards with an exact, evaluable live listing on their wave day | A customer mix: liquid PSA 10/9 cards chosen in advance, 4 sports |
| Exact listing coverage | Waves 2-4: 72 of 72 (100%); Wave 1: 21 of 28 (75%) | Measured research | Wave 1 asked Discover for 10 results per card, Waves 2-4 for 50 (registered amendment A1), so the waves are reported separately; pooled 93 of 100 only with that label. Cards with no evaluable exact listing were not replaced | Coverage of the whole market |
| Supported value shown | 63% (59 / 93) | Measured research | Evidence coverage: a supported value was shown for 59 decisions; the other 34 abstained as VERIFY | Valuation accuracy |
| Decisions by verdict | 58 PASS · 34 VERIFY · 1 WATCH · 0 BUY | Measured research | Day-0 decisions on the cheapest exact listing | Outcomes. Whether the decisions were right is measured at Days 7, 14 and 30 |
| Economically unsuitable listings | 58 of 93 | Measured research | All 58 PASS decisions: 35 lost money at the asking price after fees; 23 had no price at which buying worked | An avoided-loss amount or rate |
| Max Buy above supported value | 0 of 93 | Measured research | The study's stop rule never triggered | Evidence that Max Buy is the right price |
| Day 7 independently verified outcomes (Dec 1, earlier saved decisions) | 6 measured, all PASS; 66 missed; 32 too little evidence (of 104 checkpoints) | Independently verified outcome | Each of the 6 was confirmed by the named verifier | A rate: under 10 scored checkpoints the protocol reports `INSUFFICIENT_SAMPLE` |

Outcome measurement progress: Pilot 100 Day 7 windows run Dec 10-12 (Wave 1), Dec 13-15 (Wave 2, which ran Dec 6),
Dec 15-17 (Wave 3) and Dec 17-19 (Wave 4); Day 14 runs to Dec 27 and Day 30 to about Jan 14, 2027. Missed windows are never back-filled.

## 4. Live site check (goflipforge.com, Dec 9, 2026)

Most statements are accurate and carefully hedged. These no longer match the product or the research:

| Page | Statement | Finding | Who decides |
|---|---|---|---|
| Decision Proof | "Independently verified D7 / D14 / D30 outcomes: 0" and "No authorized independent outcome source is active yet" | **Outdated.** A named verifier is active, and 6 Day 7 outcomes were independently verified on Dec 1. Publishing the 6 needs founder approval; until then the sentence about no source is the part that is wrong. | Founder (publication), ChatGPT (wording) |
| Decision Proof | Day 7 / 14 dates "First windows open Nov 27 and Nov 30", "Dec 4 and Dec 7", still "Validation pending" | **Outdated.** Those windows have closed. The Day 30 dates (Dec 20 and 23) are still ahead. | Engineering data update, founder approval |
| Decision Proof | "Status: October 20, 2026" and "New cohort to be frozen" | **Outdated.** Pilot 100 is that new, prospectively registered cohort; it is running. | ChatGPT (wording), founder |
| Private Beta | Capability table: no Sell Watch, Mark as Sold or Discover rows; Forge Heat "Testing in beta" | Rows are missing, not wrong. Forge Heat "Testing in beta" is accurate. Section 2 gives the five-tier status. | ChatGPT |
| Private Beta | "Current recruiting focus: modern football rookie autos + scarce parallels" | Not a technical error. Current research covers liquid PSA 10/9 cards across MLB, NFL, NBA and NHL; whether the focus still fits is a positioning decision. | ChatGPT, founder |
| Private Beta, FAQ | Provider-backed evidence is suspended in the beta | **Accurate** today. Must change on the day provider evidence returns to production. | Engineering flags |
| Launch Plans | Forge Heat "beta/roadmap access when available" | Accurate. | |
| Homepage | Nov 20 modeled research (3 of 4, $117.59) | Accurate and approved; labeled modeled. | |
| Homepage, Product, Decision Intelligence | App screenshots labeled "real app · fictional card" | Not re-verified against the current build in this update (needs a signed-in session; see section 5). | Engineering |

No page claims accuracy, guaranteed profit, automated buying or a provider partnership. No page names the current
sales-data provider.

## 5. Illustrative examples and screenshots

- The homepage "2019 Meridian J. Carver" card, listing, seller and sales history are fictional and labeled so, and the
  page says no market data providers were connected. The labels match the decision rules.
- The four in-app screenshots (`ff-app-discover`, `ff-app-evaluate`, `ff-app-receipt`, `ff-app-saved-decision-meridian`)
  show the real app with a fictional card. They predate Sell Watch, Mark as Sold and the sold-cards view.
- **Fresh verified screenshots are not in this update.** Capturing them needs a signed-in customer session on a build
  that has those screens, with fictional data. The safe source is the DEV browser journey (website #670), which signs in
  a synthetic customer and already walks Portfolio, Sell Watch, Mark as Sold and the Decision Receipt. Staging stays
  untouched until Pilot 100 and the restoration acceptance are finished.

## 6. Change log

- 2026-12-10.1: Pilot 100 figures updated to all four waves (Wave 4 ran Dec 10, 2026, 24 of 24 evaluated: 19 PASS, 5 VERIFY). A second-source research snapshot (Dec 10) is research-only and is not a marketing figure: its data rights are not cleared and it is not used in decisions.
- 2026-12-09.1: first version, from production and staging logs and repository state of Dec 9, 2026.
