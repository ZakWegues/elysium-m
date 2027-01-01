# ELYSIUM-M

Português · [English](README.en.md)

> **In English:** ELYSIUM-M is the open-source Android companion of [ELYSIUM](https://github.com/ZakWegues/elysium), a Portuguese-first personal assistant. It works offline for tasks, study and workouts, and controls the PC at home or away. [Read more](README.en.md) · [Architecture](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.en.md)

O [ELYSIUM](https://github.com/ZakWegues/elysium) no Android. Converse com a Ely, organize o dia, treine, estude e controle o PC, em casa ou fora dela.

<img src="docs/inicio.png" alt="Início do app com um treino em andamento e com o tema de estudo do dia" width="560">

## O que faz

- **Ely**: conversa por texto, por voz ou ao vivo. Com uma chave de IA no aparelho, funciona mesmo com o PC desligado.
- **Início que muda com o dia**: próximo compromisso, treino, cartões, clima e música. As versões coloridas ficam em **Ajustes → Aparência → Efeitos → Widgets coloridos**.
- **Hoje**: tarefas, hábitos, lembretes e planos, também sem internet. Sincroniza quando o PC volta.
- **Academia e Estudo**: ficha, descanso, recordes, cartões de revisão e questões.
- **PC**: ver a tela, usar como touchpad e teclado, controlar música e volume, trocar arquivos.
- **Lume**: peça pelo celular e ele faz no computador, ou nos próprios apps do Android com a acessibilidade ligada.
- **Bateria, calor e permissões**: com o app gratuito [Shizuku](https://shizuku.rikka.app/), vê quem está gastando, segura o que dá para desfazer e mostra as permissões de cada app. Opcional.
- **Tela inicial do Android**: widgets de música, clima, Hoje e PC.

## Instalar

1. No celular, baixe o `.apk` da [última versão](https://github.com/ZakWegues/elysium-m/releases/latest) e abra. O Android vai pedir para permitir a instalação.
2. No PC, instale o [ELYSIUM](https://github.com/ZakWegues/elysium/releases/latest) e abra **Ajustes → Celular**.
3. No app, leia o QR que aparece no PC.

As versões novas aparecem no próprio app.

## Bom saber

- É um projeto pessoal, só em português e só para Android. Não está na Play Store.
- Controlar o PC precisa do ELYSIUM aberto nele.
- As permissões e o que sai do aparelho estão em [PRIVACY.md](PRIVACY.md).

## Desenvolver

```
npm install
npm start
npm run check
```

Gerar o APK, assinar, atualizar e testar: [docs/DESENVOLVER.md](docs/DESENVOLVER.md). Veja também a [arquitetura](docs/ARCHITECTURE.md), os [testes](docs/TESTING.md) e o [rumo do projeto](docs/ROADMAP.md).

## Contribuir e relatar problemas

- Leia o [guia de contribuição](CONTRIBUTING.md) antes de enviar um pull request.
- Problema ou ideia: abra uma [issue](https://github.com/ZakWegues/elysium-m/issues/new/choose).
- Falha de segurança: siga o [SECURITY.md](SECURITY.md), sem abrir issue pública.

## Licença

[MIT](LICENSE). Os componentes de terceiros estão em [LICENCAS-DE-TERCEIROS.md](LICENCAS-DE-TERCEIROS.md).
