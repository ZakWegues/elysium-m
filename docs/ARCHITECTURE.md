# Architecture

**Resumo em português.** O ELYSIUM-M é um app Expo com módulos Kotlin próprios. Ele fala com o PC por métodos RPC, em casa por conexão cifrada direta e fora de casa por uma ponte opcional. Boa parte funciona sem o PC: conversa com chave própria, tarefas, treino e estudo. O texto completo está em inglês; a [arquitetura do PC](https://github.com/ZakWegues/elysium/blob/main/docs/ARCHITECTURE.md) tem um glossário.

ELYSIUM-M is the Android companion of [ELYSIUM for Windows](https://github.com/ZakWegues/elysium). This document describes how it works today, checked against the code.

## The big picture

```mermaid
flowchart LR
  subgraph PHONE["Android phone"]
    SCR["Screens and components<br/>src/screens, src/components"]
    LIB["Logic without UI<br/>src/lib"]
    STORE["Local storage<br/>AsyncStorage and Keystore"]
    NATIVE["Kotlin modules<br/>modules"]
    WID["Home-screen widgets<br/>src/widgets"]
  end
  PC["ELYSIUM on the PC"]
  RELAY["Optional relay<br/>on the user's Cloudflare account"]
  AI["AI providers, with a key on the phone"]

  SCR --> LIB
  WID --> LIB
  LIB --> STORE
  LIB --> NATIVE
  LIB -- "RPC, TLS 4201" --> PC
  NATIVE -- "end-to-end encrypted" --> RELAY --> PC
  LIB -- "PC off" --> AI
```

## Where things are

| Folder | Content |
|---|---|
| `App.tsx`, `src/screens` | Navigation and full screens |
| `src/components` | Shared interface pieces |
| `src/lib` | Logic, storage and communication. Most of it has no UI and is unit tested |
| `src/theme` | Design tokens and palettes |
| `src/widgets` | Android home-screen widgets |
| `modules` | Native Kotlin modules, listed below |
| `plugins` | Expo config plugins applied during `prebuild` |

| Native module | Purpose |
|---|---|
| `audioAoVivo` | Low-latency audio for live voice |
| `confianca` | TLS that trusts only the certificate pinned during pairing |
| `lume` | Lume on Android, through the accessibility service |
| `mesa` | Desk mode |
| `notificacoes` | Reads notifications, when the user allows it |
| `ponte` | Encrypted tunnel to the relay |
| `vidro` | Interface effects |

## Talking to the PC

1. The user scans a QR code shown on the PC and confirms its name and address. The device token goes to the Android Keystore.
2. `src/lib/conexao` keeps track of the connection and decides what the interface shows.
3. Calls go to the RPC methods listed in [`contracts/rpc-methods.json`](../contracts/rpc-methods.json). Requests are signed (`src/lib/assinatura.ts`).
4. Away from home, the `ponte` module opens a local port and carries the same requests, encrypted, through the relay.
5. Orders that can wait are queued in `src/lib/commandQueue.ts` and sent when the PC returns.

Destructive methods are marked in the contract and ask for confirmation, with biometrics when the device has them.

## Without the PC

Tasks, habits, reminders, workouts and study cards are stored on the phone and synchronized later. With an AI key saved on the phone, conversations also work (`src/lib/elySozinha.ts`).

## Shared files

The contract, the in-app manual and the smart screens come from the desktop repository. Workout, study and home-screen rules go the other way. With both repositories side by side, tests fail when a copy is stale; CI clones the desktop repository to run them.

## Updates

JavaScript-only changes can be delivered over the air. Each update carries a fingerprint of the native side and reaches only compatible builds. Native changes need a new APK.

See [SECURITY.md](../SECURITY.md) for limits, [PRIVACY.md](../PRIVACY.md) for data, and [DESENVOLVER.md](DESENVOLVER.md) for builds.
