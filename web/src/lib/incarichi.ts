import { aCSV } from './csv'

/** Formato del file CSV degli incarichi (uguale in esportazione e importazione). */
export const COLONNE_INCARICHI = ['Email', 'Cognome', 'Nome', 'Ruolo', 'Settimana', 'Dal', 'Al', 'Fascia', 'Tribù'] as const

export type PersonaRif = { id: string; nome: string; cognome: string; email: string | null }
export type RuoloRif = { id: string; codice: string; nome: string }
export type SettimanaRif = { id: string; numero: number; nome: string; data_inizio: string; data_fine: string }
export type FasciaRif = { id: string; nome: string }
export type TribuRif = { id: string; nome: string; fascia_id: string }

export type Incarico = {
  id?: string
  profilo_id: string
  ruolo_id: string
  settimana_id: string | null
  valido_dal: string | null
  valido_al: string | null
  fascia_id: string | null
  tribu_id: string | null
}

export type Riferimenti = {
  persone: PersonaRif[]
  ruoli: RuoloRif[]
  settimane: SettimanaRif[]
  fasce: FasciaRif[]
  tribu: TribuRif[]
}

export type RigaImport = { riga: number; testo: string; incarico?: Incarico; errori: string[]; doppione?: boolean }

const norm = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Accetta 2027-06-14, 14/06/2027, 14-06-2027, 14/6/27. */
export function leggiData(s: string): string | null | undefined {
  const t = s.trim()
  if (!t) return null
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) return valida(+m[1], +m[2], +m[3])
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (m) return valida(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1])
  return undefined
}
function valida(a: number, me: number, g: number) {
  const d = new Date(Date.UTC(a, me - 1, g))
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== me - 1 || d.getUTCDate() !== g) return undefined
  return d.toISOString().slice(0, 10)
}

function trovaSettimana(s: string, settimane: SettimanaRif[]) {
  const n = norm(s)
  const numero = n.match(/^(?:settimana |sett |s)?(\d+)$/)
  return settimane.find((x) => norm(x.nome) === n || (numero && x.numero === +numero[1]))
}

/** Trasforma le righe del CSV in incarichi, con gli errori riga per riga in italiano. */
export function interpretaIncarichi(righe: string[][], rif: Riferimenti, esistenti: Incarico[] = []): RigaImport[] {
  if (righe.length === 0) return []
  const intest = righe[0].map(norm)
  const col = (nome: string) => intest.indexOf(norm(nome))
  const ci = Object.fromEntries(COLONNE_INCARICHI.map((c) => [c, col(c)])) as Record<(typeof COLONNE_INCARICHI)[number], number>
  if (ci.Ruolo < 0 || (ci.Email < 0 && (ci.Cognome < 0 || ci.Nome < 0))) {
    return [{ riga: 1, testo: righe[0].join(' · '), errori: ['Intestazione non valida: servono almeno le colonne Email (o Cognome e Nome) e Ruolo. Scarica il modello.'] }]
  }
  const perEmail = new Map(rif.persone.filter((p) => p.email).map((p) => [p.email!.toLowerCase(), p]))
  const chiave = (i: Incarico) => [i.profilo_id, i.ruolo_id, i.settimana_id ?? i.valido_dal ?? '', i.fascia_id ?? '', i.tribu_id ?? ''].join('|')
  const visti = new Set(esistenti.map(chiave))

  return righe.slice(1).map((r, n) => {
    const v = (k: (typeof COLONNE_INCARICHI)[number]) => (ci[k] >= 0 ? (r[ci[k]] ?? '').trim() : '')
    const errori: string[] = []
    const email = v('Email').toLowerCase()
    let persona = email ? perEmail.get(email) : undefined
    if (!persona && !email && v('Cognome')) {
      const simili = rif.persone.filter((p) => norm(p.cognome) === norm(v('Cognome')) && norm(p.nome) === norm(v('Nome')))
      if (simili.length === 1) persona = simili[0]
      else if (simili.length > 1) errori.push(`Più persone si chiamano ${v('Nome')} ${v('Cognome')}: indica l’email`)
    }
    if (!persona && errori.length === 0) {
      errori.push(email ? `Nessun account con l’email ${email}: la persona deve prima registrarsi` : `Persona non trovata: ${v('Nome')} ${v('Cognome')}`)
    }
    const ruolo = rif.ruoli.find((x) => norm(x.nome) === norm(v('Ruolo')) || norm(x.codice) === norm(v('Ruolo')))
    if (!ruolo) errori.push(v('Ruolo') ? `Ruolo sconosciuto: ${v('Ruolo')}` : 'Manca il ruolo')

    let settimana: SettimanaRif | undefined
    if (v('Settimana')) {
      settimana = trovaSettimana(v('Settimana'), rif.settimane)
      if (!settimana) errori.push(`Settimana sconosciuta: ${v('Settimana')}`)
    }
    const dal = leggiData(v('Dal'))
    const al = leggiData(v('Al'))
    if (dal === undefined) errori.push(`Data “Dal” non valida: ${v('Dal')}`)
    if (al === undefined) errori.push(`Data “Al” non valida: ${v('Al')}`)
    if (dal && al && al < dal) errori.push('La data “Al” è prima di “Dal”')

    let tribu: TribuRif | undefined
    if (v('Tribù')) {
      tribu = rif.tribu.find((t) => norm(t.nome) === norm(v('Tribù')))
      if (!tribu) errori.push(`Tribù sconosciuta: ${v('Tribù')}`)
    }
    let fascia: FasciaRif | undefined
    if (v('Fascia')) {
      fascia = rif.fasce.find((f) => norm(f.nome) === norm(v('Fascia')))
      if (!fascia) errori.push(`Fascia sconosciuta: ${v('Fascia')}`)
    } else if (tribu) fascia = rif.fasce.find((f) => f.id === tribu!.fascia_id)
    if (tribu && fascia && tribu.fascia_id !== fascia.id) errori.push(`La tribù ${tribu.nome} non è della fascia ${fascia.nome}`)
    if (tribu && !settimana) errori.push('Per assegnare una tribù indica anche la settimana')

    const base = { riga: n + 2, testo: r.filter(Boolean).join(' · ') }
    if (errori.length || !persona || !ruolo) return { ...base, errori }
    const incarico: Incarico = {
      profilo_id: persona.id, ruolo_id: ruolo.id, settimana_id: settimana?.id ?? null,
      valido_dal: dal ?? settimana?.data_inizio ?? null, valido_al: al ?? settimana?.data_fine ?? null,
      fascia_id: fascia?.id ?? null, tribu_id: tribu?.id ?? null,
    }
    const k = chiave(incarico)
    const doppione = visti.has(k)
    visti.add(k)
    return { ...base, incarico, errori, doppione }
  })
}

/** CSV degli incarichi, nello stesso formato accettato da interpretaIncarichi. */
export function incarichiCSV(incarichi: Incarico[], rif: Riferimenti): string {
  const p = new Map(rif.persone.map((x) => [x.id, x]))
  const r = new Map(rif.ruoli.map((x) => [x.id, x]))
  const s = new Map(rif.settimane.map((x) => [x.id, x]))
  const f = new Map(rif.fasce.map((x) => [x.id, x]))
  const t = new Map(rif.tribu.map((x) => [x.id, x]))
  const righe = incarichi
    .map((i) => {
      const persona = p.get(i.profilo_id)
      return [
        persona?.email ?? '', persona?.cognome ?? '', persona?.nome ?? '', r.get(i.ruolo_id)?.nome ?? '',
        i.settimana_id ? s.get(i.settimana_id)?.nome ?? '' : '',
        i.settimana_id ? '' : i.valido_dal ?? '', i.settimana_id ? '' : i.valido_al ?? '',
        i.fascia_id ? f.get(i.fascia_id)?.nome ?? '' : '', i.tribu_id ? t.get(i.tribu_id)?.nome ?? '' : '',
      ]
    })
    .sort((a, b) => (a[4] + a[1] + a[2]).localeCompare(b[4] + b[1] + b[2]))
  return aCSV([...COLONNE_INCARICHI], righe)
}

export function modelloIncarichiCSV(): string {
  return aCSV([...COLONNE_INCARICHI], [
    ['mario.rossi@email.it', 'Rossi', 'Mario', 'Capo tribù', 'Settimana 1', '', '', '', 'Apache'],
    ['giulia.bianchi@email.it', 'Bianchi', 'Giulia', 'Capo fascia', 'Settimana 1', '', '', 'Medie', ''],
    ['luca.verdi@email.it', 'Verdi', 'Luca', 'Segreteria', '', '01/06/2027', '31/07/2027', '', ''],
  ])
}
