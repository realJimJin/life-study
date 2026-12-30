# Roadmap

This is a proposed, testable sequence, not a promise of completed features or release dates. The current release is a deterministic, fictional rehearsal tool. No AI, forecast, empirical world model, tracking, or validated psychological advice exists today.

## Current baseline

The volunteer scenario in `dist/index.html` compares accepting all requests, offering one Saturday, and declining the recurring commitment. Users can explore imagined responses, rewind, edit assumptions and vary institutional capacity. Time and coverage follow explicit rules; relationship and autonomy outcomes are editable descriptions. The standalone page runs without a server or external requests. The state tests and optional browser smoke script are already included.

## Milestone 1 — Make the prototype easier to trust

| Starter task | Deliverable and acceptance criteria |
| --- | --- |
| Browser smoke in CI | Add a separate, least-privilege job for the existing `tests/browser-smoke.cjs`. Pin the browser/test dependency versions and actions. Use only a disposable runner; resolve the current no-sandbox launch safely. All replay, response, context, custom-move and reset checks pass at 320/390/768/1280 pixels. Fail on page errors, outbound HTTP or page-wide overflow. No secrets or live-service dependencies. |
| Scenario schema | Propose a versioned, documented schema for fictional scenario IDs, starting conditions, move IDs, response branches, context assumptions and outcomes. Add a validator and at least one valid and invalid fixture without changing current default behavior. Reject missing IDs, duplicate keys, invalid numeric ranges and invalid branch references. Preserve deterministic expected calculations and the one-file offline entry point. |
| Accessibility | Audit the existing controls with keyboard only; add accessible names where needed, meaningful focus restoration and status updates without relying on color. Include manual test evidence at narrow widths and with enlarged text; add a regression for the reproduced defect. Do not claim full WCAG conformance from automated checks alone. |
| Privacy and consent design | Document what the existing app does with state, what it never records, and the design constraints for any later research. Test that reset/refresh do not retain user text and that the default page emits no network traffic. Propose informed-consent and withdrawal flows using fictional examples only. No participant recruitment or actual collection. |

**Gate:** Preserve all current state tests and pass the browser smoke checks. Keep the standalone page local and usable without setup. Record unresolved checks accurately.

## Milestone 2 — Separate decisions from observations

| Starter task | Deliverable and acceptance criteria |
| --- | --- |
| Model and replay boundary | Extract a pure decision/outcome function and versioned replay events, with the same standalone offline user experience. Given identical fictional inputs and event order, replay yields identical results. Editing a branch does not alter sibling branches. |
| OpenTelemetry decision traces | First propose a synthetic-only trace schema, using a local test exporter or no-op sink. Correlate scenario load, choice, imagined response, context change, recalculation and replay using synthetic IDs, event names, and rule/schema versions. Test that expected event order is reconstructible and that free text, participant identifiers, demographic attributes, secrets, precise location and raw prompts are excluded. No exporters or analytics in the default app, and no claim that a trace establishes correctness, memory or real outcomes. |
| Evaluation harness | Add independently calculated fictional cases, expected outcomes and invariant checks. Verify boundaries, invalid input, deterministic replay, coverage limits and cross-branch isolation. Add counterfactual paired cases that change one assumption at a time and compare expected results. Log failures, including which rule or assumption differed, not a single performance score. |

**Gate:** A repeatable fixture suite can catch rule, replay and instrumentation regressions separately. The default interface remains offline and does not send telemetry.

## Milestone 3 — Explore research only after safeguards are ready

Design a clearly labeled, optional research adapter for alternative decision generation. First define what is observable, what remains unknown, how people can correct assumptions, how outputs will be evaluated, and how uncertainty will be communicated. Preserve an offline deterministic baseline. Do not infer actual behavior from generated conversations.

Before any human-data study: obtain a separate reviewed protocol and explicit approval; seek voluntary informed consent; minimize data; establish access, retention and withdrawal/deletion procedures; and validate against independently obtained, appropriate observations. Investigate failures and uncertainty, not merely plausible narration. Avoid group generalizations, coercive participation, profiling and automated decisions about individuals. Generated scenarios or synthetic populations are not evidence of how any real group or person behaves.

**Gate:** No real data or model API connection before an agreed research/privacy review. No prediction or recommendation claims before relevant external validation. Do not turn alternative paths into a single ranking of a person's life.

See [CONTRIBUTING.md](CONTRIBUTING.md) for testing and review expectations.
