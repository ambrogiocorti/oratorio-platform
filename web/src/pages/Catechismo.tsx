import { CalendarPlus, Check, Download, ExternalLink, Pencil, Plus, Trash2, UserPlus, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Tabella, Titolo, Vuoto } from '../components/ui'
import { aCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { data, dataLunga, euro, oggiISO, ora } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { CatGruppo, CatIncontro, CatIscritto, Evento, Ragazzo } from '../lib/tipi'

/** Anno pastorale corrente: da settembre si passa al successivo (es. 2026/27). */
export function annoPastorale(d = new Date()) {
  const a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1
  return `${a}/${String(a + 1).slice(2)}`
}

const CLASSI_CAT = [
  ...[1, 2, 3, 4, 5].map((n) => ({ valore: n, etichetta: `${n}ª elementare` })),
  ...[6, 7, 8].map((n) => ({ valore: n, etichetta: `${n - 5}ª media` })),
  ...[9, 10, 11, 12, 13].map((n) => ({ valore: n, etichetta: `${n - 8}ª superiore` })),
]
const nomeClasseCat = (c: number | null) => CLASSI_CAT.find((x) => x.valore === c)?.etichetta ?? '—'

type Persona = { id: string; nome: string; cognome: string; email: string | null }
type RagazzoBreve = Pick<Ragazzo, 'id' | 'nome' | 'cognome' | 'classe' | 'famiglia_id'>
type IscrittoR = CatIscritto & { ragazzo: RagazzoBreve | null }

async function esegui(f: () => PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await f()
  if (error) throw new Error(traduciErrore(error.message))
}

// =====================================================================
// Segreteria: gruppi di catechismo
// =====================================================================
export function CatechismoGruppi() {
  const { oratorio } = useSessione()
  const [anno, setAnno] = useState(annoPastorale())
  const { dati, caricamento, errore, ricarica } = useCarica(async () => {
    const [g, c, i, p, r] = await Promise.all([
      supabase!.from('cat_gruppi').select('*').eq('anno_pastorale', anno).order('classe').order('nome'),
      supabase!.from('cat_catechisti').select('*'),
      supabase!.from('cat_iscritti').select('*, ragazzo:ragazzi(id, nome, cognome, classe, famiglia_id)'),
      supabase!.from('profili').select('id, nome, cognome, email').order('cognome'),
      supabase!.from('ragazzi').select('id, nome, cognome, classe, famiglia_id').order('cognome'),
    ])
    return {
      gruppi: ok(g) as CatGruppo[], catechisti: ok(c) as { gruppo_id: string; profilo_id: string }[],
      iscritti: ok(i) as unknown as IscrittoR[], persone: ok(p) as Persona[], ragazzi: ok(r) as RagazzoBreve[],
    }
  }, [anno])
  const [modifica, setModifica] = useState<Partial<CatGruppo> | null>(null)
  const [aperto, setAperto] = useState<CatGruppo | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null
  const persona = new Map(dati.persone.map((p) => [p.id, p]))

  async function salva(e: FormEvent) {
    e.preventDefault()
    if (!modifica) return
    setMsg(null)
    const riga = { oratorio_id: oratorio!.id, anno_pastorale: modifica.anno_pastorale || anno, nome: modifica.nome?.trim(), classe: modifica.classe ? Number(modifica.classe) : null, giorno_orario: modifica.giorno_orario?.trim() || null, note: modifica.note?.trim() || null }
    try {
      await esegui(() => (modifica.id ? supabase!.from('cat_gruppi').update(riga).eq('id', modifica.id) : supabase!.from('cat_gruppi').insert(riga)))
      setModifica(null)
      await ricarica()
    } catch (err) { setMsg((err as Error).message) }
  }

  function esporta() {
    const nomeG = new Map(dati!.gruppi.map((g) => [g.id, g.nome]))
    scaricaCSV(`catechismo-${anno.replace('/', '-')}.csv`, aCSV(
      ['Gruppo', 'Cognome', 'Nome', 'Scuola', 'Sezione', 'Battezzato', 'Stato'],
      dati!.iscritti.filter((i) => nomeG.has(i.gruppo_id)).map((i) => [nomeG.get(i.gruppo_id), i.ragazzo?.cognome, i.ragazzo?.nome, i.scuola, i.sezione, i.battezzato, i.stato]),
    ))
  }

  return (
    <>
      <Titolo sotto="Gruppi per anno con i loro catechisti e iscritti.">Gruppi di catechismo</Titolo>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Campo id="ca" etichetta="Anno pastorale" value={anno} onChange={(e) => setAnno(e.target.value)} />
        <div className="ml-auto flex gap-2">
          <Bottone variante="secondario" onClick={esporta}><Download className="h-4 w-4" /> Esporta iscritti</Bottone>
          <Bottone onClick={() => setModifica({ anno_pastorale: anno })}><Plus className="h-4 w-4" /> Nuovo gruppo</Bottone>
        </div>
      </div>
      {msg && <div className="mb-4"><Avviso tipo="errore">{msg}</Avviso></div>}
      {dati.gruppi.length === 0 ? <Vuoto titolo="Nessun gruppo per quest’anno">Crea i gruppi, poi assegna catechisti e ragazzi.</Vuoto> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dati.gruppi.map((g) => {
            const isc = dati.iscritti.filter((i) => i.gruppo_id === g.id)
            const daConf = isc.filter((i) => i.stato === 'richiesta').length
            const cat = dati.catechisti.filter((c) => c.gruppo_id === g.id).map((c) => persona.get(c.profilo_id))
            return (
              <button key={g.id} onClick={() => setAperto(g)} className="text-left">
                <Scheda className="h-full transition hover:border-brand-ink/40">
                  <div className="flex items-start justify-between gap-2">
                    <div><div className="font-bold">{g.nome}</div><div className="text-sm text-ink-3">{nomeClasseCat(g.classe)}{g.giorno_orario ? ` · ${g.giorno_orario}` : ''}</div></div>
                    {daConf > 0 && <Etichetta tono="attesa">{daConf} da confermare</Etichetta>}
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-sm text-ink-2"><Users className="h-4 w-4" /> {isc.length} iscritti</div>
                  <div className="mt-1 text-sm text-ink-3">{cat.length ? cat.map((p) => `${p?.nome} ${p?.cognome}`).join(', ') : 'Nessun catechista'}</div>
                </Scheda>
              </button>
            )
          })}
        </div>
      )}

      <Modale titolo={modifica?.id ? 'Modifica gruppo' : 'Nuovo gruppo'} aperta={modifica !== null} onChiudi={() => setModifica(null)}>
        {modifica && (
          <form onSubmit={salva} className="grid gap-4 sm:grid-cols-2">
            <Campo id="gn" etichetta="Nome" required className="sm:col-span-2" placeholder="es. 4ª elementare – martedì" value={modifica.nome ?? ''} onChange={(e) => setModifica({ ...modifica, nome: e.target.value })} />
            <Selezione id="gc" etichetta="Classe" vuota="—" value={modifica.classe ?? ''} onChange={(e) => setModifica({ ...modifica, classe: e.target.value ? Number(e.target.value) : null })} opzioni={CLASSI_CAT} />
            <Campo id="go" etichetta="Giorno e orario" placeholder="es. martedì 17-18" value={modifica.giorno_orario ?? ''} onChange={(e) => setModifica({ ...modifica, giorno_orario: e.target.value })} />
            <AreaTesto id="gno" etichetta="Note" className="sm:col-span-2" rows={2} value={modifica.note ?? ''} onChange={(e) => setModifica({ ...modifica, note: e.target.value })} />
            <div className="flex justify-between gap-2 sm:col-span-2">
              {modifica.id ? <Bottone type="button" variante="testo" onClick={async () => { try { await esegui(() => supabase!.from('cat_gruppi').delete().eq('id', modifica.id!)); setModifica(null); await ricarica() } catch (e) { setMsg((e as Error).message) } }}><Trash2 className="h-4 w-4" /> Elimina</Bottone> : <span />}
              <Bottone type="submit">Salva</Bottone>
            </div>
          </form>
        )}
      </Modale>
      {aperto && <SchedaGruppo gruppo={aperto} dati={dati} onChiudi={() => setAperto(null)} onModifica={() => { setModifica(aperto); setAperto(null) }} ricarica={ricarica} />}
    </>
  )
}

function SchedaGruppo({ gruppo, dati, onChiudi, onModifica, ricarica }: {
  gruppo: CatGruppo
  dati: { catechisti: { gruppo_id: string; profilo_id: string }[]; iscritti: IscrittoR[]; persone: Persona[]; ragazzi: RagazzoBreve[] }
  onChiudi: () => void; onModifica: () => void; ricarica: () => Promise<void>
}) {
  const [errore, setErrore] = useState<string | null>(null)
  const [nuovoCat, setNuovoCat] = useState('')
  const [cerca, setCerca] = useState('')
  const persona = new Map(dati.persone.map((p) => [p.id, p]))
  const cat = dati.catechisti.filter((c) => c.gruppo_id === gruppo.id)
  const isc = dati.iscritti.filter((i) => i.gruppo_id === gruppo.id).sort((a, b) => (a.ragazzo?.cognome ?? '').localeCompare(b.ragazzo?.cognome ?? ''))
  const giaDentro = new Set(isc.map((i) => i.ragazzo_id))
  const trovati = cerca.length < 2 ? [] : dati.ragazzi.filter((r) => !giaDentro.has(r.id) && `${r.nome} ${r.cognome}`.toLowerCase().includes(cerca.toLowerCase())).slice(0, 6)

  async function fai(f: () => PromiseLike<{ error: { message: string } | null }>) {
    setErrore(null)
    try { await esegui(f); await ricarica() } catch (e) { setErrore((e as Error).message) }
  }

  return (
    <Modale titolo={gruppo.nome} aperta onChiudi={onChiudi} larga>
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between text-sm text-ink-3">
          <span>{nomeClasseCat(gruppo.classe)}{gruppo.giorno_orario ? ` · ${gruppo.giorno_orario}` : ''}</span>
          <Bottone variante="testo" className="h-8" onClick={onModifica}><Pencil className="h-4 w-4" /> Modifica</Bottone>
        </div>
        {errore && <Avviso tipo="errore">{errore}</Avviso>}
        <section>
          <h3 className="mb-2 font-bold">Catechisti</h3>
          <div className="mb-2 flex flex-wrap gap-2">
            {cat.map((c) => (
              <span key={c.profilo_id} className="inline-flex items-center gap-1 rounded-full bg-brand-tint py-1 pr-1 pl-3 text-sm text-brand-ink">
                {persona.get(c.profilo_id)?.nome} {persona.get(c.profilo_id)?.cognome}
                <button onClick={() => void fai(() => supabase!.from('cat_catechisti').delete().eq('gruppo_id', gruppo.id).eq('profilo_id', c.profilo_id))} className="grid h-6 w-6 place-items-center rounded-full hover:bg-surface" title="Togli"><Trash2 className="h-3.5 w-3.5" /></button>
              </span>
            ))}
            {cat.length === 0 && <span className="text-sm text-ink-3">Nessuno.</span>}
          </div>
          <div className="flex gap-2">
            <Selezione id="nc" className="flex-1" vuota="Aggiungi un catechista…" value={nuovoCat} onChange={(e) => setNuovoCat(e.target.value)}
              opzioni={dati.persone.filter((p) => !cat.some((c) => c.profilo_id === p.id)).map((p) => ({ valore: p.id, etichetta: `${p.cognome} ${p.nome} · ${p.email ?? ''}` }))} />
            <Bottone disabled={!nuovoCat} className="h-11" onClick={() => { void fai(() => supabase!.from('cat_catechisti').insert({ gruppo_id: gruppo.id, profilo_id: nuovoCat })); setNuovoCat('') }}><UserPlus className="h-4 w-4" /></Bottone>
          </div>
          <p className="mt-1 text-xs text-ink-3">Ricorda di dare alla persona il ruolo “Catechista” da Ruoli e permessi o Incarichi.</p>
        </section>
        <section>
          <h3 className="mb-2 font-bold">Iscritti ({isc.length})</h3>
          {isc.length > 0 && (
            <ul className="mb-3 divide-y divide-line rounded-lg border border-line">
              {isc.map((i) => (
                <li key={i.ragazzo_id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="flex-1"><b>{i.ragazzo?.cognome} {i.ragazzo?.nome}</b>{i.scuola && <span className="text-ink-3"> · {i.scuola}{i.sezione ? ` ${i.sezione}` : ''}</span>}</span>
                  {i.stato === 'richiesta'
                    ? <Bottone className="h-8" onClick={() => void fai(() => supabase!.from('cat_iscritti').update({ stato: 'confermata' }).eq('gruppo_id', gruppo.id).eq('ragazzo_id', i.ragazzo_id))}><Check className="h-4 w-4" /> Conferma</Bottone>
                    : <Etichetta tono="ok">Confermato</Etichetta>}
                  <button onClick={() => void fai(() => supabase!.from('cat_iscritti').delete().eq('gruppo_id', gruppo.id).eq('ragazzo_id', i.ragazzo_id))} className="rounded-lg p-1.5 text-ink-3 hover:text-accent" title="Togli"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <Campo id="cr" etichetta="Aggiungi un ragazzo" placeholder="Cerca per nome" value={cerca} onChange={(e) => setCerca(e.target.value)} />
          {trovati.length > 0 && (
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
              {trovati.map((r) => (
                <li key={r.id}><button onClick={() => { void fai(() => supabase!.from('cat_iscritti').insert({ gruppo_id: gruppo.id, ragazzo_id: r.id, stato: 'confermata' })); setCerca('') }} className="w-full px-3 py-2 text-left text-sm hover:bg-surface-2">{r.cognome} {r.nome}</button></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modale>
  )
}

// =====================================================================
// Segreteria: eventi (ritiri, uscite, sacramenti)
// =====================================================================
type IscEvento = { evento_id: string; ragazzo_id: string; note: string | null; created_at: string; ragazzo: { nome: string; cognome: string } | null }

export function Eventi() {
  const { oratorio } = useSessione()
  const { dati, caricamento, errore, ricarica } = useCarica(async () => {
    const [e, i, g] = await Promise.all([
      supabase!.from('eventi').select('*').order('inizio', { ascending: false }),
      supabase!.from('eventi_iscrizioni').select('*, ragazzo:ragazzi(nome, cognome)'),
      supabase!.from('cat_gruppi').select('*').eq('anno_pastorale', annoPastorale()).order('classe'),
    ])
    return { eventi: ok(e) as Evento[], iscritti: ok(i) as unknown as IscEvento[], gruppi: ok(g) as CatGruppo[] }
  }, [])
  const [modifica, setModifica] = useState<(Partial<Evento> & { inizio_l?: string; fine_l?: string }) | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null

  const locale = (ts: string | null | undefined) => (ts ? new Date(new Date(ts).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')
  async function salva(e: FormEvent) {
    e.preventDefault()
    if (!modifica) return
    setMsg(null)
    const riga = {
      oratorio_id: oratorio!.id, titolo: modifica.titolo?.trim(), descrizione: modifica.descrizione?.trim() || null, luogo: modifica.luogo?.trim() || null,
      inizio: new Date(modifica.inizio_l!).toISOString(), fine: modifica.fine_l ? new Date(modifica.fine_l).toISOString() : null,
      prezzo: modifica.prezzo ? Number(modifica.prezzo) : null, posti: modifica.posti ? Number(modifica.posti) : null,
      iscrizioni_fino: modifica.iscrizioni_fino || null, iscrizione_aperta: modifica.iscrizione_aperta ?? true,
      gruppi: modifica.gruppi?.length ? modifica.gruppi : null, allegati: (modifica.allegati ?? []).filter((a) => a.url.trim()),
    }
    try {
      await esegui(() => (modifica.id ? supabase!.from('eventi').update(riga).eq('id', modifica.id) : supabase!.from('eventi').insert(riga)))
      setModifica(null)
      await ricarica()
    } catch (err) { setMsg((err as Error).message) }
  }
  function esporta(ev: Evento) {
    scaricaCSV(`iscritti-${ev.titolo.replace(/\W+/g, '-').toLowerCase()}.csv`, aCSV(['Cognome', 'Nome', 'Note', 'Iscritto il'],
      dati!.iscritti.filter((i) => i.evento_id === ev.id).map((i) => [i.ragazzo?.cognome, i.ragazzo?.nome, i.note, data(i.created_at.slice(0, 10))])))
  }

  return (
    <>
      <Titolo sotto="Ritiri, uscite, Prima Comunione, Cresima: le famiglie iscrivono i figli dalla piattaforma.">Eventi</Titolo>
      <div className="mb-4 flex justify-end"><Bottone onClick={() => setModifica({ iscrizione_aperta: true, allegati: [], gruppi: [] })}><CalendarPlus className="h-4 w-4" /> Nuovo evento</Bottone></div>
      {msg && <div className="mb-4"><Avviso tipo="errore">{msg}</Avviso></div>}
      {dati.eventi.length === 0 ? <Vuoto titolo="Nessun evento" /> : (
        <div className="flex flex-col gap-3">
          {dati.eventi.map((ev) => {
            const n = dati.iscritti.filter((i) => i.evento_id === ev.id).length
            return (
              <Scheda key={ev.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-bold">{ev.titolo}</div>
                    <div className="text-sm text-ink-3">{dataLunga(ev.inizio.slice(0, 10))} · {ora(ev.inizio)}{ev.luogo ? ` · ${ev.luogo}` : ''}{ev.prezzo ? ` · ${euro(ev.prezzo)}` : ''}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Etichetta tono={ev.iscrizione_aperta ? 'ok' : 'neutro'}>{n}{ev.posti ? `/${ev.posti}` : ''} iscritti</Etichetta>
                    <Bottone variante="secondario" className="h-9" onClick={() => esporta(ev)}><Download className="h-4 w-4" /> Elenco</Bottone>
                    <Bottone variante="secondario" className="h-9" onClick={() => setModifica({ ...ev, inizio_l: locale(ev.inizio), fine_l: locale(ev.fine), gruppi: ev.gruppi ?? [] })}><Pencil className="h-4 w-4" /> Modifica</Bottone>
                  </div>
                </div>
              </Scheda>
            )
          })}
        </div>
      )}

      <Modale titolo={modifica?.id ? 'Modifica evento' : 'Nuovo evento'} aperta={modifica !== null} onChiudi={() => setModifica(null)} larga>
        {modifica && (
          <form onSubmit={salva} className="grid gap-4 sm:grid-cols-2">
            <Campo id="et" etichetta="Titolo" required className="sm:col-span-2" value={modifica.titolo ?? ''} onChange={(e) => setModifica({ ...modifica, titolo: e.target.value })} />
            <Campo id="ei" etichetta="Inizio" type="datetime-local" required value={modifica.inizio_l ?? ''} onChange={(e) => setModifica({ ...modifica, inizio_l: e.target.value })} />
            <Campo id="ef" etichetta="Fine (facoltativa)" type="datetime-local" value={modifica.fine_l ?? ''} onChange={(e) => setModifica({ ...modifica, fine_l: e.target.value })} />
            <Campo id="el" etichetta="Luogo" value={modifica.luogo ?? ''} onChange={(e) => setModifica({ ...modifica, luogo: e.target.value })} />
            <Campo id="ep" etichetta="Quota (€, facoltativa)" type="number" min="0" step="0.5" value={modifica.prezzo ?? ''} onChange={(e) => setModifica({ ...modifica, prezzo: e.target.value ? Number(e.target.value) : null })} />
            <Campo id="eps" etichetta="Posti (facoltativo)" type="number" min="1" value={modifica.posti ?? ''} onChange={(e) => setModifica({ ...modifica, posti: e.target.value ? Number(e.target.value) : null })} />
            <Campo id="eif" etichetta="Iscrizioni entro" type="date" value={modifica.iscrizioni_fino ?? ''} onChange={(e) => setModifica({ ...modifica, iscrizioni_fino: e.target.value })} />
            <AreaTesto id="ed" etichetta="Descrizione" className="sm:col-span-2" rows={3} value={modifica.descrizione ?? ''} onChange={(e) => setModifica({ ...modifica, descrizione: e.target.value })} />
            <div className="sm:col-span-2">
              <div className="mb-2 text-sm font-medium text-ink-2">Per quali gruppi (nessuno = tutti)</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {dati.gruppi.map((g) => (
                  <Spunta key={g.id} id={`eg-${g.id}`} etichetta={g.nome} checked={modifica.gruppi?.includes(g.id) ?? false}
                    onChange={(v) => setModifica({ ...modifica, gruppi: v ? [...(modifica.gruppi ?? []), g.id] : (modifica.gruppi ?? []).filter((x) => x !== g.id) })} />
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <div className="mb-2 text-sm font-medium text-ink-2">Allegati (link, es. a Google Drive)</div>
              {(modifica.allegati ?? []).map((a, i) => (
                <div key={i} className="mb-2 grid grid-cols-[1fr_2fr_auto] gap-2">
                  <input className="h-10 rounded-lg border border-line bg-surface px-3" placeholder="Nome" value={a.nome} onChange={(e) => setModifica({ ...modifica, allegati: modifica.allegati!.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)) })} />
                  <input className="h-10 rounded-lg border border-line bg-surface px-3" placeholder="https://…" value={a.url} onChange={(e) => setModifica({ ...modifica, allegati: modifica.allegati!.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
                  <button type="button" onClick={() => setModifica({ ...modifica, allegati: modifica.allegati!.filter((_, j) => j !== i) })} className="rounded-lg p-2 text-ink-3 hover:text-accent"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
              <Bottone type="button" variante="testo" className="h-8" onClick={() => setModifica({ ...modifica, allegati: [...(modifica.allegati ?? []), { nome: '', url: '' }] })}><Plus className="h-4 w-4" /> Allegato</Bottone>
            </div>
            <div className="sm:col-span-2"><Spunta id="ea" etichetta="Iscrizioni aperte" checked={modifica.iscrizione_aperta ?? true} onChange={(v) => setModifica({ ...modifica, iscrizione_aperta: v })} /></div>
            <div className="flex justify-between gap-2 sm:col-span-2">
              {modifica.id ? <Bottone type="button" variante="testo" onClick={async () => { try { await esegui(() => supabase!.from('eventi').delete().eq('id', modifica.id!)); setModifica(null); await ricarica() } catch (e) { setMsg((e as Error).message) } }}><Trash2 className="h-4 w-4" /> Elimina</Bottone> : <span />}
              <Bottone type="submit">Salva</Bottone>
            </div>
          </form>
        )}
      </Modale>
    </>
  )
}

// =====================================================================
// Catechista: il mio gruppo, incontri e presenze
// =====================================================================
export function MioGruppo() {
  const { profilo } = useSessione()
  const { dati, caricamento, errore, ricarica } = useCarica(async () => {
    const c = ok(await supabase!.from('cat_catechisti').select('gruppo_id').eq('profilo_id', profilo!.id)) as { gruppo_id: string }[]
    const ids = c.map((x) => x.gruppo_id)
    if (!ids.length) return { gruppi: [], iscritti: [], incontri: [], presenze: [] }
    const [g, i, inc] = await Promise.all([
      supabase!.from('cat_gruppi').select('*').in('id', ids),
      supabase!.from('cat_iscritti').select('*, ragazzo:ragazzi(id, nome, cognome, classe, famiglia_id)').in('gruppo_id', ids),
      supabase!.from('cat_incontri').select('*').in('gruppo_id', ids).order('data', { ascending: false }),
    ])
    const incontri = ok(inc) as CatIncontro[]
    const p = incontri.length ? ok(await supabase!.from('cat_presenze').select('*').in('incontro_id', incontri.map((x) => x.id))) as { incontro_id: string; ragazzo_id: string; presente: boolean }[] : []
    return { gruppi: ok(g) as CatGruppo[], iscritti: ok(i) as unknown as IscrittoR[], incontri, presenze: p }
  }, [profilo?.id])
  const [gruppoId, setGruppoId] = useState('')
  const [incontro, setIncontro] = useState<{ id?: string; data: string; argomento: string; presenti: Set<string> } | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati?.gruppi.length) return <><Titolo>Il mio gruppo</Titolo><Vuoto titolo="Non sei ancora catechista di un gruppo">Te lo assegna la segreteria.</Vuoto></>
  const g = dati.gruppi.find((x) => x.id === gruppoId) ?? dati.gruppi[0]
  const iscritti = dati.iscritti.filter((i) => i.gruppo_id === g.id && i.stato === 'confermata').sort((a, b) => (a.ragazzo?.cognome ?? '').localeCompare(b.ragazzo?.cognome ?? ''))
  const incontri = dati.incontri.filter((i) => i.gruppo_id === g.id)

  async function salvaIncontro(e: FormEvent) {
    e.preventDefault()
    if (!incontro) return
    setMsg(null)
    try {
      let id = incontro.id
      if (id) await esegui(() => supabase!.from('cat_incontri').update({ data: incontro.data, argomento: incontro.argomento || null }).eq('id', id!))
      else {
        const { data: r, error } = await supabase!.from('cat_incontri').insert({ gruppo_id: g.id, data: incontro.data, argomento: incontro.argomento || null }).select('id').single()
        if (error) throw new Error(traduciErrore(error.message))
        id = (r as { id: string }).id
      }
      await esegui(() => supabase!.from('cat_presenze').upsert(iscritti.map((i) => ({ incontro_id: id!, ragazzo_id: i.ragazzo_id, presente: incontro.presenti.has(i.ragazzo_id) }))))
      setIncontro(null)
      await ricarica()
    } catch (err) { setMsg((err as Error).message) }
  }

  return (
    <>
      <Titolo sotto={`${nomeClasseCat(g.classe)}${g.giorno_orario ? ` · ${g.giorno_orario}` : ''}`}>{g.nome}</Titolo>
      {dati.gruppi.length > 1 && <div className="mb-4 max-w-sm"><Selezione id="mg" etichetta="Gruppo" value={g.id} onChange={(e) => setGruppoId(e.target.value)} opzioni={dati.gruppi.map((x) => ({ valore: x.id, etichetta: x.nome }))} /></div>}
      {msg && <div className="mb-4"><Avviso tipo="errore">{msg}</Avviso></div>}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Scheda>
          <h2 className="mb-3 font-bold">Ragazzi ({iscritti.length})</h2>
          {iscritti.length === 0 ? <p className="text-sm text-ink-3">Nessun iscritto confermato.</p> : (
            <ol className="list-decimal pl-5 text-sm leading-7">{iscritti.map((i) => {
              const fatti = incontri.length
              const presente = dati.presenze.filter((p) => p.ragazzo_id === i.ragazzo_id && p.presente && incontri.some((x) => x.id === p.incontro_id)).length
              return <li key={i.ragazzo_id}>{i.ragazzo?.cognome} {i.ragazzo?.nome} {fatti > 0 && <span className="text-ink-3">· {presente}/{fatti}</span>}</li>
            })}</ol>
          )}
        </Scheda>
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Incontri</h2>
            <Bottone onClick={() => setIncontro({ data: oggiISO(), argomento: '', presenti: new Set(iscritti.map((i) => i.ragazzo_id)) })}><Plus className="h-4 w-4" /> Incontro</Bottone>
          </div>
          {incontri.length === 0 ? <Vuoto titolo="Nessun incontro registrato">Le presenze sono facoltative.</Vuoto> : (
            <Tabella>
              <thead><tr><th>Data</th><th>Argomento</th><th className="text-right">Presenti</th></tr></thead>
              <tbody>
                {incontri.map((x) => {
                  const pres = dati.presenze.filter((p) => p.incontro_id === x.id && p.presente)
                  return (
                    <tr key={x.id} className="cursor-pointer hover:bg-surface-2" onClick={() => setIncontro({ id: x.id, data: x.data, argomento: x.argomento ?? '', presenti: new Set(pres.map((p) => p.ragazzo_id)) })}>
                      <td>{data(x.data)}</td><td>{x.argomento ?? '—'}</td><td className="text-right tabular-nums">{pres.length}/{iscritti.length}</td>
                    </tr>
                  )
                })}
              </tbody>
            </Tabella>
          )}
        </div>
      </div>

      <Modale titolo={incontro?.id ? 'Incontro' : 'Nuovo incontro'} aperta={incontro !== null} onChiudi={() => setIncontro(null)}>
        {incontro && (
          <form onSubmit={salvaIncontro} className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo id="id" etichetta="Data" type="date" required value={incontro.data} onChange={(e) => setIncontro({ ...incontro, data: e.target.value })} />
              <Campo id="ia" etichetta="Argomento" value={incontro.argomento} onChange={(e) => setIncontro({ ...incontro, argomento: e.target.value })} />
            </div>
            <div>
              <div className="mb-2 text-sm font-medium text-ink-2">Presenti</div>
              <div className="flex flex-col gap-2">
                {iscritti.map((i) => (
                  <Spunta key={i.ragazzo_id} id={`pr-${i.ragazzo_id}`} etichetta={`${i.ragazzo?.cognome} ${i.ragazzo?.nome}`} checked={incontro.presenti.has(i.ragazzo_id)}
                    onChange={(v) => { const s = new Set(incontro.presenti); if (v) s.add(i.ragazzo_id); else s.delete(i.ragazzo_id); setIncontro({ ...incontro, presenti: s }) }} />
                ))}
              </div>
            </div>
            <div className="flex justify-end"><Bottone type="submit">Salva</Bottone></div>
          </form>
        )}
      </Modale>
    </>
  )
}

// =====================================================================
// Famiglie: iscrizione al catechismo ed eventi
// =====================================================================
export function CatechismoFamiglia() {
  const { famigliaId } = useSessione()
  const anno = annoPastorale()
  const { dati, caricamento, errore, ricarica } = useCarica(async () => {
    const [f, g, i, e, ei] = await Promise.all([
      supabase!.from('ragazzi').select('id, nome, cognome, classe, famiglia_id').eq('famiglia_id', famigliaId!).order('data_nascita'),
      supabase!.from('cat_gruppi').select('*').eq('anno_pastorale', anno).order('classe').order('nome'),
      supabase!.from('cat_iscritti').select('*'),
      supabase!.from('eventi').select('*').gte('inizio', new Date(Date.now() - 86400000).toISOString()).order('inizio'),
      supabase!.from('eventi_iscrizioni').select('evento_id, ragazzo_id'),
    ])
    return { figli: ok(f) as RagazzoBreve[], gruppi: ok(g) as CatGruppo[], iscritti: ok(i) as CatIscritto[], eventi: ok(e) as Evento[], evIsc: ok(ei) as { evento_id: string; ragazzo_id: string }[] }
  }, [famigliaId])
  const [iscrivi, setIscrivi] = useState<{ ragazzo: RagazzoBreve; gruppo_id: string; scuola: string; sezione: string; battezzato: boolean; parrocchia: string } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; testo: string } | null>(null)

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null

  async function fai(f: () => PromiseLike<{ error: { message: string } | null }>, ok?: string) {
    setMsg(null)
    try { await esegui(f); await ricarica(); if (ok) setMsg({ ok: true, testo: ok }) } catch (e) { setMsg({ ok: false, testo: (e as Error).message }) }
  }
  async function confermaIscrizione(e: FormEvent) {
    e.preventDefault()
    if (!iscrivi) return
    await fai(() => supabase!.from('cat_iscritti').insert({
      gruppo_id: iscrivi.gruppo_id, ragazzo_id: iscrivi.ragazzo.id, scuola: iscrivi.scuola.trim() || null, sezione: iscrivi.sezione.trim() || null,
      battezzato: iscrivi.battezzato, parrocchia_battesimo: iscrivi.parrocchia.trim() || null,
    }), `Richiesta inviata per ${iscrivi.ragazzo.nome}: la segreteria la confermerà.`)
    setIscrivi(null)
  }
  const gruppoDi = (r: string) => dati.iscritti.find((i) => i.ragazzo_id === r && dati.gruppi.some((g) => g.id === i.gruppo_id))
  const eventiPer = (r: string) => {
    const g = gruppoDi(r)?.gruppo_id
    return dati.eventi.filter((e) => !e.gruppi?.length || (g && e.gruppi.includes(g)))
  }

  return (
    <>
      <Titolo sotto={`Anno pastorale ${anno}`}>Catechismo ed eventi</Titolo>
      {msg && <div className="mb-4"><Avviso tipo={msg.ok ? 'ok' : 'errore'}>{msg.testo}</Avviso></div>}
      {!dati.figli.length ? <Vuoto titolo="Nessun figlio">Aggiungi i figli da “Figli e contatti”.</Vuoto> : (
        <div className="flex flex-col gap-4">
          {dati.figli.map((f) => {
            const isc = gruppoDi(f.id)
            const gruppo = dati.gruppi.find((g) => g.id === isc?.gruppo_id)
            const eventi = eventiPer(f.id)
            return (
              <Scheda key={f.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">{f.nome}</h2>
                    {gruppo ? <div className="text-sm text-ink-2">{gruppo.nome}{gruppo.giorno_orario ? ` · ${gruppo.giorno_orario}` : ''}</div> : <div className="text-sm text-ink-3">Non iscritto al catechismo</div>}
                  </div>
                  {isc ? <Etichetta tono={isc.stato === 'confermata' ? 'ok' : 'attesa'}>{isc.stato === 'confermata' ? 'Iscritto' : 'In attesa di conferma'}</Etichetta>
                    : dati.gruppi.length > 0 && <Bottone onClick={() => setIscrivi({ ragazzo: f, gruppo_id: '', scuola: '', sezione: '', battezzato: true, parrocchia: '' })}>Iscrivi al catechismo</Bottone>}
                </div>
                {eventi.length > 0 && (
                  <div className="mt-4">
                    <h3 className="mb-2 text-sm font-semibold tracking-wide text-ink-3 uppercase">Eventi</h3>
                    <ul className="divide-y divide-line">
                      {eventi.map((ev) => {
                        const dentro = dati.evIsc.some((x) => x.evento_id === ev.id && x.ragazzo_id === f.id)
                        const chiuso = !ev.iscrizione_aperta || (ev.iscrizioni_fino && ev.iscrizioni_fino < oggiISO())
                        return (
                          <li key={ev.id} className="flex flex-wrap items-center gap-3 py-3">
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold">{ev.titolo}</div>
                              <div className="text-sm text-ink-3">{dataLunga(ev.inizio.slice(0, 10))} · {ora(ev.inizio)}{ev.luogo ? ` · ${ev.luogo}` : ''}{ev.prezzo ? ` · ${euro(ev.prezzo)} da pagare in segreteria` : ''}</div>
                              {ev.descrizione && <p className="mt-1 text-sm text-ink-2">{ev.descrizione}</p>}
                              {ev.allegati.length > 0 && <div className="mt-1 flex flex-wrap gap-3">{ev.allegati.map((a) => <a key={a.url} href={a.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-brand-ink hover:underline"><ExternalLink className="h-3.5 w-3.5" />{a.nome || 'Allegato'}</a>)}</div>}
                            </div>
                            {dentro ? (
                              <div className="flex items-center gap-2"><Etichetta tono="ok">Iscritto</Etichetta>{!chiuso && <Bottone variante="testo" className="h-8" onClick={() => void fai(() => supabase!.from('eventi_iscrizioni').delete().eq('evento_id', ev.id).eq('ragazzo_id', f.id))}>Annulla</Bottone>}</div>
                            ) : chiuso ? <Etichetta>Iscrizioni chiuse</Etichetta> : (
                              <Bottone variante="secondario" className="h-9" onClick={() => void fai(() => supabase!.from('eventi_iscrizioni').insert({ evento_id: ev.id, ragazzo_id: f.id }), `${f.nome} è iscritto a “${ev.titolo}”.`)}>Iscrivi {f.nome}</Bottone>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}
              </Scheda>
            )
          })}
        </div>
      )}

      <Modale titolo={iscrivi ? `Iscrivi ${iscrivi.ragazzo.nome} al catechismo` : ''} aperta={iscrivi !== null} onChiudi={() => setIscrivi(null)}>
        {iscrivi && (
          <form onSubmit={confermaIscrizione} className="grid gap-4 sm:grid-cols-2">
            <Selezione id="ig" etichetta="Gruppo" required className="sm:col-span-2" vuota="Scegli…" value={iscrivi.gruppo_id} onChange={(e) => setIscrivi({ ...iscrivi, gruppo_id: e.target.value })}
              opzioni={dati.gruppi.map((g) => ({ valore: g.id, etichetta: `${g.nome}${g.giorno_orario ? ` · ${g.giorno_orario}` : ''}` }))} />
            <Campo id="is" etichetta="Scuola" placeholder="es. Primaria Manzoni" value={iscrivi.scuola} onChange={(e) => setIscrivi({ ...iscrivi, scuola: e.target.value })} />
            <Campo id="ise" etichetta="Classe e sezione" placeholder="es. 4ª B" value={iscrivi.sezione} onChange={(e) => setIscrivi({ ...iscrivi, sezione: e.target.value })} />
            <div className="sm:col-span-2"><Spunta id="ib" etichetta="Ha ricevuto il Battesimo" checked={iscrivi.battezzato} onChange={(v) => setIscrivi({ ...iscrivi, battezzato: v })} /></div>
            {iscrivi.battezzato && <Campo id="ip" etichetta="Parrocchia del Battesimo" className="sm:col-span-2" value={iscrivi.parrocchia} onChange={(e) => setIscrivi({ ...iscrivi, parrocchia: e.target.value })} />}
            <div className="flex justify-end sm:col-span-2"><Bottone type="submit">Invia la richiesta</Bottone></div>
          </form>
        )}
      </Modale>
    </>
  )
}
