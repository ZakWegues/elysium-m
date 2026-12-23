import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { lerLugares, lugaresSalvos, procurarCidade, tirarLugar, type Lugares } from '../../lib/clima';
import type { Pairing } from '../../lib/pairing';
import { mesmoLugar, type Lugar } from '../../lib/tempo';
import { IconButton, ListRow, SectionHeader, Sheet, Text, TextField } from '../ui';

/**
 * 22/12: os lugares do clima (o dono: "poder trocar facilmente a minha localização, deixar algum
 * outro endereço salvo"). Tocar num salvo troca na hora; procurar um novo já deixa salvo. A lista é a
 * mesma no PC.
 */
export function LugaresDoClima({ pairing, visivel, onFechar, onUsar }: { pairing: Pairing; visivel: boolean; onFechar: () => void; onUsar: (l: Lugar) => void }) {
  const [ls, setLs] = useState<Lugares>({ atual: null, salvos: [] });
  const [nome, setNome] = useState('');
  const [achados, setAchados] = useState<Lugar[] | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (!visivel) return;
    setNome('');
    void lugaresSalvos().then(setLs).then(() => lerLugares(pairing)).then(setLs);
  }, [visivel, pairing]);

  // Procura enquanto escreve, com uma pausa para não consultar a cada letra.
  useEffect(() => {
    setAchados(null); setFalhou(false);
    if (nome.trim().length < 3) return;
    let vale = true;
    const t = setTimeout(() => {
      procurarCidade(nome).then((x) => { if (vale) setAchados(x); }, () => { if (vale) setFalhou(true); });
    }, 400);
    return () => { vale = false; clearTimeout(t); };
  }, [nome]);

  return (
    <Sheet visivel={visivel} onFechar={onFechar} titulo="Lugares">
      <View style={{ gap: 12, paddingHorizontal: 4 }}>
        <TextField value={nome} onChangeText={setNome} placeholder="Procurar bairro ou cidade" accessibilityLabel="Procurar bairro ou cidade" autoCorrect={false} maxLength={60} returnKeyType="search" />
        {nome.trim().length >= 3 ? (
          <View>
            {achados?.map((l, i) => (
              <ListRow key={`${l.lat},${l.lon}`} icone="plus" area="clima" titulo={l.cidade} detalhe={l.regiao} divisor={i > 0} onPress={() => onUsar(l)} />
            ))}
            {achados?.length === 0 ? <Text variant="caption">Não achei. Confira o nome ou tente o bairro vizinho.</Text> : null}
            {falhou ? <Text variant="caption">Sem internet para procurar.</Text> : null}
            {!achados && !falhou ? <Text variant="caption">Procurando…</Text> : null}
          </View>
        ) : ls.salvos.length ? (
          <View>
            <SectionHeader titulo="Salvos" />
            {ls.salvos.map((l, i) => {
              const atual = !!ls.atual && mesmoLugar(l, ls.atual);
              return (
                <ListRow key={`${l.lat},${l.lon}`} icone="map-pin" area="clima" titulo={l.cidade} detalhe={l.regiao} divisor={i > 0} acessorio="check" ligado={atual}
                  onPress={() => (atual ? onFechar() : onUsar(l))}
                  direita={atual ? undefined : <IconButton icone="x" tamanho={17} rotulo={`Tirar ${l.cidade} dos salvos`} onPress={() => { void tirarLugar(l).then(setLs); }} />} />
              );
            })}
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}
