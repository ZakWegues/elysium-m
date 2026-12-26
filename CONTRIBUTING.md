# Contribuir com o ELYSIUM-M

Português · [English](CONTRIBUTING.en.md)

Obrigado por considerar uma contribuição. O ELYSIUM-M é um projeto pessoal mantido por uma pessoa; abrir um pull request não garante que a mudança será aceita ou lançada.

## Preparar o ambiente

- Node.js 24, npm e Git.
- Para builds Android nativas locais: JDK 17 e Android SDK, conforme [docs/DESENVOLVER.md](docs/DESENVOLVER.md).

```powershell
git clone https://github.com/ZakWegues/elysium-m.git
cd elysium-m
npm ci
npm start
```

O Expo Go atende a maior parte do desenvolvimento de interface. Notificações push, biometria e compartilhamento recebido de outros apps precisam de um APK nativo para serem validados. Os testes estão em [docs/TESTING.md](docs/TESTING.md).

## Reportar problemas e propor mudanças

Use os formulários do GitHub para [relatar um problema ou propor uma ideia](https://github.com/ZakWegues/elysium-m/issues/new/choose). Remova tokens, QR codes de pareamento, dados pessoais e arquivos de configuração de qualquer log ou captura. Vulnerabilidades devem ser reportadas de forma privada conforme [SECURITY.md](SECURITY.md).

## Por onde começar

As tarefas marcadas com [`good first issue`](https://github.com/ZakWegues/elysium-m/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) são pequenas e dizem os arquivos e como saber que ficou pronto. O rumo do projeto está em [docs/ROADMAP.md](docs/ROADMAP.md). Issues e pull requests podem ser em português ou inglês.

Os comandos `build:apk`, `build:aab`, `update` e `release` usam as contas do mantenedor; não os rode.

## Enviar um pull request

1. Crie uma branch curta a partir de `main`, por exemplo `docs/...`, `fix/...` ou `feat/...`.
2. Mantenha a mudança focada e explique o problema que ela resolve.
3. Rode `npm run check` e informe o resultado no pull request. Mudanças nativas também devem ser validadas em um APK e aparelho Android quando possível.
4. Atualize a documentação quando instalação, permissões ou comandos mudarem.
5. Preencha o template de pull request, incluindo impactos de compatibilidade, privacidade e segurança.

O protocolo com o ELYSIUM para Windows é descrito em `contracts/rpc-methods.json` e deve permanecer compatível com a versão no repositório [ELYSIUM](https://github.com/ZakWegues/elysium). Mudanças nesse contrato precisam atualizar e validar os dois projetos.

## Escopo

Não envie chaves de assinatura, tokens, arquivos `google-services.json`, credenciais ou builds. Mudanças grandes de arquitetura e alterações em publicação ou assinatura precisam ser discutidas antes de serem implementadas.
