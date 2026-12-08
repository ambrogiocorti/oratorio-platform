import { describe, expect, it } from 'vitest'
import { vociVisibili } from '../lib/menu'

const percorsi = (perm: string[], fam = false) => vociVisibili(new Set(perm), fam).map((v) => v.percorso)

describe('menu per ruolo', () => {
  it('un utente senza famiglia vede la home e la candidatura animatori', () => {
    expect(percorsi([])).toEqual(['/', '/bacheca', '/candidatura'])
  })
  it('un genitore con famiglia vede famiglia e iscrizione ma nulla dello staff', () => {
    expect(percorsi([], true)).toEqual(['/', '/bacheca', '/famiglia', '/iscrizione', '/moduli-famiglia', '/pasto-bianco', '/catechismo-famiglia', '/bar-famiglia', '/candidatura'])
  })
  it('chi è già nello staff non vede la candidatura', () => {
    expect(percorsi(['presenze.registra'])).toEqual(['/', '/bacheca', '/presenze', '/elenchi'])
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
      'tribu.gestisci', 'presenze.registra', 'pasti.leggi', 'animatori.gestisci', 'bar.cassa', 'bar.gestisci',
      'classifica.gestisci', 'catechismo.gestisci', 'catechismo.gruppo']
    expect(vociVisibili(new Set(tutto), true).filter((v) => v.inArrivo)).toEqual([])
  })
})

import { menuRaggruppato } from '../lib/menu'

describe('menu laterale a sezioni', () => {
  it('il don vede i sottomenu senza voci vuote', () => {
    const don = ['configurazione.gestisci', 'ruoli.gestisci', 'iscrizioni.gestisci', 'presenze.registra']
    const m = menuRaggruppato(new Set(don), false)
    expect(m.principali.map((v) => v.percorso)).toEqual(['/', '/bacheca'])
    expect(m.gruppi.map((g) => g.id)).toEqual(['iscrizioni', 'giornata', 'staff', 'impostazioni'])
  })
  it('un genitore vede solo il sottomenu famiglia', () => {
    expect(menuRaggruppato(new Set(), true).gruppi.map((g) => g.id)).toEqual(['famiglia'])
  })
})

describe('M4: bar, classifica, catechismo', () => {
  it('la classifica la vede solo chi ha classifica.gestisci (capi fascia)', () => {
    const don = ['configurazione.gestisci', 'ruoli.gestisci', 'iscrizioni.gestisci', 'pagamenti.gestisci', 'catechismo.gestisci', 'bar.gestisci']
    expect(percorsi(don)).not.toContain('/classifica')
    expect(percorsi(['classifica.gestisci'])).toContain('/classifica')
  })
  it('il barista vede solo la cassa', () => {
    expect(percorsi(['bar.cassa'])).toEqual(['/', '/bacheca', '/bar'])
  })
  it('il catechista vede solo il suo gruppo', () => {
    expect(percorsi(['catechismo.gruppo'])).toEqual(['/', '/bacheca', '/mio-gruppo'])
  })
})

describe('M5: avvisi', () => {
  it('la bacheca la vedono tutti, la pubblicazione solo chi gestisce gli avvisi', () => {
    expect(percorsi([])).toContain('/bacheca')
    expect(percorsi(['presenze.registra'])).not.toContain('/avvisi')
    expect(percorsi(['avvisi.gestisci'])).toContain('/avvisi')
  })
})
