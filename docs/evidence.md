# Evidence and limitations

## Spatial route and reachability repeat

[Initial redacted report](../experiments/life-position-engine/spatial-world/spatial-report.json) and [reachability repeat](../experiments/life-position-engine/spatial-world/reachability-report.json) use one authored fictional route graph with a 45-minute service deadline. Opening or blocking the direct route changes whether a confirmed appointment can be reached in time. A deterministic policy meets the open-route appointment at minute 35 and defers when the alternate route cannot reach it before the deadline. The recorded local Qwen2.5-1.5B policy chose the legal action `defer:mentor` in both branches. Its open-route choice failed the stated objective.

A repeat on the same cases and model/seed/objective added a deterministic reachability calculation to the prompt (travel 20 vs 60 minutes, slack +10 vs −30). The model's choices did not change. This is a two-case paired pilot and a negative result for added reachability context, not a held-out or calibrated population benchmark. Only each run's first model choice was generated; later actions were deterministic. Each report records two local model calls and 37 projected OpenTelemetry spans.

Public tests verify exact authored state replay, first-action legality, trace projection digest and the pinned historical engine source (engine-recorded.mjs). The hardened current engine independently replays each recorded journal and must reproduce the historical state exactly. The recorded report hashes remain unchanged. They do not independently authenticate historical inference, raw private receipts, hardware timing or real-world predictions. No live model or remote provider is called by replay. No real routes, people, private inputs or Atlas assets are included.

The original synthetic RGBD/voxel fixture illustrates candidate routes from a known fictional floor plane, confidence, multiple views and clearance. It does not establish physical dimensions, safe navigation or accessibility.

## Source intake

The MCP stdio fixtures replay synthetic records and demonstrate read-only scoped tool calls. The typed source session enforces host-side review, provenance, expiry, conflicts and withdrawal. It is not connected to actual personal sources. An offer, observed balance and hypothetical scenario are different kinds of evidence.

Only authored code, original synthetic fixtures and redacted evidence are redistributed here. No provider assets, raw model outputs, personal records, weights, or credentials are included. See [licensing](../COPYING.md) and [privacy](../PRIVACY.md).
