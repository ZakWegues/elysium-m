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
    expect(ACESSO.match(/interrompido = null/g)).toHaveLength(2);
    // A outra é ele ter deixado continuar depois de encostar na tela: o Parar nunca sai assim.
    expect(ACESSO).toContain('if (cmd == "comecar" && interrompido?.motivo == "toque") interrompido = null');
  });
  it('a primeira ordem só depois da pílula na tela; sem ela, não mexe', () => {
    emOrdem(TAREFA, 'mao.montar(', 'pronta.await(', 'a.camada == null', 'while (fim.isEmpty())');
  });
  it('o temporizador e os botões são da pílula desta tarefa, não da que vier depois', () => {
    expect(TAREFA.match(/postDelayed\(.*/g)).toEqual(['postDelayed({ if (mao.camada === a.camada) mao.desmontar() }, tempoDoFim(fim, deuCerto))']);
    emOrdem(TAREFA, 'aoParar = { if (a.acabou) mao.desmontar()');
  });
  it('o Parar em viagem chega ao PC antes de a próxima poder começar', () => {
    emOrdem(TAREFA, 'a.acabou = true', '.terminar(fim)', 'a.parando?.join(', 'rodando = false');
  });
  it('o fim inteiro à vista: curto 6,5 s; longo, parado ou erro, 12 s', () => {
    const conta = /fun tempoDoFim\(.*?=\s*(.*)/.exec(TAREFA)![1];
    expect(conta).toMatch(/deuCerto && .*<= 80/);
    expect(conta.match(/\d+_\d+/g)).toEqual(['6_500', '12_000']);
    expect(/fun terminar[\s\S]*?\n  }\n/.exec(CAMADA)![0]).toContain('texto.maxLines = 8');
  });
  it('o motivo da parada vai ao PC, numa palavra', () => {
    const motivos = [...(TAREFA + ACESSO).matchAll(/interromper\("[^"]+", "(\w+)", "(\w+)"\)/g)].map((m) => `${m[1]}/${m[2]}`).sort();
    expect(motivos).toEqual(['parar/botao', 'parar/permissao', 'parar/tela', 'toque/toque']);
    expect(TAREFA).toContain('parar("botao")');
    expect(TAREFA).toContain('parar("rede")');
    expect(TAREFA).toContain('.put("motivo", a.motivo)');
  });
  it('tela bloqueada ou permissão desligada com a pergunta aberta: avisa o PC sem esperar uma ordem', () => {
    emOrdem(TAREFA, 'while (fim.isEmpty())', '\n        mao.paradaDeFora?.let { parar(it) }', '"lume.celular"');
    // A cada volta, e não uma vez só: sem a pílula, ninguém repete um aviso perdido na rede.
    expect(TAREFA).toContain('if (a.parando?.isAlive != true) a.parando = ');
    // O toque fora fica de fora: com a pergunta aberta, ele mexe na tela para responder.
    expect(ACESSO).toMatch(/val paradaDeFora: String\? get\(\) = interrompido\?\.motivo\?\.takeIf \{ it == "tela" \|\| it == "permissao" \}/);
  });
});
