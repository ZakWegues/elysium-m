# Segurança

Português · [English](SECURITY.en.md)

## Como relatar uma falha

Não abra issue pública para falha de segurança. Use o **relatório privado de vulnerabilidade**
do GitHub (aba *Security* → *Report a vulnerability*) neste repositório. Inclua a versão do app,
o aparelho, o passo a passo para reproduzir e o impacto. A resposta sai em até 7 dias.

Só a versão mais nova recebe correções.

## O que o ELYSIUM-M faz para se proteger

- O token do pareamento fica no armazenamento seguro do Android (Keystore), nunca em texto.
- O QR de pareamento só aceita endereços de rede privada, porta e token no formato esperado,
  e o pareamento só é gravado depois de a pessoa confirmar o nome e o endereço do PC.
- A busca do PC na rede não envia o token aos outros aparelhos: primeiro identifica o
  ELYSIUM sem token, e só então se autentica.
- Links tocados nas conversas só abrem se forem `http(s)`; instaladores e scripts recebidos do
  PC não abrem direto.
- Ações destrutivas no PC pedem confirmação (e biometria quando o aparelho tem).

## Limites conhecidos

- Um celular pareado consegue mexer no PC. Perdeu o aparelho? Remova-o no ELYSIUM do PC, em **Ajustes → Celular**.
- O Lume no Android usa o serviço de acessibilidade, que lê e toca a tela. Ele fica desligado até você ligar.
- O APK vem das releases do GitHub, por isso o Android pede permissão para instalar.
