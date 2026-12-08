/**
 * Anteprima del costo di un'iscrizione, con le stesse regole della funzione
 * SQL public.costo_iscrizione (che resta la fonte di verità).
 */
export type RegolePrezzi = {
  prezzo_settimana: number
  prezzo_mezza_giornata: number
  sconto_fratelli: number
  sconto_per_settimana: boolean
}

export type SceltaSettimana = { settimana_id: string; mezza_giornata: boolean; in_attesa?: boolean }

export type IscrizionePreventivo = {
  settimane: SceltaSettimana[]
  prezziAttivita: number[]
}

export type Preventivo = { settimane: number; attivita: number; sconto: number; totale: number }

const somma = (v: number[]) => v.reduce((a, b) => a + b, 0)

/**
 * @param fratelliPrima settimane dei fratelli iscritti prima (stessa estate); vuoto = primo figlio
 */
export function preventivo(
  r: RegolePrezzi,
  isc: IscrizionePreventivo,
  fratelliPrima: SceltaSettimana[][] = [],
): Preventivo {
  const valide = isc.settimane.filter((s) => !s.in_attesa)
  const settimane = somma(valide.map((s) => Number(s.mezza_giornata ? r.prezzo_mezza_giornata : r.prezzo_settimana)))
  const attivita = somma(isc.prezziAttivita.map(Number))
  let sconto = 0
  if (fratelliPrima.length > 0) {
    if (r.sconto_per_settimana) {
      const loro = new Set(fratelliPrima.flat().filter((s) => !s.in_attesa).map((s) => s.settimana_id))
      sconto = Number(r.sconto_fratelli) * valide.filter((s) => loro.has(s.settimana_id)).length
    } else {
      sconto = Number(r.sconto_fratelli)
    }
  }
  sconto = Math.min(sconto, settimane + attivita)
  return { settimane, attivita, sconto, totale: Math.max(settimane + attivita - sconto, 0) }
}
