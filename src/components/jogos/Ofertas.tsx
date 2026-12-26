import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { atualizarOfertas, type EstadoJogos } from '../../lib/jogos';
import { ateQuando, desejoDaLoja, lerAlvo, naSteam, quandoFoi, reais, textoDoAlvo } from '../../lib/jogosTexto';
import { buscarNaSteam } from '../../lib/lojasDeJogos';
import { mostrarNumero } from '../../lib/numeros';
import type { Desejo, JogoAchado, JogoGratis } from '../../lib/rpc';
import { useTheme } from '../../theme';
import { Figura } from '../Desenho';
import { Esqueleto, Sheet, Text, TextField, Toque } from '../ui';
import { Arte, Barra, Cartao, Coracao, FotoDaLoja, Grande, Situacao, Titulo, Vazio } from './pecas';

type Aba = 'gratis' | 'promo' | 'lista';
const ABAS = [{ id: 'gratis', nome: 'De graça' }, { id: 'promo', nome: 'Promoções' }, { id: 'lista', nome: 'Minha lista' }] as const;
type Props = { e: EstadoJogos; onAbrir: (url: string) => void; onDesejo: (d: Desejo, por: boolean) => void };

/** De graça, promoções e a lista dele. Os preços vêm direto das lojas, com ou sem o PC. */
export function Ofertas({ e, onAbrir, onDesejo, noTopo, onAlvo }: Props & { /** O de graça que já está no topo. */ noTopo?: string; onAlvo: (d: Desejo) => void }) {
  const o = e.ofertas, [aba, setAba] = useState<Aba | null>(null), qual = aba ?? (o.gratis.length || !o.promocoes.length ? 'gratis' : 'promo');
  const semRede = o.velha && !e.buscando, denovo = <Grande titulo="Tentar de novo" icone="refresh-cw" neutro desligado={e.buscando} onPress={() => void atualizarOfertas(true)} style={{ alignSelf: 'stretch' }} />;
  return (
    <View style={styles.parte}>
      <Titulo texto="Promoções e grátis" />
      <Barra opcoes={ABAS} valor={qual} onChange={setAba} rotulo="Ofertas" />
      {semRede && o.em !== null && qual !== 'lista' ? <Situacao icone="globe" titulo="Sem falar com as lojas" texto={`Preços vistos ${quandoFoi(o.em)}.`}>{denovo}</Situacao> : null}
      {qual === 'lista' ? <MinhaLista e={e} onAbrir={onAbrir} onDesejo={onDesejo} onAlvo={onAlvo} />
        : o.em === null ? (semRede ? <Vazio arte={<Figura nome="globo" lado={76} />} titulo="Sem internet agora" texto="As ofertas voltam quando a conexão voltar.">{denovo}</Vazio> : <Cartao><Esqueleto linhas={4} /></Cartao>)
          : qual === 'gratis' ? <DeGraca e={e} noTopo={noTopo} onAbrir={onAbrir} /> : <Promocoes e={e} onAbrir={onAbrir} onDesejo={onDesejo} />}
    </View>
  );
}

function DeGraca({ e, noTopo, onAbrir }: Pick<Props, 'e' | 'onAbrir'> & { noTopo?: string }) {
  const { palette } = useTheme(), ja = e.ofertas.gratis.filter((g) => g.nome !== noTopo), depois = e.ofertas.emBreve;
  if (!ja.length && !depois.length) return <Vazio arte={<Arte nome="controle" lado={96} />} titulo={noTopo ? 'Só o do topo por enquanto' : 'Nada de graça agora'} texto="A Epic costuma trocar toda quinta." />;
  const um = (g: JogoGratis, breve: boolean) => (
    <Cartao key={g.url + g.nome} style={{ gap: 14 }}>
      <Toque escala={0.985} onPress={() => onAbrir(g.url)} accessibilityRole="link" style={styles.linha}>
        <FotoDaLoja url={g.imagem} style={{ width: 76, aspectRatio: 3 / 4, borderRadius: 12 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="subheading">{g.surpresa ? 'Presente surpresa' : g.nome}</Text>
          <Text variant="caption">{breve ? `De graça a partir de ${ateQuando(g.inicio)}` : `Até ${ateQuando(g.fim)}`}</Text>
          {g.de ? <Text variant="caption" color={palette.textMuted} style={styles.riscado}>{reais(g.de)}</Text> : null}
        </View>
      </Toque>
      {breve ? null : <Grande titulo="Pegar de graça" icone="gift" neutro onPress={() => onAbrir(g.url)} rotulo={`Pegar ${g.nome} de graça`} />}
    </Cartao>
  );
  return <>{ja.map((g) => um(g, false))}{depois.map((g) => um(g, true))}</>;
}

function Promocoes({ e, onAbrir, onDesejo }: Props) {
  const { palette } = useTheme(), { width, fontScale } = useWindowDimensions(), [todas, setTodas] = useState(false);
  const l = e.ofertas.promocoes, mostra = todas ? l : l.slice(0, 8), lado = fontScale > 1.2 || width < 340 ? width - 32 : (width - 32 - 12) / 2;
  if (!l.length) return <Vazio arte={<Figura nome="sacola" lado={76} />} titulo="Nenhuma promoção boa agora" texto="Só aparecem as de 30% para cima." />;
  return (
    <>
      <View style={styles.grade}>
        {mostra.map((x) => {
          const ligado = !!x.appid && e.desejos.some((d) => d.appid === x.appid);
          return (
            <Cartao key={x.nome} style={{ width: lado, padding: 0, overflow: 'hidden' }}>
              <Toque escala={0.985} onPress={() => onAbrir(naSteam(x))} accessibilityRole="link" accessibilityLabel={`${x.nome}, ${reais(x.preco)}, ${x.desconto}% mais barato. Ver na Steam`}>
                <FotoDaLoja url={x.imagem} style={{ width: '100%', aspectRatio: 460 / 215 }} />
                <View style={{ padding: 12, paddingBottom: 6, gap: 2 }}>
                  <Text variant="label">{x.nome}</Text>
                  {x.ate ? <Text variant="micro">{`Até ${ateQuando(x.ate)}`}</Text> : null}
                </View>
              </Toque>
              <View style={styles.pe}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{reais(x.preco)}</Text>
                  {x.de ? <Text variant="micro" style={styles.riscado}>{reais(x.de)}</Text> : null}
                </View>
                {x.appid ? <Coracao ligado={ligado} nome={x.nome} onPress={() => onDesejo(desejoDaLoja({ ...x, appid: x.appid! }), !ligado)} /> : null}
              </View>
              <View style={[styles.selo, { backgroundColor: palette.claro ? '#fff' : '#101216' }]} pointerEvents="none"><Text variant="label" maxFontSizeMultiplier={1.3}>{`-${x.desconto}%`}</Text></View>
            </Cartao>
          );
        })}
      </View>
      {l.length > mostra.length ? <Grande titulo={`Ver todas as ${l.length}`} neutro onPress={() => setTodas(true)} /> : null}
    </>
  );
}

function MinhaLista({ e, onAbrir, onDesejo, onAlvo }: Props & { onAlvo: (d: Desejo) => void }) {
  const { palette } = useTheme(), [termo, setTermo] = useState(''), [achou, setAchou] = useState<JogoAchado[] | 'procurando' | 'falhou' | null>(null), vez = useRef(0);
  useEffect(() => {
    const minha = ++vez.current, t = termo.trim();
    if (t.length < 2) { setAchou(null); return; }
    setAchou('procurando');
    const espera = setTimeout(() => { buscarNaSteam(t).then((l) => { if (minha === vez.current) setAchou(l.slice(0, 6)); }, () => { if (minha === vez.current) setAchou('falhou'); }); }, 400);
    return () => { clearTimeout(espera); vez.current++; };
  }, [termo]);
  const tem = (id: number) => e.desejos.some((d) => d.appid === id);
  const nota = (t: string) => <Text variant="body" color={palette.textMuted} style={{ textAlign: 'center', paddingVertical: 8 }}>{t}</Text>;
  return (
    <>
      <TextField value={termo} onChangeText={setTermo} placeholder="Procurar um jogo na Steam" accessibilityLabel="Procurar um jogo na Steam" maxLength={60} returnKeyType="search" style={{ minHeight: 50 }} />
      {achou === 'procurando' ? nota('Procurando…') : achou === 'falhou' ? nota('Não consegui falar com a Steam. Tente de novo.') : achou ? (achou.length ? achou.map((x) => (
        <Cartao key={x.appid} style={styles.linha}>
          <FotoDaLoja url={x.imagem} style={styles.miniatura} />
          <View style={{ flex: 1, gap: 2 }}><Text variant="bodyStrong">{x.nome}</Text><Text variant="caption">{x.preco === null ? 'Sem preço' : reais(x.preco)}</Text></View>
          <Coracao ligado={tem(x.appid)} nome={x.nome} onPress={() => onDesejo({ ...desejoDaLoja({ ...x, preco: x.preco ?? 0 }), preco: x.preco }, !tem(x.appid))} />
        </Cartao>
      )) : nota('Não achei nenhum com esse nome.')) : e.desejos.length ? e.desejos.map((d) => (
        <Cartao key={d.appid} style={{ gap: 12 }}>
          <View style={styles.linha}>
            <Toque escala={0.985} onPress={() => onAbrir(naSteam(d))} accessibilityRole="link" accessibilityLabel={`${d.nome}, ${d.preco === null ? 'sem preço' : reais(d.preco)}. Ver na Steam`} style={[styles.linha, { flex: 1, minHeight: 48 }]}>
              <FotoDaLoja url={d.imagem} style={styles.miniatura} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">{d.nome}</Text>
                <Text variant="caption">{d.preco === null ? 'Sem preço' : reais(d.preco)}{d.desconto ? `, ${d.desconto}% mais barato` : ''}</Text>
              </View>
            </Toque>
            <Coracao ligado nome={d.nome} onPress={() => onDesejo(d, false)} />
          </View>
          <Grande titulo={textoDoAlvo(d)} icone="bell" neutro onPress={() => onAlvo(d)} />
        </Cartao>
      )) : <Vazio arte={<Figura nome="sacola" lado={76} />} titulo="Sua lista está vazia" texto="Toque no coração de um jogo e eu aviso quando ele baixar." />}
    </>
  );
}

/** Até que preço avisar. Vazio vale: qualquer desconto. */
export function FolhaDoAlvo({ desejo, onFechar, onGuardar }: { desejo: Desejo | null; onFechar: () => void; onGuardar: (d: Desejo) => void }) {
  const [texto, setTexto] = useState(''), [ultimo, setUltimo] = useState(desejo);
  if (desejo && desejo !== ultimo) { setUltimo(desejo); setTexto(desejo.alvo ? mostrarNumero(desejo.alvo) : ''); }
  const alvo = lerAlvo(texto);
  return (
    <Sheet visivel={!!desejo} onFechar={onFechar} titulo={ultimo?.nome}>
      <View style={{ gap: 14 }}>
        <TextField rotulo="Avisar quando custar até" value={texto} onChangeText={setTexto} placeholder="Qualquer desconto" keyboardType="decimal-pad" maxLength={8} erro={alvo === undefined ? 'Escreva só o valor, como 50.' : null} style={{ minHeight: 50 }} />
        <Grande titulo="Guardar" desligado={alvo === undefined} onPress={() => { if (desejo && alvo !== undefined) onGuardar({ ...desejo, alvo }); }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  parte: { gap: 14 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  pe: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, paddingTop: 4, marginTop: 'auto' },
  selo: { position: 'absolute', top: 8, left: 8, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 3 },
  riscado: { textDecorationLine: 'line-through' },
  miniatura: { width: 88, aspectRatio: 460 / 215, borderRadius: 10 },
});
