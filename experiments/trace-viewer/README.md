# Life Study trace viewer (offline)

Open `dist/index.html` directly in a browser. No build, install, web server, API, model, or network is needed. The file contains the genuine six-span synthetic fixture replay emitted by the unified v0.4 runner's `demo.cjs`; `sample.json` is the exact captured output and is also included for optional manual import.

- The starting position is shared. The two branches display chosen move and stated rationale, promised and delivered requests/time separately, backup, unmet requests, overcommit and fictional reply. The included fixture promises four requests but delivers just one, the same as baseline.
- Trace rows use relative execution time and parent/child indentation, not performance or decision quality. Trace IDs and absolute timestamps are validated but never rendered.
- Open a local JSON file of at most 128 KiB. The viewer accepts a single successful v0.4 unified replay trace (the bare trace export, or the strict included demo wrapper). It checks exact field names, finite enum values and bounds, event shapes, time intervals, identifier format, parent/child graph and canonical toy-world arithmetic. Multi-run batches and incomplete/unsuccessful replay roots are rejected, although a successful replay root may have a skipped/failed optional adapter branch.
- An imported file is always labeled unverified. Its model-use provenance is self-reported metadata, not evidence from the private runtime ledger; even a structurally valid forged trace may pass. Local-model response claims are explicitly labeled as claimed. The included synthetic fixture is not AI inference.
- No arbitrary strings, hidden reasoning, prompt content, model identifiers, URLs, or raw exceptions are accepted in the viewer schema or rendered. Rendering uses text nodes, not HTML insertion. No remote assets, network requests, storage APIs, tracking, or export-to-service. A content security policy blocks network connections. Files are read in memory only; Clear removes the display and invalidates pending reads. This is not forensic authentication or real-human prediction.

## Test

Node 22+: `node --test tests/viewer.test.cjs`. Five offline tests execute actual embedded JS, including the included fixture, strict schema and arithmetic gates, claimed-but-unverified model provenance, DOM stub rendering with HTML sink rejection, network/storage source canary, size limits and stale file-read handling. Responsive layout and keyboard controls are implemented, but a real-browser visual and screen-reader review remains outstanding. No deployment or publication.

License: AGPL-3.0-only, as specified by the repository LICENSE.
