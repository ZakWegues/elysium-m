import { describe, expect, it } from 'vitest';
import { DESTAQUES, resumoDoTour } from '../src/lib/destaques';
import { DESENHOS } from '../src/lib/desenhos';
import { ARTES } from '../src/lib/palcoArte';
import { PAGINAS, paginaPedida } from '../src/lib/manualDoApp';
import { buscarAjustes } from '../src/lib/ajustesIndice';
import { aoEscreverNoChat, escreverNoChat } from '../src/lib/irPara';
import { luminancia } from '../src/widgets/icones';

describe('23/12: Conheça o ELYSIUM', () => {
  it('12 destaques, cada um com desenho, ação e texto curto', () => {
    expect(DESTAQUES).toHaveLength(12);
    expect(new Set(DESTAQUES.map((d) => d.id)).size).toBe(12);
    expect(new Set(DESTAQUES.map((d) => d.desenho)).size).toBe(12);
    for (const d of DESTAQUES) {
      expect(d.desenho in DESENHOS || d.desenho in ARTES, d.id).toBe(true);
      expect(!!d.fala !== !!d.tela, `${d.id}: fala ou tela, uma só`).toBe(true);
      expect(d.titulo.length, d.titulo).toBeLessThanOrEqual(22);
      expect(d.texto.length, d.id).toBeLessThanOrEqual(135);
    }
  });
  it('toda tela do celular existe', () => {
    for (const d of DESTAQUES) if (d.tela) expect(PAGINAS.map((p) => p.tela), d.id).toContain(d.tela.celular);
  });
  it('texto branco com 4,5:1 no fundo inteiro', () => {
    for (const d of DESTAQUES) for (const c of d.cores) expect(1.05 / (luminancia(c) + 0.05), `${d.id} ${c}`).toBeGreaterThanOrEqual(4.5);
  });
  it('o resumo conta só o que existe', () => {
    expect(resumoDoTour([])).toBe('12 coisas que ele faz');
    expect(resumoDoTour(['fazer', 'sumido'])).toBe('1 de 12 vistos');
    expect(resumoDoTour(DESTAQUES.map((d) => d.id))).toBe('Você já viu tudo');
  });
  it('acha pela busca e pela conversa', () => {
    expect(buscarAjustes('tutorial')[0].nome).toBe('Conheça o ELYSIUM');
    expect(paginaPedida('abre o tutorial')?.tela).toBe('tour');
    expect(paginaPedida('abre o tour do app')?.tela).toBe('tour');
  });
  it('a frase espera o Chat abrir e chega uma vez só', () => {
    escreverNoChat('oi');
    const vistas: string[] = [];
    const sair = aoEscreverNoChat((t) => vistas.push(t));
    escreverNoChat('tchau');
    sair();
    expect(vistas).toEqual(['oi', 'tchau']);
  });
});
