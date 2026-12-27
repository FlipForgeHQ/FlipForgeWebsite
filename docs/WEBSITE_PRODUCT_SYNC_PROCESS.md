# Keeping the website, promotions and social content in step with the product

**Owner of this process:** Claude (engineering) runs steps 1-2 and 5-6; ChatGPT runs step 3; Claude and ChatGPT run
step 4 together; Todd approves at step 5. Effective Dec 9, 2026.

The single source for what the product does is
[`PRODUCT_CAPABILITY_AND_CLAIMS_REGISTER.md`](PRODUCT_CAPABILITY_AND_CLAIMS_REGISTER.md). Every research figure lives
in `contracts/research-findings-v1.json` ([`research-content.md`](research-content.md)).

## When it runs

- After every **production** release of FlipForge2 (a merge to `main` alone does not count: only what production runs).
- When a provider is switched on or off in production, or a feature switch changes there.
- When a research checkpoint closes (for example a Pilot 100 Day 7, 14 or 30 window) or a finding's approval changes.
- Before any promotional or social post that states a capability or a figure.

## Steps

1. **Engineering verifies (Claude).** Read the production deploy and startup log, the switches it reports and the
   beta-adoption aggregate, read-only. Never read secret values; never deploy or restart to check something.
2. **Engineering updates the register (Claude).** Move each capability between the five tiers (Verified customer-ready,
   Limited beta, Staging validation, Development, Planned) only on evidence. Add new figures to the research contract as
   `INTERNAL_PREVIEW`, with their blockers. List every live statement that no longer matches in section 4 of the
   register. One pull request, docs and data only; it changes no page.
3. **Creative direction drafts (ChatGPT).** Writes or revises the website, promotional and social wording from the
   register: which capability to feature, how to describe its tier, how to present research.
4. **Joint claim check (Claude + ChatGPT).** Every capability statement in the draft must match its tier and its
   "technically supportable" column; every figure must be an approved finding (or be submitted for approval with it).
   Fails go back to step 3.
5. **Founder approval (Todd).** Approves the wording and any figure to publish (findings become `APPROVED` with
   `approvedBy` and `approvedOn`). Nothing ships before this.
6. **Implementation (Claude).** Applies the approved wording without redesign or brand change, runs the site validators
   (`validate-research-content-v1`, `build-research-sections --check`, `audit:site-code`, `audit:site-composition`),
   captures desktop and phone previews from the pull request's deploy preview and opens one isolated pull request. The
   founder merges and releases through the Release Website workflow.

## Rules that never change

- Unmerged or switched-off functionality is never described as live; staging work is described as "in testing".
- No accuracy, win-rate or guaranteed-profit claim while production reports `customerAccuracyClaimAuthorized=false`.
- No provider is named or presented as a partner until its licensing and attribution are settled; no unapproved figure
  appears on a public page (the research validator enforces this).
- Measured, modeled, illustrative and pending results stay labeled as such.
- Website work never touches staging or production services, and never runs during a Pilot 100 wave or the coordinated
  restoration release.
- Each pass is recorded on the existing FlipForge Operations Control Center; no separate tracker is created.
