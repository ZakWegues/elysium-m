import Feather from '@expo/vector-icons/Feather';
import { ReactNode, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme';
import { raioDe } from '../../theme/tokens';
import { Button } from './Button';
import { Text } from './Text';
import { Toque } from './Toque';

/**
 * 20/12 (sistema de design) — a folha que sobe de baixo: menus ⋯, escolhas curtas e confirmações.
 * Fica no lugar do `Alert` com três ou mais botões e do `GlassModal` para escolha rápida (o
 * `GlassModal` fica para conteúdo). Toque fora ou voltar fecha.
 */
export function Sheet({ visivel, onFechar, titulo, children }: { visivel: boolean; onFechar: () => void; titulo?: string; children: ReactNode }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={onFechar} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: palette.glassBackdrop }} onPress={onFechar} accessibilityRole="button" accessibilityLabel="Fechar" />
        <View style={{ backgroundColor: palette.surface, borderTopLeftRadius: raioDe.folha, borderTopRightRadius: raioDe.folha, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 16, maxHeight: '85%', borderWidth: 1, borderColor: palette.border, borderBottomWidth: 0 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: palette.selecaoBorda, marginBottom: 10 }} />
          {titulo ? <Text variant="subheading" style={{ marginBottom: 8, paddingHorizontal: 4 }} accessibilityRole="header">{titulo}</Text> : null}
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export type OpcaoDaFolha = { rotulo: string; icone?: keyof typeof Feather.glyphMap; perigo?: boolean; detalhe?: string; onPress: () => void };

/** O menu ⋯: uma lista de ações numa folha. Escolher fecha. */
export function ActionSheet({ visivel, onFechar, titulo, opcoes }: { visivel: boolean; onFechar: () => void; titulo?: string; opcoes: OpcaoDaFolha[] }) {
  const { palette } = useTheme();
  return (
    <Sheet visivel={visivel} onFechar={onFechar} titulo={titulo}>
      {opcoes.map((o, i) => (
        <Toque key={o.rotulo} escala={0.985} onPress={() => { onFechar(); setTimeout(o.onPress, 180); }} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 4, borderTopWidth: i ? 1 : 0, borderTopColor: palette.divisor }}>
          {o.icone && <Feather name={o.icone} size={19} color={o.perigo ? palette.error : palette.textMuted} />}
          <View style={{ flex: 1 }}>
            <Text variant="body" color={o.perigo ? palette.error : palette.text}>{o.rotulo}</Text>
            {o.detalhe ? <Text variant="caption">{o.detalhe}</Text> : null}
          </View>
        </Toque>
      ))}
    </Sheet>
  );
}

/**
 * Confirmar algo que não volta (descartar treino, desparear). Uma confirmação só por fluxo; o
 * botão vermelho é só para destruir.
 */
export function ConfirmDialog({ visivel, titulo, texto, confirmar, onConfirmar, onCancelar, cancelar = 'Cancelar', perigo = true }: {
  visivel: boolean; titulo: string; texto?: string; confirmar: string; onConfirmar: () => void; onCancelar: () => void; cancelar?: string; perigo?: boolean;
}) {
  const { palette } = useTheme();
  // Enquanto a folha desce, segura o último texto: quem chama já limpou o dele.
  const [ultimo, setUltimo] = useState({ titulo, texto, confirmar, perigo });
  if (visivel && (ultimo.titulo !== titulo || ultimo.texto !== texto || ultimo.confirmar !== confirmar || ultimo.perigo !== perigo)) setUltimo({ titulo, texto, confirmar, perigo });
  if (!visivel) ({ titulo, texto, confirmar, perigo } = ultimo);
  return (
    <Sheet visivel={visivel} onFechar={onCancelar} titulo={titulo}>
      {texto ? <Text variant="body" color={palette.textMuted} style={{ paddingHorizontal: 4, marginBottom: 16 }}>{texto}</Text> : null}
      <View style={{ gap: 8 }}>
        <Button title={confirmar} variant={perigo ? 'perigo' : 'primary'} size="g" largo onPress={() => { onCancelar(); onConfirmar(); }} />
        <Button title={cancelar} variant="secondary" size="g" largo onPress={onCancelar} />
      </View>
    </Sheet>
  );
}
