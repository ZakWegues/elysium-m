import type { DESENHOS } from './desenhos';
import type { ARTES } from './palcoArte';

/**
 * 23/12 — "Conheça o ELYSIUM": o que ele faz de diferente, igual nos dois aparelhos (o PC recebe
 * por `scripts/copiar-do-celular.mjs`). Aparece na primeira abertura e no fim dos Ajustes.
 *
 * `fala`: o Experimentar deixa a frase escrita no Chat, sem mandar. `tela`: leva até lá. Texto só
 * do que existe hoje; quando depende de algo ligar antes, `precisa` diz.
 */
export interface Destaque {
  id: string;
  desenho: keyof typeof DESENHOS | keyof typeof ARTES;
  /** O fundo, de cima para baixo. Texto branco em cima: 4,5:1 nos dois (testado). */
  cores: readonly [string, string];
  titulo: string;
  texto: string;
  fala?: string;
  /** Páginas do celular (`PAGINAS` do manual) e do PC (aba ou "ajustes/seção"). */
  tela?: { celular: string; pc: string };
  precisa?: string;
}

export const DESTAQUES: readonly Destaque[] = [
  { id: 'fazer', desenho: 'pc', cores: ['#2C5BB8', '#1A2F6E'], titulo: 'Você fala, ela faz',
    texto: 'Abre programas, mexe nas janelas, escreve onde está o cursor e procura no navegador. Sem decorar comando.', fala: 'Abre o Chrome no YouTube e procura lo-fi' },
  { id: 'aovivo', desenho: 'microfone', cores: ['#A83E2A', '#5E1C22'], titulo: 'Conversa ao vivo',
    texto: 'Fale por cima, mude de ideia no meio. Ela responde na hora e mexe no PC enquanto vocês conversam.', tela: { celular: 'chat', pc: 'chat' }, precisa: 'Precisa da chave do Gemini, que é gratuita.' },
  { id: 'telas', desenho: 'tela', cores: ['#6140C0', '#321D73'], titulo: 'A resposta vira tela',
    texto: 'Quiz, gráfico, tabela ou simulador para mexer, criado na hora dentro da conversa.', fala: 'Monta um quiz de 5 perguntas sobre a Revolução Francesa' },
  { id: 'controle', desenho: 'celular', cores: ['#17697F', '#0E3550'], titulo: 'O PC na palma da mão',
    texto: 'Veja a tela do computador no celular e use mouse, teclado, programas e energia, em casa ou na rua.', tela: { celular: 'pc', pc: 'ajustes/conexao' } },
  { id: 'trabalhos', desenho: 'maleta', cores: ['#8A4B1C', '#472411'], titulo: 'Ela adianta o trabalho',
    texto: 'Documento, planilha, apresentação ou pesquisa longa em segundo plano. Ela avisa quando fica pronto.', fala: 'Faz um documento com o resumo da Revolução Francesa', precisa: 'Precisa do Hermes instalado no PC.' },
  { id: 'aparelhos', desenho: 'aparelhos', cores: ['#1B7360', '#0E3D3F'], titulo: 'A mesma Ely nos dois',
    texto: 'Conversa, planos, estudo e treino começam num e continuam no outro. Com o PC desligado, o celular segue sozinho.', tela: { celular: 'conversas', pc: 'chat' } },
  { id: 'memoria', desenho: 'balao', cores: ['#A83873', '#571B4C'], titulo: 'Ela lembra de você',
    texto: 'Guarda o que você conta e às vezes puxa assunto. Você vê, corrige e apaga tudo o que ela sabe.', tela: { celular: 'ajustes/memoria', pc: 'ajustes/voce' } },
  { id: 'hoje', desenho: 'calendario', cores: ['#A34A1A', '#5C2415'], titulo: 'Seu dia já montado',
    texto: 'Planos, hábitos, listas e lembretes num lugar só, criados numa frase.', fala: 'Cria um plano para eu ler 12 livros este ano' },
  { id: 'academia', desenho: 'haltere', cores: ['#23754A', '#113F2C'], titulo: 'Academia completa',
    texto: 'Mande a foto da ficha e treine com descanso, recordes e séries por músculo.', tela: { celular: 'academia', pc: 'academia' } },
  { id: 'estudo', desenho: 'livro', cores: ['#3E4FB8', '#1F2768'], titulo: 'Vestibular no app',
    texto: 'Fuvest, Enem e Provão Paulista com questões, simulado, redação e cartões que voltam no dia certo.', tela: { celular: 'estudo', pc: 'estudo' } },
  { id: 'jeito', desenho: 'paleta', cores: ['#87502A', '#44254B'], titulo: 'Com a sua cara',
    texto: 'Uma Início que muda com o seu dia, widgets que mudam de tamanho e temas claros e escuros.', tela: { celular: 'ajustes/aparencia', pc: 'ajustes/aparencia' } },
  { id: 'privacidade', desenho: 'cadeado', cores: ['#4A5678', '#232A42'], titulo: 'Seus dados com você',
    texto: 'Sem conta do ELYSIUM: memória e conversas moram nos seus aparelhos, as chaves de IA são suas e o código é aberto.', tela: { celular: 'ajustes/pareamento', pc: 'ajustes/conexao' } },
];

/** "3 de 12 vistos", ou o convite quando ainda não viu nenhum. Pura. */
export const resumoDoTour = (vistos: readonly string[]): string => {
  const n = DESTAQUES.filter((d) => vistos.includes(d.id)).length;
  return n === 0 ? `${DESTAQUES.length} coisas que ele faz` : n === DESTAQUES.length ? 'Você já viu tudo' : `${n} de ${DESTAQUES.length} vistos`;
};
