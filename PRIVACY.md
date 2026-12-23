# Privacidade

O ELYSIUM-M não tem servidor próprio, conta, anúncio nem coleta de uso. Quem o desenvolve não recebe os seus dados.

## O que fica no celular

Conversas, tarefas, treinos, estudos e ajustes ficam no aparelho e sincronizam com o seu próprio PC. O pareamento e as chaves dos serviços ficam no armazenamento seguro do Android.

## O que sai do celular

| Quando você | Vai para | O que vai |
|---|---|---|
| Usa o app com o PC ligado | O seu PC | O que você pede. O [ELYSIUM](https://github.com/ZakWegues/elysium/blob/main/PRIVACY.md) explica o que ele repassa |
| Conversa com o PC desligado | Groq, Google Gemini ou OpenRouter, conforme a chave | A mensagem e parte da conversa |
| Usa o Ao vivo | Google Gemini | O áudio e, se você ligar, a imagem |
| Pede uma pesquisa sem o PC | Exa ou Firecrawl, e os sites lidos | O texto da busca |
| Vê o clima | Open-Meteo | A cidade ou a posição do lugar escolhido |
| Recebe avisos | Expo e Firebase, do Google | O identificador do aparelho para avisos, o título e o texto |
| Recebe uma versão nova | Expo e GitHub | O pedido de atualização |

Fora de casa, a conexão com o PC pode passar por uma ponte na Cloudflare que você mesmo instala. O conteúdo já vai cifrado de ponta a ponta, e a ponte não tem a chave.

## Permissões

O Android pergunta antes das mais sensíveis, e o app funciona sem as opcionais.

| Permissão | Para quê |
|---|---|
| Microfone | Falar com a Ely e o Ao vivo |
| Câmera | Ler o QR do pareamento e mostrar algo para a Ely |
| Fotos | Escolher uma imagem para enviar |
| Notificações | Lembretes, avisos e cronômetro do treino |
| Ler notificações (opcional) | Mostrar a música que está tocando e repassar ao PC os avisos dos apps que você escolher |
| Aparecer sobre outros apps (opcional) | A Ely flutuante |
| Alarmes exatos | Alarme e descanso do treino na hora certa |
| Biometria | Confirmar ações delicadas |
| Instalar aplicativos | Instalar a versão nova baixada do GitHub |

## Apagar

Desinstalar o app apaga o que está no aparelho. O que foi sincronizado continua no seu PC, e o que já foi enviado a um serviço externo precisa ser apagado na conta daquele serviço.

O repasse de notificações nasce desligado. Aplicativos de banco e de senha ficam sempre de fora, assim como mensagens que parecem trazer código, senha ou valor.

Dúvidas: abra uma [issue](https://github.com/ZakWegues/elysium-m/issues), sem incluir dados pessoais.
