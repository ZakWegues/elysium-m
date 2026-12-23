import { describe, expect, it } from 'vitest';
import { escolherPalco, faixaDe, fixarPalco, fraseDoTopo, lerMemoria, linhaDoDia, manterOrdem, MEMORIA_VAZIA, menosPalco, NOME_DO_PALCO, toqueDoPalco, usouPalco, viuPalco, type EntradaPalco, type MemoriaPalco } from '../src/lib/palco';

const em = (h: number, m = 0, dia = 16) => new Date(2026, 11, dia, h, m).getTime(); // quarta
const base = (h: number, m = 0, x: Partial<EntradaPalco> = {}): EntradaPalco => ({ agora: em(h, m), aparelho: 'celular', ...x });
const treino = { nome: 'Costas', exercicios: 6, feito: false, parte: 'costas' };
const primeiro = (e: EntradaPalco, m?: MemoriaPalco) => escolherPalco(e, m)[0]!;
const vezes = (n: number, f: (m: MemoriaPalco) => MemoriaPalco, m = MEMORIA_VAZIA) => { for (let i = 0; i < n; i++) m = f(m); return m; };

describe('o palco da Início', () => {
  it('sem dado nenhum ainda tem o que mostrar, e nunca passa de 3', () => {
    expect(primeiro(base(15)).tipo).toBe('conversa');
    const cheio = base(7, 0, { treino, cartoes: 12, bloco: { titulo: 'Óptica', detalhe: '8 questões.' }, tarefas: [{ id: 'a', texto: 'Aula', prazo: em(7, 30) }] });
    expect(escolherPalco(cheio)).toHaveLength(3);
  });

  it('o treino em andamento vence tudo e o descanso anda', () => {
    const treinando = { nome: 'Peito', exercicio: 'Supino reto', serie: 3, series: 4, descansoAte: em(19, 1), descansoTotal: 120, anterior: '60 kg × 9', parte: 'peito' };
    const o = primeiro(base(19, 0, { treinando, treino, tarefas: [{ id: 'a', texto: 'Ligar', prazo: em(19, 5) }] }));
    expect(o).toMatchObject({ tipo: 'treinando', porque: 'Descanso', grande: '1:00', titulo: 'Supino reto', arte: 'corpo', parte: 'peito', medida: 0.5 });
    expect(o.detalhe).toBe('Série 3 de 4. Última vez: 60 kg × 9.');
    expect(o.botoes).toEqual([]);
    expect(primeiro(base(19, 2, { treinando }))).toMatchObject({ porque: 'Treino em andamento', titulo: 'Supino reto', medida: 0.5 });
    expect(primeiro(base(19, 2, { treinando })).grande).toBeUndefined();
  });

  it('compromisso perto passa na frente; o de mais tarde, não', () => {
    const t = (prazo: number) => ({ cartoes: 10, tarefas: [{ id: 'a', texto: 'Dentista', prazo }] });
    expect(primeiro(base(14, 0, t(em(14, 40))))).toMatchObject({ tipo: 'compromisso', porque: 'Falta 40\u00a0min', grande: '14h40', ceu: em(14, 40), detalhe: '' });
    expect(primeiro(base(14, 0, t(em(20)))).tipo).toBe('cartoes');
    // A linha em volta fecha conforme a hora chega.
    expect(escolherPalco(base(14, 0, t(em(17)))).find((o) => o.tipo === 'compromisso')!.medida).toBe(0.5);
    expect(primeiro(base(14, 0, t(em(13, 30)))).medida).toBe(1);
    expect(primeiro(base(14, 0, t(em(13, 30)))).porque).toBe('Passou há 30\u00a0min');
    // Atrasada de ontem não finge ser compromisso de agora.
    expect(escolherPalco(base(14, 0, t(em(14, 0, 15)))).some((o) => o.tipo === 'compromisso')).toBe(false);
  });

  it('manhã com chuva, tarde de estudo, fim de tarde de treino, noite para amanhã', () => {
    const clima = { temperatura: 21, max: 27, min: 18, descricao: 'nublado', chuvaHoje: true, horas: [{ hora: 11, temp: 22, icone: 'cloud', chuva: false }, { hora: 12, temp: 22, icone: 'cloud-rain', chuva: true }] };
    expect(primeiro(base(7, 0, { clima, treino }))).toMatchObject({ tipo: 'chuva', detalhe: 'Chove às 12h' });
    expect(primeiro(base(15, 0, { cartoes: 12, treino })).tipo).toBe('cartoes');
    expect(primeiro(base(19, 0, { cartoes: 4, treino })).tipo).toBe('treino');
    const n = primeiro(base(23, 0, { treino: { ...treino, feito: true }, questoes: 12, pc: { ligado: true }, tarefas: [{ id: 'a', texto: 'Aula', prazo: em(7, 30, 17) }] }));
    expect(n).toMatchObject({ tipo: 'noite', porque: 'Amanhã começa às', grande: '7h30', titulo: 'Aula', detalhe: 'Hoje rendeu: treino e 12 questões' });
    expect(n.botoes.map((b) => b.acao)).toContain('desligar');
    // De madrugada, o amanhã é o dia que já começou.
    expect(primeiro(base(1, 0, { tarefas: [{ id: 'a', texto: 'Aula', prazo: em(7, 30) }] }))).toMatchObject({ tipo: 'noite', grande: '7h30' });
  });

  it('cada destaque tem no máximo um botão e uma linha curta; tocar nele abre a área', () => {
    for (const h of [7, 10, 15, 19, 23]) for (const x of [{}, { treino, cartoes: 9, pc: { ligado: true }, tarefas: [{ id: 'a', texto: 'Dentista', prazo: em(h, 30) }] }, { bloco: { titulo: 'Óptica', detalhe: '8 questões.' } }]) {
      for (const o of escolherPalco(base(h, 0, x))) {
        expect(o.botoes.length, o.tipo).toBeLessThanOrEqual(1);
        expect(o.detalhe.length, `${o.tipo}: ${o.detalhe}`).toBeLessThanOrEqual(60);
        expect(NOME_DO_PALCO[o.tipo].length).toBeLessThanOrEqual(11);
        expect(toqueDoPalco(o)).toMatch(/^(abrir|retomar|falar)/);
      }
    }
    expect(toqueDoPalco(primeiro(base(14, 0, { tarefas: [{ id: 'a', texto: 'Dentista', prazo: em(14, 30) }] })))).toBe('abrir:hoje');
  });

  it('o jogo do PC só aparece no celular', () => {
    const pc = { ligado: true, telaCheiaDesde: em(20, 10) };
    expect(primeiro(base(21, 20, { pc }))).toMatchObject({ tipo: 'jogando', titulo: 'Jogando há 1\u00a0h\u00a010\u00a0min' });
    expect(escolherPalco(base(21, 20, { pc, aparelho: 'pc' })).some((o) => o.tipo === 'jogando')).toBe(false);
  });

  it('aprende o que ele usa neste horário, e só neste', () => {
    const e = base(19, 0, { cartoes: 4, treino });
    const m = vezes(6, (x) => usouPalco(viuPalco(x, 'cartoes', e.agora), 'cartoes', e.agora), vezes(6, (x) => viuPalco(x, 'treino', e.agora)));
    expect(primeiro(e, m)).toMatchObject({ tipo: 'cartoes', porque: 'Você costuma usar à noite' });
    expect(primeiro({ ...e, agora: em(17, 30) }, m).tipo).toBe('treino');
    expect(faixaDe(em(17, 30))).toBe('tarde');
  });

  it('menos disso some por duas semanas, mas o que é de agora continua; fixar vem na frente', () => {
    const e = base(19, 0, { cartoes: 4, treino });
    const m = menosPalco(MEMORIA_VAZIA, 'treino', e.agora);
    expect(escolherPalco(e, m).some((o) => o.tipo === 'treino')).toBe(false);
    expect(escolherPalco({ ...e, agora: em(19, 0, 31) }, m).some((o) => o.tipo === 'treino')).toBe(true);
    const c = { ...e, tarefas: [{ id: 'a', texto: 'Ligar', prazo: em(19, 10) }] };
    expect(primeiro(c, menosPalco(MEMORIA_VAZIA, 'compromisso', e.agora)).tipo).toBe('compromisso');
    const f = fixarPalco(m, 'treino');
    expect(primeiro(c, f)).toMatchObject({ tipo: 'treino', porque: 'Fixado por você' });
    expect(fixarPalco(f, 'treino').fixo).toBeNull();
  });

  it('não troca enquanto ele olha: só entra outro se o que estava ali acabou', () => {
    const e = base(19, 0, { cartoes: 4, treino });
    const ordem = escolherPalco(e).map((o) => o.tipo);
    const depois = { ...e, tarefas: [{ id: 'a', texto: 'Ligar', prazo: em(19, 10) }] };
    expect(manterOrdem(ordem, depois)[0]!.tipo).toBe('treino');
    expect(manterOrdem(ordem, { ...depois, treino: { ...treino, feito: true } })[0]!.tipo).toBe('cartoes');
    expect(manterOrdem([], depois)[0]!.tipo).toBe('compromisso');
  });

  it('memória estragada ou antiga não derruba a tela', () => {
    expect(lerMemoria('{quebrado')).toEqual(MEMORIA_VAZIA);
    expect(lerMemoria(null)).toEqual(MEMORIA_VAZIA);
    expect(lerMemoria('{"fixo":"treino"}')).toEqual({ uso: {}, menos: {}, fixo: 'treino' });
    expect(vezes(41, (x) => viuPalco(x, 'treino', em(9))).uso['treino|manha|s']!.v).toBe(21);
  });
});

describe('Seu dia', () => {
  it('põe os pontos em ordem, junta os vizinhos e conta os sem hora', () => {
    const d = linhaDoDia({ agora: em(12), tarefas: [{ id: '1', texto: 'Aula', prazo: em(7, 30) }, { id: '2', texto: 'Comprar pão' }, { id: '3', texto: 'Prova', prazo: em(18) }], lembretes: [{ id: 'l', texto: 'Remédio', em: em(18, 30) }, { id: 'x', texto: 'Amanhã', em: em(9, 0, 17) }], rotinas: [] });
    expect(d.pontos.map((p) => [p.texto, p.hora, p.passou, p.mais])).toEqual([['Aula', '7h30', true, 0], ['Prova', '18h', false, 1]]);
    expect(d.semHora).toBe(1);
    expect(d.pontos[0]!.x).toBeLessThan(d.agora);
    expect(d.agora).toBeLessThan(d.pontos[1]!.x);
  });
  it('a frase é a da Ely quando é deste período; senão, a dos fatos', () => {
    const e = base(15, 0, { treino });
    expect(fraseDoTopo(e, { frase: 'Tarde boa.', geradoEm: em(14) })).toBe('Tarde boa.');
    expect(fraseDoTopo(e, { frase: 'Bom dia!', geradoEm: em(8) })).toBe('Nada com hora marcada. Bom dia para treinar.');
  });
});
