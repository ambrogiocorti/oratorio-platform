import { describe, expect, it } from 'vitest'
import { vociVisibili } from '../lib/menu'

// le pagine per tutti (smarriti, sondaggi, volontari) e il calendario dello staff si verificano a parte
const COMUNI = ['/smarriti', '/sondaggi', '/volontario', '/calendario']
const tutti = (perm: string[], fam = false) => vociVisibili(new Set(perm), fam).map((v) => v.percorso)
const percorsi = (perm: string[], fam = false) => tutti(perm, fam).filter((p) => !COMUNI.includes(p))

describe('menu per ruolo', () => {
  it('un utente senza famiglia vede la home e la candidatura animatori', () => {
    expect(percorsi([])).toEqual(['/', '/bacheca', '/candidatura'])
  })
  it('un genitore con famiglia vede famiglia e iscrizione, non la candidatura animatori né lo staff', () => {
    expect(percorsi([], true)).toEqual(['/', '/bacheca', '/famiglia', '/iscrizione', '/moduli-famiglia', '/pasto-bianco', '/catechismo-famiglia', '/bar-famiglia'])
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
    expect(m.gruppi.map((g) => g.id)).toEqual(['comunita', 'iscrizioni', 'giornata', 'staff', 'impostazioni'])
  })
  it('un genitore vede solo il sottomenu famiglia', () => {
    expect(menuRaggruppato(new Set(), true).gruppi.map((g) => g.id)).toEqual(['famiglia', 'comunita'])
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

describe('M7: vita dell\'oratorio e staff', () => {
  it('smarriti, sondaggi e volontariato per tutti', () => {
    expect(tutti([], true)).toEqual(expect.arrayContaining(['/smarriti', '/sondaggi', '/volontario']))
  })
  it('il calendario solo a chi è nello staff', () => {
    expect(tutti([], true)).not.toContain('/calendario')
    expect(tutti(['presenze.registra'])).toContain('/calendario')
  })
  it('le note sugli animatori solo con il permesso apposito', () => {
    expect(tutti(['animatori.gestisci', 'ruoli.gestisci'])).not.toContain('/note-animatori')
    expect(tutti(['animatori.note'])).toContain('/note-animatori')
  })
})

describe('M8: privacy', () => {
  it('le richieste privacy solo a chi le gestisce', () => {
    expect(tutti(['iscrizioni.gestisci'])).not.toContain('/richieste-privacy')
    expect(tutti(['privacy.gestisci'])).toContain('/richieste-privacy')
  })
})
