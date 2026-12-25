# Desenvolvimento

## Pré-requisitos

- Node.js 24, npm e Git.
- Para gerar builds Android nativas localmente: JDK 17 e Android SDK compatível. Os passos completos estão em [DESENVOLVER.md](DESENVOLVER.md).

## Instalação e execução

~~~powershell
git clone https://github.com/ZakWegues/elysium-m.git
cd elysium-m
npm ci
npm start
~~~

O Expo Go serve para a maior parte do desenvolvimento de interface. Notificações push, biometria e recebimento de compartilhamento de outros aplicativos precisam de uma build nativa para serem validados.

## Comandos úteis

- <code>npm run check</code>: TypeScript, Vitest e export do Expo para Android.
- <code>npm test</code>: suite Vitest.
- <code>npm run typecheck</code>: somente a verificação TypeScript.
- <code>npm run build:local</code>: build Android local; requer a preparação descrita em [DESENVOLVER.md](DESENVOLVER.md).
- <code>npm run build:apk</code>: build de preview via EAS.

Build, assinatura, atualização e instalação estão documentadas em [DESENVOLVER.md](DESENVOLVER.md). Mantenha arquivos de assinatura e configuração do Firebase fora do Git.

## Alterações no contrato RPC

Se uma mudança afetar a comunicação com o desktop, confirme a compatibilidade com <code>contracts/rpc-methods.json</code> no [ELYSIUM](https://github.com/ZakWegues/elysium), atualize a cópia quando necessário e rode os testes nos dois repositórios.

Para CI e comandos de teste, consulte [TESTING.md](TESTING.md). Para regras de contribuição, consulte [CONTRIBUTING.md](../CONTRIBUTING.md).
