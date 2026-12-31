# Synthetic spatial replay + local OpenTelemetry

An exploratory, offline integration checkpoint, not a World Labs Atlas invocation, a new language-model run, or an evaluation of real social behavior. The existing symbolic society engine remains authoritative. A fixed scripted baseline sees only public observations and chooses exactly 30 legal daily actions. No demographics, personal inputs, free-text prompt, identity, actual provider credential, or hidden reasoning enters the experiment. No network, API call, upload, spend, or persistent telemetry is implemented.

## Reproduce

Node 22+ and the pinned OpenTelemetry dependencies (see lockfile; identical dependency versions to the earlier audit experiment). From this directory, with dependencies already installed:

```sh
npm test
npm run demo
```

The scripts first generate ignored procedural PNG assets using the existing atlas-mock renderer. They do not call the live Atlas transport. Offline staging tests used the existing installed SDK via NODE_PATH, without an install or package fetch. There is no collector/export endpoint; the actual SDK creates local in-memory spans and flushes, resets, then shuts down for each run. The demo writes bounded JSON to stdout; it does not write an archive or send it elsewhere. No source artifact includes generated PNGs, node_modules or runtime evidence.

## What is linked and what is not

- `record.report` contains the deterministic symbolic engine history and final metrics, including the existing public observations. `record.actions` is the scripted baseline's actual legal action sequence, not an AI model decision stream.
- The optional day-10 checkpoint is created **after the entire symbolic run**, attached to the digest of that day's post-action observation. It is a fixed original procedural street RGBD input fixture and its one translated camera from the existing atlas-mock contract. No pixels depict or determine society state; it is not generated Atlas geometry or an evolving world. Each recorded logical mock operation reports one accepted pending operation then one poll, zero actual credits, a non-durable mock reference. Verification regenerates the fixture offline and may execute the mock again; this is not a count of process-wide invocations. Synthetic input PNG hashes and request digest prove which local fixture was used; the mock output is just a fixture ID, not real generated pixels. Neither URLs nor provider response text appear in the output.
- Canonical evidence key-sorts JSON objects, preserves array order and SHA-256 hashes the exact evidence. Verification regenerates the fixed scenario from source, including expected fixture and state linkage, and rejects mismatches even if a caller recalculates the outer hash. This is reproducibility/tamper detection against this fixed expected program, not cryptographic signing, arbitrary run verification or an authentication guarantee. Cross-platform PNG encoder differences fail closed rather than silently changing the pinned fixture.
- Real OpenTelemetry SDK root, 30 turn children, and one optional checkpoint grandchild represent **replay evidence emission**, not underlying action or renderer timing. Trace/span IDs are freshly generated per run and explicitly excluded from the canonical deterministic record. Output projection accepts only fixed schema/fictional, day/action, mock provenance and retention attributes; no raw SDK resource metadata, URL, prompt, external ID, error or reasoning. Lineage verification rejects non-own-data accessors/proxies, bounded oversized/deep data, and all-zero OTel IDs; it binds day/action and checkpoint parent to regenerated evidence. It does not prove a trace came from another process or that a malicious party could not forge the same structurally valid tree. Reset and shutdown clear local exporter retention; returned evidence and projected span data exist in caller memory/stdout only. No durable privacy or retention policy is asserted for external collectors.

The tests compare same fixed symbolic trajectory with and without the checkpoint, check canonical replay and tamper rejection, check span ancestry/attributes and independent runs, and install fail-closed runtime network canaries before loading the experiment. They are offline unit/integration checks, not model quality, causal validation, persistent physics, or a full Atlas integration. The current milestone deliberately does not add a real model, spatial policy, physical dynamics, future events, personal data, or actual provider assets.
