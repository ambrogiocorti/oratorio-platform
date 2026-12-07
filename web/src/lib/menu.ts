import type { Permesso } from './permessi'
import { puo } from './permessi'

export type VoceMenu = {
  percorso: string
  etichetta: string
  icona: string
  /** basta uno di questi permessi; vuoto = visibile a tutti */
  permessi?: Permesso[]
  /** visibile solo a chi ha una famiglia collegata */
  soloFamiglia?: boolean
  /** sezione ancora da costruire: mostrata come "in arrivo" */
  inArrivo?: string
}

export const MENU: VoceMenu[] = [
  { percorso: '/', etichetta: 'Home', icona: 'home' },
  { percorso: '/famiglia', etichetta: 'La mia famiglia', icona: 'users', soloFamiglia: true },
  { percorso: '/iscrizioni', etichetta: 'Iscrizioni', icona: 'clipboard', permessi: ['iscrizioni.gestisci', 'persone.leggi'], inArrivo: 'M2' },
  { percorso: '/tribu', etichetta: 'Tribù', icona: 'flag', permessi: ['tribu.gestisci'], inArrivo: 'M3' },
  { percorso: '/presenze', etichetta: 'Presenze', icona: 'scan', permessi: ['presenze.registra'], inArrivo: 'M3' },
  { percorso: '/pasti', etichetta: 'Pasti', icona: 'utensils', permessi: ['pasti.leggi'], inArrivo: 'M3' },
  { percorso: '/bar', etichetta: 'Bar', icona: 'coffee', permessi: ['bar.cassa', 'bar.gestisci'], inArrivo: 'M4' },
  { percorso: '/classifica', etichetta: 'Classifica', icona: 'trophy', permessi: ['classifica.gestisci'], inArrivo: 'M4' },
  { percorso: '/catechismo', etichetta: 'Catechismo', icona: 'book', permessi: ['catechismo.gestisci', 'catechismo.gruppo'], inArrivo: 'M4' },
  { percorso: '/ruoli', etichetta: 'Ruoli e persone', icona: 'shield', permessi: ['ruoli.gestisci'] },
  { percorso: '/impostazioni', etichetta: 'Impostazioni', icona: 'settings', permessi: ['configurazione.gestisci'] },
]

export function vociVisibili(miei: ReadonlySet<string>, haFamiglia: boolean): VoceMenu[] {
  return MENU.filter((v) => puo(miei, v.permessi) && (!v.soloFamiglia || haFamiglia))
}
