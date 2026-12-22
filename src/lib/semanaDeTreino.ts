/** De segunda a domingo desta semana: em quais dias houve treino e qual é hoje. Pura. */
export function diasTreinados(historico: readonly { inicio: number }[], agora: number): { treinou: boolean; hoje: boolean }[] {
  const hoje = new Date(agora);
  const doDia = (hoje.getDay() + 6) % 7;
  const chave = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const feitos = new Set(historico.map((h) => chave(new Date(h.inicio))));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - doDia + i);
    return { treinou: feitos.has(chave(d)), hoje: i === doDia };
  });
}
