import type { Conexao } from './rpc';

const ORDEM: Record<Conexao['estado'], number> = { parado: 0, ok: 1, desligado: 2 };

/** O que parou primeiro; depois o que funciona; por último o que nunca foi ligado. Pura. */
export const ordenarConexoes = (itens: Conexao[]): Conexao[] => [...itens].sort((a, b) => ORDEM[a.estado] - ORDEM[b.estado]);

/** "Funcionando", "Desligado" ou "Parado desde 14:10" (outro dia: "Parado desde 22/12"). Pura. */
export function textoDoEstado(c: Pick<Conexao, 'estado' | 'desde'>, agora = Date.now()): string {
  if (c.estado === 'ok') return 'Funcionando';
  if (c.estado === 'desligado') return 'Desligado';
  if (!c.desde) return 'Parado';
  const d = new Date(c.desde), dois = (n: number) => String(n).padStart(2, '0');
  const hoje = new Date(agora).toDateString() === d.toDateString();
  return `Parado desde ${hoje ? `${dois(d.getHours())}:${dois(d.getMinutes())}` : `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`}`;
}

/**
 * 23/12: para onde cada linha leva. "tela" abre a página do app; "resolver" faz o que o botão dela
 * faz; "folha" é o que mora no PC: diz o que falta, abre o lugar certo lá e tem o site ao lado.
 */
export type Destino =
  | { tipo: 'tela'; tela: string }
  | { tipo: 'resolver' }
  | { tipo: 'folha'; texto: string; botao: string; site?: { rotulo: string; url: string } };

const CHAVE = 'A chave fica guardada no PC. Pegue uma no site e cole em Ajustes › PC › Chaves.';
const SITES: Record<string, { rotulo: string; url: string }> = {
  groq: { rotulo: 'Site do Groq', url: 'https://console.groq.com/keys' },
  gemini: { rotulo: 'Site do Gemini', url: 'https://aistudio.google.com/apikey' },
  openrouter: { rotulo: 'Site do OpenRouter', url: 'https://openrouter.ai/settings/keys' },
  classroom: { rotulo: 'Abrir o Classroom', url: 'https://classroom.google.com' },
  nsa: { rotulo: 'Site do NSA', url: 'https://nsa.cps.sp.gov.br/' },
};

/** Pura. */
export function destinoDaConexao(c: Pick<Conexao, 'id' | 'estado' | 'resolver'>): Destino {
  if (c.id === 'clima') return { tipo: 'tela', tela: 'clima' };
  if (c.resolver && c.resolver.tipo !== 'ajuste') return { tipo: 'resolver' };
  if (c.id === 'spotify') return { tipo: 'tela', tela: 'musica' };
  const site = SITES[c.id];
  if (c.id === 'classroom' || c.id === 'nsa') {
    if (c.estado === 'ok') return { tipo: 'tela', tela: 'hoje' };
    if (c.id === 'nsa') return { tipo: 'folha', texto: 'Entre uma vez com seu RM e senha na janela que abre no PC. O ELYSIUM não vê a senha.', botao: 'Entrar pelo PC', site };
    return c.resolver?.rotulo === 'Configurar'
      ? { tipo: 'folha', texto: 'Falta criar o acesso do Google, uma vez só. O passo a passo está no PC, em Ajustes › Você › Escola.', botao: 'Abrir o passo a passo no PC', site }
      : { tipo: 'folha', texto: 'O login do Google abre no navegador do PC. Escolha a conta da escola e aceite.', botao: 'Entrar pelo PC', site };
  }
  if (c.id === 'celular') return { tipo: 'folha', texto: 'Para parear outro celular, o QR aparece na tela do PC.', botao: 'Mostrar o QR no PC' };
  if (c.id === 'ponte') return { tipo: 'folha', texto: 'É por ela que o celular fala com o PC quando você está na rua.', botao: 'Ver a conexão no PC' };
  return { tipo: 'folha', texto: CHAVE, botao: 'Abrir as chaves no PC', ...(site ? { site } : {}) };
}
