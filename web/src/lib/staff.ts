export type VoceCalendario = {
  tipo: 'incarico' | 'tribu' | 'formazione' | 'turno'
  titolo: string
  dal: string | null
  al: string | null
  ora?: string
  luogo?: string | null
  colore?: string
  fatto?: boolean
}

export function voceCalendario(tipo: VoceCalendario['tipo'], titolo: string, dal: string | null, al: string | null): VoceCalendario {
  return { tipo, titolo, dal: dal?.slice(0, 10) ?? null, al: al?.slice(0, 10) ?? null }
}

export type Domanda = { id: string; testo: string; tipo: 'voto' | 'scelta' | 'testo'; opzioni?: string[] }

/** Riassunto delle risposte a una domanda: media per i voti, conteggi per le scelte, elenco per i testi. */
export function riassuntoDomanda(d: Domanda, risposte: Record<string, unknown>[]) {
  const valori = risposte.map((r) => r[d.id]).filter((v) => v !== undefined && v !== null && v !== '')
  if (d.tipo === 'voto') {
    const numeri = valori.map(Number).filter((n) => !Number.isNaN(n))
    const media = numeri.length ? Math.round((numeri.reduce((s, n) => s + n, 0) / numeri.length) * 10) / 10 : null
    return { tipo: 'voto' as const, risposte: numeri.length, media }
  }
  if (d.tipo === 'scelta') {
    const conteggi = Object.fromEntries((d.opzioni ?? []).map((o) => [o, 0])) as Record<string, number>
    for (const v of valori) conteggi[String(v)] = (conteggi[String(v)] ?? 0) + 1
    return { tipo: 'scelta' as const, risposte: valori.length, conteggi }
  }
  return { tipo: 'testo' as const, risposte: valori.length, testi: valori.map(String) }
}

/** Domande del feedback di fine settimana, pronte da usare. */
export const FEEDBACK_SETTIMANA: Domanda[] = [
  { id: 'voto', testo: 'Come è andata la settimana per tuo figlio?', tipo: 'voto' },
  { id: 'animatori', testo: 'Come valuti gli animatori?', tipo: 'voto' },
  { id: 'organizzazione', testo: 'Come valuti l’organizzazione (ingresso, pasti, comunicazioni)?', tipo: 'voto' },
  { id: 'piaciuto', testo: 'Cosa è piaciuto di più?', tipo: 'testo' },
  { id: 'migliorare', testo: 'Cosa possiamo migliorare?', tipo: 'testo' },
]

/** "Fai l'animatore" è per chi frequenta almeno la 1ª superiore: per l'estate dell'anno A, nati entro l'anno A-15. */
export function annoNascitaMassimoAnimatore(annoEstate: number) {
  return annoEstate - 15
}
export function puoFareAnimatore(dataNascita: string, annoEstate: number) {
  return Number(dataNascita.slice(0, 4)) <= annoNascitaMassimoAnimatore(annoEstate)
}
