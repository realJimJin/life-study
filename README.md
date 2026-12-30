# Life Study

A small, private-by-design prototype for rehearsing fictional decisions. Study a variation as you would study a chess game: fix a starting situation, explore one possible move and imagined response, then rewind and compare alternatives.

## Run locally
Open `dist/index.html` in a modern browser. No build, installation, web service, credentials, network calls, or account is needed. Alternatively, serve the directory with `python3 -m http.server --bind 127.0.0.1 --directory dist 8000` and open `http://127.0.0.1:8000`.

## Scenario and model
The fictional volunteer has one free Saturday per month, four requests and two hours per request by default. Three example moves accept all requests, accept one subject to availability, and decline the recurring commitment. Add your own move if helpful. Select an imagined supportive or resistant response, or change the response and assumptions for that branch. Change the community's institutional capacity (no backup, volunteer rotation, or paid interpreter).

Coverage assumes each accepted Saturday covers one request. The rotation's example capacity is two requests; the paid interpreter's example capacity is all remaining requests. This is an assumption of funding and availability, not a finding. Time is the accepted count times hours; commitments beyond the user's stated availability are shown explicitly. Other coverage cannot exceed remaining demand. Relationship effects and autonomy are separately described rather than scored.

## Boundaries
**No AI prediction. No forecasts or recommendations.** This is a static, fictional prototype, not a validated world model or a system that judges a person's worth or makes a decision for them. Responses and outcomes are editable assumptions, not a claim about how a person, demographic group, or community will behave. There is no probability or best-move ranking. The simulation does not know whether an actual person would react as shown.

No personal data is requested, collected, stored, transmitted or sent to an external API. Edits remain in tab memory. The app initializes the defaults on refresh and requests autocomplete be disabled on every editable field. Browser restoration settings or extensions are outside the app’s control. Use Reset scenario before leaving a shared device. Please use fictional, non-identifying content. No analytics or telemetry.

## Roadmap
- Improve accessibility and keyboard-first interaction; expand fictional scenarios and replay tools.
- Separate the model and renderer into independently tested modules.
- If future research involves models or people, use explicit participant consent, minimize data, make assumptions inspectable and correctable, and compare outputs against independently observed outcomes with appropriately calibrated uncertainty. Never treat generative responses or synthetic populations as proof of what an individual will do.
- Keep comparison plural: time, responsibility, relationships and autonomy may conflict. Never collapse them into an overall score.

## Contributing
Open an issue or draft PR describing a small, testable change. Preserve the fictional framing, local operation, and privacy defaults. Do not include personal histories, identifiable examples, or unlicensed material; provide fictional test fixtures. Verify start-to-finish interactions, all branches and mobile layout. Discuss any backend, data-collection or predictive feature before implementing it. See the repository's license for applicable terms.

License: GNU Affero General Public License v3.0 (AGPL-3.0-only). See [LICENSE](LICENSE).

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution workflow and [ROADMAP.md](ROADMAP.md) for the initial milestones.

## Tests
Run `node tests/state.cjs` (no dependencies). It exercises the actual page JavaScript with a lightweight DOM stub, including exhaustive constrained model cases, a conservative standalone markup guard with deliberately injected passive HTML/CSS resources, and a mocked failed-assertion browser cleanup test. These checks do not establish actual browser network behavior or layout. For full browser integration and responsive layout, install Playwright and Chromium, then run `CHROMIUM_PATH=/path/to/chromium node tests/browser-smoke.cjs`. These optional tests do not affect the standalone app. The browser test blocks HTTP requests.
