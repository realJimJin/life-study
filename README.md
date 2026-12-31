# Life Study

**Study decisions the way you study chess variations.** Fix a fictional starting position, take a different action, replay what follows, and examine the trade-offs. Life Study is an open-source decision-rehearsal and simulation research sandbox, not a life coach or prediction of anyone's future.

A volunteer with one free Saturday and four requests faces different choices if the organization introduces a funded interpreter or rotation. The goal is to study both individual decisions and the institutions that shape them. [The motivating essay](https://realjimjin.com/writing/i-want-to-watch-someone-better-than-me-play-my-life) · [Related work](https://realjimjin.com/work)

## Run the first study

```sh
git clone https://github.com/realJimJin/life-study.git
cd life-study
# Until the playable branch is integrated:
test -f dist/index.html || (git fetch origin pull/1/head && git switch --detach FETCH_HEAD)
git rev-parse HEAD
node tests/state.cjs
```

Open `dist/index.html` in your browser. No build, install, account or network connection is needed to use the standalone file. Choose a move, step through imagined responses, edit assumptions, rewind, and compare. Use fictional, non-identifying text only; edits stay in tab memory under normal browser operation. Refresh and Reset restore defaults; browser extensions and restoration settings are outside the app's control.

The state suite checks 5,400 bounded rule cases. Pinned Chromium and Firefox CI smoke tests check real interactions, reset, keyboard focus and narrow layouts; see [contribution instructions](CONTRIBUTING.md).

## Research architecture

```text
Fictional starting state + rules + keyed external events
                         ↓
              public observation → policy
                         ↓
          legal action → deterministic transition
                         ↓
          before/after replay → local evidence
```

In the research experiments, the world governs consequences. Policies see no future events or hidden state; alternative trajectories share external events and recompute later legal actions from their own resulting state. Money, learning, obligations, energy and service remain separate dimensions. Local OpenTelemetry experiments inspect execution and provenance without raw prompts or personal stories. We are exploring Fei-Fei Li's World Labs approach to spatial world models as a possible visualization layer, not an authoritative social or physical simulator. Atlas is not connected to the default product.

## Research evidence

The default branch began as a scaffold. These are separate research/review branches; don't assume they are integrated into the standalone app.

| Study | Reproducible evidence |
| --- | --- |
| [#1 Decision board](https://github.com/realJimJin/life-study/pull/1) | Standalone fictional rehearsal; 5,400 cases and browser CI |
| [#5 Trace runner](https://github.com/realJimJin/life-study/pull/5) | Six real local SDK spans for one fixture comparison |
| [#7 Society kernel](https://github.com/realJimJin/life-study/pull/7) / [#12 benchmark](https://github.com/realJimJin/life-study/pull/12) | Persistent 30-day world; 24 schedules × 3 scripted policies |
| [#14 Replay](https://github.com/realJimJin/life-study/pull/14) | Six decision forks, bounded fixture receipts, 34 local spans, 22 hosted dedicated tests |
| [#15 Decision effects](https://github.com/realJimJin/life-study/pull/15) | Same-state legal counterfactuals; 25 hosted dedicated tests |

Check out the linked branch separately; Node 22+. From its repository root:

```sh
# #7 (dependency-free)
(cd experiments/society && npm test && npm run demo --silent)
# #5 (with its ancestor modules)
(cd experiments/unified-runner && npm ci --ignore-scripts --no-audit --no-fund && npm test && npm run demo)
# #15 (with #14 ancestry)
(cd experiments/spatial-replay && npm ci --ignore-scripts --no-audit --no-fund && npm test && node decision-fork.cjs && node policy-runner.cjs matching && node decision-effects.cjs matching)
```

All result values are synthetic. Fixture policies are not model inference; no empirical human-behavior or real-world causal claim. The standalone app has no telemetry. Real model/Atlas experiments and consenting human-data research need separate safeguards and evidence. Keep contributions fictional, reproducible, and independently reviewable. [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md) · [License: AGPL-3.0-only](LICENSE).
