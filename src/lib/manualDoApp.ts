// CÓPIA de elysium/src/services/manualDoApp.ts — não editar aqui; rode `node scripts/copiar-manual.mjs`.
/**
 * 13/12 noite — a Ely sabendo o próprio app de cor (o dono: "detalhe para ela, que ela tenha tudo de
 * cor: o que aconteceu em cada atualização, problemas que ela tem, onde fica cada opção nas
 * configurações e cada função, do celular e do PC; e sempre pensar primeiro pelo celular, que é
 * onde eu mais uso"). Ela inventou "Configurações → Integrações → Google Agenda", que não existe.
 *
 * ESTE ARQUIVO É A FONTE: puro, sem import nenhum, e copiado igual para o celular
 * (`elysium-m/scripts/copiar-manual.mjs` → `src/lib/manualDoApp.ts`). Mudou uma tela ou um ajuste?
 * Muda aqui e roda o script. O histórico de versões NÃO mora aqui: vem das releases do GitHub
 * (`resumoDasReleases`), sozinho, a cada versão publicada.
 *
 * - `SECOES`: o mapa do app (celular primeiro), cada uma com palavras de busca e, quando é uma
 *   página do celular, o `tela` para o "me leva lá" (`elysium://<tela>`).
 * - `secoesDaPergunta`: as que valem para a pergunta (até 4), por palavra.
 * - `paginaPedida`: "me leva para monitorar o PC", "abre os ajustes de aparência" → a página.
 * - `blocoDoApp`: o texto que entra no prompt da Ely quando a pergunta é sobre o app.
 */

export type SecaoDoManual = { id: string; titulo: string; palavras: string[]; texto: string; tela?: string; rotulo?: string };

export const REGRAS_DO_APP = [
  "Você é a Ely do ELYSIUM: o app do CELULAR (ELYSIUM-M, Android, o que o dono mais usa) e o app do PC (Windows). Quando ele perguntar do app, pense PRIMEIRO no celular; só fale do PC se a coisa for de lá ou ele disser \"no PC\".",
  "Responda sobre o app SÓ com o que está no manual abaixo. Nunca invente menu, tela, caminho ou opção (não existe \"Integrações\" no celular, por exemplo). Se não está no manual, diga que isso o app ainda não tem e ofereça anotar como ideia.",
  "Caminhos no formato curto: \"Ajustes (engrenagem) → Aparência → Modo\". Ajustes do celular = engrenagem no topo do Início ou do Chat.",
].join("\n");

export const SECOES: SecaoDoManual[] = [
  // ── CELULAR ────────────────────────────────────────────────────────────────
  { id: "cel-abas", titulo: "Celular: as 5 abas", palavras: ["aba", "abas", "inicio", "chat", "pc", "hoje", "barra", "menu", "navegar", "onde fica"],
    texto: "Barra de baixo com 5 abas: Início (cards e atalhos), Chat (conversa com a Ely), PC (controlar o computador), Hoje (o dia, planos e automações) e Estudo (vestibular). No topo do Início e do Chat: relógio/histórico de conversas à esquerda, busca e a engrenagem dos Ajustes à direita. A bolota (planeta da Ely) fica no canto e abre a Ely por cima de tudo dentro do app." },
  { id: "cel-inicio", titulo: "Celular: Início", palavras: ["inicio", "card", "cards", "widget interno", "personalizar", "clima", "la fora", "lembretes", "timers", "listas", "atalhos", "este computador", "saude", "energia", "armazenamento", "area de transferencia", "modo foco", "aprendi isto", "para agora", "destaque", "widgets coloridos"],
    texto: "Início: linha do estado do PC no topo (toque abre detalhes), um destaque que muda com o dia (treino inteiro com séries e descanso, compromisso, cartões, chuva; toque nos nomes ou deslize para trocar) e os widgets: Seu dia, Tocando (música), Lá fora (clima; funciona mesmo com o PC desligado, dá para salvar até 8 lugares e trocar tocando no nome do lugar; tocar abre a página de 7 dias), Academia, Uma rápida, Este computador, Atalhos, Conversas, Agenda, Rotinas, Lembretes, Listas, Timers, Notas (dá para mandar ao PC), Memória, Programas, Recados, Avisos do sistema, Aprendi isto, Modo foco, Saúde do ELYSIUM, Armazenamento, Área de transferência, Consumindo mais e Energia. Personalizar ou segurar um widget: leve para onde quiser; tocar nele ou puxar o canto muda o tamanho (5 tamanhos); − tira; o botão Widgets põe de volta os que estão fora. As funções são as mesmas no design Básico e no Colorido (Ajustes → Aparência → Design de cada lugar).", tela: "inicio", rotulo: "Início" },
  { id: "cel-chat", titulo: "Celular: Chat", palavras: ["chat", "conversa", "mandar mensagem", "anexo", "anexar", "camera", "foto", "presets", "modos", "microfone", "segurar", "historico", "conversas", "ia", "switch", "telas", "tela interativa", "refazer", "copiar", "ouvir resposta"],
    texto: "Chat: em cima o seletor IA / PC (IA = conversa com a Ely; PC = comandos para o computador). Campo embaixo: \"+\" (Câmera para perguntar sobre uma foto, Anexo para mandar arquivo à caixa do PC, Modos, Presets), microfone (segurar para falar) e o botão redondo de voz AO VIVO. Embaixo de cada resposta: copiar, ouvir, refazer e, quando cabe, ver como tela. Telas interativas (gráfico, tabela, simulador…) saem quando ele pede \"monta uma tela\"; \"Abrir tela inteira\" e \"Salvar\" ficam nelas. O relógio no topo abre as conversas antigas.", tela: "chat", rotulo: "Chat" },
  { id: "cel-aovivo", titulo: "Celular: voz ao vivo (Gemini Live)", palavras: ["ao vivo", "live", "voz ao vivo", "conversa por voz", "gemini live", "ilha", "falar por cima", "pausar", "silenciar", "desligar"],
    texto: "Voz ao vivo: o botão redondo (ondinha) ao lado do microfone no Chat. Fala e responde na hora, dá para falar por cima. Precisa da chave do Gemini (vem do PC). Continua com o app fechado ou a tela apagada e fica na Hyper Island com Silenciar, Pausar e Desligar; puxar a notificação para baixo mostra a conversa. Se cair, reconecta sozinho; se cair de vez, o motivo aparece no chat. Também liga dizendo \"modo live\". Com o PC ligado ela mexe nele por ali: digita no campo aberto, abre e fecha programas, música, volume, lista, lembrete, treino e pesquisa (APK 2.31 ou mais novo).", tela: "chat", rotulo: "Chat" },
  { id: "cel-pc", titulo: "Celular: aba PC", palavras: ["aba pc", "modo mesa", "mesa", "atalhos do pc", "controlar o pc", "espelho", "previa", "tela do pc", "trackpad", "mouse", "teclado", "midia", "monitor", "monitorar", "cpu", "ram", "processos", "programas", "janelas", "armazenamento", "disco", "energia", "desligar o pc", "bloquear", "transferencia", "spotify", "lembretes", "o que a ely sabe"],
    texto: "Aba PC: no topo a prévia (espelho) da tela do PC — pausável, tela cheia e trackpad; depois um cartão só para a música (disco, controles, volume, Para você e Spotify), o Monitor com CPU e RAM ao vivo, os blocos Armazenamento (espaço livre) e Energia (bloquear, desligar) e as teclas coloridas Programas, Janelas, Processos, Transferir, Lembretes e Memória. Modo Mesa (botão roxo embaixo da prévia): o celular em pé ou deitado ao lado do PC, com a música, 16 atalhos coloridos por página (segurar a tecla edita; a luz do canto acende quando aquilo está ligado, como foco, timer e microfone), o treino, foco ou timer em andamento no topo e, parado, um descanso com relógio, clima e o próximo compromisso. Com o PC desligado, a aba avisa que o PC está fora.", tela: "pc", rotulo: "PC" },
  { id: "cel-hoje", titulo: "Celular: Hoje", palavras: ["hoje", "planos", "plano", "automacoes", "automacao", "rotinas", "semana", "a ely notou", "para hoje", "fichas", "tarefas", "meta", "metas", "lista de tarefas", "secoes", "checklist", "etapas", "total"],
    texto: "Hoje: A Ely notou (coisas que ela percebeu), Para hoje (o que está marcado), Planos, Automações (rotinas do PC, com modelos prontos: Rodar agora, Editar e a chave de ligar) e Sua semana. Planos têm 4 modelos (pílula no topo do plano troca): Fichas (filmes, livros, jogos com detalhes), Seções (um card só com grupos dobráveis — ex.: Xbox com Baixar, Comprar e Fazer — com preço por item e total no topo; a Ely pesquisa o preço do que está sem), Checklist (lista simples) e Etapas (passo a passo com datas). \"Novo plano\" deixa escolher o modelo ou deixar a Ely escolher. Pela conversa dá para criar (\"bota no Hoje como lista de tarefas…\", \"como meta\"), corrigir, marcar (\"comprei o pendrive\"), tirar (\"tira o tema\"), mudar preço (\"o cabo foi 35\") e trocar o modelo (\"deixa como checklist\"; ao virar Seções cada item vai sozinho para Baixar, Comprar ou Fazer). Segurar um item abre o menu: Mover para outra seção, Pôr preço, Renomear e Tirar. Quando a Ely cria ou muda um plano, a resposta no chat traz o cartão dele com Abrir e Desfazer. Sem internet ou com o PC desligado o Hoje continua funcionando com a cópia guardada no celular (pílula no topo: \"Sem conexão · N mudanças esperando\"): dá para marcar, tirar e pôr itens, concluir e anotar tarefas, marcar hábitos, mexer nas listas e criar plano escrevendo à mão (\"Escrever eu mesmo\" no Novo plano, um item por linha). Tudo sobe para o PC quando a conexão volta; se a mesma coisa mudou no PC depois, vale a mais recente. O lembrete do plano toca no próprio celular, mesmo sem internet.", tela: "hoje", rotulo: "Hoje" },
  { id: "cel-ajustes", titulo: "Celular: Ajustes", palavras: ["ajustes", "configuracoes", "configuracao", "engrenagem", "opcoes", "preferencias"],
    texto: "Ajustes (engrenagem no topo): busca em cima e uma lista em 8 grupos: Você, Ely, Aparência, Notificações, PC, Conexão e aparelhos, Sobre e ajuda, Zona de perigo. Não existe bloco \"Integrações\".", tela: "ajustes", rotulo: "Ajustes" },
  { id: "cel-aj-pc", titulo: "Celular: Ajustes → Ajustes do PC", palavras: ["ajustes do pc", "cerebro", "hermes", "sem censura", "voz do pc", "quem decide", "quem escreve", "groq", "ollama", "gemini", "iniciar com o windows", "atualizar sozinho", "resumo do dia", "acordar ao ouvir", "velocidade da fala", "falar mais baixo", "tailscale", "telas com fotos"],
    texto: "Ajustes (lista em grupos: Você, Ely, Aparência, Notificações, PC, Conexão e aparelhos, Sobre e ajuda, Zona de perigo; busca no topo) → PC: os ajustes do computador mexidos daqui, em 4 grupos. Cérebro: Cérebro Hermes, Modo sem censura, Cérebro principal, Resposta rápida para conhecimento, Mandar minha memória ao Hermes, Quem escreve a resposta, Quem decide a ação, Agir em etapas, Cair na Groq se o local falhar, Ollama de reserva do Gemini, Usar a nuvem com jogo aberto. Voz do PC: Quem dá a voz, vozes do VoiceStudio/Gemini/Microsoft, Velocidade da fala, Começar a falar antes de terminar, Falar mais baixo à noite, Acordar ao ouvir \"Ely\" (no PC), Responder sem chamar de novo, Cortar a Ely pela voz. Conversa e telas: Resumo do dia pela manhã e horário, Respostas rápidas, Respostas interativas (telas), Telas com fotos da internet. Sistema do PC: Iniciar com o Windows, Instalar atualização assim que baixar, Acompanhar o acesso de fora (Tailscale).", tela: "ajustes/pc", rotulo: "Ajustes do PC" },
  { id: "cel-aj-aparencia", titulo: "Celular: Ajustes → Aparência", palavras: ["aparencia", "tema", "basico", "soft glass", "glass", "stark", "claro", "escuro", "automatico", "modo escuro", "modo claro", "cor", "cores", "elisio", "mare", "crepusculo", "neon", "fundo", "liquid glass", "economia de bateria", "bolota", "brilho", "widgets coloridos", "coloridos", "design", "miniatura"],
    texto: "Ajustes → Aparência: Estilo (Básico — o padrão, chapado, sem vidro —, Soft Glass e Stark), Modo (Automático, Claro, Escuro; vale no Básico), Cor de destaque (Elísio dourado, Maré, Crepúsculo, Neon), Design de cada lugar (Básico ou Colorido, com miniatura, na Início, no Modo Mesa e aba PC, nos widgets do Android e no resto do app (ícones, cartões e aba aberta); o Lume tem também o Galático; \"Tudo Básico\" e \"Tudo Colorido\" mudam todos; só a aparência muda, as funções são as mesmas), Fundo (animado do tema ou imagem) e Movimento e bateria (Economia de bateria, Barra com liquid glass, Brilho segue o celular).", tela: "ajustes/aparencia", rotulo: "Aparência" },
  { id: "cel-lume", titulo: "Celular: Lume", palavras: ["lume", "botao do lume", "botao flutuante", "mexer no pc pelo celular", "controlar o pc por voz", "ensinar", "repetir tarefa", "jogar", "xadrez", "mostra como", "cursor", "velocidade do cursor", "cor do cursor", "programas bloqueados", "meus dados", "formulario", "ely flutuante", "bolota", "bolha"],
    texto: "O Lume mexe no PC para o usuário: anda com o cursor, clica e escreve. Com um jogo em tela cheia, ele mexe nos menus dele quando o pedido é sobre o jogo ('entra no vestiário e equipa a skin do Thor'), não toca em nada com a partida rolando, pergunta antes de tirar o jogo da frente e antes de gastar moeda do jogo. O xadrez é lido em qualquer tema de peça e de tabuleiro. No celular ele é o botão da seta dourada no topo, entre a lupa e os Ajustes: tocar abre o painel, segurar já abre ouvindo. No painel: Ver o PC, Jogar (escolhe o jogo e se ele joga ou ensina), Repetir tarefa, Mostrar como e o campo para pedir por texto ou voz. O botão de ondas liga a conversa ao vivo: o usuário fala à vontade enquanto o Lume faz, corrige no meio e ouve o que ele conta (continua fora do app; precisa da chave do Gemini). Trabalhando, o painel mostra o que ele faz, com Sim/Não quando ele pergunta, campo para corrigir no meio e Parar; com o painel fechado, uma faixa embaixo do topo mostra o mesmo. A conversa com o Lume fica só nele, não entra no Chat. Nos jogos ele explica cada jogada por escrito e em voz alta (a voz desliga em Ajustes → Lume). Aceita várias coisas de uma vez (\"abre o WhatsApp, o Instagram e pesquisa lofi no YouTube\"): faz uma por uma, mostra em qual está e, no fim, conta o que não deu. Nos apps do celular, voltar, tela inicial, recentes, notificações, print, lanterna, volume e páginas de Configurações saem na hora. Se parou no meio, \"continua\" retoma. Ele também joga (xadrez, damas, velha, Termo, sudoku, 2048, campo minado, pôquer com fichas de mentira e GeoGuessr; paciência e outros jogos ele tenta, sem garantia; nunca partida ranqueada contra gente nem dinheiro de verdade), repete pelo nome uma tarefa ensinada no PC e, com \"me mostra como\", só aponta na tela do PC sem clicar. Nos apps do próprio celular ele também toca, escreve e rola, depois que o usuário liga a permissão em Ajustes → Lume → Lume nos apps do celular (acessibilidade do Android; se aparecer configuração restrita, o botão Liberar leva ao lugar). A chave No PC / No celular diz onde ele mexe, e dizer \"no celular\" ou \"no PC\" no pedido vale mais; durante a tarefa uma pílula mostra o que ele faz, com Parar, Sim/Não e resposta. Nunca em app de banco, e o PC precisa estar ligado. Ajustes → Lume: Botão do Lume no app, Lume por cima dos apps (precisa da permissão de exibir sobre outros apps): uma barrinha na curva do canto de baixo, à esquerda; tocar nela traz a bolota do Lume, tocar na bolota fala, dois toques ou segurar escreve, e ela volta para o canto em 3 segundos; o painel tem tudo do app: ao vivo, Arquivo, Último print, Colar, Ver o PC, Jogar, Repetir e Mostrar, Velocidade do cursor, Cor do cursor, Programas que ele não vê nem toca e Meus dados (nome, escola, endereço etc. para formulários; cifrados no PC). As senhas ficam só no PC. O visual fica em Aparência → Design de cada lugar.", tela: "ajustes/lume", rotulo: "Lume" },
  { id: "cel-aj-ely", titulo: "Celular: Ajustes → Ely", palavras: ["ely", "voz", "ouvir ely", "palavra", "ler respostas", "tamanho das respostas", "direto", "equilibrado", "detalhado", "como a ely te chama", "chefe", "como a ely responde", "instrucoes", "respostas prontas", "respostas rapidas", "respostas interativas"],
    texto: "Ajustes → Ely: voz (Ouvir \"Ely\" para chamar sem tocar, Ler respostas digitadas, Falar antes de terminar) e jeito de responder: Tamanho das respostas (Direto, Equilibrado, Detalhado), Como a Ely te chama, Como a Ely responde (instruções pessoais), Modo sem censura (só o PC), Respostas rápidas (botões Sim/Não), Respostas prontas (até 6) e Respostas interativas (telas).", tela: "ajustes/ely", rotulo: "Ely" },
  { id: "cel-aj-modos", titulo: "Celular: Ajustes → Modos", palavras: ["modos", "modo", "entrevistador", "criar modo", "modo foco"],
    texto: "Ajustes → Ely → Modos: modos de resposta da Ely (ex.: Entrevistador). Criar: nome + como ela responde nesse modo; ou pela voz (\"cria um modo entrevistador…\"). No Chat, \"+\" → Modos liga e desliga; \"/modo\" também.", tela: "ajustes/modos", rotulo: "Modos" },
  { id: "cel-aj-memoria", titulo: "Celular: Ajustes → O que a Ely sabe", palavras: ["memoria", "lembra", "fatos", "o que a ely sabe", "esquecer", "apagar memoria"],
    texto: "Ajustes → Você: Como a Ely te chama, Instruções pessoais (salvam sozinhas ao sair do campo) e O que a Ely sabe (também na aba PC): os fatos que ela guarda e as conversas; dá para ver, editar e apagar. \"Lembra que…\" na conversa guarda um fato.", tela: "ajustes/memoria", rotulo: "O que a Ely sabe" },
  { id: "cel-aj-avisos", titulo: "Celular: Ajustes → Notificações e ilha", palavras: ["notificacoes", "notificacao", "avisos", "ilha", "hyper island", "hyperbridge", "ely flutuante", "bolha", "flutuante", "por cima dos apps", "canto", "a ely le as notificacoes", "testar a ilha"],
    texto: "Ajustes → Notificações: Avisar neste celular, Avisos do PC por tipo (Lembretes, Saúde do PC, Caixa de recados, PC desligou), Hyper Island (Automático, HyperBridge, Só notificação, Desligado; botão Testar a ilha e Tradutor HyperBridge), A Ely lê as notificações (resume e avisa o importante; banco, senha e código ficam de fora), Avisar neste celular e Registrar este aparelho (push).", tela: "ajustes/avisos", rotulo: "Notificações" },
  { id: "cel-aj-pareamento", titulo: "Celular: Ajustes → Pareamento e Ely sem o PC", palavras: ["pareamento", "parear", "qr", "conectar", "conexao", "pc fora", "ponte", "enderecos", "rodar no fundo", "so celular", "so pc", "automatico", "ely sem o pc", "chaves", "groq", "gemini", "openrouter", "sem o pc", "independente"],
    texto: "Ajustes → Conexão e aparelhos: Tudo que a Ely usa (celular, ponte, Groq, Gemini, OpenRouter, Spotify, clima e Escola: funcionando, parado ou desligado; tocar numa linha leva para o que ela fala: música, clima, ou o login e as chaves no PC), PCs pareados, Parear outro PC (QR do PC em Ajustes → Celular), Rodar no fundo, Endereços do PC e \"Ely sem o PC\": modo Automático (PC quando ligado, celular quando não), Só celular, Só PC; Buscar chaves do PC (Groq, Gemini, OpenRouter vêm do PC uma vez). Desparear e Esquecer as chaves deste celular moram em Ajustes → Zona de perigo, com confirmação. Sem o PC a Ely do celular conversa, pesquisa na web, lê links, anota lembranças e agenda lembrete, alarme e timer no próprio celular.", tela: "ajustes/pareamento", rotulo: "Conexão e aparelhos" },
  { id: "cel-aj-sobre", titulo: "Celular: Ajustes → Sobre e atualizações", palavras: ["sobre", "versao", "atualizar", "atualizacao", "update", "apk", "ota", "diagnostico", "reiniciar e atualizar", "novidades", "o que mudou"],
    texto: "Ajustes → Sobre e ajuda: versão instalada, Reiniciar e atualizar (pega a atualização pequena, OTA) e Copiar diagnóstico. APK novo: o PC baixa e o app oferece instalar (cartão no Início). Depois de atualizar, um pop-up mostra o que chegou e o que mudou (celular e PC).", tela: "ajustes/sobre", rotulo: "Sobre" },
  { id: "tour", titulo: "Conheça o ELYSIUM (tour)", palavras: ["tutorial", "tour", "conheca", "o que voce faz", "o que o app faz", "funcionalidades", "diferente", "como usar", "apresentacao"],
    texto: "Conheça o ELYSIUM: 12 destaques do que ele faz, com exemplo e o botão Experimentar (leva à tela ou deixa a frase escrita no Chat). Aparece na primeira abertura e fica no fim da lista dos Ajustes, no celular e no PC.", tela: "tour", rotulo: "Conheça o ELYSIUM" },
  { id: "cel-widgets", titulo: "Celular: widgets e bolha", palavras: ["widget", "widgets", "tela inicial", "falar com a ely", "musica widget", "clima widget"],
    texto: "Widgets da tela inicial do Android (segurar na tela inicial → Widgets → ELYSIUM): vários tamanhos — Falar com a Ely, música, clima, atalhos, entre outros; cada um abre a sua página no app." },
  { id: "cel-lembretes", titulo: "Lembretes, alarmes e timers", palavras: ["lembrete", "lembrar", "alarme", "despertador", "me acorda", "timer", "cronometro", "agendar"],
    texto: "Lembrete/alarme/timer: é só pedir (\"me lembra às 18h de…\", \"me acorda às 7\", \"timer de 10 min\"). Com o PC: ficam no PC (aba PC → Lembretes). Sem o PC: agendados no próprio celular (notificação + ilha) e sobem para o PC quando ele voltar.", tela: "pc/lembretes", rotulo: "Lembretes" },
  { id: "cel-agenda", titulo: "Google Agenda", palavras: ["agenda", "google agenda", "calendario", "google calendar", "eventos", "integracao", "integracoes"],
    texto: "Google Agenda: NÃO dá para ligar pelo celular. Existe só no PC (Ajustes do PC no desktop → Google Agenda), só leitura, e está pausada por escolha do dono. Não há bloco \"Integrações\" em lugar nenhum." },
  { id: "escola", titulo: "Escola (ETEC): Classroom e NSA", palavras: ["etec", "escola", "classroom", "nsa", "boletim", "mencao", "mencoes", "faltas", "atividades da escola", "plano etec"],
    texto: "Escola: liga no PC (Ajustes do desktop → Escola (ETEC)). Classroom: com o cliente OAuth do Google (o mesmo da Agenda) + Classroom API e Drive API ativadas, \"Conectar o Classroom\". NSA: \"Entrar no NSA\" abre uma janela no PC onde ele entra com RM e senha (o ELYSIUM não vê a senha). Nada lê sozinho: pedir à Ely (\"tem atividade nova?\", \"minhas notas\", \"posso faltar em química?\", \"explica o material de sociologia\") ou tocar em Atualizar no cartão Escola do Hoje. As atividades viram o plano ETEC no Hoje, por matéria.", tela: "hoje", rotulo: "Hoje" },
  { id: "estudo", titulo: "Estudo: Fuvest, Enem e Provão Paulista", palavras: ["estudo", "estudar", "fuvest", "enem", "provao", "vestibular", "simulado", "questoes", "redacao", "leituras obrigatorias", "apostila", "caderno de erros", "usp", "matematica", "contas", "video aula"],
    texto: "Aba Estudo, igual no celular e no PC (no PC, A–E escolhe a alternativa e Enter responde): o conteúdo já vem dentro do app e abre na hora, com ou sem o PC. Início: escolhe Fuvest, Enem ou Provão e vê quantos dias faltam; Hoje (Revisar cartões, Tema do dia, Questões, Matemática); Treinar (Por tema, Simulado de 15 ou 45 questões com um relógio só, Matemática, Refazer erros). Matérias: cada tema tem Resumo, Vídeos e Questões. Matemática: 21 tipos de conta sem fim, por nível (fácil, médio, difícil) e quantidade, com a resolução passo a passo. Redação: propostas com textos de apoio, temas que já caíram, rascunho salvo sozinho, nota pelo texto ou pela foto da folha. Leituras da Fuvest: guia de cada obra e 5 questões, marcar como lida. Desempenho: acerto da semana, onde treinar, simulados. Provas: datas (previsão até sair a oficial; \"Procurar datas oficiais\"), pesos e como se organizar. Fechar no meio guarda as respostas (\"Continuar\" no Início). A IA só entra quando ele pede e precisa do PC: \"Explicar de outro jeito\", \"Pedir questões novas\", corrigir a redação. As questões são no estilo da prova, não oficiais; erro vira cartão de revisão. Revisar cartões: quatro respostas (Errei, Difícil, Bom, Fácil), cada uma diz quando o cartão volta; ele volta perto do dia em que começaria a ser esquecido; no máximo 20 por dia (\"Revisar mais\" adianta) e no PC 1 a 4 responde. O que ele faz sem o PC sobe sozinho depois. No PC a aba Estudo tem o plano do dia, treino, temas, redação, leituras e provas com o mesmo conteúdo. Nada avisa sozinho. Pela conversa: \"o que estudo hoje?\", \"quanto acertei em história?\", \"me dá 5 questões de química da Fuvest\".", tela: "estudo", rotulo: "Estudo" },
  { id: "academia", titulo: "Academia: treino do dia, séries e recordes", palavras: ["academia", "treino", "ficha", "supino", "series", "recorde", "carga", "malhar", "musculacao", "treino a", "treino b", "descanso", "cronometro", "comeca o treino", "peguei", "historico", "som do descanso", "vibracao", "sino", "ringue", "contagem", "editar a ficha", "duplicar", "biblioteca", "exercicio", "series por musculo", "faixa", "anilhas", "anilha", "barra"],
    texto: "Academia (tela cheia no celular e no PC; cada treino e exercício mostra o desenho do músculo principal; no celular abre pelo bloco verde do Hoje, embaixo da música e do clima; o treino em andamento é o mesmo nos dois: dá para marcar série em um e continuar no outro; no PC, Enter marca e vai para a próxima): os treinos da ficha (o da vez primeiro, selo Hoje), tocar no cartão mostra a prévia e \"Começar treino\". No treino: tabela SÉRIE · ANTERIOR · KG · REPS · ✓ por exercício; ANTERIOR é a mesma série da última vez (tocar copia); kg e reps digitados ou com −/+ (2,5 kg, 1 rep); o ✓ usa o anterior se o campo estiver vazio e liga o descanso (barra embaixo com −15, +15 e Pular; avisa no fim com som e vibração, mesmo com o app fechado; no celular, ⋯ → Som e vibração escolhe o som (ringue, gongo, apito…), o volume, a força e o ritmo, e liga a contagem 3-2-1, o som da série e o do recorde); tocar no número da série troca o tipo (A aquecimento, F falha, D drop; aquecimento fica fora de volume e recorde); \"+ Série\", ⋯ do exercício (Como fazer, Trocar, Mover, Nota, Remover), \"+ Exercício\" e \"Descartar treino\". No Hoje do celular o bloco verde da Academia mostra o treino do dia e o que está rodando. Terminar → Resumo (volume, duração, séries, recordes; hora de início e duração editáveis; \"Atualizar a ficha\" se mudou os exercícios) → Salvar. Esqueceu aberto: depois de 3 h sem série nova ele pergunta se termina na hora da última série. Histórico: cada treino abre com as séries; ⋯ Editar ou Apagar. Editar a ficha: botão Editar no treino (ou ⋯ do topo): arrastar pela alça muda a ordem, + põe exercício da biblioteca (por imagem, nome ou músculo; o que não estiver lá entra com o nome digitado), séries, repetições, aquecimento e descanso de cada um, renomear, duplicar e apagar treino; Desfazer antes de salvar, e a ficha de antes fica guardada. Séries na semana: barras por músculo com a faixa de séries (tocar muda; o principal conta 1, o que ajuda conta meia, aquecimento não conta) e quanto falta. Anilhas (no treino, ao lado do peso nos exercícios de barra e leg press): mostra o que pôr de cada lado, com a barra e as anilhas da academia dele, e o peso possível mais perto. Música: Suas playlists (Spotify; se faltar permissão aparece Reconectar o Spotify, que abre a página de aceitar no PC; no PC fica em Ajustes → Você) e Ver novas pra treinar. ⋯ do topo: Trocar a ficha (foto ou texto), Voltar a ficha anterior, Importar histórico (CSV). Funciona sem o PC: a ficha e o histórico ficam no celular e o treino sobe quando o PC voltar. Pela voz no PC continua valendo \"começa o treino\", \"supino 4x10 com 40\".", tela: "academia", rotulo: "Academia" },
  // ── PC ─────────────────────────────────────────────────────────────────────
  {
    id: "cel-jogos", titulo: "Celular: Jogos", palavras: ["jogos", "jogo", "jogar", "gratis", "promocao", "promocoes", "desejos", "minha lista", "epic", "steam", "tempo de jogo", "xadrez"],
    texto: "Jogos (tela cheia no celular; abre pelo card Jogos da Início, pelo bloco Jogos da aba PC e em Lume → Jogar → Abrir Jogos). No topo, o jogo aberto, o último jogado ou o grátis da semana. Jogar no computador abre o jogo no PC. Tocar numa capa abre a ficha, com tempo, última vez, espaço, Favoritar e Tirar da lista. Jogar com o Lume mostra os nove jogos dele com o placar. Promoções e grátis vêm direto da Steam e da Epic, com ou sem o PC; o coração põe na Minha lista, com um preço para avisar. Sem o PC, a lista é a última que ele mandou, com a hora, e Jogar espera ele voltar.",
  },
  {
    id: "pc-jogos", titulo: "Aba Jogos do PC", palavras: ["jogos", "jogo", "jogar", "steam", "epic", "xbox", "riot", "capa", "gratis", "promocao", "desejos", "tempo de jogo", "xadrez", "damas", "sudoku", "termo", "2048"],
    texto: "Aba Jogos do PC, entre Estudo e Ajustes. No topo, o jogo aberto agora, o último jogado ou o grátis da semana, com um botão. Meus jogos acha sozinho os da Steam, Epic, Xbox e Riot e os das pastas de jogos: clicar na capa abre a ficha, com tempo, última vez, espaço, Jogar, Favoritar, Abrir a pasta e Tirar da lista (não desinstala). O tempo só conta com o ELYSIUM aberto. Jogar com o Lume: xadrez, damas, GeoGuessr, pôquer de fichas, sudoku, 2048, Termo, campo minado e paciência; ele joga na tela, guarda o placar e tem Me ensina (menos na paciência); mexer no mouse faz ele parar. Promoções e grátis: preços em reais da Steam e os grátis da Epic; o coração põe na Minha lista, e a Ely avisa quando o preço baixar.",
  },
  { id: "pc-abas", titulo: "PC: o app do Windows", palavras: ["no pc", "desktop", "windows", "app do pc", "computador", "ctrl espaco", "lume", "capsula", "mexer no pc", "usar o mouse", "bandeja"],
    texto: "App do PC: abas Início, Chat, Hoje, Estudo, Jogos e Ajustes. A Início tem um destaque que muda com o dia (compromisso, treino inteiro com séries, peso e descanso, cartões, chuva; clicar ou arrastar a barra de baixo dele troca) e cards de Seu dia, clima, música, Academia, Uma rápida e Computador; os outros cards ligam em Personalizar: Energia (bloquear, suspender, desligar agora ou daqui a 15 min, 30 min, 1 h ou 2 h, com Cancelar), Conversas, Recados, Memória, Notas, Rotinas, Agenda, Rede, Avisos do sistema e Programas. Cada card tem até 5 tamanhos: arrastar o canto, ou o botão de tamanho em Personalizar. O ao vivo do PC também faz coisas: abre e fecha programas, música, volume, lista, lembrete, treino, pesquisa e digita no campo aberto. A Central de controle (botão de controles no topo) junta os apps favoritos, teclas coloridas (Mudo, Foco, Copiado → celular, Print → celular, Bloquear, Suspender; a luz do canto mostra se está ligado), a música e os painéis do PC. O fundo do Chat é o planeta da Ely, que reage à voz e ao mouse (Aparência → Planeta no Chat). Ctrl+Shift+Page Down (muda em Ajustes, PC, Atalhos) chama o Lume, o ajudante que usa o mouse e o teclado para fazer o que ele pede. Tem o próprio ícone na Área de Trabalho, que abre só ele, e a conversa dele fica separada do Chat. O botão de ondas, na cápsula e na janela, liga a conversa ao vivo: ele fala à vontade enquanto o Lume trabalha. Se o Lume não achar um botão, pergunta, e dá para mostrar clicando na tela ou na prévia da janela; ele lembra. Entende pedido com erro de digitação, abre o site pelo nome (\"abre o GeoGuessr\"), usa Meus dados em cadastro e login, e \"continua\" retoma o que parou no meio. Aceita várias coisas num pedido só (\"abre a calculadora, faz 12 vezes 8 e escreve o resultado nas notas\"): faz uma por uma, mostra em qual está, e a que falha não derruba as outras; dizer \"e depois abre o YouTube\" no meio põe mais uma na fila. Janelas saem na hora: \"fecha o Discord e o Paint\", \"deixa o Chrome e o Spotify lado a lado\", \"joga essa janela pra direita\", \"abre uma aba nova\", \"abre as configurações de som\", \"abre a pasta de downloads\", \"fecha tudo menos o Discord\", \"passa o Discord pra outra tela\", \"tira um print e abre no Paint\", \"seleciona tudo, copia e cola no bloco de notas\" (fechar tudo ele confirma antes). Pela cápsula (tocar = abre ouvindo; segurar = fala enquanto segura). O botão Lume no topo da janela, ao lado do estado da Ely, abre a janela dele. Enquanto ele trabalha, dá para ver o cursor andando e o texto saindo letra por letra; um toque no atalho, Esc, Parar ou mexer no mouse param na hora. Ensinar: \"aprende a …\" ou Ajustes → Lume → Ensinar; ele faz uma vez, aperta Parar e o Lume guarda os passos pelo nome dos botões (senha não é gravada, programa bloqueado fica de fora); depois é só pedir \"repete …\", por voz, no Chat ou no celular. Só mostrar: \"me mostra como …\" circula um passo por vez e espera ele clicar. Jogos: joga ou, com \"me ensina a jogar\", sugere o lance; xadrez, damas, velha, Termo, sudoku, 2048, campo minado, pôquer com fichas de mentira e GeoGuessr ou OpenGuessr (paciência e outros, só tentativa), contra o computador ou sozinho. Em todos ele explica cada jogada por escrito e em voz alta (Ajustes → Lume desliga a voz); com o jogo aberto na tela, \"me ajuda nessa partida\" ou \"marca no mapa\" basta. Ele pergunta antes de enviar, apagar, comprar, instalar ou usar o terminal, e não vê nem toca nos programas bloqueados. O botão de abrir mostra a janela com a tela ao vivo, a conversa e os passos. Fica na bandeja do Windows. Nada abre sozinho no PC: só a pedido do celular." },
  { id: "pc-ajustes", titulo: "PC: Ajustes do desktop", palavras: ["ajustes do desktop", "ajustes no pc", "configuracoes do pc", "atalho e conta", "clima", "celular", "sistema", "comandos recentes", "dados e diagnostico", "backup", "comandos de ia", "google agenda", "chaves", "chave da groq", "chave do gemini", "openrouter", "tema claro", "modo claro no pc", "zona de perigo", "lume", "meus dados", "senhas", "formulario", "programas bloqueados", "ritmo do cursor"],
    texto: "Ajustes do PC (desktop): 9 grupos, com busca no alto da lista (acha por sinônimo: jogo, barulho, qr). Você (nome, como a Ely te trata, memória, clima, escola, Google Agenda), Ely (abas Conversa, Voz, Ouvir, Modos e Comandos), Lume (abas Jeito: barra de velocidade, cor do cursor e programas bloqueados; Meus dados: a ficha que ele usa em formulários, só depois de conferida; Senhas: uma por site ou programa, sem banco; Ensinar: as tarefas ensinadas, com nome, passos e Repetir; tudo isso também na engrenagem da janela do Lume; o visual dele fica em Aparência), Aparência (Estilo: Básico, Noite, Soft Glass ou Stark; no Básico, Claro, Escuro ou Automático; cor de destaque; Design de cada lugar: Início e Central em Básico ou Colorido, Lume em Galático, Básico ou Colorido, com miniatura e os botões Tudo Básico e Tudo Colorido, mudando só a aparência; fundo; lado da barra de abas; movimento), Notificações (Ely puxa conversa, resumo da manhã), PC (abas Cérebro: quem responde, quanto resta de cota e quando volta, trabalhos do Hermes; Chaves: Groq, Gemini, OpenRouter e Tavily; Atalhos; Windows: iniciar junto), Conexão e aparelhos (Tudo que a Ely usa: o que funciona, o que parou, desde quando e o botão que resolve; QR para parear, chaves para o celular, acesso de fora), Sobre e ajuda (versão, exportar cópia, diagnóstico) e Zona de perigo (trocar o token, importar cópia). O que é raro fica em Avançado, no fim da página. Parte disso também aparece no celular em Ajustes → Ajustes do PC." },
  { id: "trabalhos", titulo: "Trabalhos em segundo plano (Hermes)", palavras: ["segundo plano", "hermes", "criar documento", "criar planilha", "criar apresentacao", "criar site", "script", "organizar arquivos", "pesquisa profunda", "parar o trabalho"],
    texto: "Pedido grande (criar documento, planilha, apresentação, site ou script; mexer num site em várias etapas; organizar arquivos; pesquisa profunda) vai para o Hermes, no PC, em segundo plano: a conversa continua livre. Um cartão no Chat, do PC e do celular, mostra a etapa e o botão Parar; antes de algo sem volta ele pergunta (Pode fazer / Não). No fim, os arquivos ficam em Documentos\\Ely: Abrir no PC ou Trazer para cá no celular. Desliga em Ajustes do PC → Cérebro → Trabalhos em segundo plano." },
  { id: "pesquisa", titulo: "Pesquisa na internet", palavras: ["pesquisa", "pesquisar", "internet", "fontes", "noticias", "tavily", "atual"],
    texto: "Pergunta sobre algo atual a Ely pesquisa sozinha, lê algumas páginas e responde com as fontes embaixo; funciona com o PC ou só no celular. Se não confirmar, ela diz. Chave da Tavily (Ajustes do PC → Cérebro) é opcional." },
  { id: "ditado", titulo: "Ditado no PC", palavras: ["ditado", "ditar", "digita", "digitar", "escreve aqui", "literal", "transcrever"],
    texto: "Dizer \"digita…\" ou \"escreve aqui…\" escreve onde está o cursor no PC, sem os \"ééé\" e com o que foi corrigido falando (\"na quinta, não, na sexta\" vira \"na sexta\"). \"Digita literal…\" sai igual à fala. \"Desfaz\" apaga o que foi digitado, se nada mudou depois. Liga e desliga em Ajustes do PC → Voz → Ditado limpo." },
  { id: "puxa-conversa", titulo: "Ely puxa conversa", palavras: ["puxa conversa", "puxar conversa", "falar sozinha", "fala sozinha", "iniciativa", "gostei", "nao gostei", "assuntos", "quantas vezes"],
    texto: "Às vezes a Ely fala primeiro (compromisso, tarefa, novidade, chuva). Embaixo da fala tem Gostei / Não gostei; com Não gostei numa novidade dá para bloquear só aquele assunto. O controle (Nunca até 6 vezes por dia, sobre o quê, assuntos que não quer e o que ela falou) fica em Ajustes → Notificações no celular e em Ajustes → Ely puxa conversa no PC.", tela: "ajustes/avisos", rotulo: "Notificações" },
  { id: "problemas", titulo: "Problemas e limites conhecidos", palavras: ["problema", "problemas", "bug", "erro", "nao funciona", "parou", "caiu", "lento", "travando", "limite", "por que nao"],
    texto: "Limites atuais: sem o PC não há telas interativas, Hoje, prévia, monitor nem controle do PC; a voz ao vivo precisa da chave do Gemini e pode cair (reconecta sozinha e diz o motivo); a cota grátis da Groq/Gemini acaba às vezes (aí ela tenta o próximo provedor); Google Agenda e Tailscale estão pausados; a Ely flutuante precisa da permissão de sobrepor apps. Problema novo: ele pode mandar print no Chat (+ → Câmera/Anexo) ou pela Ely flutuante (Último print)." },
];

/** Minúsculas sem acento. Pura. */
function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** A pergunta é sobre o app? Pura. */
export function perguntaSobreOApp(texto: string): boolean {
  const t = norm(texto);
  return /\b(elysium|o app|no app|do app|aplicativo|ajuste|configura|engrenagem|onde (eu )?(fica|ficam|esta|estao|acho|encontro|tem|ligo|desligo|mudo|troco|ativo|desativo|vejo|configuro|ponho|coloco)|google agenda|cade|como (eu )?(ligo|desligo|mudo|troco|ativo|desativo|ponho|coloco|tiro|configuro|faco para|vejo|abro|uso)|da pra|tem como|atualiza|versao|novidade|o que mudou|o que veio|changelog|bug|problema|nao (esta )?funciona|tema|ilha|bolha|flutuante|widget|aba|pareamento|parear|ao vivo|modo live|ely sem o pc|so celular|so pc|voce (consegue|sabe|tem)|me leva|abre a (pagina|tela|aba)|integrac)/.test(t);
}

/** As seções que valem para a pergunta (celular antes do PC, a não ser que fale "no PC"). Pura. */
export function secoesDaPergunta(texto: string, max = 4): SecaoDoManual[] {
  const t = ` ${norm(texto)} `;
  const noPc = /\b(no pc|do pc|desktop|windows|no computador)\b/.test(t);
  const pontos = SECOES.map((s, i) => {
    let p = 0;
    for (const w of s.palavras) if (t.includes(` ${w} `) || (w.length > 5 && t.includes(w))) p += w.includes(" ") ? 3 : 2;
    if (p && s.id.startsWith("cel-") && !noPc) p += 1;
    if (p && s.id.startsWith("pc-") && noPc) p += 2;
    return { s, p, i };
  }).filter((x) => x.p > 0).sort((a, b) => b.p - a.p || a.i - b.i);
  return pontos.slice(0, max).map((x) => x.s);
}

/** As páginas do celular que a Ely sabe abrir (destino → nomes que ele usa). */
export const PAGINAS: { tela: string; rotulo: string; nomes: RegExp }[] = [
  { tela: "academia", rotulo: "Academia", nomes: /\b(academia|treino|ficha de treino|malhar)\b/ },
  { tela: "jogos", rotulo: "Jogos", nomes: /\b(jogos|promocoes|jogar com o lume)\b/ },
  { tela: "pc/monitor", rotulo: "Monitor do PC", nomes: /\b(monitor(ar|amento)?( do pc)?|cpu|uso do pc|desempenho)\b/ },
  { tela: "pc/processos", rotulo: "Processos", nomes: /\bprocessos\b/ },
  { tela: "pc/programas", rotulo: "Programas", nomes: /\bprogramas\b/ },
  { tela: "pc/janelas", rotulo: "Janelas", nomes: /\bjanelas\b/ },
  { tela: "pc/armazenamento", rotulo: "Armazenamento", nomes: /\b(armazenamento|disco|espaco)\b/ },
  { tela: "pc/energia", rotulo: "Energia", nomes: /\b(energia|desligar o pc|bloquear o pc)\b/ },
  { tela: "pc/transferencia", rotulo: "Transferência", nomes: /\b(transferencia|area de transferencia|colar entre)\b/ },
  { tela: "pc/spotify", rotulo: "Spotify", nomes: /\b(spotify|player)\b/ },
  { tela: "pc/lembretes", rotulo: "Lembretes", nomes: /\blembretes\b/ },
  { tela: "pc/trackpad", rotulo: "Trackpad", nomes: /\b(trackpad|mouse|touchpad)\b/ },
  { tela: "ajustes/aparencia", rotulo: "Aparência", nomes: /\b(aparencia|tema|temas|cores?)\b/ },
  { tela: "ajustes/avisos", rotulo: "Notificações", nomes: /\b(notificac\w*|ilha|hyper island)\b/ },
  { tela: "ajustes/lume", rotulo: "Lume", nomes: /\b(lume|ely flutuante|bolha|bolota)\b/ },
  { tela: "ajustes/pareamento", rotulo: "Conexão e aparelhos", nomes: /\b(pareamento|parear|ely sem o pc|so celular|chaves)\b/ },
  { tela: "ajustes/memoria", rotulo: "O que a Ely sabe", nomes: /\b(memoria|o que (a ely|voce) sabe|fatos)\b/ },
  { tela: "ajustes/modos", rotulo: "Modos", nomes: /\bmodos\b/ },
  { tela: "ajustes/pc", rotulo: "Ajustes do PC", nomes: /\b(ajustes do pc|cerebro|hermes)\b/ },
  { tela: "ajustes/ely", rotulo: "Ajustes da Ely", nomes: /\b(ajustes da ely|voz da ely|jeito de responder)\b/ },
  { tela: "tour", rotulo: "Conheça o ELYSIUM", nomes: /\b(tutorial|tour|conheca o elysium|conhecer o elysium)\b/ },
  { tela: "ajustes/sobre", rotulo: "Sobre e ajuda", nomes: /\b(sobre|versao|atualizac\w*)\b/ },
  { tela: "ajustes", rotulo: "Ajustes", nomes: /\b(ajustes|configurac\w*)\b/ },
  { tela: "conversas", rotulo: "Conversas", nomes: /\b(conversas( antigas)?|historico)\b/ },
  { tela: "clima", rotulo: "Clima", nomes: /\b(clima|previsao|tempo la fora)\b/ },
  { tela: "musica", rotulo: "Música", nomes: /\b(musica|tocando)\b/ },
  { tela: "estudo", rotulo: "Estudo", nomes: /\b(estudo|estudar|simulados?|vestibular|redacao)\b/ },
  { tela: "hoje", rotulo: "Hoje", nomes: /\b(hoje|planos|automac\w*|rotinas)\b/ },
  { tela: "pc", rotulo: "PC", nomes: /\b(aba (do )?pc|controle do pc|controlar o pc|previa|espelho)\b/ },
  { tela: "chat", rotulo: "Chat", nomes: /\bchat\b/ },
  { tela: "inicio", rotulo: "Início", nomes: /\binicio\b/ },
];

/**
 * "me leva para a página de monitorar o PC", "abre os ajustes de aparência", "vai pro trackpad" →
 * a página do app. Só com verbo de ir/abrir E sem cara de app de fora ("abre o YouTube" não). Pura.
 */
export function paginaPedida(texto: string): { tela: string; rotulo: string } | null {
  const t = norm(texto).replace(/[.!?]+$/, "");
  if (t.length > 120) return null;
  const m = /^(?:ely,?\s+)?(?:(?:me )?(?:leva|levar|manda)(?: pra| pro| pros| pras| para| ao| a| na| no| nos| nas)?|abr[ae]|abrir|vai (?:pra|pro|pros|pras|para|ao|a|na|no)|ir (?:pra|pro|para)|mostra|me mostra|entra (?:em|na|no|nos))\s+(.+)$/.exec(t);
  if (!m) return null;
  const alvo = m[1].replace(/^(?:a |o |as |os )?(?:pagina|tela|aba|parte|area|secao)\s+(?:de |do |da |dos |das )?/, "");
  const doApp = /\b(pagina|tela|aba|parte|ajustes|configurac|secao)\b/.test(m[1]) || /\b(monitor|trackpad|processos|janelas|armazenamento|transferencia|lembretes|pareamento|aparencia|notificac|conversas|tutorial|tour|conhecer? o elysium)\b/.test(alvo);
  if (!doApp) return null;
  const p = PAGINAS.find((x) => x.nomes.test(alvo));
  return p ? { tela: p.tela, rotulo: p.rotulo } : null;
}

export type Release = { tag_name?: string; name?: string; published_at?: string; body?: string };

/** "## Novidades\n- Título: texto" → os títulos em uma linha por versão. Pura. */
export function resumoDasReleases(celular: Release[], pc: Release[], max = 14): string {
  const linha = (de: string, r: Release) => {
    const versao = (r.tag_name ?? r.name ?? "").replace(/^v/, "");
    const quando = r.published_at ? r.published_at.slice(0, 10).split("-").reverse().join("/") : "";
    let secao = "";
    const itens: string[] = [];
    for (const bruta of (r.body ?? "").replace(/\r/g, "").split("\n")) {
      const h = /^#{1,6}\s+(.+)$/.exec(bruta.trim());
      if (h) { secao = norm(h[1]); continue; }
      if (/testar/.test(secao)) continue;
      const it = /^\s*[-*]\s+(.+)$/.exec(bruta);
      if (!it) continue;
      const limpo = it[1].replace(/\*\*|`/g, "").trim();
      const titulo = /^(.{2,48}?)(?::|\s—\s)\s/.exec(limpo)?.[1] ?? limpo.slice(0, 70);
      itens.push(titulo);
    }
    return `- ${de} ${versao}${quando ? ` (${quando})` : ""}: ${itens.slice(0, 8).join("; ") || "sem notas"}`;
  };
  const todas = [
    ...celular.map((r) => ({ r, de: "Celular" })),
    ...pc.map((r) => ({ r, de: "PC" })),
  ].filter((x) => x.r.published_at).sort((a, b) => (b.r.published_at ?? "").localeCompare(a.r.published_at ?? ""));
  return todas.slice(0, max).map((x) => linha(x.de, x.r)).join("\n");
}

/**
 * O bloco do prompt: as regras, o estado de agora, as seções da pergunta e (se perguntou de versão,
 * novidade ou problema) o histórico. Vazio quando a pergunta não é sobre o app. Pura.
 */
export function blocoDoApp(texto: string, estado: string, historico: string): string {
  if (!perguntaSobreOApp(texto)) return "";
  const secoes = secoesDaPergunta(texto);
  const querHistorico = /\b(atualiza\w*|versao|versoes|novidade\w*|o que mudou|o que veio|changelog|ultima|anterior|problema|bug|consert\w*)\b/.test(norm(texto));
  const partes = [
    "\n\n[O APP ELYSIUM — o que você sabe de cor sobre você mesma]",
    REGRAS_DO_APP,
    ...(estado.trim() ? [`Agora: ${estado.trim()}`] : []),
    "Manual (só isto vale):",
    ...(secoes.length ? secoes : SECOES.filter((s) => s.id === "cel-abas" || s.id === "cel-ajustes")).map((s) => `• ${s.titulo}: ${s.texto}`),
    ...(querHistorico && historico.trim() ? ["Versões (da mais nova para a mais antiga):", historico.trim()] : []),
    "[FIM DO APP]",
  ];
  return partes.join("\n");
}

/** A página do celular da seção mais forte (para o botão "Abrir …" embaixo da resposta). Pura. */
export function telaDaPergunta(texto: string): { tela: string; rotulo: string } | null {
  if (!/\b(onde|cade|como (eu )?(ligo|desligo|mudo|troco|ativo|desativo|ponho|coloco|configuro|vejo|faco))\b/.test(norm(texto))) return null;
  const s = secoesDaPergunta(texto, 1)[0];
  return s?.tela ? { tela: s.tela, rotulo: s.rotulo ?? s.titulo } : null;
}
