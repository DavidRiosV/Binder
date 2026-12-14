// Valor de las cartas con el precio de Cardmarket (tendencia, en euros).

export function binderValue(slots) {
  let owned = 0; let complete = 0; let priced = 0; let cards = 0;
  for (const s of slots) {
    if (s.kind !== 'card') continue;
    cards++;
    if (s.price_eur == null) continue;
    const p = Number(s.price_eur);
    priced++;
    complete += p;
    if (s.owned) owned += p;
  }
  const r = (n) => Math.round(n * 100) / 100;
  return { owned: r(owned), complete: r(complete), priced, cards };
}

const fmt = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

export function formatEur(n) {
  return n == null ? '—' : fmt.format(n).replace(/ /g, ' ');
}
