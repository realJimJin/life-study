# Life Study local model adapter v0.3

Separate engineering prototype. It implements a real optional Ollama HTTP adapter but all ten tests use mock transport, mocked Node HTTP, or no-opt-in construction; no local or hosted model has been called. No dependencies or credentials. No installation, pull, sign-in, server start, configuration change, or deployment is performed. The model is not a predictor of real people.

## Run the offline tests

Node 22+, `npm test`, no npm install needed. This folder requires the canonical sibling `../world-contract/world.cjs` (not a second copy published inside this experiment). The application is not a server. No network occurs simply by importing, constructing, or declining consent.

## Explicit opt-in prerequisites (not performed)

Only after the user has expressly approved local inference: arrange an already-installed **allowlisted** model (`llama3.2:3b` or `qwen2.5:3b`) in their own Ollama instance. Ensure cloud features are disabled in the Ollama daemon, per its [official local FAQ](https://docs.ollama.com/faq) (`OLLAMA_NO_CLOUD=1` or server configuration). Restart the daemon if changing these settings, and check its log confirms local-only mode. This prototype cannot independently attest daemon cloud configuration or guarantee egress of a daemon managed by someone else. For strong assurance use an independently controlled offline daemon with outbound traffic blocked. Confirm the installed model's exact 64-hex digest from the local [model list](https://docs.ollama.com/api/tags) and supply it in config, rather than a made-up digest. Do not change the manifest while the request runs. The preflight verifies the reported name/digest/size before chat, but cannot prevent a daemon changing contents after preflight.

The following **example code is not executed** here. The placeholder digest must be replaced with the actual approved preinstalled digest; no automatic downloads or cloud fallback exist.

```js
const {createLocalAdapter}=require('./ollama.cjs');
const {compare}=require('./compare.cjs');
const adapter=createLocalAdapter({
  model:'llama3.2:3b',
  expectedDigest:'REPLACE_WITH_CONFIRMED_LOCAL_DIGEST',
  timeoutMs:30000
});
const result=await compare(adapter,
  {scenario:'fictional-translator-v1',freeDays:1,requestCount:4,hoursPerRequest:2,institution:'rotation'},
  {reaction:'resistant'},
  {allowLocalModel:true,cloudDisabledConfirmed:true}
);
```

Use this example within an async function. `allowLocalModel` is explicit per invocation; never hardcode permission in a real user-facing workflow. `cloudDisabledConfirmed` is the operator's separate assertion, not automatic verification.

## World and model contract

`observeStart` validates exactly the finite public start fields, with no personal text or future reaction. `transitionFromStart(start,action,latent)` applies independently specified world rules and separate imagined reaction. `compare` sends only start to the adapter; both baseline and candidate use identical start and latent condition, and neither chooses its own outcome. The world wrapper maps action/reply codes to the canonical sibling and returns promised/delivered requests separately, available backup, unmet requests, promised/delivered time, overcommit, remaining capacity and imagined reply. Outputs display multiple dimensions, not a "best life" score. The compare boundary accepts only internally branded adapters, invokes a captured method, independently checks exact result fields and rationale, and validates consent and latent state before any request. Rationale codes are the model's stated priority, not proof of causality or hidden thinking. Availability rationale facts must match the action and observed capacity.

Transport is fixed to numeric IPv4 loopback 127.0.0.1:11434, only GET /api/tags and POST /api/chat. No redirects, alternate endpoints, credentials, HTTP proxy, tools, auto-pull, or cloud fallback. The call uses official [chat](https://docs.ollama.com/api/chat) and [structured outputs](https://docs.ollama.com/capabilities/structured-outputs) fields, including schema, non-streaming, thinking off, 96 output tokens, zero temperature, and unload immediately. Bound request 8 KiB, response 256 KiB, structured content 2 KiB, total timeout up to 120 seconds across preflight and chat; client cancellation cannot guarantee daemon resource reclamation. Only exact enum choice JSON with matching model and completed stop response is accepted. Raw content, provider errors and thinking are not exported or retained. Mock transport capability is separately marked `transport_fixture` and cannot claim real inference. Real local response success is labeled as validation of the daemon response, not cryptographic proof of execution. Request-attempted does not equal successful model use. This is a trusted integration, not a hostile-code sandbox.

## Audit integration design (not implemented in v0.3)

Integrate after independent review using actual SDK instrumentation from v0.1, not a fabricated trace. A comparison root and baseline decision/transition children are distinct from an adapter-invocation child and candidate transition. Allowlisted fields: providerCode, modelCode, exact approved manifest provenance, fixed status, preflightPassed, requestAttempted, modelResponseValidated, modelUsed. Model code/digest should remain local; review digest retention and consent before adding it to published telemetry. Model use status is only true for actual adapter route and validated daemon response; the mock must always record false. No raw prompt, completion, error, latent response in invocation span, device identifiers, endpoints or hidden reasoning. Only the transition span records separate imagined reaction and bounded results. Use GenAI span conventions for actual provider calls only, keeping metadata content capture disabled. Keep local bounded export, no external collector by default. No existing v0.1 or v0.2 files touched.

Tests include explicit consent, hidden latent outcome, pinned manifest, fixed route body checks, malformed responses, timeout and cancellation, runtime network canary, and 5,400 world-transition cases. Production transport is tested with mocked Node HTTP (fixed routes/options, no redirects, response byte bound, success provenance) but not exercised against a live daemon. The mocked production-path success test is not evidence of real inference.

License metadata: AGPL-3.0-only.
