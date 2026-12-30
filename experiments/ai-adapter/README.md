# Life Study: opt-in decision adapter (v0.2)

Local engineering experiment, independent of the reviewed v0.1 OpenTelemetry audit. This is not an AI model, prediction, or user-facing product. No dependencies, credentials, network, collector, deployment or provider invocation. The included adapter is a scripted test double. The actual model integration is intentionally not present.

## Run

Requires Node 22+. Run `npm test` and `npm run demo` from this folder; no installation needed.

## Boundary

`Study.compare(fictionalState, {allowAdapter: true})` computes an independent deterministic baseline and then optionally calls the registered async adapter. Consent is explicit per call; false returns the baseline without any adapter invocation. Unknown consent fields are rejected. The request includes only a fixed scenario code, bounded availability/request counts, hours, institutional condition and allowed action codes. It excludes the imagined future reaction, selected move, identity and free text. Both branches share the same initial scenario and imagined reaction for comparison. Never confuse an imagined reaction with evidence of what a person would do.

The adapter function receives the frozen request and `{signal}`, and may resolve only to `{actionCode, rationaleCode}`. Both are finite enums; factual availability rationale codes must match the chosen action and available capacity, with no free text or provider-authored outcome. The independent simulator uses the same transition rules for both branches. It shows responsibility coverage, time, outside-availability commitments, imagined relationship reaction, autonomy category separately; no score of human worth or "best life." The rationale code is a stated priority, not hidden thinking or proof of causality.

Results identify adapter provenance using **configured and allowlisted** provider and model codes. Only `local_test_double` and `scripted-fixture-v1` are permitted by this implementation, and modelUsed is always false. The adapter output cannot choose its own identity. A real model is not available by accidentally renaming the fake.

Fixed statuses: not_opted_in, busy, ok, timeout, provider_error, invalid_response. Invalid input/config/consent rejects. Raw errors, stacks, extra fields, accessors, nonenumerable fields, proxies and symbols are not included in reports. Timeout aborts and returns promptly for asynchronous adapters; a late response cannot change a returned report. If an adapter ignores cancellation and has not settled, further requests on that instance return busy. This is not a sandbox: callbacks are trusted integration code and can block the event loop or perform I/O. Synchronous results are validated before any thenable assimilation, and non-Promise proxies are rejected. A trusted async callback/native Promise may itself assimilate a thenable before returning, outside coordinator control. A production adapter must be separately reviewed, isolated where needed, and uphold cancellation and resource limits.

## Next milestone (not implemented)

Register one real provider under a separately reviewed immutable allowlist and explicit user opt-in. A local model route would require an already-installed user-selected model, fixed local loopback address (no discovery or auto-pull), no cloud fallbacks or external network, strict response limits and timeout, and a bounded JSON enum contract. No user data or free-form prompts from user scenario fields. A real provider integration must independently attest configuration and distinguish whether a call actually happened; only then can model provenance indicate real use. Add actual OpenTelemetry SDK spans using the v0.1 privacy-approved allowlists, with additional carefully reviewed enum provenance and fixed statuses. No raw content or hidden reasoning, no invented model IDs, no external collector by default. Test actual model calls only after user authorization and independently report observed results. This milestone makes that boundary testable, not a claim of real AI quality.

Future UI should present equivalent baseline and adapter branch replays, and label fictional outcomes and uncertainty. Do not prescribe actions or infer how real people will react.

## Tests

Nine offline tests cover opt-in, no future-outcome leakage, same state and independent transitions, bounded schema, provenance, timeout/late results, fixed error statuses, runtime network canaries, and 5,400 exhaustive branch combinations. No claim of AI inference or import-time network interception.

License metadata: AGPL-3.0-only. Source remains local pending review and approval.
