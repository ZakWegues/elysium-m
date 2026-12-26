# Contributing to ELYSIUM-M

[Português](CONTRIBUTING.md) · English

Thank you for considering a contribution. ELYSIUM-M is maintained by one person, so opening a pull request does not guarantee that it will be merged.

**Language.** The interface, code names and comments are in Portuguese. Issues and pull requests are welcome in English or Portuguese. The [architecture guide](docs/ARCHITECTURE.md) is in English.

## Set up

You need [Node.js 24](https://nodejs.org) and Git.

```bash
git clone https://github.com/ZakWegues/elysium-m.git
cd elysium-m
npm ci
npm run check
npm start
```

- `npm run check` runs the type checker, the tests and the Android bundle.
- Expo Go covers most interface work. Notifications, biometrics, widgets, Lume and the relay need a native build.
- A native build (`npm run build:local`) needs Windows, JDK 17 and the Android SDK. The [build guide](docs/DESENVOLVER.md) is in Portuguese. It works without `google-services.json`; only push notifications are left out.

## Pick something

Look for [`good first issue`](https://github.com/ZakWegues/elysium-m/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). For larger changes, open an issue before writing code. The [roadmap](docs/ROADMAP.md) shows where the project is going.

## Send a pull request

1. Branch from `main`: `fix/...`, `feat/...` or `docs/...`.
2. Keep one subject per pull request and explain the problem it solves.
3. For a bug in `src/lib`, add a test that fails without your fix.
4. Run `npm run check`. For native changes, say which device you tested on.
5. Fill in the template, including effects on privacy, security and compatibility.

## Rules

- No signing keys, tokens, `google-services.json`, personal data or builds.
- `build:apk`, `build:aab`, `update` and `release` use the maintainer's accounts. Do not run them.
- Report vulnerabilities privately, as described in [SECURITY.en.md](SECURITY.en.md).
- Follow the [code of conduct](CODE_OF_CONDUCT.md).
