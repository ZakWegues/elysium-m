# Arquitetura

Este documento descreve a estrutura que aparece no código atual do ELYSIUM-M. O aplicativo é o companion Android do [ELYSIUM para Windows](https://github.com/ZakWegues/elysium).

## Visão geral

O app usa Expo, React Native e TypeScript. `App.tsx` é a entrada do aplicativo. A experiência inclui telas móveis, widgets Android e módulos nativos locais.

- `src/screens` organiza telas e fluxos, incluindo conversa, início, estudo, academia, pareamento e controle do PC.
- `src/components` contém componentes de interface reutilizados.
- `src/lib` reúne lógica de apoio, comunicação, estado local e utilitários.
- `src/theme` contém tokens, paletas e contexto visual.
- `src/widgets` contém suporte aos widgets Android.
- `modules` contém módulos Expo nativos usados pelo aplicativo.
- `plugins` guarda plugins de configuração usados durante o prebuild do Expo.

## Relação com o desktop

O celular pode se conectar ao ELYSIUM para Windows, que precisa estar aberto para recursos de controle do PC. O protocolo RPC é descrito por `contracts/rpc-methods.json`; o arquivo tem a mesma revisão nos dois repositórios no momento desta documentação. O contrato precisa permanecer sincronizado. O repo desktop explica a geração em seu README e em `tests/contrato.test.ts`.

O ELYSIUM-M também tem recursos que funcionam no aparelho sem uma conexão ativa com o PC. Veja [PRIVACY.md](../PRIVACY.md) para o fluxo de dados e [SECURITY.md](../SECURITY.md) para os limites de segurança e pareamento.

## Build e testes

O app usa Expo, React Native, TypeScript e Vitest. O workflow `.github/workflows/check.yml` executa `npm ci` e `npm run check` em Linux para pushes e pull requests. A validação não substitui testes nativos em aparelho. Veja [TESTING.md](TESTING.md) e o guia detalhado de build em [DESENVOLVER.md](DESENVOLVER.md).
