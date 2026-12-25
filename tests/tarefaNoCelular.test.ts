import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 25/12: uma tarefa morreu em 135 ms com "Parei.", logo depois de outra que ele tinha parado. O fio
// nativo é Kotlin e só roda no aparelho: aqui fica a ordem das coisas, lida no fonte.
const ler = (f: string) => readFileSync(new URL(`../modules/lume/android/src/main/java/expo/modules/lume/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const TAREFA = ler('TarefaNoCelular.kt'), ACESSO = ler('LumeAcesso.kt'), CAMADA = ler('CamadaDoLume.kt');
const emOrdem = (t: string, ...partes: string[]) => {
  let de = 0;
  for (const p of partes) { const i = t.indexOf(p, de); expect(i, `"${p}" na ordem`).toBeGreaterThanOrEqual(0); de = i + p.length; }
};

describe('a tarefa do Lume nos apps do celular', () => {
  it('começa limpa: a interrupção da anterior sai antes de rodar, e só ali', () => {
    emOrdem(TAREFA, 'mao.limpar()', 'rodando = true', '.start()');
    // Na linha principal, apagaria um Parar já dado e a lista de apps bloqueados.
    const montar = /internal fun montar[\s\S]*?\n  }\n/.exec(ACESSO)![0];
    expect(montar).not.toMatch(/interrompido = null|bloqueados = /);
    expect(ACESSO.match(/interrompido = null/g)).toHaveLength(1);
  });
  it('a primeira ordem só depois da pílula na tela; sem ela, não mexe', () => {
    emOrdem(TAREFA, 'mao.montar(', 'pronta.await(', 'a.camada == null', 'while (fim.isEmpty())');
  });
  it('o temporizador e os botões são da pílula desta tarefa, não da que vier depois', () => {
    expect(TAREFA).toContain('if (mao.camada === a.camada) mao.desmontar()');
    expect(TAREFA).not.toContain('6500');
    emOrdem(TAREFA, 'aoParar = { if (a.acabou) mao.desmontar()');
  });
  it('o Parar em viagem chega ao PC antes de a próxima poder começar', () => {
    emOrdem(TAREFA, 'a.acabou = true', '.terminar(fim)', 'a.parando?.join(', 'rodando = false');
  });
  it('o fim inteiro à vista: curto 6,5 s; longo, parado ou erro, 12 s', () => {
    expect(TAREFA).toMatch(/fun tempoDoFim\(texto: String, deuCerto: Boolean\): Long = if \(deuCerto && texto\.length <= 80\) 6_500 else 12_000/);
    expect(/fun terminar[\s\S]*?\n  }\n/.exec(CAMADA)![0]).toContain('texto.maxLines = 8');
  });
  it('o motivo da parada vai ao PC, numa palavra', () => {
    for (const m of ['botao', 'toque', 'tela', 'permissao', 'rede']) expect(TAREFA + ACESSO, m).toContain(`"${m}"`);
    expect(TAREFA).toContain('.put("motivo", a.motivo)');
  });
});
