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
    expect(t.map((x) => x.nome)).toEqual(['elysium-arquivo.json', 'elysium-timer.json', 'elysium-lembrete.json', 'elysium-ely.json',
      'elysium-fala.json', 'elysium-tela.json', 'elysium-ouvindo.json', 'elysium-pc.json', 'elysium-aviso.json']);
    for (const x of t) {
      const j = JSON.parse(x.json);
      expect(j.target_scope).toBe('SPECIFIC_APPS');
      expect(j.target_packages).toEqual(['com.zak.elysium.m']);
      expect(j.conditions.channel_id).toMatch(/^elysium_ilha_(arquivo|timer|lembrete|ely|fala|tela|ouvindo|pc|aviso)$/);
      expect(j.meta.name).toMatch(/^ELYSIUM — /);
    }
  });

  it('sem o módulo nativo (APK antigo), não faz nada', () => {
    expect(TEM_ILHA).toBe(false);
    expect(mostrarIlha({ id: 'x', assunto: 'ely', titulo: 'Ely', texto: '', curto: '' })).toBe(false);
  });

  // ── 08/12: as novas ──
  const { dadosDaFala, dadosDaTela, ilhaDoPc, ilhaDoAcordar } = await import('../src/lib/ilha');

  it('o aviso pula na ilha (float) e some rápido; ouvindo conta para cima (timerType 1)', () => {
    const a = JSON.parse(montarFoco({ id: 'aviso:1', assunto: 'aviso', titulo: 'Rotina', texto: 'Backup feito', curto: 'Rotina', duracaoMs: 6500 })).param_v2;
    expect(a.enableFloat).toBe(true);
    expect(a.islandFirstFloat).toBe(true);
    expect(a.timeout).toBe(1);
    const o = JSON.parse(montarFoco({ id: 'ouvindo', assunto: 'ouvindo', titulo: 'Ely ouvindo', texto: '', curto: 'Ouvindo', inicioEm: 500 }, 900)).param_v2;
    expect(o.param_island.bigIslandArea.sameWidthDigitInfo.timerInfo).toEqual({ timerType: 1, timerWhen: 500, timerTotal: 500, timerSystemCurrent: 900 });
    expect(o.enableFloat).toBe(false);
  });

  it('a Ely falando: trecho, parte e Pausar/Parar; pausada vira Continuar; calada some', () => {
    const d = dadosDaFala({ falando: true, pausada: false, trecho: 'Olá', parte: 2, total: 3 })!;
    expect(d.texto).toBe('Olá · 2 de 3');
    expect(d.acoes!.map((x) => x.chave)).toEqual(['pausar', 'parar']);
    expect(dadosDaFala({ falando: true, pausada: true, trecho: 'Olá', parte: 1, total: 1 })!.acoes!.map((x) => x.chave)).toEqual(['retomar', 'parar']);
    expect(dadosDaFala({ falando: false, pausada: false, trecho: '', parte: 0, total: 0 })).toBeNull();
  });

  it('a tela: gerando → montando; pronta → some em 8 s; falhou → some', () => {
    expect(dadosDaTela({ gerando: true })!.texto).toBe('Montando a tela…');
    expect(dadosDaTela({ programa: '<div/>' })!.duracaoMs).toBe(8000);
    expect(dadosDaTela({ falhou: true })).toBeNull();
    expect(textoDaEly({ fase: 'trabalhando', texto: 'Pesquisando' }, true).texto).toBe('Montando a tela…');
  });

  it('o PC trabalhando: sem módulo nativo não mostra, e o fim não quebra', () => {
    expect(ilhaDoPc('Escrevendo…', 1)).toBe(false);
    expect(ilhaDoPc(null)).toBe(false);
  });

  it('o PC ligando: sonda até responder', async () => {
    vi.useFakeTimers();
    let n = 0;
    const p = ilhaDoAcordar(async () => ++n >= 2, 5000, 60_000);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await p).toBe(true);
    expect(n).toBe(2);
    const nunca = ilhaDoAcordar(async () => false, 5000, 12_000);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await nunca).toBe(false);
    vi.useRealTimers();
  });
});

describe('ilha única da Ely (13/12 noite: "aparecem 2 ilhas")', async () => {
  const { fonteDaEly } = await import('../src/lib/ilha');
  it('fala > tela > ely: uma só, a mais importante', () => {
    expect(fonteDaEly(['ely', 'tela'])).toBe('tela');
    expect(fonteDaEly(['tela', 'fala', 'ely'])).toBe('fala');
    expect(fonteDaEly(['ely'])).toBe('ely');
    expect(fonteDaEly(['timer:1'])).toBeNull();
    expect(fonteDaEly([])).toBeNull();
  });
});
