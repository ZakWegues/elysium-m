# Testes e validação

## Validação local

~~~bash
npm ci
npm run check
~~~

<code>npm run check</code> executa <code>tsc --noEmit</code>, <code>vitest run</code> e <code>expo export --platform android</code>. Para rodar apenas os testes, use <code>npm test</code>; para somente checar tipos, use <code>npm run typecheck</code>.

O export confirma que o bundle Android pode ser gerado, mas não executa o aplicativo em um telefone. Alterações em módulos nativos, notificações, biometria, permissões, widgets ou compartilhamento precisam de uma build nativa e teste em aparelho quando possível. O roteiro detalhado de build está em [DESENVOLVER.md](DESENVOLVER.md).

## Integração contínua

O workflow [check.yml](../.github/workflows/check.yml) roda em <code>ubuntu-latest</code>, instala dependências com <code>npm ci</code> e executa <code>npm run check</code> em pushes para <code>main</code>, pull requests e execução manual. O token tem permissão de leitura do conteúdo do repositório.

## Antes de uma release

O mantenedor deve validar o APK em aparelho Android e conferir instalação e atualização. Não substitua APKs de releases existentes durante uma contribuição.
