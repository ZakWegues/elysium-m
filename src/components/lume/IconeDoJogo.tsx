import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text } from 'react-native-svg';
import type { JOGOS_DO_LUME } from '../../lib/lumeRegras';

type Jogo = (typeof JOGOS_DO_LUME)[number];
const CORES: Record<Jogo, readonly [string, string]> = {
  Xadrez: ['#FFF1D6', '#C99A5B'], Damas: ['#FF8A7A', '#C6283F'], 'Jogo da velha': ['#8FC7FF', '#2F6FE0'], '2048': ['#FFD37A', '#EE8A2C'], Sudoku: ['#FFFFFF', '#C9D6F2'],
  'Campo minado': ['#7D86A6', '#262C45'], Termo: ['#7BE0A6', '#1F9E68'], Pôquer: ['#FFFFFF', '#D5D9E6'], GeoGuessr: ['#8FE0FF', '#1E7FCB'],
};
const letra = (x: number, y: number, t: string, cor: string, tam: number) => <Text key={`${x}${y}`} x={x} y={y} fontSize={tam} fontWeight="bold" fill={cor} textAnchor="middle">{t}</Text>;

/** Um desenho pequeno de cada jogo, com volume. */
export function IconeDoJogo({ jogo, tamanho = 32 }: { jogo: Jogo; tamanho?: number }) {
  const id = `jogo${Object.keys(CORES).indexOf(jogo)}`, tinta = `url(#${id})`, [a, b] = CORES[jogo];
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 40 40">
      <Defs><LinearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></LinearGradient></Defs>
      {jogo === 'Xadrez' ? <G fill={tinta} stroke="#7A5630" strokeWidth={1.2} strokeLinejoin="round"><Path d="M15.5 18h9c0 6 2 9 4.5 12h-18c2.5-3 4.5-6 4.5-12z" /><Circle cx={20} cy={11} r={6.5} /><Rect x={12.5} y={16.5} width={15} height={3.6} rx={1.8} /><Rect x={8.5} y={29.5} width={23} height={6} rx={2.5} /></G>
        : jogo === 'Damas' ? <G stroke="#7E1226" strokeWidth={1}><Path d="M5 25v5c0 4 6.7 6.5 15 6.5S35 34 35 30v-5z" fill="#8E1A30" /><Ellipse cx={20} cy={25} rx={15} ry={6.5} fill={tinta} /><Path d="M5 14v5c0 4 6.7 6.5 15 6.5S35 23 35 19v-5z" fill="#A82038" /><Ellipse cx={20} cy={14} rx={15} ry={6.5} fill={tinta} /><Ellipse cx={20} cy={14} rx={9} ry={3.6} fill="none" stroke="#FFFFFF80" /></G>
          : jogo === 'Jogo da velha' ? <G fill="none" strokeLinecap="round"><Path d="M15 5v30M26 5v30M5 15h30M5 26h30" stroke={tinta} strokeWidth={3.2} /><Path d="M6.5 6.5l5 5M11.5 6.5l-5 5M28.5 28.5l5 5M33.5 28.5l-5 5" stroke="#FFC46B" strokeWidth={2.8} /><Circle cx={20.5} cy={20.5} r={3} stroke="#FF8FA8" strokeWidth={2.6} /></G>
            : jogo === '2048' ? <><Rect x={4} y={6} width={32} height={31} rx={7} fill="#B35E12" /><Rect x={4} y={3.5} width={32} height={31} rx={7} fill={tinta} />{letra(20, 23, '2048', '#FFFFFF', 11.5)}</>
              : jogo === 'Sudoku' ? <><Rect x={4} y={4} width={32} height={33} rx={6} fill="#7F8FB8" /><Rect x={4} y={3} width={32} height={32} rx={6} fill={tinta} /><Path d="M14.7 4v30M25.3 4v30M5 13.7h30M5 24.3h30" stroke="#8796BE" strokeWidth={1.3} />{letra(9.5, 11.8, '5', '#2F6FE0', 8.5)}{letra(20, 22, '9', '#E0563F', 8.5)}{letra(30.5, 32.4, '3', '#1F9E68', 8.5)}</>
                : jogo === 'Campo minado' ? <><Path d="M24 11c1-5 5-6 8-4" stroke="#C99A5B" strokeWidth={2.4} fill="none" strokeLinecap="round" /><Circle cx={33} cy={7} r={3} fill="#FFC23D" /><Rect x={19} y={9} width={8} height={6} rx={2} fill="#4A5273" transform="rotate(25 23 12)" /><Circle cx={18} cy={23.5} r={13} fill={tinta} stroke="#B9C2E6" strokeWidth={0.8} /><Ellipse cx={13} cy={18} rx={4} ry={2.6} fill="#FFFFFF70" transform="rotate(-35 13 18)" /></>
                  : jogo === 'Termo' ? <><Rect x={2} y={12} width={11} height={17} rx={3.5} fill={tinta} /><Rect x={14.5} y={12} width={11} height={17} rx={3.5} fill="#F0B23A" /><Rect x={27} y={12} width={11} height={17} rx={3.5} fill="#6F7794" />{letra(7.5, 24.5, 'S', '#FFFFFF', 11)}{letra(20, 24.5, 'I', '#FFFFFF', 11)}{letra(32.5, 24.5, 'M', '#FFFFFF', 11)}</>
                    : jogo === 'Pôquer' ? <><Rect x={5} y={6} width={19} height={27} rx={4} fill="#E0563F" transform="rotate(-12 14 20)" /><Rect x={14} y={6} width={20} height={28} rx={4} fill={tinta} stroke="#8D94AD" strokeWidth={0.8} transform="rotate(8 24 20)" /><Path d="M24.5 12c3 4 6.5 6 6.5 9.2 0 3-3.3 4-5.3 2.2l1 4h-4.4l1-4c-2 1.8-5.3.8-5.3-2.2 0-3.2 3.5-5.2 6.5-9.2z" fill="#20263F" /></>
                      : <><Circle cx={18} cy={22} r={14} fill={tinta} /><Path d="M9 14c4-3 7-1 7 2s-4 3-4 6-3 3-6 1c-.500-4 .500-7 3-9zM20 26c3-2 7-1 9 1-1.5 4-5 7-8.5 8-2-3-2.5-7-.500-9z" fill="#5CCB7A" /><Path d="M28 3c5 0 8 3.5 8 7.8C36 16 28 23 28 23s-8-7-8-12.2C20 6.5 23 3 28 3z" fill="#F0483E" stroke="#FFFFFF" strokeWidth={1.2} /><Circle cx={28} cy={10.8} r={3} fill="#FFFFFF" /></>}
    </Svg>
  );
}
