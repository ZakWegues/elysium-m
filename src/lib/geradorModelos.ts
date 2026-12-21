import { comb, de, fracao, num, pct, reais, sub, sup, type Gera } from './geradorBase';

/**
 * O segundo enunciado de cada tipo e nível do gerador de matemática. Sem ele, dez questões de
 * probabilidade eram a mesma frase com outros números.
 */

const fat = (n: number): number => (n < 2 ? 1 : n * fat(n - 1));
const TERNOS = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]] as const;

export const MAIS: Record<string, Gera> = {
  porcentagem: (s, n) => {
    if (n === 1) {
      const t = s.um([20, 25, 40, 50]); const p = s.um([20, 40, 60, 80]); const a = (t * p) / 100;
      return { e: `Numa prova de ${t} questões, um aluno acertou ${a}. Qual foi a porcentagem de acerto?`, certa: p, erradas: [100 - p, a, p + 10, p - 10, t], f: pct, x: `${a} ÷ ${t} = ${num(p / 100)} = ${p}%.` };
    }
    if (n === 2) {
      const p = s.um([15, 20, 25, 30, 35, 40]); const N = s.int(3, 20) * 20; const parte = (N * p) / 100;
      return { e: `Numa pesquisa, ${parte} pessoas disseram que vão de ônibus para o trabalho, o que equivale a ${p}% dos entrevistados. Quantas pessoas foram entrevistadas?`, certa: N, erradas: [parte + p, N - parte, parte * 2, N + 20, parte * p], x: `${num(p / 100)} × N = ${parte} → N = ${parte} ÷ ${num(p / 100)} = ${N}.` };
    }
    const a = s.um([40, 60, 70, 80]); const [b, c] = s.outros([20, 30, 50, 60, 80], 2) as [number, number]; const r = (a * b + (100 - a) * c) / 100;
    return { e: `Numa empresa, ${a}% dos funcionários são mulheres. Trabalham de casa ${b}% das mulheres e ${c}% dos homens. Que porcentagem do total trabalha de casa?`, certa: r, erradas: [(b + c) / 2, b + c, (a * b) / 100, ((100 - a) * c) / 100, r + 5], f: pct, x: `Mulheres: ${a}% × ${b}% = ${num((a * b) / 100)}%. Homens: ${100 - a}% × ${c}% = ${num(((100 - a) * c) / 100)}%. Total: ${num(r)}%. A média simples erraria porque os grupos têm tamanhos diferentes.` };
  },
  aumentos: (s, n) => {
    if (n === 3) {
      const p = s.um([10, 20, 30, 40, 50]); const t = 2 * p + (p * p) / 100;
      return { e: `Os lados de um terreno quadrado são aumentados em ${p}%. De quanto aumenta a área?`, certa: t, erradas: [p, 2 * p, (p * p) / 100, t + p, 4 * p], f: pct, x: `A área fica multiplicada por ${num(1 + p / 100)}² = ${num((1 + p / 100) ** 2)}: aumento de ${num(t)}%.` };
    }
    const [p, q] = s.outros([10, 20, 30, 40, 50], 2) as [number, number];
    if (n === 1) {
      const t = p + q - (p * q) / 100;
      return { e: `Uma loja dá ${p}% de desconto e, no caixa, mais ${q}% sobre o valor já reduzido. Qual é o desconto total?`, certa: t, erradas: [p + q, (p * q) / 100, p + q + (p * q) / 100, t - 5], f: pct, x: `Paga-se ${num(1 - p / 100)} × ${num(1 - q / 100)} = ${num((1 - p / 100) * (1 - q / 100))} do preço. O desconto é ${num(t)}%, menos que ${p + q}%.` };
    }
    const V = s.int(2, 20) * 100; const r = (V * (100 + p) * (100 - q)) / 10000;
    return { e: `Um produto de ${reais(V)} teve aumento de ${p}% e, na promoção, desconto de ${q}%. Qual é o preço na promoção?`, certa: r, erradas: [(V * (100 + p - q)) / 100, (V * (100 + p)) / 100, (V * (100 - q)) / 100, (V * (100 + p + q)) / 100], f: reais, x: `${num(V)} × ${num(1 + p / 100)} = ${num((V * (100 + p)) / 100)}. Depois, × ${num(1 - q / 100)} = ${num(r)}.` };
  },
  'regra-de-tres': (s, n) => {
    if (n === 1) {
      const [g, h] = s.outros([4, 5, 6, 8, 10, 12], 2) as [number, number]; const k = s.int(8, 15);
      return { e: `Um carro percorre ${g * k} km com ${g} litros de combustível. Quantos quilômetros percorre com ${h} litros?`, certa: h * k, erradas: [g * k + h, (h + 1) * k, g * k - h, h * g, (h - 1) * k], f: de('km'), x: `São ${g * k} ÷ ${g} = ${k} km por litro. Com ${h} litros: ${h} × ${k} = ${h * k} km.` };
    }
    if (n === 2) {
      const [v, t, v2] = s.um([[60, 4, 80], [80, 3, 60], [90, 4, 120], [100, 6, 120], [50, 6, 75], [40, 9, 60]] as const); const r = (v * t) / v2;
      return { e: `A ${v} km/h, um ônibus faz um trajeto em ${t} horas. Em quantas horas faria o mesmo trajeto a ${v2} km/h?`, certa: r, erradas: [(t * v2) / v, t, r + 1, r + 2, r - 1], f: de('horas'), x: `Mais velocidade, menos tempo: são inversas. ${v} × ${t} = ${v * t} km. ${v * t} ÷ ${v2} = ${r} horas.` };
    }
    const [m, h, d, m2, h2] = s.um([[6, 8, 10, 4, 6], [10, 6, 12, 8, 9], [5, 8, 9, 6, 6], [8, 5, 9, 6, 4], [12, 6, 5, 10, 4]] as const); const T = m * h * d; const r = T / (m2 * h2);
    return { e: `${m} operários, trabalhando ${h} horas por dia, terminam uma obra em ${d} dias. Em quantos dias ${m2} operários, trabalhando ${h2} horas por dia, fariam a mesma obra?`, certa: r, erradas: [(d * m2 * h2) / (m * h), (d * m) / m2, (d * h) / h2, r + 2, r - 2], f: de('dias'), x: `A obra pede ${m} × ${h} × ${d} = ${T} horas de trabalho. A nova equipe faz ${m2} × ${h2} = ${m2 * h2} por dia: ${T} ÷ ${m2 * h2} = ${r} dias.` };
  },
  proporcao: (s, n) => {
    if (n === 1) {
      const km = s.um([0.5, 1, 2, 5]); const a = s.int(3, 12) * 2;
      return { e: `Num mapa de escala 1 : ${num(km * 100000)}, a distância entre duas cidades é de ${a} cm. Qual é a distância real?`, certa: a * km, erradas: [a * km * 10, (a * km) / 10, a * km * 2, a + 10, a * km * 100], f: de('km'), x: `1 cm no mapa vale ${num(km * 100000)} cm = ${num(km)} km. ${a} × ${num(km)} = ${num(a * km)} km.` };
    }
    if (n === 2) {
      const A = s.int(2, 20) * 100; const D = s.int(5, 90);
      return { e: `Um município tem ${num(A * D)} habitantes e ${num(A)} km² de área. Qual é a sua densidade demográfica?`, certa: D, erradas: [D * 10, D + 5, D * 2, A / 10, D + 10], f: de('hab./km²'), x: `Densidade = habitantes ÷ área = ${num(A * D)} ÷ ${num(A)} = ${D} hab./km².` };
    }
    const [a, b] = s.um([[2, 3], [1, 4], [2, 5], [3, 5], [1, 2]] as const); const k = s.int(2, 12) * 50; const T = (a + b) * k;
    return { e: `Um prêmio de ${reais(T)} será dividido entre dois funcionários em partes inversamente proporcionais às faltas: ${a} e ${b}. Quanto recebe quem faltou menos?`, certa: b * k, erradas: [a * k, T / 2, k, T, b * k + k / 2], f: reais, x: `Inversamente a ${a} e ${b} é o mesmo que diretamente a ${b} e ${a}. São ${a + b} partes de ${num(k)}; quem faltou menos recebe ${b}: ${num(b * k)}.` };
  },
  equacao1: (s, n) => {
    if (n === 1) {
      const [m, nome] = s.um([[2, 'dobro'], [3, 'triplo'], [4, 'quádruplo']] as const); const x = s.int(3, 20); const b = s.int(2, 15); const N = m * x + b;
      return { e: `O ${nome} de um número, somado a ${b}, é igual a ${N}. Qual é o número?`, certa: x, erradas: [(N + b) / m, N - b, x + b, x + 1, x * m], x: `${m}x + ${b} = ${N} → ${m}x = ${N - b} → x = ${x}.` };
    }
    if (n === 2) {
      const b = s.int(5, 20); const d = s.int(2, 10); const S = 3 * b + 2 * d;
      return { e: `Ana tem o dobro da idade de Bia. Daqui a ${d} anos, a soma das idades será ${S}. Quantos anos Bia tem hoje?`, certa: b, erradas: [2 * b, (S - d) / 3, b + d, S / 3, b + 2], f: de('anos'), x: `Daqui a ${d} anos cada uma terá ${d} a mais: (2x + ${d}) + (x + ${d}) = ${S} → 3x = ${S - 2 * d} → x = ${b}.` };
    }
    const [q, nome] = s.um([[3, 'um terço'], [4, 'um quarto'], [5, 'um quinto']] as const); const k = s.int(2, 12) * 50; const S = 2 * q * k; const sobra = (q - 2) * k;
    return { e: `Uma pessoa gasta metade do salário com aluguel e ${nome} com comida. Sobram ${reais(sobra)}. Qual é o salário?`, certa: S, erradas: [sobra * 2, sobra * q, S / 2, S + 2 * k, S - k], f: reais, x: `Gasta 1/2 + 1/${q} = ${fracao(q + 2, 2 * q)}. Sobra ${fracao(q - 2, 2 * q)} do salário = ${num(sobra)}, então o salário é ${num(S)}.` };
  },
  equacao2: (s, n) => {
    if (n === 1) {
      const k = s.int(2, 15);
      return { e: `Quais são as raízes da equação x² − ${k}x = 0?`, certa: `0 e ${k}`, erradas: [`apenas ${k}`, `−${k} e 0`, `−${k} e ${k}`, `1 e ${k + 1}`], x: `Pondo x em evidência: x(x − ${k}) = 0. Então x = 0 ou x = ${k}. Dividir tudo por x faz perder a raiz zero.` };
    }
    if (n === 2) {
      const m = s.int(5, 20); const N = m * (m + 1);
      return { e: `O produto de dois números naturais consecutivos é ${N}. Qual é o menor deles?`, certa: m, erradas: [m + 1, m - 1, N / 2, 2 * m + 1, m + 2], x: `x(x + 1) = ${N} → x² + x − ${N} = 0. As raízes são ${m} e −${m + 1}; natural, só ${m}.` };
    }
    const [p, q] = s.outros([1, 2, 3, 4, 5, 6, 7, 8, 9], 2) as [number, number]; const S = p + q; const P = p * q;
    return { e: `Sendo x₁ e x₂ as raízes de x² − ${S}x + ${P} = 0, calcule x₁² + x₂².`, certa: S * S - 2 * P, erradas: [S * S, S * S - P, S * S + 2 * P, S * S - 4 * P, 2 * S], x: `x₁² + x₂² = (x₁ + x₂)² − 2x₁x₂ = ${S}² − 2 × ${P} = ${S * S - 2 * P}.` };
  },
  sistema: (s, n) => {
    if (n === 1) {
      const c = s.int(3, 9); const p = s.int(2, 8);
      return { e: `Dois cafés e um pão custam ${reais(2 * c + p)}. Um café e um pão custam ${reais(c + p)}. Quanto custa o café?`, certa: c, erradas: [p, c + p, c + 1, c + 2, c - 1], f: reais, x: `A diferença entre as compras é um café: ${2 * c + p} − ${c + p} = ${c}. O pão custa ${p}.` };
    }
    if (n === 2) {
      const N = s.um([20, 25, 30]); const a = s.um([4, 5]); const ac = s.int(Math.ceil(N / 2), N - 3); const P = a * ac - (N - ac);
      return { e: `Uma prova tem ${N} questões: cada acerto vale ${a} pontos e cada erro tira 1. Quem respondeu todas e fez ${P} pontos acertou quantas?`, certa: ac, erradas: [N - ac, P / a, ac + 2, ac - 1, ac - 3], f: de('questões'), x: `${a}x − (${N} − x) = ${P} → ${a + 1}x = ${P + N} → x = ${ac}.` };
    }
    const [a, b, c, T, q] = s.um([[20, 40, 25, 20, 5], [30, 50, 35, 20, 5], [24, 40, 30, 16, 6], [20, 50, 30, 15, 5], [30, 60, 50, 12, 8]] as const);
    return { e: `Mistura-se café de ${reais(a)} o quilo com café de ${reais(b)} o quilo para obter ${T} kg que custem ${reais(c)} o quilo. Quantos quilos do café mais caro são usados?`, certa: q, erradas: [T - q, T / 2, q + 2, q + 1, q - 2], f: de('kg'), x: `${a}(${T} − x) + ${b}x = ${c * T} → ${b - a}x = ${c * T - a * T} → x = ${q} kg.` };
  },
  'juros-simples': (s, n) => {
    if (n === 1) {
      const C = s.int(4, 40) * 100; const i = s.um([1, 2, 3, 4, 5]); const t = s.int(3, 12); const J = (C * i * t) / 100;
      return { e: `Um capital de ${reais(C)} rendeu ${reais(J)} de juros simples em ${t} meses. Qual foi a taxa mensal?`, certa: i, erradas: [i * t, i + 1, i * 2, i + 0.5, i + 2], f: pct, x: `Por mês rendeu ${num(J)} ÷ ${t} = ${num(J / t)}, que é ${num(J / t)} ÷ ${num(C)} = ${i}% do capital.` };
    }
    if (n === 2) {
      const D = s.int(2, 8) * 100; const i = s.um([10, 20, 30]); const R = D * (1 + i / 100);
      return { e: `Uma TV custa ${reais(2 * D)} à vista. A prazo, paga-se metade na hora e ${reais(R)} um mês depois. Qual é a taxa de juros cobrada no mês?`, certa: i, erradas: [i / 2, i + 5, i * 2, 100 - i, 50 + i], f: pct, x: `Depois da entrada, a dívida é ${num(D)}. Paga-se ${num(R)}: juros de ${num(R - D)} sobre ${num(D)} = ${i}%. Calcular sobre ${num(2 * D)} daria ${num(i / 2)}%, porque ignora a entrada.` };
    }
    const [m, verbo] = s.um([[2, 'dobrar'], [3, 'triplicar']] as const); const i = s.um([2, 4, 5, 10]); const t = ((m - 1) * 100) / i;
    return { e: `A juros simples de ${i}% ao mês, quantos meses um capital leva para ${verbo}?`, certa: t, erradas: [(m * 100) / i, t / 2, t + i, t - 5, i * m], f: de('meses'), x: `Para ${verbo}, os juros precisam somar ${(m - 1) * 100}% do capital: ${(m - 1) * 100} ÷ ${i} = ${t} meses.` };
  },
  'juros-compostos': (s, n) => {
    const i = s.um([10, 20]); const f = 1 + i / 100;
    if (n === 1) {
      const t = s.int(3, 6);
      return { e: `Um capital é aplicado a juros compostos de ${i}% ao mês por ${t} meses. Por quanto ele fica multiplicado?`, certa: `${num(f)}${sup(t)}`, erradas: [num(1 + (i * t) / 100), `${t} × ${num(f)}`, `1 + ${num(i / 100)}${sup(t)}`, `${num(i / 100)}${sup(t)}`], x: `A cada mês multiplica-se por ${num(f)}. Em ${t} meses, ${num(f)}${sup(t)}.` };
    }
    if (n === 2) {
      const V = s.int(4, 12) * 10000; const g = 1 - i / 100; const M = V * g * g;
      return { e: `Um carro de ${reais(V)} perde ${i}% do valor a cada ano. Quanto vale depois de 2 anos?`, certa: M, erradas: [V * (1 - (2 * i) / 100), V * g, V - M, V * g ** 3], f: reais, x: `${num(V)} × ${num(g)}² = ${num(V)} × ${num(g * g)} = ${num(M)}. No 2º ano, a perda é sobre o valor já reduzido.` };
    }
    const C = s.int(1, 12) * 1000; const M = C * f * f;
    return { e: `Que capital, aplicado a juros compostos de ${i}% ao ano, se transforma em ${reais(M)} em 2 anos?`, certa: C, erradas: [M / (1 + (2 * i) / 100), M * (1 - i / 100) ** 2, M / f, M * (1 - (2 * i) / 100)], f: reais, x: `C × ${num(f)}² = ${num(M)} → C = ${num(M)} ÷ ${num(f * f)} = ${num(C)}.` };
  },
  pa: (s, n) => {
    if (n === 1) {
      const m = s.um([3, 4, 6, 7, 9]); const q = s.int(11, 40); const N = m * q + s.int(0, m - 1);
      return { e: `Quantos múltiplos de ${m} existem entre 1 e ${N}?`, certa: q, erradas: [q + 1, q - 1, N - m, q + m, q + 2], x: `São ${m}, ${2 * m}, …, ${m * q}, uma PA de razão ${m}. Como ${N} ÷ ${m} dá quociente ${q}, há ${q} termos.` };
    }
    if (n === 2) {
      const a = s.int(2, 15); const r = s.int(2, 9); const k = s.int(10, 30); const an = a + (k - 1) * r;
      return { e: `Quantos termos tem a PA (${a}, ${a + r}, ${a + 2 * r}, …, ${an})?`, certa: k, erradas: [k - 1, k + 1, an - a, k + r, k * 2], x: `${an} = ${a} + (n − 1) × ${r} → n − 1 = ${k - 1} → n = ${k}. O erro comum é parar no ${k - 1}.` };
    }
    const k = s.int(10, 30); const L = 2 * k - 1;
    return { e: `Qual é a soma dos números ímpares de 1 a ${L}?`, certa: k * k, erradas: [L * k, k * (k + 1), k * (k - 1), 2 * k * k, L * L], x: `São ${k} termos de uma PA de razão 2: (1 + ${L}) × ${k} ÷ 2 = ${num(k * k)}. A soma dos n primeiros ímpares é sempre n².` };
  },
  pg: (s, n) => {
    if (n === 1) {
      const a = s.int(1, 6); const q = s.um([2, 3, 4, 5]);
      return { e: `Numa PG de termos positivos, o 1º termo é ${a} e o 4º é ${num(a * q ** 3)}. Qual é a razão?`, certa: q, erradas: [q ** 3, q + 1, q * 2, q ** 2 + 1, q + 3], x: `a₄ = a₁ · q³ → q³ = ${num(a * q ** 3)} ÷ ${a} = ${q ** 3} → q = ${q}.` };
    }
    if (n === 2) {
      const k = s.int(5, 9);
      return { e: `Todos têm 2 pais, 4 avós, 8 bisavós e assim por diante. Quantos antepassados há só na ${k}ª geração para trás?`, certa: 2 ** k, erradas: [2 * k, 2 ** (k - 1), 2 ** (k + 1), k * k, 2 ** k - 2], x: `É uma PG de primeiro termo 2 e razão 2: a${sub(k)} = 2 × 2${sup(k - 1)} = 2${sup(k)} = ${2 ** k}.` };
    }
    const [p, q] = s.outros([1, 2, 3, 4, 5, 6], 2).sort((a, b) => a - b) as [number, number]; const g = s.um([1, 2, 3]); const a = g * p * p; const b = g * q * q; const x = g * p * q;
    return { e: `Os números ${a}, x e ${b}, nessa ordem, formam uma PG de termos positivos. Qual é o valor de x?`, certa: x, erradas: [(a + b) / 2, a * b, b - a, x + 1, x * 2], x: `Na PG, o termo do meio ao quadrado é o produto dos vizinhos: x² = ${a} × ${b} = ${a * b} → x = ${x}. A média (${num((a + b) / 2)}) valeria numa PA.` };
  },
  afim: (s, n) => {
    if (n === 1) {
      const r = s.int(5, 20); const t = s.int(4, 15); const V = r * t + s.int(2, 20) * 10;
      return { e: `Uma caixa com ${num(V)} litros de água perde ${r} litros por minuto. Quantos litros restam depois de ${t} minutos?`, certa: V - r * t, erradas: [r * t, V - t, V - r, V + r * t, V - r * t + r], f: de('L'), x: `f(t) = ${num(V)} − ${r}t → f(${t}) = ${num(V)} − ${r * t} = ${num(V - r * t)}.` };
    }
    if (n === 2) {
      const m = s.int(5, 20); const c = s.int(5, 20); const q = s.int(10, 60); const F = m * q;
      return { e: `Uma confeitaria tem ${reais(F)} de custo fixo por mês e gasta ${reais(c)} por bolo, vendido a ${reais(c + m)}. Quantos bolos precisa vender no mês para não ter prejuízo?`, certa: q, erradas: [F / (c + m), F / c, q + 10, q * 2, q - 5], f: de('bolos'), x: `Cada bolo deixa ${c + m} − ${c} = ${m} reais. ${num(F)} ÷ ${m} = ${q} bolos.` };
    }
    const a = s.int(2, 6); const x0 = s.int(2, 9); const b = a * x0;
    return { e: `Para que valores de x a função f(x) = −${a}x + ${b} é positiva?`, certa: `x < ${x0}`, erradas: [`x > ${x0}`, `x < −${x0}`, `x > −${x0}`, `x > ${b}`], x: `−${a}x + ${b} > 0 → −${a}x > −${b}. Ao dividir por negativo, o sinal inverte: x < ${x0}.` };
  },
  quadratica: (s, n) => {
    if (n === 1) {
      const [p, q] = s.outros([1, 2, 3, 4, 5, 6, 7, 8, 9], 2).sort((a, b) => a - b) as [number, number];
      return { e: `A parábola y = x² − ${p + q}x + ${p * q} corta o eixo x nos pontos de abscissas`, certa: `${p} e ${q}`, erradas: [`−${q} e −${p}`, `−${p} e ${q}`, `${p} e ${q + 1}`, `0 e ${p + q}`], x: `São as raízes: soma ${p + q} e produto ${p * q}, ou seja, ${p} e ${q}.` };
    }
    if (n === 2) {
      const a = s.um([1, 2, 5]); const xv = s.int(2, 9); const b = 2 * a * xv;
      return { e: `Uma bola é chutada do chão e sua altura, em metros, após t segundos é h(t) = −${a === 1 ? '' : a}t² + ${b}t. Depois de quantos segundos ela volta ao chão?`, certa: 2 * xv, erradas: [xv, b, a * xv * xv, 2 * xv + 1, 2 * xv - 1], f: de('s'), x: `h = 0: t(−${a === 1 ? '' : a}t + ${b}) = 0 → t = 0 (o chute) ou t = ${b} ÷ ${a} = ${2 * xv} s. Em ${xv} s ela está no ponto mais alto.` };
    }
    const k = s.int(3, 15);
    return { e: `Com ${4 * k} m de tela, vai-se cercar um terreno retangular encostado num muro, usando a tela em três lados. Qual é a maior área possível?`, certa: 2 * k * k, erradas: [k * k, 4 * k * k, 3 * k * k, 2 * k, 2 * k * k - k], f: de('m²'), x: `Lados x, x e ${4 * k} − 2x. A = x(${4 * k} − 2x) = −2x² + ${4 * k}x, com vértice em x = ${k}. Área: ${k} × ${2 * k} = ${2 * k * k} m².` };
  },
  exponencial: (s, n) => {
    if (n === 1) {
      const [b, k] = s.um([[2, 4], [2, 5], [2, 6], [2, 7], [3, 3], [3, 4], [3, 5], [5, 3], [5, 4]] as const);
      return { e: `Resolva a equação ${b}ˣ = ${num(b ** k)}.`, certa: k, erradas: [b ** k / b, k + 1, k - 1, b * k, k + 2], f: (v) => `x = ${num(v)}`, x: `${num(b ** k)} = ${b}${sup(k)}. Bases iguais, expoentes iguais: x = ${k}.` };
    }
    if (n === 2) {
      const T = s.um([2, 3, 5, 6]); const k = s.int(3, 6); const N = s.int(1, 9) * 100;
      return { e: `Uma população de ${num(N)} bactérias dobra a cada ${T} horas. Em quantas horas chega a ${num(N * 2 ** k)}?`, certa: T * k, erradas: [2 ** k, k, T * (k - 1), T * (k + 1), T * 2 ** k], f: de('horas'), x: `Cresceu ${2 ** k} vezes, e ${2 ** k} = 2${sup(k)}: ${k} duplicações. ${k} × ${T} = ${T * k} horas.` };
    }
    const k = s.int(2, 6);
    return { e: `Qual é a solução de 2ˣ⁺¹ + 2ˣ = ${3 * 2 ** k}?`, certa: k, erradas: [k + 1, k - 1, k + 2, 3 * k, 2 ** k], f: (v) => `x = ${num(v)}`, x: `2ˣ em evidência: 2ˣ(2 + 1) = ${3 * 2 ** k} → 2ˣ = ${2 ** k} → x = ${k}.` };
  },
  logaritmo: (s, n) => {
    if (n === 1) {
      const [b, k] = s.um([[2, 2], [2, 3], [2, 4], [2, 5], [3, 2], [3, 3], [5, 2], [10, 2], [10, 3]] as const);
      return { e: `Calcule log${sub(b)} (1/${num(b ** k)}).`, certa: -k, erradas: [k, -k - 1, -b, -k - 2, k + 1], x: `1/${num(b ** k)} = ${b}⁻${sup(k)}, então o logaritmo é −${k}.` };
    }
    if (n === 2) {
      const a = s.int(2, 5); const d = s.int(2, 4);
      return { e: `O pH é o oposto do logaritmo decimal da concentração de íons H⁺. Quantas vezes essa concentração é maior numa solução de pH ${a} do que numa de pH ${a + d}?`, certa: 10 ** d, erradas: [d, d * 10, 10 ** (d - 1), 10 ** (d + 1), 2 ** d], f: de('vezes'), x: `As concentrações são 10⁻${sup(a)} e 10⁻${sup(a + d)}. A razão é 10${sup(d)} = ${num(10 ** d)}: cada unidade de pH vale 10 vezes.` };
    }
    const i = s.int(2, 5); const j = s.int(0, i - 1); const k = 2 ** i - 2 ** j;
    return { e: `Resolva log₂ x + log₂ (x − ${k}) = ${i + j}.`, certa: 2 ** i, erradas: [2 ** j, 2 ** (i + j), k, i + j, 2 ** i + 2], f: (v) => `x = ${num(v)}`, x: `log₂ [x(x − ${k})] = ${i + j} → x² − ${k}x − ${2 ** (i + j)} = 0. As raízes são ${2 ** i} e −${2 ** j}; o logaritmo pede x positivo: ${2 ** i}.` };
  },
  probabilidade: (s, n) => {
    if (n === 1) {
      const k = s.int(1, 4);
      return { e: `Lançando um dado comum, qual é a probabilidade de sair um número maior que ${k}?`, certa: fracao(6 - k, 6), erradas: [fracao(k, 6), fracao(5 - k, 6), fracao(7 - k, 6), `1/${6 - k}`, '1/6', '1/2', '1/4', '2/5'], x: `Servem ${6 - k} dos 6 resultados: ${Array.from({ length: 6 - k }, (_, i) => k + 1 + i).join(', ')}. Probabilidade: ${fracao(6 - k, 6)}.` };
    }
    if (n === 2) {
      const S = s.int(4, 10); const w = 6 - Math.abs(7 - S);
      return { e: `Lançando dois dados comuns, qual é a probabilidade de a soma ser ${S}?`, certa: fracao(w, 36), erradas: ['1/11', `${S}/36`, fracao(w + 1, 36), fracao(w - 1, 36), '1/12', '1/4'], x: `São 36 resultados possíveis, e ${w} têm soma ${S}: ${Array.from({ length: 6 }, (_, i) => i + 1).filter((d) => S - d >= 1 && S - d <= 6).map((d) => `${d}+${S - d}`).join(', ')}. ${w}/36${fracao(w, 36) === `${w}/36` ? '' : ` = ${fracao(w, 36)}`}.` };
    }
    const p = s.um([40, 50, 60, 80]); const r = s.um([10, 20, 30]); const q = r + s.int(1, 5) * 5;
    return { e: `Numa escola, ${p}% dos alunos fazem esporte, ${q}% fazem música e ${r}% fazem os dois. Sorteado um aluno que faz esporte, qual é a probabilidade de ele também fazer música?`, certa: fracao(r, p), erradas: [fracao(r, 100), fracao(q, 100), fracao(r, q), fracao(p, 100), fracao(r, p + q), fracao(q, p + q), fracao(p + q, 100), '3/5', '1/6'], x: `O sorteio é só entre os ${p}% do esporte, e ${r}% fazem os dois: ${r}/${p} = ${fracao(r, p)}.` };
  },
  combinatoria: (s, n) => {
    if (n === 1) {
      const k = s.um([3, 4]); const rep = s.int(0, 1) === 1; const sem = k === 3 ? 720 : 5040;
      return { e: `Quantas senhas de ${k} algarismos podem ser formadas ${rep ? 'se os algarismos podem se repetir' : 'com algarismos todos diferentes'}?`, certa: rep ? 10 ** k : sem, erradas: [rep ? sem : 10 ** k, 10 * k, comb(10, k), 9 ** k, 10 ** (k - 1)], x: rep ? `São 10 opções em cada posição: 10${sup(k)} = ${num(10 ** k)}.` : `As opções vão diminuindo: ${k === 3 ? '10 × 9 × 8' : '10 × 9 × 8 × 7'} = ${num(sem)}.` };
    }
    if (n === 2) {
      const w = s.um(['AMOR', 'LIVRO', 'PROVA', 'ESCOLA', 'CADERNO', 'TREM', 'NUVEM']); const k = w.length;
      return { e: `Quantos anagramas tem a palavra ${w}?`, certa: fat(k), erradas: [k * k, fat(k) / 2, fat(k - 1), 2 ** k, k], x: `São ${k} letras diferentes: ${k}! = ${num(fat(k))}.` };
    }
    const [w, a, b] = s.um([['BANANA', 3, 2], ['ARARA', 3, 2], ['CASACA', 3, 2], ['MACACO', 2, 2], ['BATATA', 3, 2]] as const); const N = fat(w.length); const r = N / (fat(a) * fat(b));
    return { e: `Quantos anagramas tem a palavra ${w}?`, certa: r, erradas: [N, N / 2, N / 6, r * 2, r / 2], x: `São ${w.length} letras, com uma repetida ${a} vezes e outra ${b}: ${w.length}! ÷ (${a}! × ${b}!) = ${num(N)} ÷ ${fat(a) * fat(b)} = ${num(r)}.` };
  },
  estatistica: (s, n) => {
    if (n === 1) {
      const m = s.int(1, 6); const o = s.outros([0, 1, 2, 3, 4, 5, 6, 7, 8].filter((x) => x !== m), 4); const v = s.outros([m, m, m, ...o], 7); const ord = [...v].sort((a, b) => a - b);
      return { e: `Os gols de um time em sete jogos foram ${v.join(', ')}. Qual é a moda?`, certa: m, erradas: [ord[3]!, ord[6]!, 3, ord[6]! - ord[0]!, o[0]!, o[1]!], x: `Moda é o valor que mais aparece: ${m}, três vezes.` };
    }
    if (n === 2) {
      const k = s.int(4, 9); const m = s.int(18, 26); const d = s.um([1, 2]); const r = m + (k + 1) * d;
      return { e: `A média das idades de ${k} jogadores é ${m} anos. Com a entrada de mais um, a média passa a ${m + d}. Qual é a idade de quem entrou?`, certa: r, erradas: [m + d, m + k * d, r + k, m + 2 * d, r + 1], f: de('anos'), x: `Soma antes: ${k} × ${m} = ${k * m}. Depois: ${k + 1} × ${m + d} = ${(k + 1) * (m + d)}. A diferença, ${r}, é a idade.` };
    }
    const a = s.int(1, 4); const m = s.int(10, 20); const v = s.outros([m - 2 * a, m - a, m, m + a, m + 2 * a], 5);
    return { e: `Qual é a variância dos valores ${v.join(', ')}?`, certa: 2 * a * a, erradas: [a * a, 10 * a * a, 2 * a, m, 4 * a * a], x: `Média ${m}. Os desvios ao quadrado somam ${10 * a * a}; divididos por 5 valores, ${2 * a * a}.` };
  },
  plana: (s, n) => {
    if (n === 1) {
      const [a, b] = [s.int(3, 9), s.int(2, 8)];
      return { e: `O piso de uma sala de ${a} m por ${b} m será coberto com cerâmicas quadradas de 50 cm de lado. Quantas são necessárias?`, certa: 4 * a * b, erradas: [a * b, 2 * a * b, 2 * (a + b), 5 * a * b, 4 * (a + b)], f: de('cerâmicas'), x: `Em 1 m² cabem 2 × 2 = 4 cerâmicas. A sala tem ${a * b} m²: ${4 * a * b} cerâmicas.` };
    }
    if (n === 2) {
      const a = s.um([1, 2]); const b = a + s.int(1, 3); const k = s.int(3, 9);
      return { e: `Uma estaca de ${a} m faz sombra de ${b} m. No mesmo instante, a sombra de um poste mede ${b * k} m. Qual é a altura do poste?`, certa: a * k, erradas: [b * k, a * k + b, b * k - a, a * k + 1, a * k * 2], f: de('m'), x: `Os triângulos são semelhantes: h/${b * k} = ${a}/${b} → h = ${a * k} m.` };
    }
    const k = s.int(2, 9);
    return { e: `Qual é a área de um triângulo equilátero de lado ${2 * k} cm?`, certa: `${k * k}√3 cm²`, erradas: [`${2 * k * k}√3 cm²`, `${k * k} cm²`, `${4 * k * k}√3 cm²`, `${2 * k * k} cm²`], x: `A = l²√3/4 = ${4 * k * k}√3 ÷ 4 = ${k * k}√3 cm².` };
  },
  trigonometria: (s, n) => {
    const [a, b, c] = s.um(TERNOS);
    if (n === 1) return { e: `Num triângulo retângulo de catetos ${a} e ${b} e hipotenusa ${c}, qual é o seno do ângulo oposto ao cateto ${a}?`, certa: `${a}/${c}`, erradas: [`${b}/${c}`, `${a}/${b}`, `${b}/${a}`, `${c}/${a}`], x: `Seno é cateto oposto sobre hipotenusa: ${a}/${c}. O ${b}/${c} é o cosseno e o ${a}/${b}, a tangente.` };
    if (n === 2) return { e: `Se x é um ângulo agudo e sen x = ${a}/${c}, quanto vale tg x?`, certa: `${a}/${b}`, erradas: [`${b}/${a}`, `${b}/${c}`, `${c - a}/${c}`, `${c}/${b}`], x: `cos² x = 1 − ${a * a}/${c * c} = ${b * b}/${c * c} → cos x = ${b}/${c}. tg x = sen x ÷ cos x = ${a}/${b}.` };
    const d = s.int(2, 12) * 4;
    return { e: `Uma pessoa vê o topo de uma torre sob um ângulo de 30°. Andando ${d} m em direção a ela, passa a vê-lo sob 60°. Qual é a altura da torre?`, certa: `${d / 2}√3 m`, erradas: [`${d}√3 m`, `${d} m`, `${d / 2} m`, `${d / 4}√3 m`], x: `O triângulo formado pelos dois pontos e o topo tem dois ângulos de 30°, então a distância do 2º ponto ao topo também é ${d} m. Altura: ${d} × sen 60° = ${d / 2}√3 m.` };
  },
  espacial: (s, n) => {
    if (n === 1) {
      const a = s.int(2, 12);
      return { e: `Quantos cm² de papel são necessários para cobrir todas as faces de um cubo de ${a} cm de aresta?`, certa: 6 * a * a, erradas: [a ** 3, 4 * a * a, a * a, 12 * a, 5 * a * a], f: de('cm²'), x: `São 6 faces de ${a} × ${a} = ${a * a} cm²: ${6 * a * a} cm².` };
    }
    if (n === 2) {
      const l = s.int(2, 10); const h = 3 * s.int(2, 6); const V = (l * l * h) / 3;
      return { e: `Uma pirâmide de base quadrada tem ${l} cm de lado da base e ${h} cm de altura. Qual é o seu volume?`, certa: V, erradas: [l * l * h, (l * l * h) / 2, l * h, (4 * l * h) / 3, V + l], f: de('cm³'), x: `V = área da base × altura ÷ 3 = ${l * l} × ${h} ÷ 3 = ${num(V)} cm³. Sem dividir por 3, seria o prisma.` };
    }
    const k = s.um([2, 3, 4, 5]); const r = s.int(1, 4);
    return { e: `Uma esfera de metal de ${k * r} cm de raio é derretida para fazer esferas de ${r} cm de raio. Quantas esferas são obtidas?`, certa: k ** 3, erradas: [k, k * k, 3 * k, 4 * k, k ** 3 - k], f: de('esferas'), x: `O raio é ${k} vezes maior, e o volume cresce com o cubo: ${k}³ = ${k ** 3}.` };
  },
};
