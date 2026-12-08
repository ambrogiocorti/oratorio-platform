import { BarChart3, Download, HandHeart, PackageSearch, Plus, Trash2, Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Tabella, Titolo, Vuoto } from '../components/ui'
import { aCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate } from '../lib/estate'
import { data, dataLunga, oggiISO } from '../lib/formato'
import { FEEDBACK_SETTIMANA, riassuntoDomanda, type Domanda } from '../lib/staff'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'

const AREE: Record<string, string> = { cucina: 'Cucina', bar: 'Bar', pulizie: 'Pulizie', assistenza: 'Assistenza', altro: 'Altro' }
const orario = (a: string | null, b: string | null) => (a ? `${a.slice(0, 5)}${b ? `–${b.slice(0, 5)}` : ''}` : '')

type Turno = { id: string; oratorio_id: string; area: string; data: string; ora_inizio: string | null; ora_fine: string | null; posti: number; note: string | null }

// ---------------------------------------------------------------------
// Volontari: iscrizione e turni (per tutti)
// ---------------------------------------------------------------------
async function caricaVolontario(uid: string) {
  const [v, t, o, mie] = await Promise.all([
    supabase!.from('volontari').select('*').eq('profilo_id', uid).maybeSingle(),
    supabase!.from('volontari_turni').select('*').gte('data', oggiISO()).order('data').order('ora_inizio'),
    supabase!.rpc('turni_occupati'),
    supabase!.from('volontari_iscrizioni').select('turno_id').eq('profilo_id', uid),
  ])
  return {
    volontario: v.data as { aree: string[]; telefono: string | null; note: string | null; attivo: boolean } | null,
    turni: ok(t) as Turno[],
    occupati: new Map((ok(o) as { turno_id: string; iscritti: number }[]).map((x) => [x.turno_id, Number(x.iscritti)])),
    miei: new Set((ok(mie) as { turno_id: string }[]).map((x) => x.turno_id)),
  }
}

export function FaiIlVolontario() {
  const { sessione, profilo } = useSessione()
  const uid = sessione!.user.id
  const { dati, errore, ricarica } = useCarica(() => caricaVolontario(uid), [uid])
  const [aree, setAree] = useState<string[] | null>(null)
  const [tel, setTel] = useState<string | null>(null)
  const [erroreAz, setErroreAz] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  const a = aree ?? dati.volontario?.aree ?? []
  const t = tel ?? dati.volontario?.telefono ?? profilo?.telefono ?? ''

  async function salva(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.from('volontari').upsert({ profilo_id: uid, aree: a, telefono: t.trim() || null, attivo: true })
    if (error) return setErroreAz(traduciErrore(error.message))
    await ricarica()
  }
  async function turno(id: string, iscritto: boolean) {
    setErroreAz(null)
    const { error } = iscritto
      ? await supabase!.from('volontari_iscrizioni').delete().eq('turno_id', id).eq('profilo_id', uid)
      : await supabase!.from('volontari_iscrizioni').insert({ turno_id: id })
    if (error) setErroreAz(traduciErrore(error.message))
    await ricarica()
  }

  return (
    <div className="max-w-3xl">
      <Titolo sotto="Genitori, nonni e amici dell’oratorio: date una mano in cucina, al bar, nelle pulizie o nell’assistenza.">Fai il volontario</Titolo>
      {erroreAz && <div className="mb-4"><Avviso tipo="errore">{erroreAz}</Avviso></div>}
      <form onSubmit={salva}>
        <Scheda className="mb-6">
          <h2 className="font-bold">{dati.volontario ? 'Le tue disponibilità' : 'Diventa volontario'}</h2>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {Object.entries(AREE).map(([k, v]) => (
              <Spunta key={k} id={`va${k}`} etichetta={v} checked={a.includes(k)} onChange={(on) => setAree(on ? [...a, k] : a.filter((x) => x !== k))} />
            ))}
          </div>
          <div className="mt-4 max-w-xs"><Campo id="vt" etichetta="Telefono" type="tel" required value={t} onChange={(e) => setTel(e.target.value)} /></div>
          <div className="mt-4"><Bottone type="submit" disabled={a.length === 0}><HandHeart className="h-4 w-4" /> {dati.volontario ? 'Aggiorna' : 'Mi rendo disponibile'}</Bottone></div>
        </Scheda>
      </form>
      {dati.volontario && (
        <>
          <h2 className="mb-3 text-lg font-bold">Turni</h2>
          {dati.turni.length === 0 ? <Vuoto titolo="Nessun turno in programma" /> : (
            <ul className="flex flex-col gap-2">
              {dati.turni.map((x) => {
                const occ = dati.occupati.get(x.id) ?? 0
                const mio = dati.miei.has(x.id)
                const pieno = occ >= x.posti && !mio
                return (
                  <li key={x.id}>
                    <Scheda className="flex flex-wrap items-center gap-3 !p-4">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{AREE[x.area]} · {data(x.data, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
                        <div className="text-sm text-ink-3">{orario(x.ora_inizio, x.ora_fine)}{x.note ? ` · ${x.note}` : ''} · {occ}/{x.posti} posti</div>
                      </div>
                      {mio ? <Bottone variante="secondario" onClick={() => void turno(x.id, true)}>Annulla</Bottone>
                        : <Bottone disabled={pieno} onClick={() => void turno(x.id, false)}>{pieno ? 'Completo' : 'Ci sono'}</Bottone>}
                    </Scheda>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Turni dei volontari (segreteria, don, coordinatori)
// ---------------------------------------------------------------------
type Vol = { profilo_id: string; nome: string; cognome: string; email: string | null; telefono: string | null; aree: string[]; note: string | null; attivo: boolean }

async function caricaTurni() {
  const [t, i, v] = await Promise.all([
    supabase!.from('volontari_turni').select('*').order('data', { ascending: false }),
    supabase!.from('volontari_iscrizioni').select('turno_id, profilo_id'),
    supabase!.rpc('volontari_elenco'),
  ])
  return { turni: ok(t) as Turno[], iscrizioni: ok(i) as { turno_id: string; profilo_id: string }[], volontari: ok(v) as Vol[] }
}

export function TurniVolontari() {
  const { oratorio } = useSessione()
  const { dati, errore, ricarica } = useCarica(caricaTurni, [])
  const [nuovo, setNuovo] = useState<Partial<Turno> | null>(null)
  const [erroreAz, setErroreAz] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  const vol = (id: string) => dati.volontari.find((v) => v.profilo_id === id)

  async function salva(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.from('volontari_turni').insert({
      oratorio_id: oratorio!.id, area: nuovo!.area, data: nuovo!.data, ora_inizio: nuovo!.ora_inizio || null,
      ora_fine: nuovo!.ora_fine || null, posti: Number(nuovo!.posti) || 1, note: nuovo!.note?.trim() || null,
    })
    if (error) return setErroreAz(traduciErrore(error.message))
    setNuovo(null)
    await ricarica()
  }
  function esporta() {
    scaricaCSV(`volontari-${oggiISO()}.csv`, aCSV(['Cognome', 'Nome', 'Telefono', 'Email', 'Aree', 'Note'],
      dati!.volontari.map((v) => [v.cognome, v.nome, v.telefono, v.email, v.aree.map((a) => AREE[a] ?? a).join(', '), v.note])))
  }

  return (
    <>
      <Titolo sotto={`${dati.volontari.filter((v) => v.attivo).length} volontari disponibili. Si iscrivono da soli ai turni dalla pagina “Fai il volontario”.`}>Turni dei volontari</Titolo>
      {erroreAz && <div className="mb-4"><Avviso tipo="errore">{erroreAz}</Avviso></div>}
      <div className="mb-5 flex flex-wrap gap-2">
        <Bottone onClick={() => setNuovo({ area: 'cucina', data: oggiISO(), posti: 2 })}><Plus className="h-4 w-4" /> Nuovo turno</Bottone>
        <Bottone variante="secondario" onClick={esporta}><Download className="h-4 w-4" /> Elenco volontari</Bottone>
      </div>
      {dati.turni.length === 0 ? <Vuoto titolo="Nessun turno" /> : (
        <Tabella>
          <thead><tr><th>Quando</th><th>Area</th><th>Posti</th><th>Volontari</th><th /></tr></thead>
          <tbody>
            {dati.turni.map((x) => {
              const chi = dati.iscrizioni.filter((i) => i.turno_id === x.id).map((i) => vol(i.profilo_id))
              return (
                <tr key={x.id}>
                  <td className="whitespace-nowrap">{data(x.data, { weekday: 'short', day: 'numeric', month: 'short' })} {orario(x.ora_inizio, x.ora_fine)}</td>
                  <td>{AREE[x.area]}{x.note && <div className="text-xs text-ink-3">{x.note}</div>}</td>
                  <td><Etichetta tono={chi.length >= x.posti ? 'ok' : 'attesa'}>{chi.length}/{x.posti}</Etichetta></td>
                  <td className="text-sm">{chi.map((v, n) => <div key={n}>{v ? `${v.nome} ${v.cognome}` : '—'}{v?.telefono && <span className="text-ink-3"> · {v.telefono}</span>}</div>)}</td>
                  <td><Bottone variante="testo" aria-label="Elimina" onClick={async () => { if (confirm('Eliminare il turno?')) { await supabase!.from('volontari_turni').delete().eq('id', x.id); await ricarica() } }}><Trash2 className="h-4 w-4" /></Bottone></td>
                </tr>
              )
            })}
          </tbody>
        </Tabella>
      )}
      {nuovo && (
        <Modale titolo="Nuovo turno" aperta onChiudi={() => setNuovo(null)}>
          <form onSubmit={salva} className="grid grid-cols-2 gap-4">
            <Selezione id="ta" etichetta="Area" value={nuovo.area} opzioni={Object.entries(AREE).map(([valore, etichetta]) => ({ valore, etichetta }))}
              onChange={(e) => setNuovo({ ...nuovo, area: e.target.value })} />
            <Campo id="td" etichetta="Giorno" type="date" required value={nuovo.data ?? ''} onChange={(e) => setNuovo({ ...nuovo, data: e.target.value })} />
            <Campo id="ti" etichetta="Dalle" type="time" value={nuovo.ora_inizio ?? ''} onChange={(e) => setNuovo({ ...nuovo, ora_inizio: e.target.value })} />
            <Campo id="tf" etichetta="Alle" type="time" value={nuovo.ora_fine ?? ''} onChange={(e) => setNuovo({ ...nuovo, ora_fine: e.target.value })} />
            <Campo id="tp" etichetta="Posti" type="number" min={1} value={nuovo.posti ?? 1} onChange={(e) => setNuovo({ ...nuovo, posti: Number(e.target.value) })} />
            <Campo id="tn" etichetta="Note" value={nuovo.note ?? ''} onChange={(e) => setNuovo({ ...nuovo, note: e.target.value })} />
            <div className="col-span-2 flex justify-end"><Bottone type="submit">Salva</Bottone></div>
          </form>
        </Modale>
      )}
    </>
  )
}

// ---------------------------------------------------------------------
// Oggetti smarriti (niente foto)
// ---------------------------------------------------------------------
type Oggetto = { id: string; descrizione: string; luogo: string | null; trovato_il: string; restituito_il: string | null; restituito_a: string | null }

export function OggettiSmarriti() {
  const { permessi, oratorio } = useSessione()
  const gestisce = permessi.has('smarriti.gestisci')
  const { dati, errore, ricarica } = useCarica(async () => ok(await supabase!.from('oggetti_smarriti').select('*').order('trovato_il', { ascending: false })) as Oggetto[], [])
  const [desc, setDesc] = useState('')
  const [luogo, setLuogo] = useState('')
  const [restituisci, setRestituisci] = useState<Oggetto | null>(null)
  const [a, setA] = useState('')
  const [cerca, setCerca] = useState('')
  const [erroreAz, setErroreAz] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />

  async function aggiungi(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.from('oggetti_smarriti').insert({ oratorio_id: oratorio!.id, descrizione: desc.trim(), luogo: luogo.trim() || null })
    if (error) return setErroreAz(traduciErrore(error.message))
    setDesc(''); setLuogo('')
    await ricarica()
  }
  async function cambia(o: Oggetto, restituito: boolean) {
    const { error } = await supabase!.from('oggetti_smarriti').update(restituito ? { restituito_il: oggiISO(), restituito_a: a.trim() || null } : { restituito_il: null, restituito_a: null }).eq('id', o.id)
    if (error) return setErroreAz(traduciErrore(error.message))
    setRestituisci(null); setA('')
    await ricarica()
  }
  const lista = dati.filter((o) => `${o.descrizione} ${o.luogo ?? ''}`.toLowerCase().includes(cerca.toLowerCase()))
  const daRitirare = lista.filter((o) => !o.restituito_il)

  return (
    <div className="max-w-3xl">
      <Titolo sotto="Hai perso qualcosa? Guarda qui e chiedi in segreteria, all’ingresso.">Oggetti smarriti</Titolo>
      {erroreAz && <div className="mb-4"><Avviso tipo="errore">{erroreAz}</Avviso></div>}
      {gestisce && (
        <form onSubmit={aggiungi} className="mb-6 grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
          <Campo id="od" etichetta="Cosa è stato trovato" required placeholder="es. felpa blu taglia 10 anni con zip" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <Campo id="ol" etichetta="Dove" value={luogo} onChange={(e) => setLuogo(e.target.value)} />
          <Bottone type="submit" className="h-11"><Plus className="h-4 w-4" /> Aggiungi</Bottone>
        </form>
      )}
      <input value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca (es. felpa, borraccia)…" className="mb-4 h-11 w-full rounded-lg border border-line bg-surface px-3" />
      {daRitirare.length === 0 ? <Vuoto titolo="Nessun oggetto da ritirare" /> : (
        <ul className="flex flex-col gap-2">
          {daRitirare.map((o) => (
            <li key={o.id}>
              <Scheda className="flex flex-wrap items-center gap-3 !p-4">
                <PackageSearch className="h-5 w-5 shrink-0 text-brand-ink" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{o.descrizione}</div>
                  <div className="text-sm text-ink-3">Trovato il {dataLunga(o.trovato_il)}{o.luogo ? ` · ${o.luogo}` : ''}</div>
                </div>
                {gestisce && <Bottone variante="secondario" onClick={() => setRestituisci(o)}>Restituito</Bottone>}
              </Scheda>
            </li>
          ))}
        </ul>
      )}
      {gestisce && lista.some((o) => o.restituito_il) && (
        <>
          <h2 className="mt-8 mb-2 text-lg font-bold">Già restituiti</h2>
          <ul className="text-sm">
            {lista.filter((o) => o.restituito_il).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 border-b border-line py-2">
                <span>{o.descrizione} <span className="text-ink-3">· {data(o.restituito_il)}{o.restituito_a ? ` a ${o.restituito_a}` : ''}</span></span>
                <Bottone variante="testo" aria-label="Annulla restituzione" onClick={() => void cambia(o, false)}><Undo2 className="h-4 w-4" /></Bottone>
              </li>
            ))}
          </ul>
        </>
      )}
      {restituisci && (
        <Modale titolo={`Restituito: ${restituisci.descrizione}`} aperta onChiudi={() => setRestituisci(null)}>
          <div className="grid gap-4">
            <Campo id="ra" etichetta="A chi (facoltativo)" value={a} onChange={(e) => setA(e.target.value)} />
            <div className="flex justify-end"><Bottone onClick={() => void cambia(restituisci, true)}>Conferma</Bottone></div>
          </div>
        </Modale>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Sondaggi e feedback
// ---------------------------------------------------------------------
type Sondaggio = {
  id: string; oratorio_id: string; titolo: string; descrizione: string | null; destinatari: 'tutti' | 'famiglie' | 'staff'
  domande: Domanda[]; anonimo: boolean; aperto_fino: string | null; settimana_id: string | null; created_at: string
}
const DEST: Record<Sondaggio['destinatari'], string> = { tutti: 'Tutti', famiglie: 'Famiglie', staff: 'Staff' }

export function Sondaggi() {
  const { dati, errore, ricarica } = useCarica(async () => {
    const [s, r] = await Promise.all([
      supabase!.from('sondaggi').select('*').order('created_at', { ascending: false }),
      supabase!.from('sondaggi_risposte').select('sondaggio_id, risposte'),
    ])
    return { sondaggi: ok(s) as Sondaggio[], risposte: new Map((ok(r) as { sondaggio_id: string; risposte: Record<string, unknown> }[]).map((x) => [x.sondaggio_id, x.risposte])) }
  }, [])
  const [aperto, setAperto] = useState<Sondaggio | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  const oggi = oggiISO()
  const aperti = dati.sondaggi.filter((s) => !s.aperto_fino || s.aperto_fino >= oggi)
  return (
    <div className="max-w-3xl">
      <Titolo sotto="La vostra opinione ci aiuta a migliorare. Le risposte anonime non mostrano il vostro nome.">Sondaggi</Titolo>
      {aperti.length === 0 ? <Vuoto titolo="Nessun sondaggio aperto" /> : (
        <ul className="flex flex-col gap-3">
          {aperti.map((s) => {
            const fatto = dati.risposte.has(s.id)
            return (
              <li key={s.id}>
                <Scheda className="flex flex-wrap items-center gap-3 !p-4">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{s.titolo}</div>
                    <div className="text-sm text-ink-3">{s.anonimo ? 'Anonimo' : 'Con il nome'}{s.aperto_fino ? ` · fino al ${data(s.aperto_fino)}` : ''}</div>
                  </div>
                  <Bottone variante={fatto ? 'secondario' : 'primario'} onClick={() => setAperto(s)}>{fatto ? 'Modifica risposta' : 'Rispondi'}</Bottone>
                </Scheda>
              </li>
            )
          })}
        </ul>
      )}
      {aperto && <ModaleRisposta sondaggio={aperto} iniziali={dati.risposte.get(aperto.id)} onChiudi={() => setAperto(null)} onFatto={async () => { setAperto(null); await ricarica() }} />}
    </div>
  )
}

function ModaleRisposta({ sondaggio, iniziali, onChiudi, onFatto }: { sondaggio: Sondaggio; iniziali?: Record<string, unknown>; onChiudi: () => void; onFatto: () => Promise<void> }) {
  const [r, setR] = useState<Record<string, unknown>>(iniziali ?? {})
  const [errore, setErrore] = useState<string | null>(null)
  async function invia(e: FormEvent) {
    e.preventDefault()
    const { error } = iniziali
      ? await supabase!.from('sondaggi_risposte').update({ risposte: r }).eq('sondaggio_id', sondaggio.id).eq('profilo_id', (await supabase!.auth.getUser()).data.user!.id)
      : await supabase!.from('sondaggi_risposte').insert({ sondaggio_id: sondaggio.id, risposte: r })
    if (error) return setErrore(traduciErrore(error.message))
    await onFatto()
  }
  return (
    <Modale titolo={sondaggio.titolo} aperta onChiudi={onChiudi} larga>
      <form onSubmit={invia} className="flex flex-col gap-5">
        {sondaggio.descrizione && <p className="text-ink-2">{sondaggio.descrizione}</p>}
        {sondaggio.domande.map((d) => (
          <div key={d.id}>
            <div className="mb-2 font-medium">{d.testo}</div>
            {d.tipo === 'voto' && (
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setR({ ...r, [d.id]: n })} aria-pressed={r[d.id] === n}
                    className={`h-11 w-11 rounded-lg border text-lg font-bold ${r[d.id] === n ? 'border-brand-ink bg-brand-tint text-brand-ink' : 'border-line'}`}>{n}</button>
                ))}
              </div>
            )}
            {d.tipo === 'scelta' && (
              <div className="flex flex-col gap-1">
                {(d.opzioni ?? []).map((o) => (
                  <label key={o} className="flex items-center gap-2"><input type="radio" name={d.id} checked={r[d.id] === o} onChange={() => setR({ ...r, [d.id]: o })} className="accent-[var(--brand)]" /> {o}</label>
                ))}
              </div>
            )}
            {d.tipo === 'testo' && <AreaTesto id={`d${d.id}`} etichetta="" rows={3} value={String(r[d.id] ?? '')} onChange={(e) => setR({ ...r, [d.id]: e.target.value })} />}
          </div>
        ))}
        {errore && <Avviso tipo="errore">{errore}</Avviso>}
        <div className="flex justify-end"><Bottone type="submit">Invia</Bottone></div>
      </form>
    </Modale>
  )
}

export function GestioneSondaggi() {
  const { oratorio } = useSessione()
  const { dati, errore, ricarica } = useCarica(async () => {
    const [s, e] = await Promise.all([supabase!.from('sondaggi').select('*').order('created_at', { ascending: false }), caricaEstate()])
    return { sondaggi: ok(s) as Sondaggio[], settimane: e.settimane }
  }, [])
  const [nuovo, setNuovo] = useState<Partial<Sondaggio> | null>(null)
  const [risultati, setRisultati] = useState<Sondaggio | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  return (
    <>
      <Titolo sotto="Sondaggi per famiglie o staff e feedback di fine settimana, anonimi o con il nome.">Sondaggi e feedback</Titolo>
      <div className="mb-5 flex flex-wrap gap-2">
        <Bottone onClick={() => setNuovo({ oratorio_id: oratorio!.id, titolo: 'Com’è andata la settimana?', destinatari: 'famiglie', anonimo: true, domande: FEEDBACK_SETTIMANA })}>
          <Plus className="h-4 w-4" /> Feedback di fine settimana
        </Bottone>
        <Bottone variante="secondario" onClick={() => setNuovo({ oratorio_id: oratorio!.id, destinatari: 'famiglie', anonimo: true, domande: [{ id: 'q1', testo: '', tipo: 'voto' }] })}>
          <Plus className="h-4 w-4" /> Sondaggio libero
        </Bottone>
      </div>
      {dati.sondaggi.length === 0 ? <Vuoto titolo="Nessun sondaggio" /> : (
        <ul className="flex flex-col gap-2">
          {dati.sondaggi.map((s) => (
            <li key={s.id}>
              <Scheda className="flex flex-wrap items-center gap-3 !p-4">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{s.titolo}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Etichetta tono="brand">{DEST[s.destinatari]}</Etichetta>
                    {s.anonimo && <Etichetta>Anonimo</Etichetta>}
                    {s.aperto_fino && <Etichetta tono={s.aperto_fino < oggiISO() ? 'neutro' : 'ok'}>{s.aperto_fino < oggiISO() ? 'Chiuso' : `Fino al ${data(s.aperto_fino)}`}</Etichetta>}
                  </div>
                </div>
                <Bottone variante="secondario" onClick={() => setRisultati(s)}><BarChart3 className="h-4 w-4" /> Risultati</Bottone>
                <Bottone variante="testo" aria-label="Elimina" onClick={async () => { if (confirm('Eliminare il sondaggio e le risposte?')) { await supabase!.from('sondaggi').delete().eq('id', s.id); await ricarica() } }}><Trash2 className="h-4 w-4" /></Bottone>
              </Scheda>
            </li>
          ))}
        </ul>
      )}
      {nuovo && <ModaleSondaggio sondaggio={nuovo} settimane={dati.settimane} onChiudi={() => setNuovo(null)} onSalvato={async () => { setNuovo(null); await ricarica() }} />}
      {risultati && <ModaleRisultati sondaggio={risultati} onChiudi={() => setRisultati(null)} />}
    </>
  )
}

function ModaleSondaggio({ sondaggio, settimane, onChiudi, onSalvato }: { sondaggio: Partial<Sondaggio>; settimane: { id: string; nome: string }[]; onChiudi: () => void; onSalvato: () => Promise<void> }) {
  const [s, setS] = useState(sondaggio)
  const [errore, setErrore] = useState<string | null>(null)
  const domande = s.domande ?? []
  const setD = (i: number, d: Partial<Domanda>) => setS({ ...s, domande: domande.map((x, n) => (n === i ? { ...x, ...d } : x)) })
  async function salva(e: FormEvent) {
    e.preventDefault()
    const pulite = domande.filter((d) => d.testo.trim()).map((d) => ({ ...d, testo: d.testo.trim(), opzioni: d.tipo === 'scelta' ? (d.opzioni ?? []).filter(Boolean) : undefined }))
    const { error } = await supabase!.from('sondaggi').insert({
      oratorio_id: s.oratorio_id, titolo: s.titolo?.trim(), descrizione: s.descrizione?.trim() || null, destinatari: s.destinatari,
      domande: pulite, anonimo: s.anonimo ?? true, aperto_fino: s.aperto_fino || null, settimana_id: s.settimana_id || null,
    })
    if (error) return setErrore(traduciErrore(error.message))
    await onSalvato()
  }
  return (
    <Modale titolo="Nuovo sondaggio" aperta onChiudi={onChiudi} larga>
      <form onSubmit={salva} className="grid gap-4 sm:grid-cols-2">
        <Campo id="st" etichetta="Titolo" required className="sm:col-span-2" value={s.titolo ?? ''} onChange={(e) => setS({ ...s, titolo: e.target.value })} />
        <AreaTesto id="sd" etichetta="Introduzione (facoltativa)" rows={2} className="sm:col-span-2" value={s.descrizione ?? ''} onChange={(e) => setS({ ...s, descrizione: e.target.value })} />
        <Selezione id="sde" etichetta="Per chi" value={s.destinatari} opzioni={Object.entries(DEST).map(([valore, etichetta]) => ({ valore, etichetta }))}
          onChange={(e) => setS({ ...s, destinatari: e.target.value as Sondaggio['destinatari'] })} />
        <Campo id="sf" etichetta="Aperto fino al" type="date" value={s.aperto_fino ?? ''} onChange={(e) => setS({ ...s, aperto_fino: e.target.value })} />
        <Selezione id="ss" etichetta="Settimana (per il feedback)" vuota="Nessuna" value={s.settimana_id ?? ''} opzioni={settimane.map((x) => ({ valore: x.id, etichetta: x.nome }))}
          onChange={(e) => setS({ ...s, settimana_id: e.target.value || null })} />
        <div className="flex items-end"><Spunta id="sa" etichetta="Anonimo" checked={s.anonimo ?? true} onChange={(v) => setS({ ...s, anonimo: v })} /></div>
        <div className="flex flex-col gap-3 sm:col-span-2">
          <div className="font-semibold">Domande</div>
          {domande.map((d, i) => (
            <div key={i} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
              <Campo id={`q${i}`} etichetta={`Domanda ${i + 1}`} value={d.testo} onChange={(e) => setD(i, { testo: e.target.value })} />
              <Selezione id={`qt${i}`} etichetta="Tipo" value={d.tipo} opzioni={[{ valore: 'voto', etichetta: 'Voto da 1 a 5' }, { valore: 'scelta', etichetta: 'Scelta' }, { valore: 'testo', etichetta: 'Risposta libera' }]}
                onChange={(e) => setD(i, { tipo: e.target.value as Domanda['tipo'] })} />
              <Bottone type="button" variante="testo" aria-label="Togli" onClick={() => setS({ ...s, domande: domande.filter((_, n) => n !== i) })}><Trash2 className="h-4 w-4" /></Bottone>
              {d.tipo === 'scelta' && (
                <Campo id={`qo${i}`} etichetta="Opzioni, separate da virgola" className="sm:col-span-3" value={(d.opzioni ?? []).join(', ')}
                  onChange={(e) => setD(i, { opzioni: e.target.value.split(',').map((x) => x.trim()) })} />
              )}
            </div>
          ))}
          <div><Bottone type="button" variante="secondario" onClick={() => setS({ ...s, domande: [...domande, { id: `q${Date.now()}`, testo: '', tipo: 'voto' }] })}><Plus className="h-4 w-4" /> Domanda</Bottone></div>
        </div>
        {errore && <div className="sm:col-span-2"><Avviso tipo="errore">{errore}</Avviso></div>}
        <div className="flex justify-end sm:col-span-2"><Bottone type="submit" disabled={!domande.some((d) => d.testo.trim())}>Pubblica</Bottone></div>
      </form>
    </Modale>
  )
}

function ModaleRisultati({ sondaggio, onChiudi }: { sondaggio: Sondaggio; onChiudi: () => void }) {
  const { dati, errore } = useCarica(async () => ok(await supabase!.rpc('sondaggio_risultati', { p_sondaggio: sondaggio.id })) as { nome: string | null; risposte: Record<string, unknown> }[], [sondaggio.id])
  function esporta() {
    scaricaCSV(`sondaggio-${oggiISO()}.csv`, aCSV([...(sondaggio.anonimo ? [] : ['Nome']), ...sondaggio.domande.map((d) => d.testo)],
      (dati ?? []).map((r) => [...(sondaggio.anonimo ? [] : [r.nome]), ...sondaggio.domande.map((d) => String(r.risposte[d.id] ?? ''))])))
  }
  return (
    <Modale titolo={`Risultati: ${sondaggio.titolo}`} aperta onChiudi={onChiudi} larga>
      {errore && <Avviso tipo="errore">{errore}</Avviso>}
      {!dati ? <Caricamento /> : (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between"><b>{dati.length} risposte</b><Bottone variante="secondario" onClick={esporta}><Download className="h-4 w-4" /> CSV</Bottone></div>
          {sondaggio.domande.map((d) => {
            const r = riassuntoDomanda(d, dati.map((x) => x.risposte))
            return (
              <div key={d.id}>
                <div className="mb-1 font-semibold">{d.testo}</div>
                {r.tipo === 'voto' && <div className="text-2xl font-bold">{r.media ?? '—'}<span className="text-sm font-normal text-ink-3"> / 5 · {r.risposte} voti</span></div>}
                {r.tipo === 'scelta' && (
                  <ul className="text-sm">{Object.entries(r.conteggi).map(([o, n]) => (
                    <li key={o} className="flex items-center gap-2 py-0.5">
                      <span className="w-40 truncate">{o}</span>
                      <span className="h-2 rounded bg-brand" style={{ width: `${r.risposte ? (n / r.risposte) * 200 : 0}px` }} />
                      <span className="tabular-nums">{n}</span>
                    </li>
                  ))}</ul>
                )}
                {r.tipo === 'testo' && <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-sm">{r.testi.map((t, n) => <li key={n}>{t}</li>)}</ul>}
              </div>
            )
          })}
        </div>
      )}
    </Modale>
  )
}
