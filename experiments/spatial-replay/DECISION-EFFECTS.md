# How the decisions changed the synthetic outcome

Run `node decision-effects.cjs matching` from this directory with existing pinned dependencies. The output is a post-run explanation of the fixed synthetic fixture policy receipt; it uses no additional provider/model calls, personal data, Atlas or private agent receipts. Use `npm test` for the existing plus new tests.

The runner recreates four complete symbolic trajectories: scripted baseline; day 4 fixture action then baseline; retain days 4 and 14 then baseline; retain all three day 4/14/23 choices then baseline. Each pair shares the exact pre-decision state, prior action prefix and complete external-event schedule. Continuation always invokes the baseline on the state that actually results. It checks replay and receipt hashes. The original separate baseline path is reported for context, *not* substituted for the legal same-state alternative.

Matching example (fictional units, not dollars):

| Day | Selected fixture | Baseline at that same state | Incremental final money | Incremental services | Incremental backlog |
|---|---|---|---:|---:|---:|
| 4 | Apply | Apply | 0 | 0 | 0 |
| 14 | Community | Work | -21 | +2 | -3 |
| 23 | Community | Commit | -18 | +1 | -1 |
| Total | | | -39 | +3 | -4 |

On day 23 the original baseline path could work, but the changed trajectory lacked enough energy. Commit, not work, was the scripted policy's legal same-state alternative. The two different comparison questions must not be confused. Immediate before/after fields reveal the specific transition; final differences include all scripted continuation effects. Lower backlog means fewer unfilled requests.

These conditional, chronological increments add exactly to the observed final difference, metric by metric. They depend on intervention order, the synthetic model, schedule and scripted continuation; they are not independent causal effects, a claim about real society, a learned policy, or a single score. No model-selected choices are claimed. Verification regenerates from the trusted named fixture rather than trusting an edited explanation digest.
