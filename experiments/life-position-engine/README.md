# Life Study: position analysis experiments

In chess, a player can study more than the engine's first move. Life Study asks whether explicit, editable circumstances and constraints can make a comparable practice tool for decisions in life. These are fictional, limited rehearsals, not a real-world life engine or a recommendation score.

## Run locally

From the repository root, use any static server in a trusted local environment:

    python3 -m http.server 8000 --bind 127.0.0.1

Open `/experiments/life-position-engine/` for an interpreter dilemma, `/experiments/life-position-engine/position02/` for a fictional founder's cash/time/commitments position, or `/experiments/outputs/life-position-guarded-replay-ui/` for recorded guard/replan evidence. All simulation inputs remain in the current page; the essay link opens a public site. No live model calls from these pages.

Run the deterministic tests with Node 22:

    node --test experiments/life-position-engine/*.test.mjs experiments/life-position-engine/position02/*.test.mjs experiments/outputs/life-position-guarded-policy/*.test.mjs
    node experiments/outputs/life-position-guarded-replay-ui/verify-replay.mjs

## What is real, and what is assumed

Position 01 enumerates conditional legal paths from a 7-, 30-, or 90-day hypothetical volunteer translation dilemma. The initial hours, response, and organization support are explicit assumptions. The search reports non-dominated variations under selected goals, not a universal optimal life.

Position 02 is an independent synthetic founder scenario. One primary action per day; dawn income, expenses, hours, energy, commitments, and assumed application replies are deterministic rules. No job appears unless an explicit hypothetical offer follows a pending application. Incoming earnings settle unpaid bills; there is no invented credit. Cash, shift pay, daily hours, weekly expenses, and goal priorities are editable. A bounded beam explores continuations after each legal first move. Pruning can miss better paths. The UI preserves the previous line when a hypothetical change occurs and searches again from the same checkpoint.

## Recorded model experiments

In the first recorded fictional task, a local Qwen2.5-1.5B model chose among precomputed legal panels containing the engine's best-fitting line. Of eight valid choices, six meet all hard goals and five match the selected priority order. Eight cases and 16 recorded OpenTelemetry spans were independently checked against the original private receipts. The redacted fixture permits independent verification of candidate derivation, exact synthetic prompt hashes, legal lines, hard-goal feasibility, and optimum comparisons. It does not independently authenticate model execution or prove forecast accuracy.

The separate guarded experiment contains four fictional before/after pairs. A local model suggested eight plans (five feasible/optimal); the guard rejected three hard-goal violations and selected the deterministic fallback. All eight proposed plans met the fictional constraints; four before/after replans were verified. The verifier re-enumerates the candidates, checks deterministic decisions, recomputes the three local engine/search/corrected-guard source hashes, and checks the pinned historical guard hash. Other provenance digests, including private receipts, are checked for format only; their origin is not independently authenticated by this public fixture. The displayed prior-sequence legality and feasibility flags are corrected post-run deterministic replay: matching the same initial move and weekly action sequence under changed assumptions, rather than treating an assumption-dependent line ID as the action. The historical guard and original receipt hashes remain unchanged; the corrected replay guard hash is recorded separately. Original model outputs and original raw telemetry are not included. No remote calls, credentials, personal data or weights appear here.

These are narrow experiments in rule-constrained choice and conditional search, not evidence of real-world predictive accuracy or a general autonomous planner.
