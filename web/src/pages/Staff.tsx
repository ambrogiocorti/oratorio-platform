import { CalendarDays, GraduationCap, Plus, Star, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate } from '../lib/estate'
import { COLORI_SQUADRE, data, dataLunga, ora, periodo } from '../lib/formato'
import { voceCalendario, type VoceCalendario } from '../lib/staff'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { Tribu } from '../lib/tipi'

type Incontro = { id: string; oratorio_id: string; titolo: string; descrizione: string | null; inizio: string; luogo: string | null; per: 'animatori' | 'volontari' | 'tutti' }
const PER: Record<Incontro['per'], string> = { animatori: 'Animatori', volontari: 'Volontari', tutti: 'Animatori e volontari' }

// ---------------------------------------------------------------------
// Il mio calendario: incarichi, tribù, formazione, turni da volontario
// ---------------------------------------------------------------------
async function caricaCalendario(uid: string) {
  const [estate, a, t, f, p, v] = await Promise.all([
    caricaEstate(),
    supabase!.from('assegnazioni_ruolo').select('valido_dal, valido_al, settimana_id, fascia_id, tribu_id, ruolo:ruoli(nome)').eq('profilo_id', uid),
    supabase!.from('tribu_animatori').select('settimana_id, incarico, tribu:tribu(nome, squadra)').eq('profilo_id', uid),
    supabase!.from('formazione_incontri').select('*').gte('inizio', new Date(Date.now() - 864e5).toISOString()).order('inizio'),
    supabase!.from('formazione_presenze').select('incontro_id').eq('profilo_id', uid),
    supabase!.from('volontari_iscrizioni').select('turno:volontari_turni(id, area, data, ora_inizio, ora_fine)').eq('profilo_id', uid),
  ])
  const sett = (id: string | null) => estate.settimane.find((s) => s.id === id)
  const voci: VoceCalendario[] = []
  for (const x of ok(a) as unknown as { valido_dal: string | null; valido_al: string | null; settimana_id: string | null; fascia_id: string | null; ruolo: { nome: string } }[]) {
    const s = sett(x.settimana_id)
    const fascia = estate.fasce.find((f) => f.id === x.fascia_id)?.nome
    voci.push(voceCalendario('incarico', `${x.ruolo.nome}${fascia ? ` · ${fascia}` : ''}`, s?.data_inizio ?? x.valido_dal, s?.data_fine ?? x.valido_al))
  }
  for (const x of ok(t) as unknown as { settimana_id: string; incarico: string; tribu: Pick<Tribu, 'nome' | 'squadra'> }[]) {
    const s = sett(x.settimana_id)
    if (s) voci.push({ ...voceCalendario('tribu', `Tribù ${x.tribu.nome} (${x.incarico})`, s.data_inizio, s.data_fine), colore: COLORI_SQUADRE[x.tribu.squadra]?.colore })
  }
  const presenze = new Set((ok(p) as { incontro_id: string }[]).map((x) => x.incontro_id))
  for (const x of ok(f) as Incontro[]) {
    voci.push({ ...voceCalendario('formazione', x.titolo, x.inizio.slice(0, 10), null), ora: ora(x.inizio), luogo: x.luogo, fatto: presenze.has(x.id) })
  }
  for (const x of ok(v) as unknown as { turno: { area: string; data: string; ora_inizio: string | null; ora_fine: string | null } }[]) {
    voci.push({ ...voceCalendario('turno', `Volontario: ${x.turno.area}`, x.turno.data, null), ora: x.turno.ora_inizio ? `${x.turno.ora_inizio.slice(0, 5)}–${x.turno.ora_fine?.slice(0, 5) ?? ''}` : undefined })
  }
  return voci.filter((x) => x.dal).sort((a, b) => (a.dal ?? '').localeCompare(b.dal ?? ''))
}

const TIPI: Record<VoceCalendario['tipo'], { nome: string; tono: 'brand' | 'ok' | 'attesa' | 'neutro' }> = {
  incarico: { nome: 'Incarico', tono: 'brand' }, tribu: { nome: 'Tribù', tono: 'ok' }, formazione: { nome: 'Formazione', tono: 'attesa' }, turno: { nome: 'Turno', tono: 'neutro' },
}

export function MioCalendario() {
  const { sessione } = useSessione()
  const { dati, errore } = useCarica(() => caricaCalendario(sessione!.user.id), [sessione?.user.id])
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  const oggi = new Date().toISOString().slice(0, 10)
  const prossimi = dati.filter((x) => (x.al ?? x.dal!) >= oggi)
  return (
    <div className="max-w-3xl">
      <Titolo sotto="I tuoi incarichi settimanali, la tribù, gli incontri di formazione e i turni da volontario.">Il mio calendario</Titolo>
      {prossimi.length === 0 ? <Vuoto titolo="Niente in programma">Quando il don o i coordinatori ti assegnano un incarico lo trovi qui.</Vuoto> : (
        <ul className="flex flex-col gap-3">
          {prossimi.map((x, n) => (
            <li key={n}>
              <Scheda className="flex items-center gap-4 !p-4">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-surface-2 text-center leading-tight">
                  <CalendarDays className="h-5 w-5 text-brand-ink" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Etichetta tono={TIPI[x.tipo].tono}>{TIPI[x.tipo].nome}</Etichetta>
                    {x.colore && <span className="h-3 w-3 rounded-full" style={{ background: x.colore }} />}
                    {x.fatto && <Etichetta tono="ok">Presente</Etichetta>}
                  </div>
                  <div className="mt-1 font-semibold">{x.titolo}</div>
                  <div className="text-sm text-ink-3">
                    {x.al && x.al !== x.dal ? periodo(x.dal!, x.al) : dataLunga(x.dal)}{x.ora ? ` · ${x.ora}` : ''}{x.luogo ? ` · ${x.luogo}` : ''}
                  </div>
                </div>
              </Scheda>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Formazione: incontri e presenze (senza attestati)
// ---------------------------------------------------------------------
type Persona = { id: string; nome: string; cognome: string }

async function caricaFormazione() {
  const [i, p, a] = await Promise.all([
    supabase!.from('formazione_incontri').select('*').order('inizio', { ascending: false }),
    supabase!.from('formazione_presenze').select('*'),
    supabase!.from('assegnazioni_ruolo').select('profilo:profili(id, nome, cognome)'),
  ])
  const persone = new Map<string, Persona>()
  for (const x of ok(a) as unknown as { profilo: Persona | null }[]) if (x.profilo) persone.set(x.profilo.id, x.profilo)
  return {
    incontri: ok(i) as Incontro[],
    presenze: ok(p) as { incontro_id: string; profilo_id: string }[],
    persone: [...persone.values()].sort((a, b) => a.cognome.localeCompare(b.cognome)),
  }
}

export function Formazione() {
  const { oratorio } = useSessione()
  const { dati, errore, ricarica } = useCarica(caricaFormazione, [])
  const [nuovo, setNuovo] = useState<Partial<Incontro> | null>(null)
  const [appello, setAppello] = useState<Incontro | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  return (
    <>
      <Titolo sotto="Incontri di formazione per animatori e volontari, con le presenze. Nessun attestato.">Formazione</Titolo>
      <div className="mb-5"><Bottone onClick={() => setNuovo({ oratorio_id: oratorio!.id, per: 'animatori' })}><Plus className="h-4 w-4" /> Nuovo incontro</Bottone></div>
      {dati.incontri.length === 0 ? <Vuoto titolo="Nessun incontro" /> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {dati.incontri.map((x) => {
            const n = dati.presenze.filter((p) => p.incontro_id === x.id).length
            return (
              <li key={x.id}>
                <Scheda className="!p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{x.titolo}</div>
                      <div className="text-sm text-ink-3">{dataLunga(x.inizio)} · {ora(x.inizio)}{x.luogo ? ` · ${x.luogo}` : ''}</div>
                      <div className="mt-1"><Etichetta>{PER[x.per]}</Etichetta></div>
                    </div>
                    <Bottone variante="secondario" onClick={() => setAppello(x)}><GraduationCap className="h-4 w-4" /> Presenti ({n})</Bottone>
                  </div>
                </Scheda>
              </li>
            )
          })}
        </ul>
      )}
      {nuovo && <ModaleIncontro incontro={nuovo} onChiudi={() => setNuovo(null)} onSalvato={async () => { setNuovo(null); await ricarica() }} />}
      {appello && (
        <Modale titolo={`Presenti: ${appello.titolo}`} aperta onChiudi={() => setAppello(null)}>
          {dati.persone.length === 0 ? <Vuoto titolo="Nessuno nello staff" /> : (
            <ul className="flex flex-col gap-1">
              {dati.persone.map((p) => {
                const c = dati.presenze.some((x) => x.incontro_id === appello.id && x.profilo_id === p.id)
                return (
                  <li key={p.id}>
                    <Spunta id={`fp${p.id}`} etichetta={`${p.cognome} ${p.nome}`.trim() || '(senza nome)'} checked={c} onChange={async (v) => {
                      if (v) await supabase!.from('formazione_presenze').insert({ incontro_id: appello.id, profilo_id: p.id })
                      else await supabase!.from('formazione_presenze').delete().eq('incontro_id', appello.id).eq('profilo_id', p.id)
                      await ricarica()
                    }} />
                  </li>
                )
              })}
            </ul>
          )}
        </Modale>
      )}
    </>
  )
}

function ModaleIncontro({ incontro, onChiudi, onSalvato }: { incontro: Partial<Incontro>; onChiudi: () => void; onSalvato: () => Promise<void> }) {
  const [x, setX] = useState(incontro)
  const [quando, setQuando] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  async function salva(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.from('formazione_incontri').insert({
      oratorio_id: x.oratorio_id, titolo: x.titolo?.trim(), descrizione: x.descrizione?.trim() || null,
      inizio: new Date(quando).toISOString(), luogo: x.luogo?.trim() || null, per: x.per,
    })
    if (error) return setErrore(traduciErrore(error.message))
    await onSalvato()
  }
  return (
    <Modale titolo="Nuovo incontro di formazione" aperta onChiudi={onChiudi}>
      <form onSubmit={salva} className="grid gap-4">
        <Campo id="ft" etichetta="Titolo" required value={x.titolo ?? ''} onChange={(e) => setX({ ...x, titolo: e.target.value })} />
        <Campo id="fq" etichetta="Quando" type="datetime-local" required value={quando} onChange={(e) => setQuando(e.target.value)} />
        <Campo id="fl" etichetta="Dove" value={x.luogo ?? ''} onChange={(e) => setX({ ...x, luogo: e.target.value })} />
        <Selezione id="fp" etichetta="Per" value={x.per} opzioni={Object.entries(PER).map(([valore, etichetta]) => ({ valore, etichetta }))}
          onChange={(e) => setX({ ...x, per: e.target.value as Incontro['per'] })} />
        <AreaTesto id="fd" etichetta="Descrizione" rows={3} value={x.descrizione ?? ''} onChange={(e) => setX({ ...x, descrizione: e.target.value })} />
        {errore && <Avviso tipo="errore">{errore}</Avviso>}
        <div className="flex justify-end"><Bottone type="submit">Salva</Bottone></div>
      </form>
    </Modale>
  )
}

// ---------------------------------------------------------------------
// Note e valutazioni sugli animatori (solo il don, se attivate)
// ---------------------------------------------------------------------
type Nota = { id: string; profilo_id: string; testo: string; valutazione: number | null; created_at: string }

async function caricaNote() {
  const [o, n, a] = await Promise.all([
    supabase!.from('oratori').select('note_animatori_attive').single(),
    supabase!.from('note_animatori').select('*').order('created_at', { ascending: false }),
    supabase!.from('assegnazioni_ruolo').select('profilo:profili(id, nome, cognome)'),
  ])
  const persone = new Map<string, Persona>()
  for (const x of ok(a) as unknown as { profilo: Persona | null }[]) if (x.profilo) persone.set(x.profilo.id, x.profilo)
  return {
    attive: (ok(o) as { note_animatori_attive: boolean }).note_animatori_attive,
    note: ok(n) as Nota[],
    persone: [...persone.values()].sort((a, b) => a.cognome.localeCompare(b.cognome)),
  }
}

export function NoteAnimatori() {
  const { sessione } = useSessione()
  const { dati, errore, ricarica } = useCarica(caricaNote, [])
  const [scelto, setScelto] = useState('')
  const [testo, setTesto] = useState('')
  const [voto, setVoto] = useState(0)
  const [erroreAz, setErroreAz] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />

  async function attiva(v: boolean) {
    const { error } = await supabase!.rpc('imposta_note_animatori', { p_attive: v })
    if (error) return setErroreAz(traduciErrore(error.message))
    await ricarica()
  }
  async function aggiungi(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.from('note_animatori').insert({ profilo_id: scelto, testo: testo.trim(), valutazione: voto || null })
    if (error) return setErroreAz(traduciErrore(error.message))
    setTesto(''); setVoto(0)
    await ricarica()
  }
  const persone = dati.persone.filter((p) => p.id !== sessione?.user.id)
  const note = dati.note.filter((n) => !scelto || n.profilo_id === scelto)
  const nome = (id: string) => { const p = dati.persone.find((x) => x.id === id); return p ? `${p.nome} ${p.cognome}` : '—' }

  return (
    <div className="max-w-3xl">
      <Titolo sotto="Note riservate: le vede solo chi ha questo permesso (di solito il don), mai l’animatore interessato.">Note sugli animatori</Titolo>
      {erroreAz && <div className="mb-4"><Avviso tipo="errore">{erroreAz}</Avviso></div>}
      <Scheda className="mb-6">
        <Spunta id="na" etichetta="Usa note e valutazioni" descrizione="Spegnendole restano salvate ma nessuno le può vedere." checked={dati.attive} onChange={(v) => void attiva(v)} />
      </Scheda>
      {dati.attive && (
        <>
          <form onSubmit={aggiungi} className="mb-6 grid gap-3">
            <Selezione id="np" etichetta="Animatore" vuota="Scegli…" required value={scelto} onChange={(e) => setScelto(e.target.value)}
              opzioni={persone.map((p) => ({ valore: p.id, etichetta: `${p.cognome} ${p.nome}` }))} />
            <AreaTesto id="nt" etichetta="Nota" rows={3} required value={testo} onChange={(e) => setTesto(e.target.value)} />
            <div className="flex items-center gap-1">
              <span className="mr-2 text-sm text-ink-2">Valutazione (facoltativa)</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setVoto(voto === n ? 0 : n)} aria-label={`${n} stelle`}>
                  <Star className={`h-6 w-6 ${n <= voto ? 'fill-amber-400 text-amber-400' : 'text-ink-3'}`} />
                </button>
              ))}
            </div>
            <div><Bottone type="submit" disabled={!scelto || !testo.trim()}>Aggiungi nota</Bottone></div>
          </form>
          {note.length === 0 ? <Vuoto titolo="Nessuna nota" /> : (
            <ul className="flex flex-col gap-3">
              {note.map((n) => (
                <li key={n.id}>
                  <Scheda className="!p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold">{nome(n.profilo_id)} {n.valutazione ? <span className="text-amber-500">{'★'.repeat(n.valutazione)}</span> : null}</div>
                        <div className="text-xs text-ink-3">{data(n.created_at)}</div>
                      </div>
                      <Bottone variante="testo" aria-label="Elimina" onClick={async () => { await supabase!.from('note_animatori').delete().eq('id', n.id); await ricarica() }}>
                        <Trash2 className="h-4 w-4" />
                      </Bottone>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm">{n.testo}</p>
                  </Scheda>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
