import { describe, expect, it } from 'vitest'
import { vociVisibili } from '../lib/menu'

const percorsi = (perm: string[], fam = false) => vociVisibili(new Set(perm), fam).map((v) => v.percorso)

describe('menu per ruolo', () => {
  it('un utente senza famiglia vede la home e la candidatura animatori', () => {
    expect(percorsi([])).toEqual(['/', '/candidatura'])
  })
  it('un genitore con famiglia vede famiglia e iscrizione ma nulla dello staff', () => {
    expect(percorsi([], true)).toEqual(['/', '/famiglia', '/iscrizione', '/candidatura'])
  })
  it('chi è già nello staff non vede la candidatura', () => {
    expect(percorsi(['presenze.registra'])).toEqual(['/', '/presenze', '/elenchi'])
  })
  it('la segreteria vede iscrizioni ma non la configurazione', () => {
    const p = percorsi(['iscrizioni.gestisci', 'pagamenti.gestisci', 'persone.leggi'])
    expect(p).toContain('/iscrizioni')
    expect(p).not.toContain('/estate')
  })
  it('i pagamenti li vede solo chi li gestisce', () => {
    expect(percorsi(['iscrizioni.gestisci'])).not.toContain('/pagamenti')
    expect(percorsi(['pagamenti.gestisci'])).toContain('/pagamenti')
  })
  it('nessuna pagina segnaposto nel menu', () => {
    const tutto = ['configurazione.gestisci', 'ruoli.gestisci', 'persone.leggi', 'iscrizioni.gestisci', 'pagamenti.gestisci',
      'tribu.gestisci', 'presenze.registra', 'pasti.leggi', 'animatori.gestisci']
    expect(vociVisibili(new Set(tutto), true).filter((v) => v.inArrivo)).toEqual([])
  })
})

import { menuRaggruppato } from '../lib/menu'

describe('menu laterale a sezioni', () => {
  it('il don vede i sottomenu senza voci vuote', () => {
    const don = ['configurazione.gestisci', 'ruoli.gestisci', 'iscrizioni.gestisci', 'presenze.registra']
    const m = menuRaggruppato(new Set(don), false)
    expect(m.principali.map((v) => v.percorso)).toEqual(['/'])
    expect(m.gruppi.map((g) => g.id)).toEqual(['iscrizioni', 'giornata', 'staff', 'impostazioni'])
  })
  it('un genitore vede solo il sottomenu famiglia', () => {
    expect(menuRaggruppato(new Set(), true).gruppi.map((g) => g.id)).toEqual(['famiglia'])
  })
})
