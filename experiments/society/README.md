# Life Study society simulation (v0.5)

A deterministic, fictional 30-day world. Unlike the earlier one-turn translator scenario, state persists across decisions: cash, work applications, earned wages due the next day, skill, energy, peer relationships, community commitments and backlog, and limited employer/coordinator resources all change over time. This is not a model of real people or a recommendation, and no model or network is invoked.

## Run offline

Node 22+, no dependencies. `npm test` runs the offline suite. `npm run demo --silent` prints the exact JSON fixture (generate the replay fixture locally with `node demo.cjs > sample.json`; the large generated file is not committed). It includes three starting settings, each with two scripted policies and 30 observable before/after snapshots for replay. File is synthetic fixture data, not a prediction.

## Rules and assumptions

- Every day begins with one exogenous event determined solely by seed, day, and event-domain code. Different decisions and institutional conditions cannot consume future random draws. The event schedule is synthetic and uniformly bucketed by a deterministic integer hash, not calibrated to observed frequencies.
- Time is simplified to eight available discretionary hours and one action per day. Energy is bounded 0–8; language skill is 0–5; money uses fictional units, not dollars. No universal score or "best life" ranking.
- An employer independently opens hiring, has a budget and may pause jobs when resources run out. Applications resolve two days later, using skill eligibility at application. Work reserves 15 units from employer resources; pay arrives the next morning, before expense processing. Day-30 outstanding wages are reported separately. This is intentionally not a real employment system or a calibrated model.
- A peer with a limited availability cooldown responds to earlier meetings and some exogenous availability events. A community coordinator independently spends budget to cover requests every third day. Demand arrives daily plus occasional high-demand events; each fulfilled request is counted only once. A pending commitment expires after two days if unmet; if demand disappears before fulfillment it is released, not counted as fulfillment or failure.
- Interpretation support lowers community access cost. A lower hiring language requirement changes a hiring gate. Institutional interventions are controlled scenario settings, not predictions of a real group. The policies can produce different financial, skill, community and commitment results; none is declared the winner.
- Current scripts are income/learning-first (fulfillment then work, study to meet hiring gate, application and peer/community actions) and community-first (fulfillment, community, peer, commitment and rest). Both see the same current observations and legal action codes under the same starting conditions. Comparisons retain the same exogenous event series across policies and structural interventions.
- A day snapshot is observational, with no future event list, seed, application eligibility internals or hidden NPC budget fields. `before` lists legal actions; `after` is the same day's post-action state before the next day's event, shows hours remaining and no further actions. Final aggregate report includes institutional budgets and cumulative counters only after the 30-day run is complete. The generated fixture displays all completed turns retrospectively.
- Inputs accept only bounded synthetic numeric fields, no free text, identity/demographic data or arbitrary metadata. Accessors, proxy inputs, hidden and symbol keys, unknown fields and invalid moves are rejected before mutation. Replay requires exactly 30 own indexed action data values.

## Verification

Nine tests check deterministic replay, strict input validation and no getter use, same exogenous schedule across contrasting policies and interventions, delayed missed commitments, next-day wages and outstanding pay, immutable before/after snapshots, exact fixture reproducibility, demand and wage conservation across 40 seeds × two scripted policies, and stable terminal observation. No live AI, real model costs or publication. Model integration, richer agents and empirical calibration are future separate work; no inference is claimed by the scripted simulation.

License metadata: AGPL-3.0-only.
