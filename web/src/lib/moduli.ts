import type { FirmaModulo, Modulo } from './tipi'

/**
 * Per un ragazzo: l'ultima firma valida di ogni modulo e quanti obbligatori mancano.
 * Una firma di una versione vecchia non basta (il testo è cambiato).
 */
export function statoModuli(moduli: Modulo[], firme: FirmaModulo[], ragazzoId: string) {
  const mappa = new Map<string, FirmaModulo & { aggiornata: boolean }>()
  for (const m of moduli) {
    const sue = firme
      .filter((f) => f.modulo_id === m.id && f.ragazzo_id === ragazzoId && !f.revocata_at)
      .sort((a, b) => b.versione - a.versione)
    if (sue[0]) mappa.set(m.id, { ...sue[0], aggiornata: sue[0].versione === m.versione })
  }
  const mancantiObbligatori = moduli.filter((m) => m.attivo && m.obbligatorio && !mappa.get(m.id)?.aggiornata).length
  return { firme: mappa, mancantiObbligatori }
}
