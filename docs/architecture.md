# Architecture

The current public research core is deliberately small and offline-first.

- **Position rules:** typed fictional state, explicit legal moves, immutable transitions, and deterministic replay.
- **Search:** conditional alternatives under user-specified goals and weights/order, with explicit enumeration or bounded search. Pruning can miss alternatives; a search result is not a universal recommendation.
- **Policy experiments:** a model may choose among legal action IDs. A legal answer is not necessarily a good decision. The guard evaluates hard constraints and separates a model suggestion from a deterministic override.
- **Evidence:** frozen synthetic scenarios, source and observation hashes, recorded decisions, and replay tests. Replay validates the deterministic consequences of actions; it does not certify a real-world prediction.
- **Presentation:** static pages and browser modules; search work can run in a background Web Worker. No personal connector or live model call is required by the checked-in demos.

## Spatial and source evidence experiments

The spatial graph uses original fictional routes and explicit affordances. The seven-day world adds location, travel, occupancy and route-state gating to the position reducer. Synthetic RGBD candidates require confidence and multi-view support; this is not an actual room navigation proof. The source session keeps proposals, explicit review, scopes, correction, expiry and withdrawal private to a fictional host session. No real connector or provider credentials are required.

## Research direction (not yet a public feature)

The longer-term goal is a world representation that materially constrains decisions: reviewed facts and assumptions, spatial affordances, travel, institutions and other agents, and uncertain future events. A generated 3D scene is not a validated predictive model of human life. Real user connectors, world-model provider access, and sensitive data require explicit authorization and privacy review before integration. Only synthetic fixtures and properly licensed code/assets belong in this public repository.

## Design invariants

- The same initial state and journal replay to the same result.
- A missing fact is unknown, not zero.
- A hypothetical offer or appointment is not a confirmed obligation or cash.
- No action may bypass legal eligibility, time, resource, or commitment constraints.
- Alternative trajectories share their initial state and clearly label divergent assumptions; do not present speculative outcomes as observed facts.
