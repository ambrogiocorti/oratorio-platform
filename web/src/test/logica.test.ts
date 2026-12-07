import { describe, expect, it } from 'vitest'
import { assegnaTribu, type RagazzoDaAssegnare, type TribuDisponibile } from '../lib/assegnazione'
import { preventivo } from '../lib/costi'
import { aCSV } from '../lib/csv'
import { eta, nomeClasse } from '../lib/formato'
import { contenutoQR, normalizzaCodice, nuovoCodice } from '../lib/tessera'

const regole = { prezzo_settimana: 45, prezzo_mezza_giornata: 30, sconto_fratelli: 30, sconto_per_settimana: false }

describe('preventivo (stesse regole del database)', () => {
  it('primo figlio: settimane + mezza giornata + gita', () => {
    const p = preventivo(regole, {
      settimane: [{ settimana_id: 'a', mezza_giornata: false }, { settimana_id: 'b', mezza_giornata: true }],
      prezziAttivita: [35],
    })
    expect(p).toEqual({ settimane: 75, attivita: 35, sconto: 0, totale: 110 })
  })
  it('secondo figlio: sconto una volta', () => {
    const p = preventivo(regole, { settimane: [{ settimana_id: 'a', mezza_giornata: false }], prezziAttivita: [] }, [[{ settimana_id: 'a', mezza_giornata: false }]])
    expect(p.totale).toBe(15)
  })
  it('sconto per settimana: solo nelle settimane in comune', () => {
    const r = { ...regole, sconto_fratelli: 10, sconto_per_settimana: true }
    const io = [{ settimana_id: 'a', mezza_giornata: false }, { settimana_id: 'b', mezza_giornata: false }]
    const p = preventivo(r, { settimane: io, prezziAttivita: [] }, [[{ settimana_id: 'a', mezza_giornata: false }]])
    expect(p.sconto).toBe(10)
    expect(p.totale).toBe(80)
  })
  it('lista d’attesa non si paga e il totale non va sotto zero', () => {
    const p = preventivo({ ...regole, sconto_fratelli: 500 }, { settimane: [{ settimana_id: 'a', mezza_giornata: false }, { settimana_id: 'b', mezza_giornata: false, in_attesa: true }], prezziAttivita: [] }, [[]])
    expect(p.settimane).toBe(45)
    expect(p.totale).toBe(0)
  })
})

describe('assegnazione automatica delle tribù', () => {
  const r = (id: string, fascia: string, sesso: 'M' | 'F', classe: number, famiglia = id): RagazzoDaAssegnare => ({
    iscrizione_id: id, fascia_id: fascia, sesso, classe, famiglia_id: famiglia, cognome: id, nome: id,
  })
  const t = (id: string, fascia: string, sesso: 'M' | 'F' | null = null, capienza: number | null = null, ordine = 0): TribuDisponibile => ({ id, fascia_id: fascia, sesso, capienza, ordine })

  it('bilancia i numeri e rispetta la fascia', () => {
    const ragazzi = Array.from({ length: 10 }, (_, i) => r(`k${i}`, 'el', i % 2 ? 'M' : 'F', 3 + (i % 3)))
    ragazzi.push(r('m1', 'medie', 'M', 6))
    const { assegnazioni } = assegnaTribu(ragazzi, [t('A', 'el'), t('B', 'el'), t('C', 'medie')], new Map(), { fratelli: 'indifferente' })
    const conta = (id: string) => [...assegnazioni.values()].filter((v) => v === id).length
    expect(conta('A')).toBe(5)
    expect(conta('B')).toBe(5)
    expect(assegnazioni.get('m1')).toBe('C')
  })
  it('tribù divise per genere', () => {
    const { assegnazioni } = assegnaTribu([r('a', 'm', 'M', 6), r('b', 'm', 'F', 6)], [t('MASCHI', 'm', 'M'), t('FEMMINE', 'm', 'F')], new Map(), { fratelli: 'indifferente' })
    expect(assegnazioni.get('a')).toBe('MASCHI')
    expect(assegnazioni.get('b')).toBe('FEMMINE')
  })
  it('fratelli insieme o separati', () => {
    const ragazzi = [r('f1', 'el', 'M', 3, 'fam'), r('f2', 'el', 'F', 4, 'fam'), r('x', 'el', 'M', 3)]
    const tribu = [t('A', 'el'), t('B', 'el')]
    const insieme = assegnaTribu(ragazzi, tribu, new Map(), { fratelli: 'insieme' }).assegnazioni
    expect(insieme.get('f1')).toBe(insieme.get('f2'))
    const separati = assegnaTribu(ragazzi, tribu, new Map(), { fratelli: 'separati' }).assegnazioni
    expect(separati.get('f1')).not.toBe(separati.get('f2'))
  })
  it('rispetta la capienza e segnala chi resta fuori', () => {
    const { assegnazioni, nonAssegnati } = assegnaTribu([r('a', 'el', 'M', 3), r('b', 'el', 'M', 3)], [t('A', 'el', null, 1)], new Map(), { fratelli: 'indifferente' })
    expect(assegnazioni.size).toBe(1)
    expect(nonAssegnati).toHaveLength(1)
  })
  it('non sposta chi è già assegnato ed è deterministica', () => {
    const ragazzi = [r('a', 'el', 'M', 3), r('b', 'el', 'M', 3), r('c', 'el', 'F', 4)]
    const gia = new Map([['a', 'B']])
    const e1 = assegnaTribu(ragazzi, [t('A', 'el'), t('B', 'el')], gia, { fratelli: 'indifferente' })
    const e2 = assegnaTribu(ragazzi, [t('A', 'el'), t('B', 'el')], gia, { fratelli: 'indifferente' })
    expect(e1.assegnazioni.get('a')).toBe('B')
    expect([...e1.assegnazioni]).toEqual([...e2.assegnazioni])
  })
})

describe('tessere', () => {
  it('normalizza UID NFC e QR', () => {
    expect(normalizzaCodice('04:a1:b2:c3')).toBe('04A1B2C3')
    expect(normalizzaCodice(' oratorio:ab12cd34 ')).toBe('AB12CD34')
    expect(contenutoQR('ab 12')).toBe('ORATORIO:AB12')
  })
  it('genera codici senza caratteri ambigui', () => {
    const c = nuovoCodice()
    expect(c).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
  })
})

describe('formato e CSV', () => {
  it('classi ed età', () => {
    expect(nomeClasse(2)).toBe('2ª elementare')
    expect(nomeClasse(7)).toBe('2ª media')
    expect(eta('2015-06-10', new Date(2027, 5, 9))).toBe(11)
    expect(eta('2015-06-10', new Date(2027, 5, 10))).toBe(12)
  })
  it('CSV per Excel con ; e virgolette', () => {
    const s = aCSV(['nome', 'note'], [['Luca', 'allergico; "arachidi"'], ['Sara', true]])
    expect(s.startsWith('﻿')).toBe(true)
    expect(s).toContain('"allergico; ""arachidi"""')
    expect(s).toContain('Sara;sì')
  })
})

import { lunediDelMese, propostaEstate } from '../lib/estate'
describe('proposta estate', () => {
  it('2° lunedì di giugno 2027 è il 14', () => {
    expect(lunediDelMese(2027, 5, 2).getDate()).toBe(14)
  })
  it('5 settimane + settembre con iscrizioni fino al lunedì', () => {
    const p = propostaEstate(2027)
    expect(p.settimane).toHaveLength(6)
    expect(p.settimane[0].data_inizio).toBe('2027-06-14')
    expect(p.settimane[4].data_fine).toBe('2027-07-16')
    expect(p.settimane[5].data_inizio).toBe('2027-09-06')
    expect(p.settimane[5].iscrizioni_fino).toBe('2027-09-06')
    expect(p.fasce.map((f) => f.pranzo)).toEqual(['pasta', 'pasta', 'sacco'])
  })
})

import { inLettere } from '../pages/Stampe'
describe('importi in lettere', () => {
  it('scrive gli importi come sulle ricevute', () => {
    expect(inLettere(45)).toBe('quarantacinque/00')
    expect(inLettere(125.5)).toBe('centoventicinque/50')
    expect(inLettere(1081)).toBe('milleottantuno/00')
    expect(inLettere(2000)).toBe('duemila/00')
    expect(inLettere(28)).toBe('ventotto/00')
    expect(inLettere(180)).toBe('centottanta/00')
  })
})
