import { COLORI_SQUADRE } from './formato'
import type { Punteggio, Tribu } from './tipi'

export type Periodo = 'oggi' | 'settimana' | 'tutto'
export type RigaClassifica = { chiave: string; nome: string; colore: string; punti: number }

/**
 * Classifica generale (per squadra, sommando tutte le fasce) oppure delle tribù di una fascia,
 * nel periodo scelto. Ordinata dal primo all'ultimo; a parità, ordine alfabetico.
 */
export function classificaPer(
  punteggi: Punteggio[],
  tribu: Tribu[],
  { periodo, oggi, settimana, fascia }: { periodo: Periodo; oggi: string; settimana?: { data_inizio: string; data_fine: string }; fascia: string | null },
): RigaClassifica[] {
  const nelPeriodo = (d: string) =>
    periodo === 'tutto' ? true : periodo === 'oggi' ? d === oggi : !!settimana && d >= settimana.data_inizio && d <= settimana.data_fine
  const perTribu = new Map(tribu.map((t) => [t.id, t]))
  const somme = new Map<string, number>()
  let righe: RigaClassifica[]
  if (fascia === null) {
    for (const s of Object.keys(COLORI_SQUADRE)) somme.set(s, 0)
    for (const p of punteggi) {
      const t = perTribu.get(p.tribu_id)
      if (t && nelPeriodo(p.data)) somme.set(t.squadra, (somme.get(t.squadra) ?? 0) + p.punti)
    }
    righe = [...somme].map(([s, punti]) => ({ chiave: s, nome: COLORI_SQUADRE[s]?.nome ?? s, colore: COLORI_SQUADRE[s]?.colore ?? '#888', punti }))
  } else {
    const della = tribu.filter((t) => t.fascia_id === fascia)
    for (const t of della) somme.set(t.id, 0)
    for (const p of punteggi) if (somme.has(p.tribu_id) && nelPeriodo(p.data)) somme.set(p.tribu_id, somme.get(p.tribu_id)! + p.punti)
    righe = della.map((t) => ({
      chiave: t.id, nome: `${t.nome}${t.sesso ? ` (${t.sesso})` : ''}`, colore: COLORI_SQUADRE[t.squadra]?.colore ?? '#888', punti: somme.get(t.id) ?? 0,
    }))
  }
  return righe.sort((a, b) => b.punti - a.punti || a.nome.localeCompare(b.nome))
}
