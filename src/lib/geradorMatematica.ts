/**
 * Gerador de questões de matemática: sem internet e sem modelo. Cada tipo sorteia números que
 * dão conta redonda, calcula a resposta e monta as erradas a partir dos erros mais comuns
 * (esquecer a entrada, somar porcentagens, parar no passo do meio). A mesma semente dá sempre a
 * mesma questão.
 */

import { comb, de, fracao, num, pct, reais, sinal, sorteio, sub, sup, variacao, type Bruta, type Gera, type NivelMat } from './geradorBase';
import { MAIS } from './geradorModelos';

export { num, type NivelMat } from './geradorBase';
export interface QuestaoPronta { id: string; tema: string; e: string; a: string[]; c: number; x: string }
export interface TipoMat { id: string; nome: string; tema: string }

const TIPOS: (TipoMat & { gera: Gera })[] = [
  {
    id: 'porcentagem', nome: 'Porcentagem', tema: 'mat-porcentagem-e-juros',
    gera: (s, n) => {
      const p = s.um([10, 15, 20, 25, 30, 40]);
      const v = s.int(3, 30) * 20;
      const parte = (v * p) / 100;
      if (n === 1) return { e: `Numa escola com ${v} alunos, ${p}% estudam à noite. Quantos alunos estudam à noite?`, certa: parte, erradas: [v - parte, v / p, parte * 2, parte + p], x: `${p}% de ${v} = ${num(p / 100)} × ${v} = ${num(parte)}.` };
      if (n === 2) return { e: `Um produto de ${reais(v)} está com ${p}% de desconto. Quanto se paga por ele?`, certa: v - parte, erradas: [parte, v + parte, v - p, v - parte / 2], f: reais, x: `O desconto é ${p}% de ${num(v)} = ${num(parte)}. Paga-se ${num(v)} − ${num(parte)} = ${num(v - parte)}. Direto: ${num(v)} × ${num(1 - p / 100)}.` };
      const fim = v + parte;
      return { e: `Depois de um aumento de ${p}%, um produto passou a custar ${reais(fim)}. Qual era o preço antes do aumento?`, certa: v, erradas: [fim * (1 - p / 100), fim - p, fim / 2, v + parte / 2], f: reais, x: `O preço novo é ${num(1 + p / 100)} vezes o antigo: ${num(fim)} ÷ ${num(1 + p / 100)} = ${num(v)}. Tirar ${p}% de ${num(fim)} dá errado, porque o aumento incidiu sobre o valor antigo.` };
    },
  },
  {
    id: 'aumentos', nome: 'Aumentos e descontos seguidos', tema: 'mat-porcentagem-e-juros',
    gera: (s, n) => {
      if (n === 3) {
        const [p, d] = s.um([[25, 20], [60, 37.5], [100, 50], [150, 60], [300, 75]] as const);
        const obj = s.um(['O preço de um produto', 'O valor de um aluguel', 'O preço de uma passagem']);
        return { e: `${obj} subiu ${p}%. Que desconto, sobre o novo valor, faz o preço voltar ao original?`, certa: d, erradas: [p, p / 2, 100 - p / 4, d + 5, d + 10], f: pct, passo: 5, x: `Se era 100, passou a ${100 + p}. Para voltar a 100 é preciso tirar ${p} de ${100 + p}: ${p}/${100 + p} = ${num(d)}%.` };
      }
      const [p, q] = s.outros([10, 20, 30, 40, 50], 2) as [number, number];
      if (n === 1) {
        const t = p + q + (p * q) / 100;
        return { e: `Um preço subiu ${p}% num mês e ${q}% no mês seguinte. Qual foi o aumento total?`, certa: t, erradas: [p + q, (p * q) / 100, p + q - (p * q) / 100, t + 10], f: pct, x: `Os fatores se multiplicam: ${num(1 + p / 100)} × ${num(1 + q / 100)} = ${num((1 + p / 100) * (1 + q / 100))}, ou seja, ${pct(t)} a mais.` };
      }
      const t = p - q - (p * q) / 100;
      return { e: `Um produto teve aumento de ${p}% e, depois, desconto de ${q}%. Em relação ao preço inicial, houve`, certa: variacao(t), erradas: [variacao(p - q), variacao(p - q + (p * q) / 100), variacao(p + q), variacao(-t), variacao(t - 5), variacao(t + 7)], x: `${num(1 + p / 100)} × ${num(1 - q / 100)} = ${num((1 + p / 100) * (1 - q / 100))}. O desconto incide sobre o preço já aumentado, por isso não basta subtrair as porcentagens.` };
    },
  },
  {
    id: 'regra-de-tres', nome: 'Regra de três', tema: 'mat-razao-proporcao-e-regra-de-tres',
    gera: (s, n) => {
      if (n === 1) {
        const [a, b] = s.outros([2, 3, 4, 5, 6, 8], 2) as [number, number];
        const u = s.int(4, 15);
        return { e: `${a} kg de um alimento custam ${reais(a * u)}. Quanto custam ${b} kg?`, certa: b * u, erradas: [a * u + b, (a * u) / b, a * u + (b - a), (b + 1) * u], f: reais, x: `1 kg custa ${num(a * u)} ÷ ${a} = ${num(u)}. Então ${b} kg custam ${b} × ${num(u)} = ${num(b * u)}.` };
      }
      if (n === 2) {
        const [m, d, m2] = s.um([[6, 10, 4], [8, 6, 12], [5, 12, 6], [4, 15, 10], [9, 8, 6], [10, 9, 6], [12, 5, 4]] as const);
        const r = (m * d) / m2;
        return { e: `${m} pedreiros constroem um muro em ${d} dias. No mesmo ritmo, em quantos dias ${m2} pedreiros construiriam o mesmo muro?`, certa: r, erradas: [(d * m2) / m, d + m - m2, d, r + 2], f: de('dias'), x: `Grandezas inversas: o produto não muda. ${m} × ${d} = ${m2} × t → t = ${m * d} ÷ ${m2} = ${num(r)}.` };
      }
      const k = s.int(4, 12); const [m, m2] = s.outros([2, 3, 4, 5, 6], 2) as [number, number]; const [d, d2] = s.outros([2, 3, 4, 5, 6, 7], 2) as [number, number];
      const r = k * m2 * d2;
      return { e: `${m} máquinas produzem ${k * m * d} peças em ${d} dias. Quantas peças ${m2} máquinas iguais produzem em ${d2} dias?`, certa: r, erradas: [k * m2 * d, k * m * d2, r + k * m2, r - k * d2], f: de('peças'), x: `Cada máquina faz ${k * m * d} ÷ (${m} × ${d}) = ${k} peças por dia. Então ${m2} × ${d2} × ${k} = ${num(r)}.` };
    },
  },
  {
    id: 'proporcao', nome: 'Razão, proporção e escala', tema: 'mat-razao-proporcao-e-regra-de-tres',
    gera: (s, n) => {
      if (n === 1) {
        const [a, b] = s.um([[2, 3], [3, 4], [3, 5], [4, 5], [2, 5], [5, 7]] as const); const k = s.int(3, 9);
        return { e: `Numa turma, a razão entre meninas e meninos é de ${a} para ${b}, nessa ordem. Se há ${(a + b) * k} alunos, quantas são as meninas?`, certa: a * k, erradas: [b * k, (a + b) * k / a, k, (b - a) * k, a * k + 2], x: `São ${a} + ${b} = ${a + b} partes; cada parte vale ${(a + b) * k} ÷ ${a + b} = ${k}. Meninas: ${a} × ${k} = ${a * k}.` };
      }
      if (n === 2) {
        const [a, b, c] = s.um([[1, 2, 3], [2, 3, 5], [1, 3, 4], [2, 3, 4], [3, 4, 5]] as const); const k = s.int(2, 15) * 100;
        return { e: `Três sócios investiram valores proporcionais a ${a}, ${b} e ${c} e vão dividir um lucro de ${reais((a + b + c) * k)} na mesma proporção. Quanto recebe quem investiu mais?`, certa: c * k, erradas: [b * k, a * k, ((a + b + c) * k) / 3, (c + 1) * k, k], f: reais, x: `São ${a + b + c} partes de ${reais(k)}. A maior tem ${c} partes: ${c} × ${num(k)} = ${num(c * k)}.` };
      }
      const E = s.um([200, 500, 1000, 2000]); const a = s.int(2, 6); const b = a + s.int(1, 5);
      const A = (a * E) / 100; const B = (b * E) / 100;
      return { e: `Numa planta de escala 1 : ${num(E)}, um terreno retangular mede ${a} cm por ${b} cm. Qual é a área real do terreno?`, certa: A * B, erradas: [(a * b * E) / 100, 2 * (A + B), a * b * E, (A * B) / 10, (A * B) * 10], f: de('m²'), x: `${a} cm → ${a} × ${num(E)} = ${num(a * E)} cm = ${num(A)} m; ${b} cm → ${num(B)} m. Área: ${num(A)} × ${num(B)} = ${num(A * B)} m².` };
    },
  },
  {
    id: 'equacao1', nome: 'Equação do 1º grau', tema: 'mat-funcoes-do-1-e-2-grau',
    gera: (s, n) => {
      const x = s.int(2, 12);
      if (n === 1) {
        const a = s.int(2, 9); const b = s.int(1, 20) * s.um([1, -1]);
        return { e: `Resolva a equação ${a}x ${sinal(b)} = ${num(a * x + b)}.`, certa: x, erradas: [x + 1, -x, (a * x + 2 * b) / a, x + a, x * 2], f: (v) => `x = ${num(v)}`, x: `${a}x = ${num(a * x + b)} ${sinal(-b)} = ${a * x} → x = ${a * x} ÷ ${a} = ${x}.` };
      }
      if (n === 2) {
        const c = s.int(2, 5); const a = c + s.int(1, 4); const b = s.int(1, 15); const d = (a - c) * x + b;
        return { e: `Resolva a equação ${a}x + ${b} = ${c}x + ${d}.`, certa: x, erradas: [(d - b) / (a + c), (d + b) / (a - c), x + 2, -x, x + 1], f: (v) => `x = ${num(v)}`, x: `${a}x − ${c}x = ${d} − ${b} → ${a - c}x = ${d - b} → x = ${x}.` };
      }
      const k = s.int(10, 60);
      return { e: `A soma de três números inteiros consecutivos é ${3 * k + 3}. Qual é o maior deles?`, certa: k + 2, erradas: [k, k + 1, k + 3, 3 * k], x: `x + (x + 1) + (x + 2) = ${3 * k + 3} → 3x = ${3 * k} → x = ${k}. O maior é ${k} + 2 = ${k + 2}.` };
    },
  },
  {
    id: 'equacao2', nome: 'Equação do 2º grau', tema: 'mat-funcoes-do-1-e-2-grau',
    gera: (s, n) => {
      if (n === 1) {
        const [p, q] = s.outros([1, 2, 3, 4, 5, 6, 7, 8, 9], 2) as [number, number]; const M = Math.max(p, q);
        return { e: `Qual é a maior raiz da equação x² − ${p + q}x + ${p * q} = 0?`, certa: M, erradas: [Math.min(p, q), p + q, p * q, -M, M + 1], x: `Soma ${p + q} e produto ${p * q}: as raízes são ${Math.min(p, q)} e ${M}. Pelo discriminante: Δ = ${(p + q) ** 2} − ${4 * p * q} = ${(p - q) ** 2}.` };
      }
      if (n === 2) {
        const l = s.int(3, 12); const k = s.int(2, 7);
        return { e: `O comprimento de um terreno retangular tem ${k} m a mais que a largura, e a área é de ${l * (l + k)} m². Qual é a largura?`, certa: l, erradas: [l + k, k, l + 1, (l * (l + k)) / k, l * 2], f: de('m'), x: `x(x + ${k}) = ${l * (l + k)} → x² + ${k}x − ${l * (l + k)} = 0. As raízes são ${l} e −${l + k}; largura não pode ser negativa, então ${l} m.` };
      }
      const b = s.int(2, 10) * 2; const k = (b * b) / 4;
      return { e: `Para que valor de k a equação x² − ${b}x + k = 0 tem duas raízes reais iguais?`, certa: k, erradas: [b * b, k * 2, b / 2, -k, b * 4], x: `Raízes iguais exigem Δ = 0: ${b}² − 4k = 0 → k = ${b * b} ÷ 4 = ${k}.` };
    },
  },
  {
    id: 'sistema', nome: 'Sistema de equações', tema: 'mat-funcoes-do-1-e-2-grau',
    gera: (s, n) => {
      if (n === 1) {
        const y = s.int(2, 15); const x = y + s.int(1, 12);
        return { e: `A soma de dois números é ${x + y} e a diferença entre eles é ${x - y}. Qual é o maior número?`, certa: x, erradas: [y, x - y, x + 1, x + y, x - 1], x: `Somando as equações: 2x = ${x + y} + ${x - y} = ${2 * x} → x = ${x}. O outro é ${y}.` };
      }
      if (n === 2) {
        const c = s.int(6, 30); const m = s.int(4, 20);
        return { e: `Num estacionamento há ${c + m} veículos, entre carros e motos, com ${4 * c + 2 * m} rodas no total. Quantos são os carros?`, certa: c, erradas: [m, c + m, (4 * c + 2 * m) / 4, c + 2, c - 1], x: `c + m = ${c + m} e 4c + 2m = ${4 * c + 2 * m}. Se todos fossem motos seriam ${2 * (c + m)} rodas; as ${2 * c} a mais vêm dos carros, 2 em cada: ${c}.` };
      }
      const p = s.um([20, 24, 30, 36, 40]); const i = s.int(20, 90); const meia = s.int(15, 80);
      return { e: `Num cinema, a inteira custa ${reais(p)} e a meia, ${reais(p / 2)}. Foram vendidos ${i + meia} ingressos, com arrecadação de ${reais(p * i + (p / 2) * meia)}. Quantas meias foram vendidas?`, certa: meia, erradas: [i, i + meia, meia + 5, meia - 4, Math.abs(i - meia)], x: `Se todos fossem inteiras: ${i + meia} × ${p} = ${num((i + meia) * p)}. Faltam ${num((p / 2) * meia)}, e cada meia tira ${num(p / 2)}: ${meia} meias.` };
    },
  },
  {
    id: 'juros-simples', nome: 'Juros simples', tema: 'mat-porcentagem-e-juros',
    gera: (s, n) => {
      const C = s.int(4, 40) * 100; const i = s.um([1, 2, 3, 4, 5]); const t = s.int(3, 12); const J = (C * i * t) / 100;
      if (n === 1) return { e: `Um capital de ${reais(C)} rende juros simples de ${i}% ao mês. Quanto rende de juros em ${t} meses?`, certa: J, erradas: [C + J, (C * i) / 100, J + (C * i) / 100, J / 2, J * 2], f: reais, x: `J = C · i · t = ${num(C)} × ${num(i / 100)} × ${t} = ${num(J)}.` };
      if (n === 2) return { e: `Uma dívida de ${reais(C)} cresce a juros simples de ${i}% ao mês. Qual será o valor total depois de ${t} meses?`, certa: C + J, erradas: [J, C + (C * i) / 100, C - J, C + J + (C * i) / 100, C + J * 2], f: reais, x: `Juros: ${num(C)} × ${num(i / 100)} × ${t} = ${num(J)}. Total: ${num(C)} + ${num(J)} = ${num(C + J)}.` };
      return { e: `A juros simples de ${i}% ao mês, em quantos meses um capital de ${reais(C)} se transforma em ${reais(C + J)}?`, certa: t, erradas: [t + 1, t + 3, t * 2, i * t, t - 1], f: de('meses'), x: `Os juros são ${num(J)}. Por mês rendem ${num((C * i) / 100)}. Tempo: ${num(J)} ÷ ${num((C * i) / 100)} = ${t} meses.` };
    },
  },
  {
    id: 'juros-compostos', nome: 'Juros compostos', tema: 'mat-porcentagem-e-juros',
    gera: (s, n) => {
      const C = s.int(1, 12) * 1000; const i = s.um([10, 20]); const f = 1 + i / 100;
      if (n === 1) { const M = C * f * f; return { e: `${reais(C)} são aplicados a juros compostos de ${i}% ao ano. Qual é o montante após 2 anos?`, certa: M, erradas: [C * (1 + (2 * i) / 100), C * f, M - C, C * f * f * f, M + C / 10], f: reais, x: `M = C(1 + i)ᵗ = ${num(C)} × ${num(f)}² = ${num(M)}. Em juros simples seriam ${num(C * (1 + (2 * i) / 100))}.` }; }
      if (n === 2) { const M = C * f ** 3; return { e: `${reais(C)} são aplicados a juros compostos de ${i}% ao mês durante 3 meses. Quanto rendem de juros?`, certa: M - C, erradas: [(C * 3 * i) / 100, M, C * f * f - C, (C * i) / 100, M - C + C / 10], f: reais, x: `Montante: ${num(C)} × ${num(f)}³ = ${num(M)}. Juros: ${num(M)} − ${num(C)} = ${num(M - C)}.` }; }
      const D = C * (i / 100) ** 2;
      return { e: `${reais(C)} são aplicados por 2 anos a ${i}% ao ano. Quanto os juros compostos rendem a mais que os simples?`, certa: D, erradas: [(C * i) / 100, (2 * C * i) / 100, D * 2, D + (C * i) / 100, D / 2], f: reais, x: `Simples: ${num((2 * C * i) / 100)}. Compostos: ${num(C)} × ${num(f)}² − ${num(C)} = ${num(C * f * f - C)}. A diferença, ${num(D)}, são os juros sobre os juros do 1º ano.` };
    },
  },
  {
    id: 'pa', nome: 'Progressão aritmética', tema: 'mat-progressoes',
    gera: (s, n) => {
      const a = s.int(2, 15); const r = s.int(2, 9); const k = s.int(10, 25); const an = a + (k - 1) * r;
      if (n === 1) return { e: `Numa PA de primeiro termo ${a} e razão ${r}, qual é o ${k}º termo?`, certa: an, erradas: [a + k * r, k * r, an - r, a * k, an + r * 2], x: `aₙ = a₁ + (n − 1)r = ${a} + ${k - 1} × ${r} = ${an}. O primeiro termo não recebe a razão.` };
      if (n === 2) { const S = ((a + an) * k) / 2; return { e: `Um teatro tem ${k} fileiras. A primeira tem ${a} poltronas, e cada fileira tem ${r} a mais que a anterior. Quantas poltronas há no total?`, certa: S, erradas: [an, (a + an) * k, S - an, a * k, S + k], f: de('poltronas'), x: `A última fileira tem ${a} + ${k - 1} × ${r} = ${an}. Soma: (${a} + ${an}) × ${k} ÷ 2 = ${num(S)}.` }; }
      const p = s.int(2, 5); const q = p + s.int(2, 5); const m = q + s.int(3, 8); const T = (i: number) => a + (i - 1) * r;
      return { e: `Numa PA, o ${p}º termo é ${T(p)} e o ${q}º termo é ${T(q)}. Qual é o ${m}º termo?`, certa: T(m), erradas: [T(m) + r, T(m) - r, T(p) + T(q), m * r, T(m) + a], x: `A razão é (${T(q)} − ${T(p)}) ÷ (${q} − ${p}) = ${r}. Do ${q}º ao ${m}º são ${m - q} passos: ${T(q)} + ${m - q} × ${r} = ${T(m)}.` };
    },
  },
  {
    id: 'pg', nome: 'Progressão geométrica', tema: 'mat-progressoes',
    gera: (s, n) => {
      const a = s.int(1, 6); const q = s.um([2, 3]); const k = q === 2 ? s.int(5, 9) : s.int(4, 6); const an = a * q ** (k - 1);
      if (n === 1) return { e: `Numa PG de primeiro termo ${a} e razão ${q}, qual é o ${k}º termo?`, certa: an, erradas: [an * q, an / q, a + (k - 1) * q, a * q * k, a * q * (k - 1)], x: `aₙ = a₁ · qⁿ⁻¹ = ${a} × ${q}${sup(k - 1)} = ${num(an)}.` };
      if (n === 2) { const S = (a * (q ** k - 1)) / (q - 1); return { e: `Um vídeo teve ${a} mil acessos no 1º dia e, a cada dia, ${q === 2 ? 'o dobro' : 'o triplo'} do dia anterior. Quantos mil acessos somou em ${k} dias?`, certa: S, erradas: [an, S + a, S - an, a * q * k, an * q], f: de('mil'), x: `Sₙ = a₁(qⁿ − 1)/(q − 1) = ${a} × (${num(q ** k)} − 1) ÷ ${q - 1} = ${num(S)}.` }; }
      const d = s.um([2, 3, 4]); const b = s.int(2, 12) * (d - 1) * d; const S = (b * d) / (d - 1);
      return { e: `Calcule a soma infinita ${b} + ${num(b / d)} + ${fracao(b, d * d)} + …`, certa: S, erradas: [b + b / d, b * d, S + b / d, S * 2, b], x: `É uma PG de razão 1/${d}. S = a₁ ÷ (1 − q) = ${b} ÷ ${fracao(d - 1, d)} = ${num(S)}.` };
    },
  },
  {
    id: 'afim', nome: 'Função do 1º grau', tema: 'mat-funcoes-do-1-e-2-grau',
    gera: (s, n) => {
      if (n === 1) {
        const b = s.int(4, 9); const a = s.int(2, 6); const x = s.int(5, 25);
        return { e: `Um aplicativo de transporte cobra ${reais(b)} fixos mais ${reais(a)} por quilômetro. Quanto custa uma corrida de ${x} km?`, certa: a * x + b, erradas: [a * x, (a + b) * x, b * x + a, a * x + b + a, a + b + x], f: reais, x: `f(x) = ${a}x + ${b} → f(${x}) = ${a} × ${x} + ${b} = ${a * x + b}.` };
      }
      if (n === 2) {
        const a = s.int(2, 7) * s.um([1, -1]); const b = s.int(-10, 15); const [p, q] = s.outros([1, 2, 3, 4, 5, 6], 2).sort((m, k) => m - k) as [number, number];
        return { e: `O gráfico de uma função do 1º grau passa pelos pontos (${p}, ${num(a * p + b)}) e (${q}, ${num(a * q + b)}). Qual é o valor de f(0)?`, certa: b, erradas: [a, a + b, -b, b + 2 * a, b - a], x: `Taxa de variação: (${num(a * q + b)} − ${a * p + b < 0 ? `(${num(a * p + b)})` : num(a * p + b)}) ÷ (${q} − ${p}) = ${num(a)}. f(0) = ${num(a * p + b)} ${sinal(-a * p)} = ${num(b)}.` };
      }
      const t = s.int(4, 20) * 10; const d = s.int(1, 4) / 10; const q = s.int(1, 3) / 10; const A = s.int(2, 6) * 10; const B = A + d * t;
      return { e: `O plano A cobra ${reais(A)} mais ${reais(q + d)} por minuto. O plano B cobra ${reais(B)} mais ${reais(q)} por minuto. Com quantos minutos os dois custam o mesmo?`, certa: t, erradas: [t / 2, t + 20, B / (q + d), t * 2, t - 10], f: de('minutos'), x: `${num(A)} + ${num(q + d)}x = ${num(B)} + ${num(q)}x → ${num(d)}x = ${num(B - A)} → x = ${t}. Acima disso, o plano B compensa.` };
    },
  },
  {
    id: 'quadratica', nome: 'Função do 2º grau', tema: 'mat-funcoes-do-1-e-2-grau',
    gera: (s, n) => {
      if (n === 1) {
        const a = s.int(1, 3); const b = s.int(2, 9); const c = s.int(1, 12); const x = s.int(2, 6); const v = a * x * x - b * x + c;
        return { e: `Dada f(x) = ${a === 1 ? '' : a}x² − ${b}x + ${c}, calcule f(${x}).`, certa: v, erradas: [a * x * x + b * x + c, (a * x) ** 2 - b * x + c + 1, a * 2 * x - b * x + c, v + b, v - c], x: `f(${x}) = ${a === 1 ? '' : `${a} × `}${x * x} − ${b * x} + ${c} = ${num(v)}. A potência vem antes da multiplicação.` };
      }
      const a = s.um([1, 2, 5]); const xv = s.int(2, 9); const c = n === 2 ? 0 : s.int(1, 9) * 5; const b = 2 * a * xv; const yv = a * xv * xv;
      if (n === 2) return { e: `Uma bola é lançada para cima e sua altura, em metros, após t segundos é h(t) = −${a === 1 ? '' : a}t² + ${b}t. Em que instante ela atinge a altura máxima?`, certa: xv, erradas: [2 * xv, yv, b, xv / 2, xv + 1], f: de('s'), x: `tᵥ = −b/2a = −${b} ÷ (−${2 * a}) = ${num(xv)} s. A altura nesse instante é ${num(yv)} m, e a bola volta ao chão em ${2 * xv} s.` };
      return { e: `O lucro diário de uma loja, em reais, ao vender x unidades é L(x) = −${a === 1 ? '' : a}x² + ${b}x − ${c}. Qual é o lucro máximo?`, certa: yv - c, erradas: [xv, yv, yv + c, b, yv - c + a], f: reais, x: `xᵥ = −b/2a = ${xv}. L(${xv}) = −${yv} + ${b * xv} − ${c} = ${num(yv - c)}. O ${xv} é a quantidade; a pergunta pede o lucro.` };
    },
  },
  {
    id: 'exponencial', nome: 'Exponencial', tema: 'mat-exponencial-e-logaritmo',
    gera: (s, n) => {
      if (n === 1) {
        const h = s.um([2, 3, 4, 6]); const k = s.int(3, 6); const N = s.int(1, 9) * 100;
        return { e: `Uma cultura de ${num(N)} bactérias dobra a cada ${h} horas. Quantas haverá depois de ${h * k} horas?`, certa: N * 2 ** k, erradas: [N * 2 * k, N * 2 ** (k - 1), N * k, N * 2 ** (k + 1), N * h * k], x: `São ${h * k} ÷ ${h} = ${k} duplicações: ${num(N)} × 2${sup(k)} = ${num(N * 2 ** k)}.` };
      }
      if (n === 2) {
        const T = s.um([4, 5, 6, 8, 12]); const k = s.int(2, 4); const f = s.int(2, 12) * 5; const Q = f * 2 ** k;
        return { e: `Um remédio tem meia-vida de ${T} horas. De uma dose de ${num(Q)} mg, quanto resta no corpo após ${T * k} horas?`, certa: f, erradas: [Q / k, Q / 2, f * 2, f / 2, Q - f], f: de('mg'), x: `São ${k} meias-vidas: ${num(Q)} ÷ 2${sup(k)} = ${num(Q)} ÷ ${2 ** k} = ${num(f)} mg.` };
      }
      const x = s.int(2, 4); const a = s.int(2, 3); const m = s.int(3, a === 2 ? 5 : 6); const c = a * x - m; const base = m <= 4 ? s.um([2, 3]) : 2;
      return { e: `Qual é o valor de x em ${base}^(${a}x ${sinal(-c)}) = ${num(base ** m)}?`, certa: x, erradas: [m, x + 1, m - x, x * a, x + 0.5, x - 1], f: (v) => `x = ${num(v)}`, x: `${num(base ** m)} = ${base}${sup(m)}. Igualando os expoentes: ${a}x ${sinal(-c)} = ${m} → ${a}x = ${m + c} → x = ${x}.` };
    },
  },
  {
    id: 'logaritmo', nome: 'Logaritmo', tema: 'mat-exponencial-e-logaritmo',
    gera: (s, n) => {
      if (n === 1) {
        const [b, k] = s.um([[2, 3], [2, 4], [2, 5], [2, 6], [3, 3], [3, 4], [5, 2], [5, 3], [10, 3], [10, 4]] as const); const v = b ** k;
        return { e: `Calcule log${sub(b)} ${num(v)}.`, certa: k, erradas: [v / b, k + 1, k - 1, b * k, b], x: `É o expoente que leva ${b} a ${num(v)}: ${b}${sup(k)} = ${num(v)}.` };
      }
      if (n === 2) {
        const [v, p, q] = s.um([[6, 1, 1], [12, 2, 1], [18, 1, 2], [24, 3, 1], [36, 2, 2], [48, 4, 1], [54, 1, 3], [72, 3, 2], [108, 2, 3]] as const);
        const r = p * 0.3 + q * 0.48; const pot = (b: number, e: number) => `${b}${e > 1 ? sup(e) : ''}`;
        return { e: `Usando log 2 = 0,30 e log 3 = 0,48, calcule log ${v}.`, certa: r, erradas: [0.3 ** p * 0.48 ** q * 10, 0.78, r + 0.3, r - 0.18, r + 0.48], passo: 0.1, x: `${v} = ${pot(2, p)} · ${pot(3, q)}. log ${v} = ${p > 1 ? `${p} · ` : ''}0,30 + ${q > 1 ? `${q} · ` : ''}0,48 = ${num(r)}.` };
      }
      const [b, m] = s.um([[2, 3], [2, 4], [2, 5], [3, 2], [3, 3], [5, 2]] as const); const k = s.int(1, 9);
      return { e: `Resolva log${sub(b)} (x − ${k}) = ${m}.`, certa: b ** m + k, erradas: [b ** m, b ** m - k, b * m + k, m + k, b ** m + k + 1], f: (v) => `x = ${num(v)}`, x: `Pela definição, x − ${k} = ${b}${sup(m)} = ${b ** m} → x = ${b ** m + k}.` };
    },
  },
  {
    id: 'probabilidade', nome: 'Probabilidade', tema: 'mat-analise-combinatoria-e-probabilidade',
    gera: (s, n) => {
      const a = s.int(3, 7); const b = s.int(2, 6); const t = a + b;
      if (n === 1) return { e: `Uma urna tem ${a} bolas vermelhas e ${b} azuis. Retirando uma ao acaso, qual é a probabilidade de ser azul?`, certa: fracao(b, t), erradas: [fracao(a, t), `1/${t}`, fracao(b, t + a), `1/${b}`, fracao(b, a * b + t), `${b}/${a * t}`], x: `São ${b} casos favoráveis em ${t} possíveis: ${fracao(b, t)}.` };
      if (n === 2) return { e: `Uma caixa tem ${a} canetas pretas e ${b} azuis. Retiram-se duas ao acaso, sem reposição. Qual é a probabilidade de as duas serem pretas?`, certa: fracao(a * (a - 1), t * (t - 1)), erradas: [fracao(a * a, t * t), fracao(a, t), fracao(b * (b - 1), t * (t - 1)), fracao(2 * a, t * (t - 1)), fracao(a * (a - 1), t * t), fracao(a * b, t * (t - 1))], x: `Na 1ª retirada, ${a}/${t}; na 2ª sobram ${a - 1} pretas em ${t - 1}. ${a}/${t} × ${a - 1}/${t - 1} = ${fracao(a * (a - 1), t * (t - 1))}.` };
      const [p, q] = s.outros([20, 30, 40, 50, 60, 70, 80], 2) as [number, number]; const r = 100 - ((100 - p) * (100 - q)) / 100;
      return { e: `Num jogo, um atleta acerta o arremesso com probabilidade ${p}% e outro, com ${q}%. Se cada um arremessa uma vez, qual é a chance de pelo menos um acertar?`, certa: r, erradas: [Math.min(100, p + q), (p * q) / 100, ((100 - p) * (100 - q)) / 100, (p + q) / 2, 100 - (p * q) / 100], f: pct, x: `É o contrário de os dois errarem: ${100 - p}% × ${100 - q}% = ${num(((100 - p) * (100 - q)) / 100)}%. Então 100% − ${num(((100 - p) * (100 - q)) / 100)}% = ${num(r)}%.` };
    },
  },
  {
    id: 'combinatoria', nome: 'Análise combinatória', tema: 'mat-analise-combinatoria-e-probabilidade',
    gera: (s, n) => {
      if (n === 1) {
        const [a, b, c] = [s.int(3, 8), s.int(2, 6), s.int(2, 4)];
        return { e: `Com ${a} camisetas, ${b} calças e ${c} pares de tênis, de quantas formas é possível montar um conjunto com uma peça de cada?`, certa: a * b * c, erradas: [a + b + c, a * b, a * b + c, a * b * c * 2, a * b * c + a], x: `Escolhas seguidas se multiplicam: ${a} × ${b} × ${c} = ${a * b * c}.` };
      }
      if (n === 2) {
        const N = s.int(6, 12); const p = s.um([2, 3]);
        return { e: `De um grupo de ${N} pessoas, quantas comissões de ${p} pessoas podem ser formadas?`, certa: comb(N, p), erradas: [p === 2 ? N * (N - 1) : N * (N - 1) * (N - 2), N * p, N ** p, comb(N, p) + N, comb(N - 1, p)], x: `A ordem não importa: C(${N}, ${p}) = ${p === 2 ? `${N} × ${N - 1} ÷ 2` : `${N} × ${N - 1} × ${N - 2} ÷ 6`} = ${comb(N, p)}.` };
      }
      const h = s.int(4, 7); const m = s.int(3, 7); const r = comb(h, 2) * comb(m, 2);
      return { e: `Uma equipe terá 2 homens e 2 mulheres, escolhidos entre ${h} homens e ${m} mulheres. Quantas equipes diferentes são possíveis?`, certa: r, erradas: [comb(h, 2) + comb(m, 2), comb(h + m, 4), h * m * 4, r * 4, h * (h - 1) + m * (m - 1)], x: `C(${h}, 2) = ${comb(h, 2)} e C(${m}, 2) = ${comb(m, 2)}. As escolhas se multiplicam: ${num(r)}.` };
    },
  },
  {
    id: 'estatistica', nome: 'Média, mediana e moda', tema: 'mat-estatistica',
    gera: (s, n) => {
      if (n === 1) {
        const m = s.int(5, 20); const d = s.int(1, 4); const e = s.int(1, 3); const v = s.outros([m - d, m + d, m - e, m + e, m], 5);
        return { e: `Calcule a média dos valores ${v.join(', ')}.`, certa: m, erradas: [m + 1, 5 * m, m - 1, m + d + 0.5, m - 0.5], x: `Soma: ${5 * m}. Dividida por 5 valores: ${m}.` };
      }
      if (n === 2) {
        const b = s.int(3, 10); const o = [b, b + s.int(1, 2), b + 3, b + 5, b + s.int(6, 8), b + s.int(20, 40)]; const v = s.outros(o, 6); const med = (o[2]! + o[3]!) / 2; const media = o.reduce((x, y) => x + y, 0) / 6;
        return { e: `As idades de seis pessoas são ${v.join(', ')}. Qual é a mediana?`, certa: med, erradas: [media, (v[2]! + v[3]!) / 2, o[2]!, o[3]!, med + 2], x: `Em ordem: ${o.join(', ')}. Com seis valores, a mediana é a média dos dois centrais: (${o[2]} + ${o[3]}) ÷ 2 = ${num(med)}. A média, ${num(media)}, é puxada pelo ${o[5]}.` };
      }
      const [p1, p2, p3] = s.um([[1, 2, 3], [2, 3, 5], [1, 1, 2], [2, 2, 4], [1, 3, 4]] as const); const alvo = s.um([6, 7]); const falta = s.int(alvo, 9);
      const segunda = (n1: number) => ((p1 + p2 + p3) * alvo - p3 * falta - p1 * n1) / p2;
      const n1 = s.outros([3, 4, 5, 6, 7, 8, 9], 7).find((k) => segunda(k) >= 2 && segunda(k) <= 9 && Number.isInteger(segunda(k) * 2)) ?? 0;
      const n2 = segunda(n1);
      if (!n1) return { e: `Um aluno tirou ${alvo - 1} e ${alvo} em duas provas de peso 1. Que nota precisa na terceira, de peso 2, para ficar com média ${alvo}?`, certa: alvo + 0.5, erradas: [alvo, alvo + 1, alvo + 2, alvo - 0.5, 10], x: `Total necessário: ${alvo} × 4 = ${alvo * 4}. Já tem ${2 * alvo - 1}; faltam ${2 * alvo + 1}, divididos pelo peso 2: ${num(alvo + 0.5)}.` };
      return { e: `Um aluno tirou ${num(n1)} na prova de peso ${p1} e ${num(n2)} na de peso ${p2}. Que nota precisa na última, de peso ${p3}, para ficar com média ${alvo}?`, certa: falta, erradas: [alvo, 3 * alvo - n1 - n2, falta + 0.5, falta - 1, falta + 1], x: `Total necessário: ${alvo} × ${p1 + p2 + p3} = ${alvo * (p1 + p2 + p3)}. Já tem ${num(p1 * n1 + p2 * n2)}. Faltam ${num(p3 * falta)}, divididos pelo peso ${p3}: ${falta}.` };
    },
  },
  {
    id: 'plana', nome: 'Geometria plana', tema: 'mat-geometria-plana',
    gera: (s, n) => {
      if (n === 1) {
        const b = s.int(3, 12) * 2; const h = s.int(3, 15);
        return { e: `Um canteiro triangular tem base de ${b} m e altura de ${h} m. Qual é a sua área?`, certa: (b * h) / 2, erradas: [b * h, b + h, (b * h) / 4, 2 * (b + h), (b * h) / 3], f: de('m²'), x: `A = b · h ÷ 2 = ${b} × ${h} ÷ 2 = ${num((b * h) / 2)} m².` };
      }
      const [a, b, c] = s.um([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]] as const);
      if (n === 2) { const k = s.int(1, a === 3 ? 6 : 2); return { e: `Uma escada de ${c * k} m está apoiada numa parede vertical, com o pé a ${a * k} m dela. A que altura a escada toca a parede?`, certa: b * k, erradas: [(c - a) * k, (c + a) * k, b * k + 1, a * k, b * k - 1], f: de('m'), x: `Pitágoras: h² = ${(c * k) ** 2} − ${(a * k) ** 2} = ${(b * k) ** 2} → h = ${b * k} m.` }; }
      const r = s.int(2, 9); const R = r + s.int(1, 5); const A = R * R - r * r;
      return { e: `Uma praça circular de raio ${r} m é cercada por uma calçada de ${R - r} m de largura. Qual é a área da calçada?`, certa: A, erradas: [(R - r) ** 2, R * R, 2 * (R - r), r * r, A + r], f: (v) => `${num(v)}π m²`, x: `O raio externo é ${r} + ${R - r} = ${R} m. Área: π(${R}² − ${r}²) = π(${R * R} − ${r * r}) = ${A}π m².` };
    },
  },
  {
    id: 'trigonometria', nome: 'Trigonometria no triângulo', tema: 'mat-trigonometria',
    gera: (s, n) => {
      if (n === 1) {
        const h = s.int(2, 15);
        return { e: `Uma rampa reta de ${2 * h} m forma um ângulo de 30° com o chão. Que altura ela alcança?`, certa: h, erradas: [2 * h, h / 2, h + 1, h * 1.5, h - 0.5], f: de('m'), x: `sen 30° = altura ÷ rampa → altura = ${2 * h} × 1/2 = ${h} m.` };
      }
      if (n === 2) {
        const d = s.int(2, 15) * 3; const g = s.um([30, 60]); const r3 = (k: string) => `${k}√3 m`;
        const certa = g === 60 ? r3(`${d}`) : r3(`${d / 3}`);
        return { e: `De um ponto no chão a ${d} m da base de um prédio, vê-se o topo sob um ângulo de ${g}°. Qual é a altura do prédio?`, certa, erradas: [r3(`${d}`), r3(`${d / 3}`), `${d} m`, r3(`${2 * d}`), `${num(d / 2)} m`, r3(`${num(d / 2)}`)], x: `tg ${g}° = altura ÷ ${d}. Como tg ${g}° = ${g === 60 ? '√3' : '√3/3'}, a altura é ${certa}.` };
      }
      const [a, b, c] = s.um([[8, 5, 7], [8, 3, 7], [15, 7, 13], [15, 8, 13], [21, 5, 19], [16, 10, 14], [16, 6, 14]] as const);
      return { e: `Dois lados de um terreno triangular medem ${a} m e ${b} m e formam um ângulo de 60°. Quanto mede o terceiro lado?`, certa: c, erradas: [a + b, a - b, Math.sqrt(a * a + b * b), Math.sqrt(a * a + b * b + a * b), c + 1], f: de('m'), x: `Lei dos cossenos: x² = ${a * a} + ${b * b} − 2 · ${a} · ${b} · 1/2 = ${c * c} → x = ${c} m. Pitágoras só valeria com 90°.` };
    },
  },
  {
    id: 'espacial', nome: 'Volumes', tema: 'mat-geometria-espacial',
    gera: (s, n) => {
      if (n === 1) {
        const [a, b, c] = [s.int(2, 8), s.int(2, 6), s.int(1, 3)]; const V = a * b * c;
        return { e: `Uma caixa-d'água em forma de paralelepípedo mede ${a} m × ${b} m × ${c} m. Quantos litros ela comporta?`, certa: V * 1000, erradas: [V, V * 100, V * 10, (a + b + c) * 1000, V * 10000], f: de('L'), x: `Volume: ${a} × ${b} × ${c} = ${V} m³, e 1 m³ = 1.000 L. São ${num(V * 1000)} litros.` };
      }
      if (n === 2) {
        const r = s.int(2, 8); const h = s.int(3, 12);
        return { e: `Um cilindro tem raio da base de ${r} cm e altura de ${h} cm. Qual é o seu volume?`, certa: r * r * h, erradas: [2 * r * h, (r * r * h) / 3, r * h, 4 * r * r * h, r * r + h], f: (v) => `${num(v)}π cm³`, x: `V = πr²h = π × ${r * r} × ${h} = ${num(r * r * h)}π cm³.` };
      }
      const k = s.int(2, 3); const r = s.int(2, 4); const h = s.int(6, 9); const m = s.int(1, 3);
      return { e: `Uma jarra cilíndrica tem raio de ${k * r} cm e altura de ${m * h} cm. Quantos copos em forma de cone, com raio de ${r} cm e altura de ${h} cm, ela enche?`, certa: 3 * k * k * m, erradas: [k * k * m, 3 * k * m, k * m, 9 * k * m, 3 * k * k * m + 3], f: de('copos'), x: `O raio é ${k} vezes maior (área ${k * k} vezes) e a altura, ${m} ${m > 1 ? 'vezes' : 'vez'}. Como o cone tem 1/3 do cilindro: ${k * k} × ${m} × 3 = ${3 * k * k * m} copos.` };
    },
  },
];

export const TIPOS_MAT: TipoMat[] = TIPOS.map(({ id, nome, tema }) => ({ id, nome, tema }));

/** Cada tipo tem dois enunciados por nível; a paridade da semente escolhe. */
const MODELOS = 2;

/** Uma questão: 5 alternativas diferentes, com a certa em posição sorteada. */
export function gerarQuestao(tipo: string, nivel: NivelMat, semente: number): QuestaoPronta {
  const t = TIPOS.find((x) => x.id === tipo);
  if (!t) throw new Error(`tipo desconhecido: ${tipo}`);
  const s = sorteio(semente * 31 + nivel);
  const b = (semente % MODELOS ? MAIS[tipo]! : t.gera)(s, nivel);
  let certa: string; const erradas: string[] = [];
  const guarda = (x: string) => { if (x !== certa && !erradas.includes(x) && erradas.length < 4) erradas.push(x); };
  if (typeof b.certa === 'number') {
    const v = b.certa;
    const { f = num, passo } = b as Extract<Bruta, { certa: number }>;
    certa = f(v);
    const inteiro = Number.isInteger(v);
    // Conta redonda pede alternativa redonda, e resposta positiva não combina com errada negativa
    // (a não ser em equação, onde trocar o sinal é um erro comum).
    const cabe = (x: number) => Number.isFinite(x) && x !== 0 && (x > 0 || v < 0 || certa.startsWith('x =') || tipo === 'afim');
    for (const x of (b.erradas as number[]).filter(cabe)) guarda(f(inteiro && !Number.isInteger(x) ? Math.round(x) : x));
    const p = passo ?? Math.max(1, Math.round(Math.abs(v) / 10));
    for (let i = 1; erradas.length < 4; i++) { if (cabe(v + i * p)) guarda(f(v + i * p)); if (cabe(v - i * p)) guarda(f(v - i * p)); }
  } else {
    certa = b.certa;
    for (const x of b.erradas as string[]) guarda(x);
  }
  const a = s.outros([certa, ...erradas], 5);
  return { id: `g-${tipo}-${nivel}-${semente}`, tema: t.tema, e: b.e, a, c: a.indexOf(certa), x: b.x };
}

/** Uma série: reveza os tipos escolhidos (nenhum = todos) sem repetir enunciado. */
export function gerarSerie(o: { tipos?: string[]; nivel: NivelMat; quantidade: number; semente?: number }): QuestaoPronta[] {
  const base = o.semente ?? Math.floor(Math.random() * 1e9);
  const escolhidos = o.tipos?.length ? o.tipos : TIPOS.map((t) => t.id);
  const ordem = sorteio(base).outros(escolhidos, escolhidos.length);
  const saida: QuestaoPronta[] = []; const vistos = new Set<string>(); const vezes = new Map<string, number>();
  for (let i = 0; saida.length < o.quantidade && i < o.quantidade * 20; i++) {
    const tipo = ordem[saida.length % ordem.length]!; const n = vezes.get(tipo) ?? 0;
    // Mesmo tipo de novo na série: outro enunciado, não só outros números.
    const bruta = (base + i * 7919) % 1e9; const semente = bruta - (bruta % MODELOS) + ((n + base + ordem.indexOf(tipo)) % MODELOS);
    const q = gerarQuestao(tipo, o.nivel, semente);
    if (!vistos.has(q.e)) { vistos.add(q.e); vezes.set(tipo, n + 1); saida.push(q); }
  }
  return saida;
}
