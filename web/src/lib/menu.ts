import type { Permesso } from './permessi'
import { puo } from './permessi'

export type Gruppo = 'famiglia' | 'estate' | 'attivita' | 'gestione'

export const GRUPPI: { id: Gruppo; etichetta: string; icona: string }[] = [
  { id: 'famiglia', etichetta: 'Famiglia', icona: 'users' },
  { id: 'estate', etichetta: 'Oratorio estivo', icona: 'sun' },
  { id: 'attivita', etichetta: 'Attività', icona: 'book' },
  { id: 'gestione', etichetta: 'Gestione', icona: 'settings' },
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
}

export const MENU: VoceMenu[] = [
  { percorso: '/', etichetta: 'Home', icona: 'home' },
  { percorso: '/famiglia', gruppo: 'famiglia', etichetta: 'La mia famiglia', icona: 'users', soloFamiglia: true },
  { percorso: '/iscrizione', gruppo: 'famiglia', etichetta: 'Iscrizione all’oratorio estivo', icona: 'sun', soloFamiglia: true },
  { percorso: '/estate', gruppo: 'estate', etichetta: 'Configura l’estate', icona: 'calendar', permessi: ['configurazione.gestisci'] },
  { percorso: '/iscrizioni', gruppo: 'estate', etichetta: 'Segreteria', icona: 'clipboard', permessi: ['iscrizioni.gestisci', 'pagamenti.gestisci'] },
  { percorso: '/animatori', gruppo: 'estate', etichetta: 'Animatori', icona: 'badge', permessi: ['animatori.gestisci'] },
  { percorso: '/tribu', gruppo: 'estate', etichetta: 'Tribù', icona: 'flag', permessi: ['tribu.gestisci'] },
  { percorso: '/presenze', gruppo: 'estate', etichetta: 'Presenze all’ingresso', icona: 'scan', permessi: ['presenze.registra'] },
  { percorso: '/pasti', gruppo: 'estate', etichetta: 'Pasti', icona: 'utensils', permessi: ['pasti.leggi'] },
  { percorso: '/bar', gruppo: 'attivita', etichetta: 'Bar', icona: 'coffee', permessi: ['bar.cassa', 'bar.gestisci'], inArrivo: 'M4' },
  { percorso: '/classifica', gruppo: 'attivita', etichetta: 'Classifica', icona: 'trophy', permessi: ['classifica.gestisci'], inArrivo: 'M4' },
  { percorso: '/catechismo', gruppo: 'attivita', etichetta: 'Catechismo', icona: 'book', permessi: ['catechismo.gestisci', 'catechismo.gruppo'], inArrivo: 'M4' },
  { percorso: '/ruoli', gruppo: 'gestione', etichetta: 'Ruoli e persone', icona: 'shield', permessi: ['ruoli.gestisci'] },
  { percorso: '/impostazioni', gruppo: 'gestione', etichetta: 'Impostazioni', icona: 'settings', permessi: ['configurazione.gestisci'] },
  { percorso: '/candidatura', gruppo: 'famiglia', etichetta: 'Fai l’animatore', icona: 'hand', nascostaAlloStaff: true },
]

export function vociVisibili(miei: ReadonlySet<string>, haFamiglia: boolean): VoceMenu[] {
  return MENU.filter((v) => puo(miei, v.permessi) && (!v.soloFamiglia || haFamiglia) && !(v.nascostaAlloStaff && miei.size > 0))
}

/** Voci visibili raggruppate per sottomenu, nell'ordine dei GRUPPI (gruppi vuoti esclusi). */
export function menuRaggruppato(miei: ReadonlySet<string>, haFamiglia: boolean) {
  const voci = vociVisibili(miei, haFamiglia)
  return {
    principali: voci.filter((v) => !v.gruppo),
    gruppi: GRUPPI.map((g) => ({ ...g, voci: voci.filter((v) => v.gruppo === g.id) })).filter((g) => g.voci.length > 0),
  }
}
