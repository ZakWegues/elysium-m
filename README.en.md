# ELYSIUM-M

[Português](README.md) · English

ELYSIUM-M is the Android companion app for [ELYSIUM](https://github.com/ZakWegues/elysium). It lets you talk with Ely, organize your day, study, work out, and connect to the desktop app at home or away.

<img src="docs/inicio.png" alt="ELYSIUM-M home screen with an active workout and the day's study theme" width="560">

## Features

- Text and voice conversations, including live voice. With an AI provider key on the phone, conversations can work while the PC is off.
- A home screen for events, workouts, review cards, weather, and music.
- Tasks, habits, reminders, and plans that can be used offline and synchronized when the PC reconnects.
- Study cards and questions, workout plans, rest timers, and records.
- PC controls including screen viewing, touchpad and keyboard input, music and volume control, and file transfers.
- Lume, an on-screen helper: ask from the phone and it works on the computer, or in Android apps when the accessibility service is enabled.
- Battery, heat, and permissions: with the free [Shizuku](https://shizuku.rikka.app/) app it finds what is draining the phone, holds back apps in ways you can undo, and shows each app's permissions. Optional.
- Android home-screen widgets for music, weather, Today, and PC status.

## Install

1. Download the APK from the [latest GitHub release](https://github.com/ZakWegues/elysium-m/releases/latest) and open it on your Android phone. Android may ask you to allow installation from that source.
2. Install and open [ELYSIUM for Windows](https://github.com/ZakWegues/elysium/releases/latest), then go to **Settings → Phone**.
3. Scan the QR code shown on the PC to pair the devices.

New versions are announced in the app. ELYSIUM-M is not currently distributed through Google Play. PC control requires ELYSIUM to be running on the computer.

## Develop

Development requires [Node.js 24](https://nodejs.org).

```bash
npm ci
npm start
npm run check
```

See the [development, build, and signing guide](docs/DESENVOLVER.md), and the [testing guide](docs/TESTING.md), both in Portuguese, plus the [architecture](docs/ARCHITECTURE.md) and the [roadmap](docs/ROADMAP.md). Keep signing keys and service configuration files outside the repository.

## Privacy and security

See [PRIVACY.md](PRIVACY.md) for data and permissions, and [SECURITY.en.md](SECURITY.en.md) for private vulnerability reports. Do not include pairing QR codes, tokens, or personal information in an issue or pull request.

## Contribute

Read [CONTRIBUTING.en.md](CONTRIBUTING.en.md) before opening a pull request. Use the [issue forms](https://github.com/ZakWegues/elysium-m/issues/new/choose) for bugs or feature proposals.

## License

ELYSIUM-M is distributed under the [MIT License](LICENSE). Third-party notices are listed in [LICENCAS-DE-TERCEIROS.md](LICENCAS-DE-TERCEIROS.md).
