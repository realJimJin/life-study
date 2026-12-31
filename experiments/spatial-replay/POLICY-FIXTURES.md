# Sequential society policy fixtures

This contributor-only experiment adds a socket-free policy boundary to the existing fixed 30-day fictional society, leaving the engine, spatial replay and decision fork unchanged. It gives a running policy exactly the strict public observation and legal action schema. No external provider, local daemon, real AI selection, Atlas call, personal data, or controller-attested experiment is included.

With the pinned dependencies already installed, run all tests offline:

```sh
cd experiments/spatial-replay
npm test
```

To emit fresh evidence:
```sh
node policy-runner.cjs matching
```

The modules are intentionally separate:
- `public-action.cjs`: validates own-data observations and one-key legal action JSON; no future schedule, previous outcome, private state, prompt logging or getter execution.
- `sequential-policy.cjs`: pure step/finish receipt boundary, verifies current observation digest, legality, scripted fallback and exact replay, and reconstructs the same-schedule baseline. It does not authenticate an external response or choose a policy.
- `fixture-transport.cjs`: privately branded synthetic Ollama-shaped request fixtures, fixed loopback-shaped route, exact model-tag placeholder and pre/post pin recheck; no socket or real daemon. Strict limits, one in flight, no retries or tools; a hard busy gate persists until underlying timeout settles.
- `policy-runner.cjs`: orchestrates selected days 4, 14, 23; conservative timeout latch disables later attempts even if a late fixture eventually resolves. Seven named scenarios: matching, invalid, denied, budget, hung, late, pin. In-memory actual local SDK spans: root, 30 turn spans, one child per attempted decision (34 for matching). No raw responses, hidden reasoning, personal data, provider addresses or prompts in traces. Receipt excludes timing and random IDs.

Matching is three scripted fixture responses (apply/community/community), not independently chosen by a model. The prior local controller and isolated-agent proofs are not source dependencies, included data or authentication. The synthetic trajectory matches the earlier fixed receipt only as a reproducibility check. No generated evidence files are checked in. Verification regenerates the receipt from the trusted named fixture and checks lineage separately; hashes and network-denial canaries are integrity controls, not signature or security sandbox. No direct production-network adapter or predictive claims.
