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

import { leggiCSV } from '../lib/csv'
import { interpretaIncarichi, incarichiCSV, leggiData, type Riferimenti } from '../lib/incarichi'

describe('incarichi da CSV', () => {
  const rif: Riferimenti = {
    persone: [
      { id: 'p1', nome: 'Mario', cognome: 'Rossi', email: 'mario@x.it' },
      { id: 'p2', nome: 'Giulia', cognome: 'Bianchi', email: 'giulia@x.it' },
    ],
    ruoli: [{ id: 'r1', codice: 'capo_tribu', nome: 'Capo tribù' }, { id: 'r2', codice: 'capo_fascia', nome: 'Capo fascia' }],
    settimane: [{ id: 's1', numero: 1, nome: 'Settimana 1', data_inizio: '2027-06-14', data_fine: '2027-06-18' }],
    fasce: [{ id: 'f1', nome: 'Medie' }, { id: 'f2', nome: '1ª-2ª elementare' }],
    tribu: [{ id: 't1', nome: 'Apache', fascia_id: 'f1' }],
  }

  it('legge CSV di Excel con ; virgolette e BOM', () => {
    expect(leggiCSV('﻿a;b\r\n"x;y";"di ""lui"""\r\n\r\n')).toEqual([['a', 'b'], ['x;y', 'di "lui"']])
    expect(leggiCSV('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('legge le date italiane', () => {
    expect(leggiData('14/06/2027')).toBe('2027-06-14')
    expect(leggiData('2027-06-14')).toBe('2027-06-14')
    expect(leggiData('31/02/2027')).toBeUndefined()
    expect(leggiData('')).toBeNull()
  })

  it('risolve persone, ruoli, settimane e tribù e segnala gli errori', () => {
    const righe = leggiCSV(
      'Email;Ruolo;Settimana;Tribù;Fascia\n' +
        'MARIO@x.it;capo tribu;1;apache;\n' +
        'giulia@x.it;Capo fascia;Settimana 1;;Medie\n' +
        'nessuno@x.it;Capo tribù;1;;\n' +
        'mario@x.it;Cuoco;;Apache;\n',
    )
    const r = interpretaIncarichi(righe, rif)
    expect(r[0].incarico).toEqual({ profilo_id: 'p1', ruolo_id: 'r1', settimana_id: 's1', valido_dal: '2027-06-14', valido_al: '2027-06-18', fascia_id: 'f1', tribu_id: 't1' })
    expect(r[1].incarico?.fascia_id).toBe('f1')
    expect(r[2].errori[0]).toMatch(/deve prima registrarsi/)
    expect(r[3].errori).toEqual(expect.arrayContaining(['Ruolo sconosciuto: Cuoco', 'Per assegnare una tribù indica anche la settimana']))
  })

  it('esportazione e importazione sono compatibili, e i doppioni vengono riconosciuti', () => {
    const r = interpretaIncarichi(leggiCSV('Email;Ruolo;Settimana;Tribù\nmario@x.it;Capo tribù;1;Apache\n'), rif)
    const esistenti = [r[0].incarico!]
    const di_nuovo = interpretaIncarichi(leggiCSV(incarichiCSV(esistenti, rif)), rif, esistenti)
    expect(di_nuovo).toHaveLength(1)
    expect(di_nuovo[0].errori).toEqual([])
    expect(di_nuovo[0].doppione).toBe(true)
  })
})

import { classificaPer } from '../lib/punteggi'
import type { Punteggio, Tribu } from '../lib/tipi'

describe('classifica', () => {
  const tribu = [
    { id: 'a', fascia_id: 'f1', squadra: 'rossi', nome: 'Apache', sesso: null },
    { id: 'b', fascia_id: 'f1', squadra: 'blu', nome: 'Sioux', sesso: null },
    { id: 'c', fascia_id: 'f2', squadra: 'rossi', nome: 'Inca', sesso: 'M' },
  ] as Tribu[]
  const p = (tribu_id: string, punti: number, data: string) => ({ tribu_id, punti, data }) as Punteggio
  const punteggi = [p('a', 100, '2027-06-14'), p('b', 80, '2027-06-14'), p('c', 50, '2027-06-15'), p('b', -20, '2027-06-21')]
  const sett = { data_inizio: '2027-06-14', data_fine: '2027-06-18' }

  it('generale: somma le tribù della stessa squadra in tutte le fasce', () => {
    const r = classificaPer(punteggi, tribu, { periodo: 'tutto', oggi: '2027-06-21', fascia: null })
    expect(r[0]).toMatchObject({ chiave: 'rossi', punti: 150 })
    expect(r.find((x) => x.chiave === 'blu')?.punti).toBe(60)
    expect(r).toHaveLength(4)
  })
  it('per fascia, con filtro per giorno e per settimana', () => {
    expect(classificaPer(punteggi, tribu, { periodo: 'oggi', oggi: '2027-06-21', fascia: 'f1' }).map((x) => x.punti)).toEqual([0, -20])
    expect(classificaPer(punteggi, tribu, { periodo: 'settimana', oggi: '2027-06-15', settimana: sett, fascia: 'f1' }).map((x) => x.nome)).toEqual(['Apache', 'Sioux'])
    expect(classificaPer(punteggi, tribu, { periodo: 'tutto', oggi: '', fascia: 'f2' })[0].nome).toBe('Inca (M)')
  })
})

import { giorniPrenotabili } from '../lib/pasti'
import { numeroWhatsApp, testoAvviso } from '../lib/canali'

describe('pasto in bianco', () => {
  const sett = [{ data_inizio: '2027-06-14', data_fine: '2027-06-18' }]
  it('da oggi in poi, solo feriali; oggi modificabile prima dell\'orario', () => {
    const g = giorniPrenotabili(sett, '09:30', { data: '2027-06-16', ora: '09:00' })
    expect(g).toEqual([
      { data: '2027-06-16', modificabile: true }, { data: '2027-06-17', modificabile: true }, { data: '2027-06-18', modificabile: true },
    ])
  })
  it('dopo l\'orario oggi non si cambia più', () => {
    expect(giorniPrenotabili(sett, '09:30', { data: '2027-06-16', ora: '09:30' })[0]).toEqual({ data: '2027-06-16', modificabile: false })
  })
  it('settimana con il sabato: il sabato è escluso', () => {
    expect(giorniPrenotabili([{ data_inizio: '2027-06-14', data_fine: '2027-06-19' }], '09:30', { data: '2027-06-01', ora: '08:00' })).toHaveLength(5)
  })
})

describe('canali', () => {
  it('numeri WhatsApp con prefisso internazionale', () => {
    expect(numeroWhatsApp('+39 02 1234567')).toBe('39021234567')
    expect(numeroWhatsApp('333 111 2222')).toBe('393331112222')
    expect(numeroWhatsApp('0039 333 1112222')).toBe('393331112222')
  })
  it('testo dell\'avviso pronto da condividere', () => {
    expect(testoAvviso({ titolo: 'Gita', testo: 'Alle 8', link: null }, 'https://x.it/')).toBe('*Gita*\n\nAlle 8\n\nBacheca dell\'oratorio: https://x.it/')
  })
})

import { pagamentiCentroEstivo, riepilogoMensile } from '../lib/contabilita'
import { statoModuli } from '../lib/moduli'
import type { FirmaModulo, Modulo } from '../lib/tipi'

describe('contabilità', () => {
  it('le ricariche del bar non entrano nell\'attestazione', () => {
    expect(pagamentiCentroEstivo([{ causale: 'Estate 2027' }, { causale: 'Bar: credito di Luca' }])).toEqual([{ causale: 'Estate 2027' }])
  })
  it('riepilogo per mese e metodo', () => {
    expect(riepilogoMensile([
      { pagato_il: '2027-06-03', metodo: 'contanti', importo: 45 }, { pagato_il: '2027-06-10', metodo: 'contanti', importo: 45.1 },
      { pagato_il: '2027-05-30', metodo: 'bonifico', importo: 90 },
    ])).toEqual([{ mese: '2027-05', perMetodo: { bonifico: 90 } }, { mese: '2027-06', perMetodo: { contanti: 90.1 } }])
  })
})

describe('moduli', () => {
  const m = (id: string, versione: number, obbligatorio = true) => ({ id, versione, obbligatorio, attivo: true }) as Modulo
  const f = (modulo_id: string, versione: number, revocata_at: string | null = null) =>
    ({ id: modulo_id + versione, modulo_id, ragazzo_id: 'r', versione, revocata_at }) as FirmaModulo
  it('una firma della versione vecchia non basta', () => {
    const s = statoModuli([m('a', 2), m('b', 1)], [f('a', 1), f('b', 1)], 'r')
    expect(s.firme.get('a')?.aggiornata).toBe(false)
    expect(s.firme.get('b')?.aggiornata).toBe(true)
    expect(s.mancantiObbligatori).toBe(1)
  })
  it('le firme revocate non contano', () => {
    expect(statoModuli([m('a', 1)], [f('a', 1, '2027-01-01')], 'r').mancantiObbligatori).toBe(1)
  })
})

import { riassuntoDomanda } from '../lib/staff'

describe('sondaggi', () => {
  it('media dei voti, conteggi delle scelte, testi', () => {
    expect(riassuntoDomanda({ id: 'v', testo: '', tipo: 'voto' }, [{ v: 5 }, { v: 4 }, {}])).toEqual({ tipo: 'voto', risposte: 2, media: 4.5 })
    expect(riassuntoDomanda({ id: 's', testo: '', tipo: 'scelta', opzioni: ['Sì', 'No'] }, [{ s: 'Sì' }, { s: 'Sì' }])).toEqual({ tipo: 'scelta', risposte: 2, conteggi: { Sì: 2, No: 0 } })
    expect(riassuntoDomanda({ id: 't', testo: '', tipo: 'testo' }, [{ t: 'Bello' }, { t: '' }])).toEqual({ tipo: 'testo', risposte: 1, testi: ['Bello'] })
  })
})

import { domandeMancanti, MODELLI_MODULO, nuovoCampo, testoRisposta, type Campo } from '../lib/moduli'

describe('moduli stile Google Forms', () => {
  const campi: Campo[] = [
    { id: 't', tipo: 'titolo', etichetta: 'Sezione' },
    { id: 'a', tipo: 'accetto', etichetta: 'Accetto', obbligatorio: true },
    { id: 'b', tipo: 'breve', etichetta: 'Scuola', obbligatorio: true },
    { id: 'c', tipo: 'caselle', etichetta: 'Giorni', obbligatorio: true, opzioni: ['Lun', 'Mar'] },
    { id: 'd', tipo: 'paragrafo', etichetta: 'Note' },
  ]
  it('trova le domande obbligatorie senza risposta', () => {
    expect(domandeMancanti(campi, {}).map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(domandeMancanti(campi, { a: false, b: '', c: [] }).map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(domandeMancanti(campi, { a: true, b: 'Manzoni', c: ['Lun'] })).toEqual([])
  })
  it('scrive le risposte in modo leggibile', () => {
    expect(testoRisposta(campi[1], true)).toBe('Accettato')
    expect(testoRisposta({ id: 's', tipo: 'si_no', etichetta: 'x' }, false)).toBe('No')
    expect(testoRisposta(campi[3], ['Lun', 'Mar'])).toBe('Lun, Mar')
    expect(testoRisposta(campi[2], undefined)).toBe('')
  })
  it('crea domande nuove con id diversi e opzioni dove servono', () => {
    const a = nuovoCampo('scelta'), b = nuovoCampo('titolo')
    expect(a.id).not.toBe(b.id)
    expect(a.opzioni).toEqual(['Opzione 1'])
    expect(b.obbligatorio).toBe(false)
  })
  it('ha i modelli per privacy, oratorio estivo e catechismo', () => {
    expect(MODELLI_MODULO.map((m) => m.ambito)).toEqual(['generale', 'estate', 'catechismo'])
    for (const m of MODELLI_MODULO) for (const c of m.campi) expect(c.etichetta.length).toBeGreaterThan(0)
  })
})

import { puoFareAnimatore } from '../lib/staff'
import { vociVisibili } from '../lib/menu'

describe('fai l’animatore', () => {
  it('solo dalla 1ª superiore in su', () => {
    expect(puoFareAnimatore('2012-12-31', 2027)).toBe(true)
    expect(puoFareAnimatore('2013-01-01', 2027)).toBe(false)
  })
  it('la voce non compare ai genitori né allo staff', () => {
    const ha = (miei: string[], fam: boolean) => vociVisibili(new Set(miei), fam).some((v) => v.percorso === '/candidatura')
    expect(ha([], false)).toBe(true)
    expect(ha([], true)).toBe(false)
    expect(ha(['bar.cassa'], false)).toBe(false)
  })
})
