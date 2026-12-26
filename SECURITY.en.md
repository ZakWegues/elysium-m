# Security

[Português](SECURITY.md) · English

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's **private vulnerability reporting** (*Security* tab → *Report a vulnerability*). Include the app version, the device, the steps to reproduce and the impact. You should hear back within 7 days.

Only the latest release receives fixes.

## How ELYSIUM-M protects itself

- The pairing token is kept in Android's secure storage (Keystore).
- The pairing QR code accepts only private network addresses, and pairing is saved only after the user confirms the PC's name and address.
- When looking for the PC on the network, the app identifies ELYSIUM before authenticating, so the token is not sent to other devices.
- Links in conversations open only when they are `http(s)`. Installers and scripts received from the PC do not open directly.
- Destructive actions on the PC ask for confirmation, with biometrics when available.

## Known limits

- A paired phone can control the PC. Remove a lost phone in the desktop app, under **Ajustes → Celular** (Settings → Phone).
- Lume on Android needs the accessibility service, which can read and touch the screen. It is off until the user turns it on.
- The APK is distributed through GitHub Releases, so Android asks for permission to install it.
