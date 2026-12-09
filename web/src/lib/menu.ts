import type { Permesso } from './permessi'
import { puo } from './permessi'

export type Gruppo = 'famiglia' | 'comunita' | 'iscrizioni' | 'giornata' | 'bar' | 'catechismo' | 'staff' | 'impostazioni'

export const GRUPPI: { id: Gruppo; etichetta: string; icona: string }[] = [
  { id: 'famiglia', etichetta: 'La mia famiglia', icona: 'users' },
  { id: 'comunita', etichetta: 'Vita dell’oratorio', icona: 'heart' },
  { id: 'iscrizioni', etichetta: 'Iscrizioni', icona: 'clipboard' },
  { id: 'giornata', etichetta: 'Giornata', icona: 'sun' },
  { id: 'bar', etichetta: 'Bar', icona: 'coffee' },
  { id: 'catechismo', etichetta: 'Catechismo', icona: 'book' },
  { id: 'staff', etichetta: 'Staff', icona: 'badge' },
  { id: 'impostazioni', etichetta: 'Impostazioni', icona: 'settings' },
]

export type VoceMenu = {
  percorso: string
  /** sottomenu in cui compare (assente = voce principale, es. Home) */
  gruppo?: Gruppo
  etichetta: string
  icona: string
  /** basta uno di questi permessi; vuoto = visibile a tutti */
  permessi?: Permesso[]
  /** visibile solo a chi ha una famiglia collegata */
  soloFamiglia?: boolean
  /** sezione ancora da costruire: mostrata come "in arrivo" */
  inArrivo?: string
  /** non mostrata a chi ha già un ruolo nello staff (es. candidatura animatori) */
  nascostaAlloStaff?: boolean
  /** nascosta agli account dei genitori (es. "Fai l'animatore", per i ragazzi dalla 1ª superiore) */
  nascostaAlleFamiglie?: boolean
  /** solo per chi ha un ruolo nello staff */
  soloStaff?: boolean
}

export const MENU: VoceMenu[] = [
  { percorso: '/', etichetta: 'Home', icona: 'home' },
  { percorso: '/bacheca', etichetta: 'Avvisi', icona: 'megaphone' },
  // famiglie
  { percorso: '/famiglia', gruppo: 'famiglia', etichetta: 'Figli e contatti', icona: 'users', soloFamiglia: true },
  { percorso: '/iscrizione', gruppo: 'famiglia', etichetta: 'Oratorio estivo', icona: 'sun', soloFamiglia: true },
  { percorso: '/moduli-famiglia', gruppo: 'famiglia', etichetta: 'Moduli da firmare', icona: 'signature', soloFamiglia: true },
  { percorso: '/pasto-bianco', gruppo: 'famiglia', etichetta: 'Pasto in bianco', icona: 'soup', soloFamiglia: true },
  { percorso: '/catechismo-famiglia', gruppo: 'famiglia', etichetta: 'Catechismo ed eventi', icona: 'book', soloFamiglia: true },
  { percorso: '/bar-famiglia', gruppo: 'famiglia', etichetta: 'Credito bar', icona: 'coffee', soloFamiglia: true },
  { percorso: '/candidatura', gruppo: 'famiglia', etichetta: 'Fai l’animatore', icona: 'hand', nascostaAlloStaff: true, nascostaAlleFamiglie: true },
  // per tutti
  { percorso: '/smarriti', gruppo: 'comunita', etichetta: 'Oggetti smarriti', icona: 'search' },
  { percorso: '/sondaggi', gruppo: 'comunita', etichetta: 'Sondaggi', icona: 'chart' },
  { percorso: '/volontario', gruppo: 'comunita', etichetta: 'Fai il volontario', icona: 'heart' },
  // segreteria
  { percorso: '/iscrizioni', gruppo: 'iscrizioni', etichetta: 'Iscritti', icona: 'clipboard', permessi: ['iscrizioni.gestisci', 'pagamenti.gestisci'] },
  { percorso: '/avvisi', gruppo: 'iscrizioni', etichetta: 'Pubblica avvisi', icona: 'megaphone', permessi: ['avvisi.gestisci'] },
  { percorso: '/moduli', gruppo: 'iscrizioni', etichetta: 'Moduli e firme', icona: 'signature', permessi: ['moduli.gestisci'] },
  { percorso: '/sondaggi-gestione', gruppo: 'iscrizioni', etichetta: 'Sondaggi e feedback', icona: 'chart', permessi: ['sondaggi.gestisci'] },
  { percorso: '/pagamenti', gruppo: 'iscrizioni', etichetta: 'Pagamenti', icona: 'euro', permessi: ['pagamenti.gestisci'] },
  { percorso: '/tessere', gruppo: 'iscrizioni', etichetta: 'Tessere', icona: 'card', permessi: ['iscrizioni.gestisci'] },
  // la giornata in oratorio
  { percorso: '/presenze', gruppo: 'giornata', etichetta: 'Ingresso', icona: 'scan', permessi: ['presenze.registra'] },
  { percorso: '/elenchi', gruppo: 'giornata', etichetta: 'Gite, piscina, piedibus', icona: 'list', permessi: ['presenze.registra', 'tribu.gestisci'] },
  { percorso: '/pasti', gruppo: 'giornata', etichetta: 'Pasti', icona: 'utensils', permessi: ['pasti.leggi'] },
  // la classifica la vedono solo i capi fascia (unici con classifica.gestisci)
  { percorso: '/classifica', gruppo: 'giornata', etichetta: 'Classifica', icona: 'trophy', permessi: ['classifica.gestisci'] },
  // bar
  { percorso: '/bar', gruppo: 'bar', etichetta: 'Cassa', icona: 'coffee', permessi: ['bar.cassa', 'bar.gestisci'] },
  { percorso: '/bar/ricariche', gruppo: 'bar', etichetta: 'Ricariche', icona: 'euro', permessi: ['pagamenti.gestisci', 'bar.gestisci'] },
  { percorso: '/bar/listino', gruppo: 'bar', etichetta: 'Listino e vendite', icona: 'list', permessi: ['bar.gestisci'] },
  // catechismo
  { percorso: '/mio-gruppo', gruppo: 'catechismo', etichetta: 'Il mio gruppo', icona: 'users', permessi: ['catechismo.gruppo'] },
  { percorso: '/catechismo', gruppo: 'catechismo', etichetta: 'Gruppi e iscritti', icona: 'book', permessi: ['catechismo.gestisci'] },
  { percorso: '/eventi', gruppo: 'catechismo', etichetta: 'Eventi e ritiri', icona: 'calendar', permessi: ['catechismo.gestisci'] },
  // animatori e organizzazione
  { percorso: '/calendario', gruppo: 'staff', etichetta: 'Il mio calendario', icona: 'calendar', soloStaff: true },
  { percorso: '/tribu', gruppo: 'staff', etichetta: 'Tribù', icona: 'flag', permessi: ['tribu.gestisci'] },
  { percorso: '/incarichi', gruppo: 'staff', etichetta: 'Incarichi settimanali', icona: 'calendar', permessi: ['ruoli.gestisci'] },
  { percorso: '/animatori', gruppo: 'staff', etichetta: 'Candidature animatori', icona: 'badge', permessi: ['animatori.gestisci'] },
  { percorso: '/formazione', gruppo: 'staff', etichetta: 'Formazione', icona: 'graduation', permessi: ['animatori.gestisci'] },
  { percorso: '/volontari', gruppo: 'staff', etichetta: 'Turni volontari', icona: 'heart', permessi: ['volontari.gestisci'] },
  { percorso: '/note-animatori', gruppo: 'staff', etichetta: 'Note sugli animatori', icona: 'star', permessi: ['animatori.note'] },
  // impostazioni
  { percorso: '/estate', gruppo: 'impostazioni', etichetta: 'Settimane e prezzi', icona: 'sun', permessi: ['configurazione.gestisci'] },
  { percorso: '/ruoli', gruppo: 'impostazioni', etichetta: 'Ruoli e permessi', icona: 'shield', permessi: ['ruoli.gestisci'] },
  { percorso: '/richieste-privacy', gruppo: 'impostazioni', etichetta: 'Richieste privacy', icona: 'shield', permessi: ['privacy.gestisci'] },
  { percorso: '/impostazioni', gruppo: 'impostazioni', etichetta: 'Oratorio e colori', icona: 'settings', permessi: ['configurazione.gestisci'] },
]

export function vociVisibili(miei: ReadonlySet<string>, haFamiglia: boolean): VoceMenu[] {
  return MENU.filter((v) => puo(miei, v.permessi) && (!v.soloFamiglia || haFamiglia) && !(v.nascostaAlloStaff && miei.size > 0) && !(v.nascostaAlleFamiglie && haFamiglia) && !(v.soloStaff && miei.size === 0))
}

/** Voci visibili raggruppate per sezione, nell'ordine dei GRUPPI (gruppi vuoti esclusi). */
export function menuRaggruppato(miei: ReadonlySet<string>, haFamiglia: boolean) {
  const voci = vociVisibili(miei, haFamiglia)
  return {
    principali: voci.filter((v) => !v.gruppo),
    gruppi: GRUPPI.map((g) => ({ ...g, voci: voci.filter((v) => v.gruppo === g.id) })).filter((g) => g.voci.length > 0),
  }
}
