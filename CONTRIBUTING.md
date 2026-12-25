# Contribuir com o ELYSIUM-M

Obrigado por considerar uma contribuição. O ELYSIUM-M é um projeto pessoal mantido por uma pessoa; abrir um pull request não garante que a mudança será aceita ou lançada.

## Preparar o ambiente

- Node.js 24, npm e Git.
- Para builds Android nativas locais: JDK 17 e Android SDK, conforme [docs/DESENVOLVER.md](docs/DESENVOLVER.md).

~~~powershell
git clone https://github.com/ZakWegues/elysium-m.git
cd elysium-m
npm ci
npm start
~~~

O Expo Go atende a maior parte do desenvolvimento de interface. Notificações push, biometria e compartilhamento recebido de outros apps precisam de um APK nativo para serem validados. Consulte [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) e [docs/TESTING.md](docs/TESTING.md).

## Reportar problemas e propor mudanças

Use os formulários do GitHub para [relatar um problema ou propor uma ideia](https://github.com/ZakWegues/elysium-m/issues/new/choose). Remova tokens, QR codes de pareamento, dados pessoais e arquivos de configuração de qualquer log ou captura. Vulnerabilidades devem ser reportadas de forma privada conforme [SECURITY.md](SECURITY.md).

## Enviar um pull request

1. Crie uma branch curta a partir de <code>main</code>, por exemplo <code>docs/...</code>, <code>fix/...</code> ou <code>feat/...</code>.
2. Mantenha a mudança focada e explique o problema que ela resolve.
3. Rode <code>npm run check</code> e informe o resultado no pull request. Mudanças nativas também devem ser validadas em um APK e aparelho Android quando possível.
4. Atualize a documentação quando instalação, permissões ou comandos mudarem.
5. Preencha o template de pull request, incluindo impactos de compatibilidade, privacidade e segurança.

O protocolo com o ELYSIUM para Windows é descrito em <code>contracts/rpc-methods.json</code> e deve permanecer compatível com a versão no repositório [ELYSIUM](https://github.com/ZakWegues/elysium). Mudanças nesse contrato precisam atualizar e validar os dois projetos.

## Escopo

Não envie chaves de assinatura, tokens, arquivos <code>google-services.json</code>, credenciais ou builds. Mudanças grandes de arquitetura e alterações em publicação ou assinatura precisam ser discutidas antes de serem implementadas.
