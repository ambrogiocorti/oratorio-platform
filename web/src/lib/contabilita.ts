import type { Pagamento } from './tipi'

/** Pagamenti che contano per il centro estivo: escluse le ricariche del bar. */
export function pagamentiCentroEstivo<T extends Pick<Pagamento, 'causale'>>(pagamenti: T[]): T[] {
  return pagamenti.filter((p) => !p.causale.toLowerCase().startsWith('bar'))
}

/** Riepilogo per mese e metodo, per la contabilità. */
export function riepilogoMensile(pagamenti: Pick<Pagamento, 'pagato_il' | 'metodo' | 'importo'>[]) {
  const mappa = new Map<string, Map<string, number>>()
  for (const p of pagamenti) {
    const mese = p.pagato_il.slice(0, 7)
    const m = mappa.get(mese) ?? new Map<string, number>()
    m.set(p.metodo, Math.round(((m.get(p.metodo) ?? 0) + Number(p.importo)) * 100) / 100)
    mappa.set(mese, m)
  }
  return [...mappa.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mese, m]) => ({ mese, perMetodo: Object.fromEntries(m) as Record<string, number> }))
}
