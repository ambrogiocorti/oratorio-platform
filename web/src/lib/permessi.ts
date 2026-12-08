/** Codici dei permessi: devono coincidere con la tabella public.permessi. */
export const PERMESSI = [
  'configurazione.gestisci',
  'ruoli.gestisci',
  'persone.leggi',
  'iscrizioni.gestisci',
  'pagamenti.gestisci',
  'dati_sanitari.leggi',
  'tribu.gestisci',
  'presenze.registra',
  'pasti.leggi',
  'bar.cassa',
  'bar.gestisci',
  'classifica.gestisci',
  'animatori.gestisci',
  'catechismo.gestisci',
  'catechismo.gruppo',
  'avvisi.gestisci',
  'emergenza.contatta',
  'moduli.gestisci',
  'animatori.note',
  'volontari.gestisci',
  'smarriti.gestisci',
  'sondaggi.gestisci',
  'privacy.gestisci',
] as const

export type Permesso = (typeof PERMESSI)[number]

/** true se l'utente ha almeno uno dei permessi richiesti (nessun requisito = tutti). */
export function puo(miei: ReadonlySet<string>, richiesti?: readonly Permesso[]): boolean {
  if (!richiesti || richiesti.length === 0) return true
  return richiesti.some((p) => miei.has(p))
}
