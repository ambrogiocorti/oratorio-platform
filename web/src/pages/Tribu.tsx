import { Plus, Shuffle, Trash2, UserPlus, Users } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Schede, Selezione, Spunta, Titolo, Vuoto } from '../components/ui'
import { assegnaTribu, type OpzioniAssegnazione, type RagazzoDaAssegnare } from '../lib/assegnazione'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate, type DatiEstate } from '../lib/estate'
import { COLORI_SQUADRE, eta } from '../lib/formato'
import { supabase } from '../lib/supabase'
import type { Candidatura, Iscrizione, Ragazzo, Squadra, Tribu as TTribu } from '../lib/tipi'

type IscR = Iscrizione & { ragazzo: Ragazzo }
type TA = { tribu_id: string; settimana_id: string; profilo_id: string; incarico: string }
type Dati = DatiEstate & {
  tribu: TTribu[]
  iscrizioni: IscR[]
  assegnati: Map<string, string>
  animatori: TA[]
  candidati: Candidatura[]
}

async function carica(): Promise<Dati> {
  const e = await caricaEstate()
  const vuoto = { ...e, tribu: [], iscrizioni: [], assegnati: new Map(), animatori: [], candidati: [] }
  if (!e.edizione) return vuoto
  const [t, i, c] = await Promise.all([
    supabase!.from('tribu').select('*').eq('edizione_id', e.edizione.id).order('ordine'),
    supabase!.from('iscrizioni').select('*, ragazzo:ragazzi(*)').eq('edizione_id', e.edizione.id).neq('stato', 'annullata'),
    supabase!.from('candidature_animatori').select('*').eq('edizione_id', e.edizione.id).eq('stato', 'approvata').order('cognome'),
  ])
  const tribu = ok(t) as TTribu[]
  const ids = tribu.map((x) => x.id)
  const [tr, ta] = ids.length
    ? await Promise.all([
        supabase!.from('tribu_ragazzi').select('tribu_id, iscrizione_id').in('tribu_id', ids),
        supabase!.from('tribu_animatori').select('*').in('tribu_id', ids),
      ])
    : [{ data: [], error: null }, { data: [], error: null }]
  return {
    ...e, tribu, iscrizioni: ok(i) as unknown as IscR[],
    assegnati: new Map((ok(tr) as { tribu_id: string; iscrizione_id: string }[]).map((x) => [x.iscrizione_id, x.tribu_id])),
    animatori: ok(ta) as TA[], candidati: (ok(c) ?? []) as Candidatura[],
  }
}

const SQUADRE: Squadra[] = ['rossi', 'verdi', 'gialli', 'blu']

export function Tribu() {
  const { dati, caricamento, errore, ricarica } = useCarica(carica, [])
  const [fasciaId, setFasciaId] = useState<string>('')
  const [vista, setVista] = useState<'ragazzi' | 'animatori'>('ragazzi')
  const [modifica, setModifica] = useState<Partial<TTribu> | null>(null)
  const [auto, setAuto] = useState(false)
  const [creaStd, setCreaStd] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null)

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati?.edizione) return <Vuoto titolo="Nessuna estate configurata" />
  if (dati.fasce.length === 0) return <Vuoto titolo="Prima configura le fasce" />

  const fascia = dati.fasce.find((f) => f.id === fasciaId) ?? dati.fasce[0]
  const tribuFascia = dati.tribu.filter((t) => t.fascia_id === fascia.id)
  const ragazziFascia = dati.iscrizioni.filter((i) => i.fascia_id === fascia.id)
  const nonAssegnati = ragazziFascia.filter((i) => !dati.assegnati.has(i.id) || !tribuFascia.some((t) => t.id === dati.assegnati.get(i.id)))

  async function esegui(op: () => PromiseLike<{ error: { message: string } | null }>, okTesto?: string) {
    setMsg(null)
    const { error } = await op()
    if (error) setMsg({ tipo: 'errore', testo: traduciErrore(error.message) })
    else if (okTesto) setMsg({ tipo: 'ok', testo: okTesto })
    await ricarica()
  }

  async function sposta(iscrizioneId: string, tribuId: string) {
    await esegui(() =>
      tribuId
        ? supabase!.from('tribu_ragazzi').upsert({ iscrizione_id: iscrizioneId, tribu_id: tribuId })
        : supabase!.from('tribu_ragazzi').delete().eq('iscrizione_id', iscrizioneId),
    )
  }

  return (
    <>
      <Titolo sotto="Le tribù cambiano ogni anno: creale per fascia, poi assegna i ragazzi a mano o in automatico.">Tribù</Titolo>
      <Schede attiva={fascia.id} onCambia={setFasciaId} schede={dati.fasce.map((f) => ({ id: f.id, etichetta: f.nome }))} />
      {msg && <div className="mb-4"><Avviso tipo={msg.tipo}>{msg.testo}</Avviso></div>}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="mr-auto inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
          {(['ragazzi', 'animatori'] as const).map((v) => (
            <button key={v} onClick={() => setVista(v)} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${vista === v ? 'bg-surface text-brand-ink shadow-sm' : 'text-ink-3'}`}>
              {v === 'ragazzi' ? `Ragazzi (${ragazziFascia.length})` : 'Animatori per settimana'}
            </button>
          ))}
        </div>
        {tribuFascia.length === 0 && <Bottone variante="secondario" onClick={() => setCreaStd(true)}>Crea le tribù della fascia</Bottone>}
        <Bottone variante="secondario" onClick={() => setModifica({ edizione_id: dati.edizione!.id, fascia_id: fascia.id, squadra: 'rossi', ordine: tribuFascia.length + 1 })}>
          <Plus className="h-4 w-4" /> Tribù
        </Bottone>
        {vista === 'ragazzi' && tribuFascia.length > 0 && <Bottone onClick={() => setAuto(true)}><Shuffle className="h-4 w-4" /> Assegna in automatico</Bottone>}
      </div>

      {vista === 'ragazzi' ? (
        <>
          {nonAssegnati.length > 0 && tribuFascia.length > 0 && (
            <Scheda className="mb-4 border-amber-500/40">
              <div className="mb-2 font-bold">Da assegnare ({nonAssegnati.length})</div>
              <div className="flex flex-wrap gap-2">
                {nonAssegnati.map((i) => (
                  <RagazzoChip key={i.id} i={i} tribu={tribuFascia} valore="" onSposta={(t) => void sposta(i.id, t)} />
                ))}
              </div>
            </Scheda>
          )}
          {tribuFascia.length === 0 ? (
            <Vuoto titolo="Nessuna tribù in questa fascia">Crea le tribù: una o più per ciascuna squadra (rossi, verdi, gialli, blu), anche divise maschi/femmine.</Vuoto>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {tribuFascia.map((t) => {
                const membri = ragazziFascia.filter((i) => dati.assegnati.get(i.id) === t.id).sort((a, b) => a.ragazzo.cognome.localeCompare(b.ragazzo.cognome))
                const m = membri.filter((x) => x.ragazzo.sesso === 'M').length
                return (
                  <Scheda key={t.id} className="!p-0 overflow-hidden">
                    <div className="flex items-center justify-between gap-2 px-4 py-3" style={{ borderTop: `4px solid ${COLORI_SQUADRE[t.squadra].colore}` }}>
                      <button className="text-left" onClick={() => setModifica(t)}>
                        <div className="font-bold">{t.nome}</div>
                        <div className="text-xs text-ink-3">
                          {COLORI_SQUADRE[t.squadra].nome}{t.sesso ? ` · solo ${t.sesso === 'M' ? 'maschi' : 'femmine'}` : ''} · {membri.length}{t.capienza ? `/${t.capienza}` : ''} ragazzi ({m}M {membri.length - m}F)
                        </div>
                      </button>
                      <Users className="h-4 w-4 text-ink-3" />
                    </div>
                    <ul className="max-h-80 divide-y divide-line overflow-y-auto border-t border-line text-sm">
                      {membri.map((i) => (
                        <li key={i.id} className="flex items-center justify-between gap-2 px-4 py-1.5">
                          <span className="truncate">{i.ragazzo.cognome} {i.ragazzo.nome} <span className="text-xs text-ink-3">{i.ragazzo.classe}ª{i.ragazzo.sesso === 'F' ? ' F' : ''}</span></span>
                          <select value={t.id} onChange={(e) => void sposta(i.id, e.target.value)} className="h-7 max-w-28 rounded border border-line bg-surface px-1 text-xs">
                            <option value="">togli</option>
                            {tribuFascia.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                          </select>
                        </li>
                      ))}
                      {membri.length === 0 && <li className="px-4 py-4 text-center text-ink-3">Vuota</li>}
                    </ul>
                  </Scheda>
                )
              })}
            </div>
          )}
        </>
      ) : (
        <AnimatoriSettimana dati={dati} tribu={tribuFascia} esegui={esegui} />
      )}

      <ModaleTribu tribu={modifica} onChiudi={() => setModifica(null)} esegui={esegui} />
      {auto && (
        <ModaleAuto
          ragazzi={ragazziFascia}
          tribu={tribuFascia}
          assegnati={dati.assegnati}
          onChiudi={() => setAuto(false)}
          onFatto={async (t) => { setAuto(false); setMsg({ tipo: 'ok', testo: t }); await ricarica() }}
        />
      )}
      {creaStd && (
        <ModaleCreaStandard
          fascia={fascia.id}
          edizione={dati.edizione.id}
          onChiudi={() => setCreaStd(false)}
          onFatto={async () => { setCreaStd(false); await ricarica() }}
        />
      )}
    </>
  )
}

function RagazzoChip({ i, tribu, valore, onSposta }: { i: IscR; tribu: TTribu[]; valore: string; onSposta: (t: string) => void }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-1 pl-3 text-sm">
      {i.ragazzo.cognome} {i.ragazzo.nome}
      <span className="text-xs text-ink-3">{i.ragazzo.classe}ª {i.ragazzo.sesso}</span>
      <select value={valore} onChange={(e) => onSposta(e.target.value)} className="h-7 rounded-full border border-line bg-surface-2 px-2 text-xs">
        <option value="">assegna…</option>
        {tribu.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
      </select>
    </span>
  )
}

type Esegui = (op: () => PromiseLike<{ error: { message: string } | null }>, okTesto?: string) => Promise<void>

function ModaleTribu({ tribu, onChiudi, esegui }: { tribu: Partial<TTribu> | null; onChiudi: () => void; esegui: Esegui }) {
  const [t, setT] = useState(tribu)
  const [ultimo, setUltimo] = useState(tribu)
  if (tribu !== ultimo) { setUltimo(tribu); setT(tribu) }
  if (!t) return null
  const salva = (e: FormEvent) => {
    e.preventDefault()
    const riga = { edizione_id: t.edizione_id, fascia_id: t.fascia_id, squadra: t.squadra, nome: t.nome?.trim(), sesso: t.sesso || null, capienza: t.capienza || null, ordine: t.ordine ?? 0 }
    void esegui(() => (t.id ? supabase!.from('tribu').update(riga).eq('id', t.id) : supabase!.from('tribu').insert(riga))).then(onChiudi)
  }
  return (
    <Modale titolo={t.id ? 'Modifica tribù' : 'Nuova tribù'} aperta onChiudi={onChiudi}>
      <form onSubmit={salva} className="grid grid-cols-2 gap-4">
        <Campo id="tn" etichetta="Nome" required className="col-span-2" placeholder="es. Apache" value={t.nome ?? ''} onChange={(e) => setT({ ...t, nome: e.target.value })} />
        <Selezione id="tsq" etichetta="Squadra" value={t.squadra} opzioni={SQUADRE.map((s) => ({ valore: s, etichetta: COLORI_SQUADRE[s].nome }))} onChange={(e) => setT({ ...t, squadra: e.target.value as Squadra })} />
        <Selezione id="tsx" etichetta="Genere" vuota="Mista" value={t.sesso ?? ''} opzioni={[{ valore: 'M', etichetta: 'Solo maschi' }, { valore: 'F', etichetta: 'Solo femmine' }]} onChange={(e) => setT({ ...t, sesso: (e.target.value || null) as TTribu['sesso'] })} />
        <Campo id="tc" etichetta="Posti massimi" type="number" min={1} value={t.capienza ?? ''} onChange={(e) => setT({ ...t, capienza: e.target.value ? Number(e.target.value) : null })} />
        <Campo id="to" etichetta="Ordine" type="number" value={t.ordine ?? 0} onChange={(e) => setT({ ...t, ordine: Number(e.target.value) })} />
        <div className="col-span-2 flex justify-between">
          {t.id ? <Bottone type="button" variante="testo" className="text-accent" onClick={() => confirm('Eliminare la tribù? I ragazzi tornano da assegnare.') && void esegui(() => supabase!.from('tribu').delete().eq('id', t.id!)).then(onChiudi)}><Trash2 className="h-4 w-4" /> Elimina</Bottone> : <span />}
          <Bottone type="submit">Salva</Bottone>
        </div>
      </form>
    </Modale>
  )
}

function ModaleCreaStandard({ fascia, edizione, onChiudi, onFatto }: { fascia: string; edizione: string; onChiudi: () => void; onFatto: () => Promise<void> }) {
  const [perSquadra, setPerSquadra] = useState(1)
  const [divise, setDivise] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const anteprima = SQUADRE.flatMap((s) =>
    Array.from({ length: perSquadra }, (_, n) =>
      (divise ? (['M', 'F'] as const) : [null]).map((sx) => ({
        squadra: s, sesso: sx,
        nome: `${COLORI_SQUADRE[s].nome}${perSquadra > 1 ? ` ${n + 1}` : ''}${sx ? (sx === 'M' ? ' maschi' : ' femmine') : ''}`,
      })),
    ).flat(),
  )
  async function crea() {
    const { error } = await supabase!.from('tribu').insert(anteprima.map((t, i) => ({ ...t, edizione_id: edizione, fascia_id: fascia, ordine: i + 1 })))
    if (error) return setErrore(traduciErrore(error.message))
    await onFatto()
  }
  return (
    <Modale titolo="Crea le tribù della fascia" aperta onChiudi={onChiudi}>
      <div className="flex flex-col gap-4">
        <Selezione id="cps" etichetta="Tribù per ogni squadra" value={perSquadra} onChange={(e) => setPerSquadra(Number(e.target.value))}
          opzioni={[1, 2, 3, 4].map((n) => ({ valore: n, etichetta: String(n) }))} />
        <Spunta id="cdv" etichetta="Dividi maschi e femmine" checked={divise} onChange={setDivise} />
        <p className="text-sm text-ink-3">Verranno create {anteprima.length} tribù: {anteprima.map((t) => t.nome).join(', ')}. Potrai rinominarle.</p>
        {errore && <Avviso tipo="errore">{errore}</Avviso>}
        <div className="flex justify-end"><Bottone onClick={() => void crea()}>Crea</Bottone></div>
      </div>
    </Modale>
  )
}

function ModaleAuto({ ragazzi, tribu, assegnati, onChiudi, onFatto }: {
  ragazzi: IscR[]; tribu: TTribu[]; assegnati: Map<string, string>; onChiudi: () => void; onFatto: (testo: string) => Promise<void>
}) {
  const [fratelli, setFratelli] = useState<OpzioniAssegnazione['fratelli']>('insieme')
  const [ricalcola, setRicalcola] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [invio, setInvio] = useState(false)
  const ids = new Set(tribu.map((t) => t.id))
  const esito = useMemo(() => {
    const input: RagazzoDaAssegnare[] = ragazzi.map((i) => ({
      iscrizione_id: i.id, fascia_id: i.fascia_id, sesso: i.ragazzo.sesso, classe: i.ragazzo.classe, famiglia_id: i.ragazzo.famiglia_id, cognome: i.ragazzo.cognome, nome: i.ragazzo.nome,
    }))
    const gia = ricalcola ? new Map<string, string>() : new Map([...assegnati].filter(([, t]) => ids.has(t)))
    return assegnaTribu(input, tribu, gia, { fratelli })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ragazzi, tribu, assegnati, fratelli, ricalcola])

  async function salva() {
    setInvio(true)
    setErrore(null)
    try {
      if (ricalcola) ok(await supabase!.from('tribu_ragazzi').delete().in('tribu_id', tribu.map((t) => t.id)))
      const righe = [...esito.assegnazioni].filter(([isc, t]) => ricalcola || assegnati.get(isc) !== t).map(([iscrizione_id, tribu_id]) => ({ iscrizione_id, tribu_id }))
      if (righe.length) ok(await supabase!.from('tribu_ragazzi').upsert(righe))
      await onFatto(`Assegnati ${righe.length} ragazzi.${esito.nonAssegnati.length ? ` ${esito.nonAssegnati.length} non assegnabili (tribù piene o incompatibili).` : ''}`)
    } catch (e) {
      setErrore(traduciErrore((e as Error).message))
      setInvio(false)
    }
  }

  return (
    <Modale titolo="Assegnazione automatica" aperta onChiudi={onChiudi} larga>
      <div className="grid gap-4 sm:grid-cols-2">
        <Selezione id="afr" etichetta="Fratelli" value={fratelli} onChange={(e) => setFratelli(e.target.value as OpzioniAssegnazione['fratelli'])}
          opzioni={[{ valore: 'insieme', etichetta: 'Nella stessa tribù' }, { valore: 'separati', etichetta: 'In tribù diverse' }, { valore: 'indifferente', etichetta: 'Indifferente' }]} />
        <div className="flex items-end pb-2">
          <Spunta id="arc" etichetta="Ricalcola tutto da zero" descrizione="Altrimenti assegna solo chi non ha ancora una tribù." checked={ricalcola} onChange={setRicalcola} />
        </div>
      </div>
      <p className="mt-4 text-sm text-ink-2">Le tribù vengono riempite in modo equilibrato per numero e classe, rispettando genere e posti massimi.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {tribu.map((t) => {
          const n = [...esito.assegnazioni.values()].filter((x) => x === t.id).length
          return (
            <div key={t.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm" style={{ borderLeft: `4px solid ${COLORI_SQUADRE[t.squadra].colore}` }}>
              <span>{t.nome}</span><b>{n}</b>
            </div>
          )
        })}
      </div>
      {esito.nonAssegnati.length > 0 && <div className="mt-4"><Avviso tipo="errore">{esito.nonAssegnati.length} ragazzi non trovano posto: aumenta i posti o aggiungi tribù.</Avviso></div>}
      {errore && <div className="mt-4"><Avviso tipo="errore">{errore}</Avviso></div>}
      <div className="mt-6 flex justify-end gap-2">
        <Bottone variante="secondario" onClick={onChiudi}>Annulla</Bottone>
        <Bottone onClick={() => void salva()} disabled={invio}>{invio ? 'Salvataggio…' : 'Conferma assegnazione'}</Bottone>
      </div>
    </Modale>
  )
}

function AnimatoriSettimana({ dati, tribu, esegui }: { dati: Dati; tribu: TTribu[]; esegui: Esegui }) {
  const [settimanaId, setSettimanaId] = useState(dati.settimane[0]?.id ?? '')
  const [aggiungi, setAggiungi] = useState<{ tribu_id: string; profilo_id: string; incarico: string } | null>(null)
  if (!settimanaId) return <Vuoto titolo="Nessuna settimana" />
  const assegnatiSett = dati.animatori.filter((a) => a.settimana_id === settimanaId)
  const disponibili = dati.candidati.filter((c) => c.settimane.includes(settimanaId))
  const libero = (p: string) => !assegnatiSett.some((a) => a.profilo_id === p)
  const nome = (p: string) => { const c = dati.candidati.find((x) => x.profilo_id === p); return c ? `${c.nome} ${c.cognome}` : 'Animatore' }
  const eta_ = (p: string) => { const c = dati.candidati.find((x) => x.profilo_id === p); return c ? eta(c.data_nascita) : null }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Selezione id="ass" etichetta="Settimana" value={settimanaId} onChange={(e) => setSettimanaId(e.target.value)} opzioni={dati.settimane.map((s) => ({ valore: s.id, etichetta: s.nome }))} />
        <p className="pb-3 text-sm text-ink-3">{disponibili.length} animatori disponibili questa settimana, {disponibili.filter((c) => libero(c.profilo_id)).length} ancora da assegnare (in tutte le fasce).</p>
      </div>
      {tribu.length === 0 ? <Vuoto titolo="Prima crea le tribù" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tribu.map((t) => {
            const qui = assegnatiSett.filter((a) => a.tribu_id === t.id)
            return (
              <Scheda key={t.id} className="!p-0">
                <div className="flex items-center justify-between px-4 py-3" style={{ borderTop: `4px solid ${COLORI_SQUADRE[t.squadra].colore}` }}>
                  <div className="font-bold">{t.nome}</div>
                  <button className="text-brand-ink" title="Aggiungi animatore" onClick={() => setAggiungi({ tribu_id: t.id, profilo_id: '', incarico: 'animatore' })}><UserPlus className="h-4 w-4" /></button>
                </div>
                <ul className="divide-y divide-line border-t border-line text-sm">
                  {qui.map((a) => (
                    <li key={a.profilo_id} className="flex items-center justify-between px-4 py-2">
                      <span>{nome(a.profilo_id)} {eta_(a.profilo_id) !== null && eta_(a.profilo_id)! < 18 && <span className="text-xs text-ink-3">(min.)</span>}</span>
                      <span className="flex items-center gap-2">
                        {a.incarico !== 'animatore' && <Etichetta tono="brand">{a.incarico}</Etichetta>}
                        <button className="text-ink-3 hover:text-accent" title="Togli" onClick={() => void esegui(() => supabase!.from('tribu_animatori').delete().eq('settimana_id', settimanaId).eq('profilo_id', a.profilo_id))}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </li>
                  ))}
                  {qui.length === 0 && <li className="px-4 py-3 text-center text-ink-3">Nessun animatore</li>}
                </ul>
              </Scheda>
            )
          })}
        </div>
      )}
      <Modale titolo="Aggiungi animatore" aperta={!!aggiungi} onChiudi={() => setAggiungi(null)}>
        {aggiungi && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void esegui(() => supabase!.from('tribu_animatori').insert({ ...aggiungi, settimana_id: settimanaId })).then(() => setAggiungi(null)) }}>
            <Selezione id="aap" etichetta="Animatore" vuota="Scegli…" required value={aggiungi.profilo_id} onChange={(e) => setAggiungi({ ...aggiungi, profilo_id: e.target.value })}
              opzioni={disponibili.filter((c) => libero(c.profilo_id)).map((c) => ({ valore: c.profilo_id, etichetta: `${c.cognome} ${c.nome} (${eta(c.data_nascita)} anni)` }))} />
            <Selezione id="aai" etichetta="Incarico" value={aggiungi.incarico} onChange={(e) => setAggiungi({ ...aggiungi, incarico: e.target.value })}
              opzioni={[{ valore: 'animatore', etichetta: 'Animatore' }, { valore: 'capo tribù', etichetta: 'Capo tribù' }, { valore: 'vice', etichetta: 'Vice capo tribù' }]} />
            <p className="text-xs text-ink-3">Compaiono solo gli animatori approvati che hanno dato disponibilità per questa settimana e non sono già assegnati.</p>
            <div className="flex justify-end"><Bottone type="submit">Aggiungi</Bottone></div>
          </form>
        )}
      </Modale>
    </>
  )
}
