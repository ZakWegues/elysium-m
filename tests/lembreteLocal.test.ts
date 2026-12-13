import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
vi.mock('../src/lib/rpc', () => ({ callRpc: vi.fn() }));

import { fraseDoLembrete, pedeLembrete } from '../src/lib/lembreteLocal';

// 13/12, 14:00 (hora local)
const AGORA = new Date(2026, 11, 13, 14, 0, 0).getTime();
const hm = (ms: number) => { const d = new Date(ms); return `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

describe('lembrete sem o PC (13/12)', () => {
  it('hora do dia: hoje se ainda vem, amanhã se já passou', () => {
    const a = pedeLembrete('me lembra às 18h de ligar pro banco', AGORA)!;
    expect(a.tipo).toBe('lembrete');
    expect(hm(a.quando)).toBe('13 18:00');
    expect(a.oque).toBe('Ligar pro banco');
    expect(hm(pedeLembrete('me lembra as 9:30 de tomar remédio', AGORA)!.quando)).toBe('14 9:30');
    expect(hm(pedeLembrete('me avisa amanhã às 8 da reunião', AGORA)!.quando)).toBe('14 8:00');
    expect(hm(pedeLembrete('me lembra de regar as plantas às 7 da noite', AGORA)!.quando)).toBe('13 19:00');
  });
  it('daqui a X min/h', () => {
    const a = pedeLembrete('me lembra daqui 20 minutos de tirar o bolo', AGORA)!;
    expect(a.quando - AGORA).toBe(20 * 60_000);
    expect(a.oque).toBe('Tirar o bolo');
    expect(pedeLembrete('me lembra em uma hora de sair', AGORA)!.quando - AGORA).toBe(3600_000);
  });
  it('alarme e timer', () => {
    const al = pedeLembrete('me acorda às 7', AGORA)!;
    expect(al.tipo).toBe('alarme');
    expect(hm(al.quando)).toBe('14 7:00');
    const t = pedeLembrete('coloca um timer de 10 min', AGORA)!;
    expect(t.tipo).toBe('timer');
    expect(t.quando - AGORA).toBe(600_000);
    expect(pedeLembrete('cronômetro de 1 hora', AGORA)!.quando - AGORA).toBe(3600_000);
  });
  it('não confunde conversa', () => {
    expect(pedeLembrete('você lembra de mim?', AGORA)).toBeNull();
    expect(pedeLembrete('me lembra de comprar pão', AGORA)).toBeNull();
    expect(pedeLembrete('qual o melhor timer de cozinha?', AGORA)).toBeNull();
  });
  it('a frase de confirmação', () => {
    expect(fraseDoLembrete(pedeLembrete('me lembra às 18h de ligar pro banco', AGORA)!, AGORA)).toBe('Combinado: te lembro às 18:00 — ligar pro banco.');
    expect(fraseDoLembrete(pedeLembrete('timer de 5 min', AGORA)!, AGORA)).toBe('Timer ligado: acaba em 5 min. Está na ilha.');
  });
});
