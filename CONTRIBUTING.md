# Contributing to Life Study

Life Study is a local, fictional decision-rehearsal prototype. The current version uses hand-written rules and editable assumptions, not an AI or a validated model of society. Contributions should make the assumptions and alternatives easier to inspect, not claim to know how a person will behave.

## Start here

From the repository root, open `dist/index.html` in a modern browser. No build or installation is required. For a loopback-only preview instead:

```sh
python3 -m http.server --bind 127.0.0.1 --directory dist 8000
```

Open http://127.0.0.1:8000 and stop your own server with Ctrl+C. Do not expose the preview to the internet.

Run the dependency-free state tests with Node:

```sh
node tests/state.cjs
```

The tests execute the actual page script with a lightweight DOM stub, reject passive HTML/CSS resource fixtures with a conservative standalone-source guard, and mock a failing browser assertion to verify cleanup. This mock does not launch Chromium. The GitHub Actions state-test job runs that command; a separate browser matrix checks the actual UI. A green state test does not establish browser layout or accessibility.

The pinned GitHub Actions browser matrix runs Chromium and Firefox at 390 and 1280 CSS pixels, and checks responsive bounds at 320, 390, 768 and 1280 pixels. Use a compatible Playwright install in a disposable test environment for local browser checks:

```sh
BROWSER=chromium VIEWPORT_WIDTH=390 node tests/browser-smoke.cjs
BROWSER=firefox VIEWPORT_WIDTH=1280 node tests/browser-smoke.cjs
```

If Playwright is not locally resolvable, set `NODE_PATH` to its installed test-only node_modules; for Chromium, `CHROMIUM_PATH` may point to a compatible executable. The test loads file://, blocks HTTP at the context level, disables service workers and closes its browser even on failure. Do not use a normal browsing profile or an environment with credentials. A missing browser/test dependency is a blocked check, not a pass. See the pinned workflow for the exact CI setup.

## Pick a first task

The scoped starter tasks and their acceptance criteria are in [ROADMAP.md](ROADMAP.md). Open an issue or a draft PR describing the problem, expected behavior and one reproducible synthetic example. Check existing issues before duplicating work. Ask before adding dependencies, changing the model schema, introducing persistent storage, enabling telemetry, or adding a model/backend.

Keep the change small. For a defect, add a failing test and demonstrate that it passes with the fix. For a new scenario, include assumptions, valid ranges, explicit counterexamples, and a deterministic expected result. Do not make new features depend on a service, account, payment, or private dataset.

## Before requesting review

- Run `node tests/state.cjs`. If behavior or layout changed, run the browser smoke test where available and report the exact commands and results.
- Manually check replay, rewind, response selection, institutional context, custom moves, assumption edits and reset. Check at 320, 390, 768 and 1280 CSS pixels. Use the keyboard without a pointer and verify focus after state changes.
- Check that coverage never exceeds demand, that time commitment uses the stated hours, and that any commitment beyond availability stays visible. Do not replace relationship or autonomy descriptions with a single life score.
- Keep the no-prediction notice accurate and distinguish a model assumption from a real observation. Do not add best-move rankings, demographic proxies, or probability claims unsupported by evidence.
- Do not include real personal histories, identifiable screenshots, private correspondence, credentials, tracking identifiers, or unlicensed data in issues, PRs, fixtures, or machine-generated examples.
- Read the repository license and preserve notices for code and any permitted third-party material. Disclose AI assistance and verify all generated changes yourself.

A useful pull request states the motivation, changed behavior, test evidence (including anything not run), privacy and offline implications, and any limitation that remains. Keep unrelated refactors in another PR. Reviewers should reproduce the example and inspect both code and assumptions.

## Privacy and responsible research

Use original, fictional, non-identifying examples. Free-text inputs may contain sensitive information if someone chooses to enter it; do not add code that collects, persists, exports, or transmits those inputs. Do not commit real participant data.

Possible future research with consenting participants requires a separate reviewed protocol, a narrow stated purpose, voluntary informed consent, minimal collection, access/retention limits, and a withdrawal/deletion procedure. No recruitment or personal-data collection is authorized by this guide. Do not request sensitive attributes unless independently justified by a reviewed protocol; do not use ethnicity or other protected traits as shortcuts for personality, desirability, trustworthiness or outcomes.

Future instrumentation or model integration requires separate approval and explicit privacy review. The default standalone app must remain network-free. Report suspected privacy or security defects privately to the maintainer using an agreed private reporting channel; don't include secrets or personal data in a public issue. If a private route isn't available, ask the maintainer how to report the problem without disclosing details.
