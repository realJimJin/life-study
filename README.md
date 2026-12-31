# Life Study

Study life decisions like a chess position: start with what you actually know, explore legal moves, and compare their consequences.

Life Study is an open-source research sandbox for conditional decision rehearsal. The current experiments use **fictional** scenarios, explicit goals and deterministic constraints. They are not forecasts of a person's life, medical or financial advice, or an autonomous assistant acting on anyone's behalf.

## Start here

- [Run the experiments and inspect recorded evidence](experiments/life-position-engine/README.md)
- [Contribute](CONTRIBUTING.md)
- [Architecture and research boundaries](docs/architecture.md)
- [Evidence and limitations](docs/evidence.md)
- [Spatial world](experiments/life-position-engine/spatial-world/index.html) · [seven-day world](experiments/life-position-engine/spatial-world/week.html) · [synthetic MCP intake](experiments/life-position-engine/intake/mcp.html)
- [Privacy boundaries](PRIVACY.md) · [Security reporting](SECURITY.md) · [Code and asset licensing](COPYING.md)
- [The motivation behind Life Study](https://realjimjin.com/writing/i-want-to-watch-someone-better-than-me-play-my-life)

## Hacking on Life Study

Requirements: Node.js 22 and Python 3. No service account, API key, database, or paid model needed for the current deterministic experiments.

```sh
node --test experiments/life-position-engine/*.test.mjs experiments/life-position-engine/position02/*.test.mjs experiments/life-position-engine/position-v2/*.test.mjs experiments/life-position-engine/spatial-world/*.test.mjs experiments/life-position-engine/connectors/*.test.mjs experiments/life-position-engine/intake/*.test.mjs experiments/outputs/life-position-guarded-policy/*.test.mjs
node experiments/outputs/life-position-guarded-replay-ui/verify-replay.mjs
(cd experiments/life-position-engine/spatial-world/geometry && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest -v test_navmesh_candidate)
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/experiments/life-position-engine/ or http://127.0.0.1:8000/experiments/life-position-engine/position02/.

The interface uses browser modules and local Web Workers. The checked-in redacted evidence is replayable without live model calls. Its limitations are documented.

## License

[GNU Affero General Public License v3 only](LICENSE).
