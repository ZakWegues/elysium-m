# Testes e validação

## Validação local

```bash
npm ci
npm run check
```

`npm run check` executa `tsc --noEmit`, `vitest run` e `expo export --platform android`. Para rodar apenas os testes, use `npm test`; para somente checar tipos, use `npm run typecheck`.

O export confirma que o bundle Android pode ser gerado, mas não executa o aplicativo em um telefone. Alterações em módulos nativos, notificações, biometria, permissões, widgets ou compartilhamento precisam de uma build nativa e teste em aparelho quando possível. O roteiro detalhado de build está em [DESENVOLVER.md](DESENVOLVER.md).

## Integração contínua

O workflow [check.yml](../.github/workflows/check.yml) roda em `ubuntu-latest`, instala dependências com `npm ci` e executa `npm run check` em pushes para `main`, pull requests e execução manual. O token tem permissão de leitura do conteúdo do repositório.

O workflow [codeql.yml](../.github/workflows/codeql.yml) faz a análise de segurança do código, também toda segunda-feira. O `check` baixa o repositório do PC para conferir o contrato e as cópias.

## Antes de uma release

O mantenedor deve validar o APK em aparelho Android e conferir instalação e atualização. Não substitua APKs de releases existentes durante uma contribuição.
