# Contributing

Life Study is an experiment in making decisions inspectable. Contributions are welcome, especially small patches that improve correctness, accessibility, reproducibility, or the clarity of an experiment.

## Before writing code

Look at the existing [issues](https://github.com/realJimJin/life-study/issues) and [pull requests](https://github.com/realJimJin/life-study/pulls). For a substantial change, open an issue describing the concrete problem, your proposed approach, and how it could be tested. A small obvious fix does not need a separate issue.

Keep one change focused on one problem. Avoid unrelated formatting or refactoring. Discuss notable changes to state semantics, interfaces, dependency choices and evidence format before implementation.

## Develop locally

Install Node.js 22 and Python 3. Clone the repository, create a branch, and run the commands in [the quickstart](README.md#hacking-on-life-study). The deterministic tests and replay verifier do not need any credentials, model weights, or paid services.

When adding an action or changing a constraint:

1. Define the initial state, legal action, and precise state transition.
2. Add a minimal failing test, including an illegal or unknown case when relevant.
3. Run the full deterministic suite and replay verifier.
4. Verify the browser experience if UI behavior changed, including small screens and keyboard use.
5. Explain the behavior change, its limitations, and the tests in the pull request.

Avoid introducing dependencies unless they solve a clear problem. Document the version, license and alternatives considered. Keep private or experimental integrations isolated so the offline core still runs.

## Evidence and privacy

Only use original or properly licensed synthetic fixtures in public tests and examples. Never commit personal calendars, financial records, health data, private messages, credentials, private provider outputs, or unlicensed assets. Keep actual and hypothetical claims distinct.

A recorded model proposal, a deterministic fallback and a real observed outcome are different things. Label them. Include the exact scenario/version, action IDs, test procedure and result. Do not publish hidden reasoning, raw private prompts, or personal data in traces. A deterministic replay verifies the state transition, not the scientific accuracy of a human-life prediction.

Use [SECURITY.md](SECURITY.md) for reporting exposure or vulnerabilities.

## Review

Pull requests should state what changed, why it matters, the test command/result, and remaining limitations. Reviewers may request narrower changes, additional tests, or removal of unsupported claims. Passing CI is necessary, not sufficient: a reviewer must be able to reproduce the important behavior.

Contributions are provided under the repository's [AGPL v3 license](LICENSE). Do not contribute material you lack permission to license.

### AI-assisted changes

AI tools are welcome as aids, not as substitutes for understanding a patch. If you use them, disclose the tool and the extent of its assistance in your PR. Read and understand the changed code, actually run the relevant tests or browser flow, and describe what you checked. Do not treat a generated screenshot, generated test result, or AI review as evidence that a real test ran. Keep unverified work in a draft PR.
