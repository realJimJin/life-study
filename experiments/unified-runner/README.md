# Life Study unified runner v0.4

An isolated engineering experiment that connects the canonical fictional world, the branded optional local Ollama adapter, and the actual OpenTelemetry JS trace SDK. It combines previously separate experiments without altering their code. No real model, network, credential, collector, or deployment was used to test this runner.

## Run offline tests

Node 22+; the two sibling experiments `../world-contract/world.cjs` and `../local-ollama/ollama.cjs` must be present. Install pinned dependencies with `npm ci --ignore-scripts --no-audit --no-fund` when necessary (this downloads dependencies; not a runtime model call), then `npm test`. Run `npm run demo` for a fixture-only canonical comparison and its actual six-span local OpenTelemetry trace printed to the terminal. The demo explicitly verifies modelUsed=false and six spans and never invokes a real provider, even if an Ollama daemon is installed.

```js
const {Runner}=require('./runner.cjs');
const {createFixtureAdapter}=require('../local-ollama/ollama.cjs');
// See tests for mocked transport example. A fixture never claims AI inference.
// A real local Ollama adapter instead requires explicit per-call consent,
// independently confirmed local-only daemon, installed approved model/digest,
// and the separate local-ollama instructions. No auto-pull or fallback.
```

The runner accepts the canonical start object (schemaVersion: 1, synthetic: true, observation with requests/available/hoursPerRequest, institution), a separate fictional reply (`respectful` or `pushback`) and explicit consent booleans. It validates and snapshots inputs before any adapter request. It uses a captured branded adapter invocation helper, so arbitrary objects or proxies cannot impersonate a provider, influence a decision or supply raw trace text. The deterministic baseline is separate; both branches use the same canonical world, and only the world computes outcomes. Neither agent sees the imagined reply before choosing. The transition counts distinguish promises and actual delivered requests, backup, unmet needs, overcommit and hours. There is no score of human worth or real-human prediction. Rationale is a finite self-reported choice label, not private thinking or proof of causality.

## Actual trace design

The in-memory SDK uses a private TracerProvider, explicit root context and children, no global provider or propagator, no instrumentation of network access, no network exporter. Golden fixture run: six spans (replay, baseline decision/transition, adapter decision/invocation/transition); opt-out or invalid adapter: five spans and no candidate outcome; invalid start/reply/consent: one root with fixed error. An invocation span describes the adapter path, not necessarily a completed model call. A fixture never sets modelUsed; the actual provider route may claim model use only for a validated local daemon response. The code does not add GenAI spans or assert independently attested inference. Execution status is not quality/correctness.

Only exact finite span/event names, field keys/values, nonzero hex IDs and validated lineage are exported. A private bounded immutable per-run expected ledger, constructed from validated application state rather than export-time span attributes, checks every exported span/attribute/event and timestamp, including coordinated provenance or reply changes. Root, child and event intervals use a shared monotonic clock anchored once per run. Arithmetic is independently replayed against the canonical world before export, ensuring valid-range but wrong values cannot pass; baseline rationale and both branch reply consistency are checked. No raw prompt, response, hidden thinking, keys, digest, host, model ID, user identity, raw errors or latent reply in invocation span is exported. The imagined reply appears only in transition outcomes. Export is a local JSON object with trace/span identifiers and timestamps; it is not an OTLP wire endpoint and still should remain private unless deliberately shared.

No persistence. Capacity 1–100 runs (default 16); clear full retained batches rather than retain fragments. `clear()` discards retained spans; `close()` discards and shuts down the private provider. Run/export/close/clear are mutually exclusive and overlapping calls reject with a fixed error. Internal execution failures clear retained traces instead of preserving a partial run; export validates the complete batch and fails closed, clearing the contaminated batch and ledger together. Errors are fixed codes, not arbitrary provider strings or stack.

## Verification

Nine tests cover actual SDK trace lineage and six/five/one-span paths; immutable inputs and faithful world replay; unbranded/proxy adapters; malformed replies and no raw content; exact export contracts including corrupted valid-range arithmetic and coordinated fixture-to-real/reply/timestamp forgery; exclusivity/retention; runtime network canaries for mock and production no-opt-in routes. No physical connection to a real model daemon occurred. The actual local provider integration is a separate opt-in action per the local-ollama README, including cloud-disabled confirmation and independently controlled daemon boundaries.

AGPL-3.0-only manifest metadata.
