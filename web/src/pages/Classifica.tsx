import { Trash2, Trophy } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Scheda, Schede, Selezione, Tabella, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate, type DatiEstate } from '../lib/estate'
import { COLORI_SQUADRE, data, oggiISO, ora } from '../lib/formato'
import { classificaPer, type Periodo } from '../lib/punteggi'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { Punteggio, TipoGioco, Tribu } from '../lib/tipi'

type Dati = DatiEstate & { tribu: Tribu[]; punteggi: Punteggio[]; mieFasce: (string | null)[]; autori: Map<string, string> }

async function carica(): Promise<Dati> {
  const e = await caricaEstate()
  if (!e.edizione) return { ...e, tribu: [], punteggi: [], mieFasce: [], autori: new Map() }
  const uid = (await supabase!.auth.getUser()).data.user?.id
  const oggi = oggiISO()
  const [t, p, a, au] = await Promise.all([
    supabase!.from('tribu').select('*').eq('edizione_id', e.edizione.id).order('ordine'),
    supabase!.from('punteggi').select('*').order('created_at', { ascending: false }),
    supabase!.from('assegnazioni_ruolo').select('fascia_id, valido_dal, valido_al, ruolo:ruoli(ruoli_permessi(permesso_codice))').eq('profilo_id', uid ?? ''),
    supabase!.rpc('autori_punteggi'),
  ])
  const tribu = ok(t) as Tribu[]
  const ids = new Set(tribu.map((x) => x.id))
  const assegnazioni = ok(a) as unknown as { fascia_id: string | null; valido_dal: string | null; valido_al: string | null; ruolo: { ruoli_permessi: { permesso_codice: string }[] } }[]
  const mieFasce = assegnazioni
    .filter((x) => (!x.valido_dal || x.valido_dal <= oggi) && (!x.valido_al || x.valido_al >= oggi))
    .filter((x) => x.ruolo?.ruoli_permessi.some((r) => r.permesso_codice === 'classifica.gestisci'))
    .map((x) => x.fascia_id)
  return {
    ...e, tribu, mieFasce,
    punteggi: (ok(p) as Punteggio[]).filter((x) => ids.has(x.tribu_id)),
    autori: new Map((ok(au) as { id: string; nome: string; cognome: string }[]).map((x) => [x.id, `${x.nome} ${x.cognome}`.trim()])),
  }
}

/** Classifica live: la vedono e la modificano solo i capi fascia (per la propria fascia). */
export function Classifica() {
  const { dati, caricamento, errore, ricarica } = useCarica(carica, [])
  const [scheda, setScheda] = useState<'inserisci' | 'classifica' | 'storico'>('inserisci')

  // aggiornamento in tempo reale quando un altro capo fascia inserisce punti
  useEffect(() => {
    const canale = supabase!.channel('punteggi')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'punteggi' }, () => void ricarica())
      .subscribe()
    return () => { void supabase!.removeChannel(canale) }
  }, [ricarica])

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati?.edizione) return <Vuoto titolo="Nessuna estate configurata" />
  if (dati.tribu.length === 0) return <Vuoto titolo="Nessuna tribù">Le tribù si creano dalla pagina Tribù.</Vuoto>

  return (
    <>
      <Titolo sotto="Riservata ai capi fascia: comunicatela voi ai ragazzi.">Classifica</Titolo>
      <Schede attiva={scheda} onCambia={setScheda} schede={[
        { id: 'inserisci', etichetta: 'Inserisci punti' }, { id: 'classifica', etichetta: 'Classifica' }, { id: 'storico', etichetta: 'Storico' },
      ]} />
      {scheda === 'inserisci' && <Inserisci dati={dati} onFatto={ricarica} />}
      {scheda === 'classifica' && <Tabellone dati={dati} />}
      {scheda === 'storico' && <Storico dati={dati} onCambio={ricarica} />}
    </>
  )
}

const TIPI: { id: TipoGioco; nome: string }[] = [{ id: 'giocone', nome: 'Giocone' }, { id: 'piccolo', nome: 'Gioco piccolo' }, { id: 'altro', nome: 'Altro / penalità' }]

function nomeTribu(t: Tribu) {
  return `${t.nome}${t.sesso ? ` (${t.sesso === 'M' ? 'M' : 'F'})` : ''}`
}

function Inserisci({ dati, onFatto }: { dati: Dati; onFatto: () => Promise<void> }) {
  const puoTutte = dati.mieFasce.includes(null)
  const fasceMie = dati.fasce.filter((f) => puoTutte || dati.mieFasce.includes(f.id))
  const [fascia, setFascia] = useState(fasceMie[0]?.id ?? '')
  const [tipo, setTipo] = useState<TipoGioco>('giocone')
  const [nota, setNota] = useState('')
  const [giorno, setGiorno] = useState(oggiISO())
  const [posizioni, setPosizioni] = useState<Record<string, string>>({})
  const [punti, setPunti] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<{ ok: boolean; testo: string } | null>(null)

  const tribu = dati.tribu.filter((t) => t.fascia_id === fascia)
  const tabella = dati.edizione?.punti_posizioni ?? { giocone: [100, 80, 60, 40], piccolo: [50, 40, 30, 20] }

  function scegliPosizione(tribuId: string, pos: string) {
    setPosizioni({ ...posizioni, [tribuId]: pos })
    const suggeriti = tabella[tipo]?.[Number(pos) - 1]
    if (pos && suggeriti !== undefined) setPunti({ ...punti, [tribuId]: String(suggeriti) })
  }

  async function salva(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    const righe = tribu
      .filter((t) => punti[t.id] && Number(punti[t.id]) !== 0)
      .map((t) => ({ tribu_id: t.id, data: giorno, tipo_gioco: tipo, posizione: posizioni[t.id] ? Number(posizioni[t.id]) : null, punti: Math.round(Number(punti[t.id])), nota: nota.trim() }))
    if (!nota.trim()) return setMsg({ ok: false, testo: 'Scrivi il nome del gioco o il motivo.' })
    if (righe.length === 0) return setMsg({ ok: false, testo: 'Indica i punti di almeno una tribù.' })
    const { error } = await supabase!.from('punteggi').insert(righe)
    if (error) return setMsg({ ok: false, testo: traduciErrore(error.message) })
    setMsg({ ok: true, testo: `Salvati i punti di ${righe.length} tribù per “${nota.trim()}”.` })
    setPosizioni({}); setPunti({}); setNota('')
    await onFatto()
  }

  if (fasceMie.length === 0) {
    return <Avviso tipo="info">Oggi non sei capo fascia: puoi vedere la classifica ma non inserire punti.</Avviso>
  }

  return (
    <form onSubmit={salva} className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Selezione id="cf" etichetta="Fascia" value={fascia} onChange={(e) => { setFascia(e.target.value); setPosizioni({}); setPunti({}) }}
          opzioni={fasceMie.map((f) => ({ valore: f.id, etichetta: f.nome }))} />
        <Selezione id="ct" etichetta="Tipo di gioco" value={tipo} onChange={(e) => setTipo(e.target.value as TipoGioco)} opzioni={TIPI.map((t) => ({ valore: t.id, etichetta: t.nome }))} />
        <Campo id="cg" etichetta="Giorno" type="date" value={giorno} onChange={(e) => setGiorno(e.target.value)} />
      </div>
      <AreaTesto id="cn" etichetta="Gioco o motivo" rows={1} required placeholder="es. Caccia al tesoro, Penalità ritardo" value={nota} onChange={(e) => setNota(e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tribu.map((t) => {
          const c = COLORI_SQUADRE[t.squadra]
          return (
            <Scheda key={t.id} className="!p-4" >
              <div className="mb-3 flex items-center gap-2 font-bold">
                <span className="h-3 w-3 rounded-full" style={{ background: c?.colore }} />{nomeTribu(t)}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Selezione id={`p-${t.id}`} etichetta="Posizione" vuota="—" value={posizioni[t.id] ?? ''} onChange={(e) => scegliPosizione(t.id, e.target.value)}
                  opzioni={tribu.map((_, i) => ({ valore: i + 1, etichetta: `${i + 1}°` }))} />
                <Campo id={`v-${t.id}`} etichetta="Punti" inputMode="numeric" placeholder="0" value={punti[t.id] ?? ''} onChange={(e) => setPunti({ ...punti, [t.id]: e.target.value })} />
              </div>
            </Scheda>
          )
        })}
      </div>
      <p className="-mt-2 text-xs text-ink-3">La posizione suggerisce i punti ({tabella[tipo]?.join(', ') ?? 'a mano'}); per una penalità scrivi un numero negativo, es. -20.</p>
      {msg && <Avviso tipo={msg.ok ? 'ok' : 'errore'}>{msg.testo}</Avviso>}
      <div><Bottone type="submit"><Trophy className="h-4 w-4" /> Salva i punti</Bottone></div>
    </form>
  )
}

function Tabellone({ dati }: { dati: Dati }) {
  const [periodo, setPeriodo] = useState<Periodo>('settimana')
  const [vista, setVista] = useState('generale')
  const settimana = dati.settimane.find((s) => oggiISO() >= s.data_inizio && oggiISO() <= s.data_fine)
  const righe = useMemo(() => classificaPer(dati.punteggi, dati.tribu, { periodo, oggi: oggiISO(), settimana, fascia: vista === 'generale' ? null : vista }),
    [dati, periodo, vista, settimana])
  const max = Math.max(1, ...righe.map((r) => Math.abs(r.punti)))

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-3">
        <Selezione id="tv" etichetta="Classifica" value={vista} onChange={(e) => setVista(e.target.value)}
          opzioni={[{ valore: 'generale', etichetta: 'Generale (squadre)' }, ...dati.fasce.map((f) => ({ valore: f.id, etichetta: `Tribù · ${f.nome}` }))]} />
        <Selezione id="tp" etichetta="Periodo" value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)}
          opzioni={[{ valore: 'oggi', etichetta: 'Oggi' }, { valore: 'settimana', etichetta: settimana ? `Questa settimana (${settimana.nome})` : 'Questa settimana' }, { valore: 'tutto', etichetta: 'Tutta l’estate' }]} />
      </div>
      {righe.every((r) => r.punti === 0) ? <Vuoto titolo="Ancora nessun punto in questo periodo" /> : (
        <ol className="flex flex-col gap-3">
          {righe.map((r, i) => (
            <li key={r.chiave}>
              <Scheda className="!p-4">
                <div className="mb-2 flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-lg font-bold">{i + 1}</span>
                  <span className="flex-1 text-lg font-bold">{r.nome}</span>
                  <span className="text-2xl font-bold tabular-nums">{r.punti}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full transition-all" style={{ width: `${(Math.max(r.punti, 0) / max) * 100}%`, background: r.colore }} />
                </div>
              </Scheda>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

function Storico({ dati, onCambio }: { dati: Dati; onCambio: () => Promise<void> }) {
  const [cerca, setCerca] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const { permessi } = useSessione()
  const tribu = new Map(dati.tribu.map((t) => [t.id, t]))
  const fascia = new Map(dati.fasce.map((f) => [f.id, f.nome]))
  const puo = (t: Tribu | undefined) => !!t && (dati.mieFasce.includes(null) || dati.mieFasce.includes(t.fascia_id))
  const righe = dati.punteggi.filter((p) => !cerca || `${p.nota} ${dati.autori.get(p.inserito_da ?? '')}`.toLowerCase().includes(cerca.toLowerCase()))

  async function elimina(id: string) {
    setErrore(null)
    const { error } = await supabase!.from('punteggi').delete().eq('id', id)
    if (error) setErrore(traduciErrore(error.message))
    await onCambio()
  }
  return (
    <>
      <div className="mb-4 max-w-sm"><Campo id="sc" etichetta="Cerca" placeholder="Gioco o animatore" value={cerca} onChange={(e) => setCerca(e.target.value)} /></div>
      {errore && <div className="mb-4"><Avviso tipo="errore">{errore}</Avviso></div>}
      {righe.length === 0 ? <Vuoto titolo="Nessun punteggio" /> : (
        <Tabella>
          <thead><tr><th>Quando</th><th>Tribù</th><th>Gioco</th><th className="text-right">Punti</th><th>Inserito da</th><th /></tr></thead>
          <tbody>
            {righe.map((p) => {
              const t = tribu.get(p.tribu_id)
              return (
                <tr key={p.id}>
                  <td className="whitespace-nowrap">{data(p.data)} <span className="text-ink-3">{ora(p.created_at)}</span></td>
                  <td><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: t ? COLORI_SQUADRE[t.squadra]?.colore : undefined }} />{t ? nomeTribu(t) : '—'}<div className="text-xs text-ink-3">{t ? fascia.get(t.fascia_id) : ''}</div></td>
                  <td>{p.nota} {p.posizione && <Etichetta>{p.posizione}°</Etichetta>}</td>
                  <td className={`text-right font-bold tabular-nums ${p.punti < 0 ? 'text-accent' : ''}`}>{p.punti > 0 ? '+' : ''}{p.punti}</td>
                  <td className="text-sm text-ink-3">{dati.autori.get(p.inserito_da ?? '') ?? '—'}</td>
                  <td className="text-right">{puo(t) && permessi.has('classifica.gestisci') && (
                    <button onClick={() => void elimina(p.id)} className="rounded-lg p-2 text-ink-3 hover:text-accent" title="Elimina"><Trash2 className="h-4 w-4" /></button>
                  )}</td>
                </tr>
              )
            })}
          </tbody>
        </Tabella>
      )}
    </>
  )
}
