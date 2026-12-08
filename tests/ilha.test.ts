import { describe, expect, it, vi } from 'vitest';

vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

describe('Hyper Island (07/12)', async () => {
  const { montarFoco, elyNaIlha, textoDaEly, tradutoresHyperBridge, TEM_ILHA, mostrarIlha } = await import('../src/lib/ilha');

  it('timer: contagem regressiva no lado direito da ilha grande', () => {
    const j = JSON.parse(montarFoco({ id: 'timer:1', assunto: 'timer', titulo: 'Massa', texto: 'Termina às 20:10', curto: '9 min', fimEm: 1_000_600_000 }, 1_000_000_000));
    const p = j.param_v2;
    expect(p.business).toBe('timer');
    expect(p.param_island.islandProperty).toBe(1);
    expect(p.param_island.bigIslandArea.sameWidthDigitInfo.timerInfo).toEqual({ timerType: -1, timerWhen: 1_000_600_000, timerTotal: 1_000_000_000, timerSystemCurrent: 1_000_000_000 });
    expect(p.param_island.smallIslandArea.picInfo.pic).toBe('miui.focus.pic_ely');
    expect(p.baseInfo).toEqual({ type: 2, title: 'Massa', content: 'Termina às 20:10' });
  });

  it('arquivo: progresso na ilha e na notificação; sem saber quanto falta, sem progresso', () => {
    const p = JSON.parse(montarFoco({ id: 'a', assunto: 'arquivo', titulo: 'Recebendo', texto: 'x.pdf', curto: '42%', progresso: 42, cor: '#112233' })).param_v2;
    expect(p.param_island.bigIslandArea.progressTextInfo.progressInfo.progress).toBe(42);
    expect(p.progressInfo).toEqual({ progress: 42, colorProgress: '#112233' });
    const sem = JSON.parse(montarFoco({ id: 'a', assunto: 'arquivo', titulo: 'Não deu', texto: 'x.pdf', curto: '!', progresso: -1 })).param_v2;
    expect(sem.progressInfo).toBeUndefined();
    expect(sem.param_island.bigIslandArea.imageTextInfoRight.textInfo.title).toBe('!');
  });

  it('botões viram ações da Xiaomi (até 2), pelo nome da chave', () => {
    const p = JSON.parse(montarFoco({ id: 'l', assunto: 'lembrete', titulo: 'Lembrete', texto: 'Dentista', curto: '10 min', fimEm: 2, acoes: [{ chave: 'pronto', rotulo: 'Pronto' }, { chave: 'adiar', rotulo: 'Adiar 10 min' }, { chave: 'x', rotulo: 'X' }] }, 1)).param_v2;
    expect(p.actions).toEqual([
      { type: 2, action: 'miui.focus.action_pronto', actionTitle: 'Pronto', actionIntentType: 2 },
      { type: 2, action: 'miui.focus.action_adiar', actionTitle: 'Adiar 10 min', actionIntentType: 2 },
    ]);
    expect(p.enableFloat).toBe(true);
  });

  it('a Ely só vai para a ilha depois de 3 s, com o que está fazendo', () => {
    expect(elyNaIlha(null, 10_000)).toBe(false);
    expect(elyNaIlha(10_000, 12_000)).toBe(false);
    expect(elyNaIlha(10_000, 13_000)).toBe(true);
    expect(textoDaEly({ fase: 'trabalhando', texto: 'Pesquisando o clima' })).toEqual({ texto: 'Pesquisando o clima', curto: 'Pesquisand' });
    expect(textoDaEly(null).texto).toBe('Pensando na sua pergunta…');
  });

  it('os tradutores do HyperBridge: um por canal, só para o ELYSIUM', () => {
    const t = tradutoresHyperBridge();
    expect(t.map((x) => x.nome)).toEqual(['elysium-arquivo.json', 'elysium-timer.json', 'elysium-lembrete.json', 'elysium-ely.json']);
    for (const x of t) {
      const j = JSON.parse(x.json);
      expect(j.target_scope).toBe('SPECIFIC_APPS');
      expect(j.target_packages).toEqual(['com.zak.elysium.m']);
      expect(j.conditions.channel_id).toMatch(/^elysium_ilha_(arquivo|timer|lembrete|ely)$/);
      expect(j.meta.name).toMatch(/^ELYSIUM — /);
    }
  });

  it('sem o módulo nativo (APK antigo), não faz nada', () => {
    expect(TEM_ILHA).toBe(false);
    expect(mostrarIlha({ id: 'x', assunto: 'ely', titulo: 'Ely', texto: '', curto: '' })).toBe(false);
  });
});
