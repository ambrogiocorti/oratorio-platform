import { describe, expect, it } from 'vitest'
import { vociVisibili } from '../lib/menu'

const percorsi = (perm: string[], fam = false) => vociVisibili(new Set(perm), fam).map((v) => v.percorso)

describe('menu per ruolo', () => {
  it('un genitore senza famiglia vede solo la home', () => {
    expect(percorsi([])).toEqual(['/'])
  })
  it('un genitore con famiglia vede la sua famiglia ma nulla dello staff', () => {
    expect(percorsi([], true)).toEqual(['/', '/famiglia'])
  })
  it('la classifica compare solo con classifica.gestisci (capi fascia)', () => {
    const don = ['configurazione.gestisci', 'ruoli.gestisci', 'persone.leggi', 'dati_sanitari.leggi', 'bar.gestisci']
    expect(percorsi(don)).not.toContain('/classifica')
    expect(percorsi(['classifica.gestisci'])).toContain('/classifica')
  })
  it('il barista vede il bar e non le impostazioni', () => {
    const p = percorsi(['bar.cassa'])
    expect(p).toContain('/bar')
    expect(p).not.toContain('/impostazioni')
  })
})
