/**
 * 20/12 (Etapa 2) — o mapa dos Ajustes: os 9 grupos, o que mora em cada um e a busca.
 *
 * A busca acha pelo nome do ajuste ou por um sinônimo ("barulho" → Notificações, "tema" →
 * Aparência). Os ids antigos (de antes da reorganização, que a Ely ainda pode mandar em
 * `ajustes/<id>`) caem no grupo novo certo.
 */
export type SecaoAjustes = 'voce' | 'ely' | 'lume' | 'shizuku' | 'aparencia' | 'avisos' | 'pc' | 'conexao' | 'sobre' | 'perigo';

export const SECOES: { id: SecaoAjustes; titulo: string; icone: string; area: 'ely' | 'hoje' | 'pc' | 'planos' | 'clima' | null }[] = [
  { id: 'voce', titulo: 'Você', icone: 'user', area: 'ely' },
  { id: 'ely', titulo: 'Ely', icone: 'message-circle', area: 'ely' },
  { id: 'lume', titulo: 'Lume', icone: 'navigation', area: 'pc' },
  { id: 'shizuku', titulo: 'Shizuku', icone: 'shield', area: 'planos' },
  { id: 'aparencia', titulo: 'Aparência', icone: 'droplet', area: 'clima' },
  { id: 'avisos', titulo: 'Notificações', icone: 'bell', area: 'hoje' },
  { id: 'pc', titulo: 'PC', icone: 'cpu', area: 'pc' },
  { id: 'conexao', titulo: 'Conexão e aparelhos', icone: 'wifi', area: 'planos' },
  { id: 'sobre', titulo: 'Sobre e ajuda', icone: 'info', area: null },
  { id: 'perigo', titulo: 'Zona de perigo', icone: 'alert-triangle', area: null },
];

/** Os ajustes de cada grupo, com os sinônimos que a busca entende. */
export const ITENS: { secao: SecaoAjustes; nome: string; palavras: string[] }[] = [
  { secao: 'voce', nome: 'Como a Ely te chama', palavras: ['nome', 'tratamento', 'apelido', 'chefe'] },
  { secao: 'voce', nome: 'Instruções pessoais', palavras: ['como a ely responde', 'instrucoes', 'preferencias', 'jeito'] },
  { secao: 'voce', nome: 'O que a Ely sabe', palavras: ['memoria', 'fatos', 'lembrancas', 'esquecer'] },
  { secao: 'ely', nome: 'Ouvir "Ely"', palavras: ['palavra', 'chamar', 'microfone', 'voz'] },
  { secao: 'ely', nome: 'Ler respostas digitadas', palavras: ['falar', 'voz', 'ler em voz alta'] },
  { secao: 'ely', nome: 'Tamanho das respostas', palavras: ['direto', 'detalhado', 'curto', 'longo'] },
  { secao: 'ely', nome: 'Respostas rápidas', palavras: ['botoes', 'sim nao'] },
  { secao: 'ely', nome: 'Respostas prontas', palavras: ['atalhos de resposta'] },
  { secao: 'ely', nome: 'Respostas interativas', palavras: ['telas', 'graficos'] },
  { secao: 'ely', nome: 'Modo sem censura', palavras: ['censura', 'recusa'] },
  { secao: 'ely', nome: 'Modos', palavras: ['modo', 'entrevistador', 'matematica', 'ingles'] },
  { secao: 'lume', nome: 'Botão do Lume no app', palavras: ['bolota', 'bolinha', 'flutuante', 'botao'] },
  { secao: 'lume', nome: 'Lume por cima dos apps', palavras: ['bolha', 'ely flutuante', 'por cima dos apps', 'fora do app', 'bolota', 'canto'] },
  { secao: 'lume', nome: 'Lume nos apps do celular', palavras: ['acessibilidade', 'mexer no celular', 'tocar nos apps', 'permissao', 'restrita'] },
  { secao: 'lume', nome: 'Velocidade do cursor', palavras: ['devagar', 'rapido', 'mouse', 'cursor'] },
  { secao: 'lume', nome: 'Cor do cursor', palavras: ['mouse', 'cor do mouse', 'cor do lume'] },
  { secao: 'lume', nome: 'Programas que ele não vê nem toca', palavras: ['bloquear', 'bloqueados', 'privacidade'] },
  { secao: 'lume', nome: 'Meus dados', palavras: ['formulario', 'preencher', 'endereco', 'escola', 'cpf', 'telefone'] },
  { secao: 'lume', nome: 'O que o Lume aprendeu', palavras: ['aprender', 'memoria do lume', 'esquecer', 'caminhos'] },
  { secao: 'lume', nome: 'Jogo grátis da semana', palavras: ['epic', 'resgatar', 'jogo gratis'] },
  { secao: 'shizuku', nome: 'Bateria e calor', palavras: ['esquentando', 'quente', 'temperatura', 'gastando', 'bateria acabando'] },
  { secao: 'shizuku', nome: 'Permissões dos apps', palavras: ['camera', 'microfone', 'localizacao', 'permissao', 'privacidade'] },
  { secao: 'shizuku', nome: 'Congelar ou remover apps', palavras: ['desativar', 'desinstalar', 'congelar', 'segurar'] },
  { secao: 'aparencia', nome: 'Estilo', palavras: ['tema', 'basico', 'glass', 'vidro', 'stark'] },
  { secao: 'aparencia', nome: 'Claro ou escuro', palavras: ['modo escuro', 'modo claro', 'noite', 'brilho'] },
  { secao: 'aparencia', nome: 'Cor de destaque', palavras: ['cor', 'cores', 'dourado', 'elisio', 'mare', 'neon'] },
  { secao: 'aparencia', nome: 'Fundo', palavras: ['papel de parede', 'imagem', 'wallpaper'] },
  { secao: 'aparencia', nome: 'Design de cada lugar', palavras: ['widgets coloridos', 'inicio', 'modo mesa', 'aba pc', 'widgets do android', 'basico', 'colorido', 'design'] },
  { secao: 'aparencia', nome: 'Economia de bateria', palavras: ['bateria', 'animacao'] },
  { secao: 'avisos', nome: 'Avisar neste celular', palavras: ['notificacao', 'notificacoes', 'barulho', 'som', 'alerta'] },
  { secao: 'avisos', nome: 'Avisos do PC', palavras: ['push', 'lembretes', 'saude do pc', 'disco', 'recados'] },
  { secao: 'avisos', nome: 'Ely puxa conversa', palavras: ['iniciativa', 'quantas vezes', 'assuntos que nao quero', 'falar sozinha', 'gostei'] },
  { secao: 'avisos', nome: 'Hyper Island', palavras: ['ilha', 'dynamic island'] },
  { secao: 'pc', nome: 'Ajustes do PC', palavras: ['voz do pc', 'iniciar com o windows', 'atualizacao do pc', 'ollama', 'groq', 'gemini'] },
  { secao: 'conexao', nome: 'PCs pareados', palavras: ['parear', 'pareamento', 'qr', 'outro pc', 'trocar de pc'] },
  { secao: 'conexao', nome: 'Ely sem o PC', palavras: ['so celular', 'offline', 'chaves'] },
  { secao: 'conexao', nome: 'Rodar no fundo', palavras: ['bateria do android', 'minimizado', 'segundo plano'] },
  { secao: 'conexao', nome: 'Endereços do PC', palavras: ['ip', 'tunel', 'tailscale', 'rede'] },
  { secao: 'sobre', nome: 'Conheça o ELYSIUM', palavras: ['tutorial', 'tour', 'ajuda', 'como usar', 'funcionalidades', 'o que faz'] },
  { secao: 'sobre', nome: 'Versão', palavras: ['atualizar', 'atualizacao', 'ota', 'apk'] },
  { secao: 'sobre', nome: 'Copiar diagnóstico', palavras: ['diagnostico', 'problema', 'log'] },
  { secao: 'perigo', nome: 'Desparear', palavras: ['esquecer este pc', 'desconectar'] },
  { secao: 'perigo', nome: 'Esquecer as chaves', palavras: ['chaves do celular'] },
];

const ALIAS: Record<string, SecaoAjustes> = { modos: 'ely', memoria: 'voce', pareamento: 'conexao' };

/** "ajustes/<id>" (novo ou antigo) → o grupo. Pura. */
export function secaoDe(id: string | null | undefined): SecaoAjustes | null {
  if (!id) return null;
  if (SECOES.some((s) => s.id === id)) return id as SecaoAjustes;
  return ALIAS[id] ?? null;
}

const normalizar = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/["“”]/g, '').trim();

/** A busca: o nome conta mais que o sinônimo (até 8 resultados). Pura. */
export function buscarAjustes(q: string): { secao: SecaoAjustes; nome: string }[] {
  const t = normalizar(q);
  if (t.length < 2) return [];
  const nota = (i: (typeof ITENS)[number]) =>
    normalizar(i.nome).includes(t) ? 3
      : i.palavras.some((p) => normalizar(p).includes(t)) ? 2
      : t.length >= 4 && i.palavras.some((p) => t.includes(normalizar(p))) ? 1 : 0;
  return ITENS.map((i) => ({ i, n: nota(i) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)
    .slice(0, 8).map(({ i }) => ({ secao: i.secao, nome: i.nome }));
}
