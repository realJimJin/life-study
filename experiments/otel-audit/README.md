# Life Study v0.1: local OpenTelemetry decision audit

This is a separate engineering experiment, not a replacement for the reviewed v0 static UI. It is a deterministic fictional scenario with opt-in local audit output. No model, remote collector, runtime dependency auto-instrumentation, API charge, personal input or actual AI call.

## Goal
A user studying a decision should be able to follow a sequence of actual simulated choices and transitions. An audit should record **what the system did**, not claim knowledge of what the system privately thought or what a real human will do. Neither a green span nor an attractive result means a decision is correct.

A single replay produces:
- `life_study.replay`: scenario code, finite numerical constraints, institutional condition, imagined reaction code, schema/policy version, fictional flag.
- `life_study.decision`: selected action code, attribution (manual selection or deterministic demo policy), bounded public rationale code/catalog phrase, policy version and explicit model.used=false.
- `life_study.transition`: simulated counts/hours, outside-availability count, autonomy/relationship codes and explicit real_world=false.
The children share a trace ID and root parent span ID, using the OpenTelemetry SDK span context explicitly. No global provider, auto-instrumentation or propagation. Success is execution status only; failures retain fixed error codes, not messages, stack traces or content.

The public rationale is a predefined explanation of the actual toy policy, or an explicit note that a participant selected the alternative. It is not model chain-of-thought. The policy chooses a one-Saturday move if one is free and otherwise a recurring decline, purely to demonstrate audit mechanics. This is not "best life" scoring.

## Install and run
Node 22+ required. Install exact dependencies from npm with scripts disabled (`npm ci --ignore-scripts --no-audit --no-fund`, or `npm install` if no lock is available). This setup downloads third-party packages. No network is needed or expected after installation.

```sh
npm test
npm run demo
```

Demo prints explicitly requested synthetic trace data to your terminal. Programmatic API: instantiate `LocalAudit`, call `replay({scenario:SCHEMA,freeDays:1,requestCount:4,hoursPerRequest:2,institution:'rotation',reaction:'resistant'})`, then `await audit.export()`. It returns an OTLP-style JSON object with the canonical resource/scope/span/event field nesting, hex trace/span identifiers, integer enums and nanosecond times. It does not post it to any collector. Call `clear()` to discard locally held traces, or `close()` to discard traces and shut down the provider. Bounded memory clears a full batch before a new replay once capacity is reached (1–100, default 32). No trace is persisted automatically. Exported timestamps and random trace IDs are not user IDs, but exports should remain private unless deliberately shared.

Inputs must be finite code/numeric fields for the one fictional scenario, with no raw text. Unknown fields/values, symbol keys, nonenumerable fields, proxies, and accessors are rejected before any user content can be recorded; property getters are not invoked. No telemetry payload captures account/device/host IDs, arbitrary text, raw inputs, responses, personal data, hidden thinking, provider request/response or exceptions. Private SDK members are inaccessible through the audit API. The exporter fails closed unless span/event names and every attribute key and value match the exact finite per-span contract, with fixed service/scope; no external collector, env exporter configuration, or network exporter is used. The test suite includes exhaustive invariant checks, actual SDK span ancestry/status checks, invalid-input privacy, bounded retention, and post-import runtime network-call canaries.

## Future AI adapter (design, not implemented)
An adapter must accept a validated, consent-approved structured request, with scenario code, constraint values, institutional/reaction assumptions and allowed action codes (see `makeProviderRequest`). It may return ONLY `{actionCode, rationaleCode}`, both enumerated and validated by `validateProviderResult`. Free-form payloads and hidden reasoning are prohibited. A future provider may have uncertainty metadata only after a schema and threat-model review; "unknown" is preferable to fake confidence. A model's public rationale code is its stated explanation, not proof of causation.

The application owns scenario/environment state and independently validates/apply transitions. A provider must never author its own observed transition. If an action is outside the agreed set or a response is malformed, reject it; no real-world action, no autonomous follow-up. A real adapter needs explicit user approval for data destination, costs/model, consent and retention. Use a separately configured model ID/version allowlist, hard time/token/cost caps, cancellation and server-side credential handling, no secret in client browser. Never route inputs to a provider automatically. Distinguish an actual provider invocation from a deterministic decision and use evolving OpenTelemetry GenAI conventions for actual model-call metadata (e.g. operation, model version, optional measured token usage), omitting content and not using GenAI span fields for this demo. Record status and safe error codes; don't record hidden thoughts. A future public rationale may use only approved brief surface output, sanitized and validated; default disabled until reviewed.

Before real AI: validate candidate actions, equal initial constraints for comparisons, separation of chosen candidate vs simulated transition, privacy and failure tests, independent evaluation against opt-in real outcomes with uncertainty. A calibration study across narrow situations is needed before any predictive claim. The v0 browser stays buildless; a future v0.1 UI could import a minimal local-only bundle under a separate approval, start with auditing off, offer deliberate download and clear controls. Nothing in this experiment changes v0 or deploys a site.

## License
Package metadata: AGPL-3.0-only.

## Primary technical references
- [OpenTelemetry JS instrumentation](https://opentelemetry.io/docs/languages/js/instrumentation/)
- [Current consolidated JS trace SDK](https://github.com/open-telemetry/opentelemetry-js/tree/main/packages/sdk-trace)
- [OpenTelemetry tracing specification](https://opentelemetry.io/docs/specs/otel/trace/api/)
- [OpenTelemetry traces data model](https://opentelemetry.io/docs/specs/otel/trace/data-model/)
- [GenAI content capture guidance](https://opentelemetry.io/blog/2026/genai-observability/)
