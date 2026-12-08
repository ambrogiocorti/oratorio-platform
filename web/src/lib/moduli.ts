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

// ---------------------------------------------------------------------
// Domande stile Google Forms
// ---------------------------------------------------------------------
export type TipoCampo = 'breve' | 'paragrafo' | 'scelta' | 'caselle' | 'tendina' | 'data' | 'si_no' | 'accetto' | 'titolo'
export type Campo = { id: string; tipo: TipoCampo; etichetta: string; descrizione?: string; obbligatorio?: boolean; opzioni?: string[] }
export type Risposte = Record<string, string | boolean | string[] | null>

export const TIPI_CAMPO: Record<TipoCampo, string> = {
  breve: 'Risposta breve', paragrafo: 'Paragrafo', scelta: 'Scelta multipla', caselle: 'Caselle di controllo',
  tendina: 'Elenco a discesa', data: 'Data', si_no: 'Sì / No (autorizzazione)', accetto: 'Casella “Ho letto e accetto”', titolo: 'Titolo di sezione',
}
export const CON_OPZIONI: TipoCampo[] = ['scelta', 'caselle', 'tendina']

export function nuovoCampo(tipo: TipoCampo = 'breve'): Campo {
  return {
    id: `c${Math.random().toString(36).slice(2, 8)}`, tipo, etichetta: '',
    obbligatorio: tipo !== 'titolo' && tipo !== 'paragrafo',
    ...(CON_OPZIONI.includes(tipo) ? { opzioni: ['Opzione 1'] } : {}),
  }
}

/** Domande obbligatorie senza risposta (stessa regola del database). */
export function domandeMancanti(campi: Campo[], r: Risposte): Campo[] {
  return campi.filter((c) => {
    if (!c.obbligatorio || c.tipo === 'titolo') return false
    const v = r[c.id]
    if (c.tipo === 'accetto') return v !== true
    return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)
  })
}

/** Risposta in forma leggibile (per copia, tabelle e CSV). */
export function testoRisposta(c: Campo, v: Risposte[string] | undefined): string {
  if (v === undefined || v === null || v === '') return ''
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'boolean') return c.tipo === 'accetto' ? (v ? 'Accettato' : 'Non accettato') : v ? 'Sì' : 'No'
  return String(v)
}

/** Modelli pronti da cui partire. */
export const MODELLI_MODULO: { nome: string; titolo: string; ambito: 'estate' | 'catechismo' | 'generale'; testo: string; campi: Omit<Campo, 'id'>[] }[] = [
  {
    nome: 'Privacy e consenso', titolo: 'Informativa privacy e consenso al trattamento dei dati', ambito: 'generale',
    testo: 'La parrocchia tratta i dati del minore e della famiglia per le attività educative dell’oratorio, secondo l’informativa pubblicata sulla piattaforma (pagina Privacy).',
    campi: [
      { tipo: 'accetto', etichetta: 'Ho letto l’informativa privacy', obbligatorio: true },
      { tipo: 'accetto', etichetta: 'Acconsento al trattamento dei dati relativi alla salute (allergie, farmaci) per la sicurezza di mio figlio', obbligatorio: true },
      { tipo: 'si_no', etichetta: 'Acconsento a ricevere comunicazioni dell’oratorio via email e messaggi', obbligatorio: true },
    ],
  },
  {
    nome: 'Iscrizione oratorio estivo', titolo: 'Patto educativo e autorizzazioni · oratorio estivo', ambito: 'estate',
    testo: 'Con questo modulo il genitore conosce e accetta il regolamento dell’oratorio estivo e dà le autorizzazioni necessarie.',
    campi: [
      { tipo: 'accetto', etichetta: 'Ho letto e accetto il regolamento dell’oratorio estivo', obbligatorio: true },
      { tipo: 'titolo', etichetta: 'Autorizzazioni' },
      { tipo: 'si_no', etichetta: 'Autorizzo le uscite sul territorio a piedi o con mezzi organizzati', obbligatorio: true },
      { tipo: 'si_no', etichetta: 'Autorizzo la partecipazione alla piscina', obbligatorio: true },
      { tipo: 'si_no', etichetta: 'Mio figlio sa nuotare', obbligatorio: true },
      { tipo: 'titolo', etichetta: 'Altre informazioni' },
      { tipo: 'paragrafo', etichetta: 'Cose che gli educatori devono sapere (carattere, paure, attenzioni)' },
    ],
  },
  {
    nome: 'Iscrizione catechismo', titolo: 'Iscrizione al catechismo', ambito: 'catechismo',
    testo: 'Iscrizione al cammino di catechesi dell’anno pastorale.',
    campi: [
      { tipo: 'breve', etichetta: 'Scuola frequentata', obbligatorio: true },
      { tipo: 'breve', etichetta: 'Classe e sezione', obbligatorio: true },
      { tipo: 'si_no', etichetta: 'Ha ricevuto il Battesimo', obbligatorio: true },
      { tipo: 'breve', etichetta: 'Parrocchia del Battesimo (se diversa)' },
      { tipo: 'scelta', etichetta: 'Giorno preferito per gli incontri', opzioni: ['Martedì', 'Mercoledì', 'Sabato', 'Indifferente'] },
      { tipo: 'accetto', etichetta: 'Mi impegno ad accompagnare il cammino di mio figlio', obbligatorio: true },
    ],
  },
]
