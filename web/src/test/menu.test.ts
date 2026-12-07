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
    expect(percorsi(['presenze.registra'])).toEqual(['/', '/presenze'])
  })
  it('la segreteria vede iscrizioni ma non la configurazione', () => {
    const p = percorsi(['iscrizioni.gestisci', 'pagamenti.gestisci', 'persone.leggi'])
    expect(p).toContain('/iscrizioni')
    expect(p).not.toContain('/estate')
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
