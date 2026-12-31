# Repository working instructions

- Read README.md, CONTRIBUTING.md, PRIVACY.md and docs/architecture.md before altering the decision engine.
- Use Node.js 22 and Python 3. Run the exact local test and replay commands in README.md.
- Keep deterministic simulation primitives dependency-light and offline by default.
- Use fictional or explicitly licensed test fixtures. Do not read personal connectors, obtain credentials, call paid providers, upload assets, or change external systems for a test.
- Never fabricate model, telemetry, browser, or test results. Label conditional assumptions, observed facts, model proposals, and guard overrides distinctly.
- Do not reconstruct missing real-user data from remembered facts or a fictional fixture.
- Keep the patch narrow; add a regression for a state-transition change. Do not rewrite historical evidence to match a revised engine.
- For modified browser code, test a real local browser flow and keyboard/mobile interactions where applicable.
- Disclose AI assistance and actual validation in pull requests.
