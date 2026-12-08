import { CheckCircle2, Download, Footprints, HeartPulse, Lock, LockOpen, Printer, QrCode, Search, Shirt, Unlock } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Statistica, Tabella, Titolo, Vuoto,
} from '../components/ui'
import { aCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate, type DatiEstate } from '../lib/estate'
import { data, dataLunga, euro, nomeClasse, oggiISO, periodo } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import { PulsanteEmergenza } from '../components/Emergenza'
import { nuovoCodice } from '../lib/tessera'
import type {
  Contatto, Costo, DatiSanitari, Iscrizione, IscrizioneAttivita, IscrizioneSettimana, MetodoPagamento, Pagamento, Ragazzo, StatoSettimana,
} from '../lib/tipi'

type RigaIscrizione = Iscrizione & { ragazzo: Ragazzo & { famiglia: { id: string; nome: string } } }

type Dati = DatiEstate & {
  iscrizioni: RigaIscrizione[]
  settimaneIsc: IscrizioneSettimana[]
  attivitaIsc: IscrizioneAttivita[]
}

async function carica(): Promise<Dati> {
  const estate = await caricaEstate()
  if (!estate.edizione) return { ...estate, iscrizioni: [], settimaneIsc: [], attivitaIsc: [] }
  const iscrizioni = ok(
    await supabase!
      .from('iscrizioni')
      .select('*, ragazzo:ragazzi(*, famiglia:famiglie(id, nome))')
      .eq('edizione_id', estate.edizione.id)
      .order('created_at'),
  ) as unknown as RigaIscrizione[]
  const settimaneIds = estate.settimane.map((s) => s.id)
  const [si, ai] = await Promise.all([
    settimaneIds.length ? supabase!.from('iscrizioni_settimane').select('*').in('settimana_id', settimaneIds) : Promise.resolve({ data: [], error: null }),
    estate.attivita.length ? supabase!.from('iscrizioni_attivita').select('*').in('attivita_id', estate.attivita.map((a) => a.id)) : Promise.resolve({ data: [], error: null }),
  ])
  return { ...estate, iscrizioni, settimaneIsc: ok(si) as IscrizioneSettimana[], attivitaIsc: ok(ai) as IscrizioneAttivita[] }
}

const TONO_SETT: Record<StatoSettimana, 'brand' | 'ok' | 'attesa' | 'errore'> = {
  richiesta: 'brand', confermata: 'ok', in_attesa: 'attesa', annullata: 'errore',
}

export function Segreteria() {
  const { permessi } = useSessione()
  const { dati, caricamento, errore, ricarica } = useCarica(carica, [])
  const [cerca, setCerca] = useState('')
  const [fascia, setFascia] = useState('')
  const [settimana, setSettimana] = useState('')
  const [stato, setStato] = useState('')
  const [aperta, setAperta] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const gestisce = permessi.has('iscrizioni.gestisci')

  const filtrate = useMemo(() => {
    if (!dati) return []
    const q = cerca.trim().toLowerCase()
    return dati.iscrizioni.filter((i) => {
      const sett = dati.settimaneIsc.filter((x) => x.iscrizione_id === i.id)
      if (q && !`${i.ragazzo.nome} ${i.ragazzo.cognome} ${i.ragazzo.famiglia.nome} ${i.ragazzo.codice_tessera ?? ''}`.toLowerCase().includes(q)) return false
      if (fascia && i.fascia_id !== fascia) return false
      if (settimana && !sett.some((x) => x.settimana_id === settimana && x.stato !== 'annullata')) return false
      if (stato === 'attesa') return sett.some((x) => x.stato === 'in_attesa')
      if (stato === 'maglietta') return i.stato === 'confermata' && !i.maglietta_consegnata
      if (stato === 'tessera') return i.stato === 'confermata' && !i.ragazzo.codice_tessera
      if (stato && i.stato !== stato) return false
      return true
    })
  }, [dati, cerca, fascia, settimana, stato])

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati?.edizione) return <Vuoto titolo="Nessuna estate configurata"><Link className="text-brand-ink hover:underline" to="/estate">Configura l’estate</Link></Vuoto>

  const conta = (st: string) => dati.iscrizioni.filter((i) => i.stato === st).length
  const nomeFascia = (id: string | null) => dati.fasce.find((f) => f.id === id)?.nome ?? '—'

  async function bloccaSettimana(id: string, bloccata: boolean) {
    setMsg(null)
    const { error } = await supabase!.from('settimane').update({ bloccata }).eq('id', id)
    if (error) setMsg(traduciErrore(error.message))
    await ricarica()
  }

  function esporta() {
    const righe = filtrate.map((i) => {
      const sett = dati!.settimaneIsc.filter((x) => x.iscrizione_id === i.id)
      return [
        i.ragazzo.cognome, i.ragazzo.nome, i.ragazzo.sesso, nomeClasse(i.ragazzo.classe), nomeFascia(i.fascia_id), i.ragazzo.famiglia.nome, i.stato,
        ...dati!.settimane.map((s) => {
          const x = sett.find((y) => y.settimana_id === s.id)
          return x ? `${x.stato}${x.mezza_giornata ? ' ½' : ''}${x.piedibus ? ' piedibus' : ''}` : ''
        }),
        i.taglia_maglietta, i.maglietta_consegnata, i.ragazzo.codice_tessera ?? '',
      ]
    })
    scaricaCSV(`iscrizioni-${oggiISO()}.csv`, aCSV(
      ['Cognome', 'Nome', 'Sesso', 'Classe', 'Fascia', 'Famiglia', 'Stato', ...dati!.settimane.map((s) => s.nome), 'Taglia', 'Maglietta consegnata', 'Tessera'],
      righe,
    ))
  }

  return (
    <>
      <Titolo sotto={dati.edizione.nome}>Iscrizioni</Titolo>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Statistica etichetta="Iscritti" valore={dati.iscrizioni.filter((i) => i.stato !== 'annullata').length} />
        <Statistica etichetta="Da confermare" valore={conta('richiesta')} />
        <Statistica etichetta="Confermati" valore={conta('confermata')} />
        <Statistica etichetta="In lista d’attesa" valore={new Set(dati.settimaneIsc.filter((x) => x.stato === 'in_attesa').map((x) => x.iscrizione_id)).size} />
      </div>

      <Scheda className="mb-6 !p-0">
        <div className="border-b border-line px-5 py-3 font-bold">Settimane</div>
        <div className="divide-y divide-line">
          {dati.settimane.map((s) => {
            const x = dati.settimaneIsc.filter((y) => y.settimana_id === s.id)
            const conf = x.filter((y) => y.stato === 'confermata').length
            const rich = x.filter((y) => y.stato === 'richiesta').length
            const att = x.filter((y) => y.stato === 'in_attesa').length
            const occ = conf + rich
            return (
              <div key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
                <div className="min-w-44">
                  <div className="font-semibold">{s.nome}</div>
                  <div className="text-xs text-ink-3">{periodo(s.data_inizio, s.data_fine)}</div>
                </div>
                <div className="flex-1">
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full bg-brand" style={{ width: `${s.capienza ? Math.min(100, (occ / s.capienza) * 100) : occ ? 100 : 0}%` }} />
                  </div>
                  <div className="mt-1 text-xs text-ink-3">
                    {conf} confermati · {rich} da confermare{att ? ` · ${att} in attesa` : ''}{s.capienza ? ` · ${s.capienza} posti` : ''}
                    {x.some((y) => y.piedibus) && <> · <Footprints className="inline h-3 w-3" /> {x.filter((y) => y.piedibus).length}</>}
                  </div>
                </div>
                {gestisce && (
                  <Bottone variante={s.bloccata ? 'pericolo' : 'secondario'} className="h-9" onClick={() => void bloccaSettimana(s.id, !s.bloccata)}
                    title={s.bloccata ? 'I genitori non possono modificare questa settimana' : 'Blocca le modifiche dei genitori'}>
                    {s.bloccata ? <><Lock className="h-4 w-4" /> Bloccata</> : <><LockOpen className="h-4 w-4" /> Aperta</>}
                  </Bottone>
                )}
              </div>
            )
          })}
        </div>
      </Scheda>
      {msg && <div className="mb-4"><Avviso tipo="errore">{msg}</Avviso></div>}

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <input value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca nome, famiglia, tessera…"
            className="h-11 w-full rounded-lg border border-line bg-surface pr-3 pl-9" />
        </div>
        <Selezione id="ff" vuota="Tutte le fasce" value={fascia} onChange={(e) => setFascia(e.target.value)} opzioni={dati.fasce.map((f) => ({ valore: f.id, etichetta: f.nome }))} />
        <Selezione id="fs" vuota="Tutte le settimane" value={settimana} onChange={(e) => setSettimana(e.target.value)} opzioni={dati.settimane.map((s) => ({ valore: s.id, etichetta: s.nome }))} />
        <Selezione id="fst" vuota="Tutti gli stati" value={stato} onChange={(e) => setStato(e.target.value)}
          opzioni={[
            { valore: 'richiesta', etichetta: 'Da confermare' }, { valore: 'confermata', etichetta: 'Confermate' },
            { valore: 'annullata', etichetta: 'Annullate' }, { valore: 'attesa', etichetta: 'In lista d’attesa' },
            { valore: 'maglietta', etichetta: 'Maglietta da consegnare' }, { valore: 'tessera', etichetta: 'Senza tessera' },
          ]} />
        <Bottone variante="secondario" className="h-11" onClick={esporta}><Download className="h-4 w-4" /> Excel</Bottone>
        <Link to="/tessere" className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-semibold hover:bg-surface-2">
          <QrCode className="h-4 w-4" /> Stampa tessere
        </Link>
      </div>

      {filtrate.length === 0 ? (
        <Vuoto titolo="Nessuna iscrizione trovata" />
      ) : (
        <Tabella>
          <thead>
            <tr><th>Ragazzo</th><th>Fascia</th><th>Settimane</th><th>Stato</th><th className="text-center">Maglietta</th><th>Tessera</th></tr>
          </thead>
          <tbody>
            {filtrate.map((i) => {
              const sett = dati.settimaneIsc.filter((x) => x.iscrizione_id === i.id)
              return (
                <tr key={i.id} className="cursor-pointer hover:bg-surface-2" onClick={() => setAperta(i.id)}>
                  <td>
                    <div className="font-semibold">{i.ragazzo.cognome} {i.ragazzo.nome}</div>
                    <div className="text-xs text-ink-3">{i.ragazzo.famiglia.nome} · {nomeClasse(i.ragazzo.classe)}</div>
                  </td>
                  <td className="whitespace-nowrap">{nomeFascia(i.fascia_id)}</td>
                  <td>
                    <div className="flex gap-1">
                      {dati.settimane.map((s) => {
                        const x = sett.find((y) => y.settimana_id === s.id)
                        const c = !x || x.stato === 'annullata' ? 'bg-surface-2 text-ink-3' : x.stato === 'confermata' ? 'bg-emerald-600 text-white' : x.stato === 'in_attesa' ? 'bg-amber-500 text-white' : 'bg-brand-tint text-brand-ink'
                        return <span key={s.id} title={`${s.nome}: ${x?.stato ?? 'no'}`} className={`grid h-6 w-6 place-items-center rounded text-[11px] font-bold ${c}`}>{s.numero}</span>
                      })}
                    </div>
                  </td>
                  <td><Etichetta tono={i.stato === 'confermata' ? 'ok' : i.stato === 'annullata' ? 'errore' : 'brand'}>{i.stato === 'richiesta' ? 'da confermare' : i.stato}</Etichetta></td>
                  <td className="text-center">{i.maglietta_consegnata ? <CheckCircle2 className="inline h-4 w-4 text-emerald-600" /> : <span className="text-ink-3">{i.taglia_maglietta ?? '—'}</span>}</td>
                  <td className="font-mono text-xs">{i.ragazzo.codice_tessera ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </Tabella>
      )}

      {aperta && (
        <SchedaIscrizione
          iscrizione={dati.iscrizioni.find((i) => i.id === aperta)!}
          dati={dati}
          onChiudi={() => setAperta(null)}
          onCambiato={ricarica}
        />
      )}
    </>
  )
}

// ---------------------------------------------------------------------
// Scheda di un'iscrizione (conferma, settimane, maglietta, tessera, pagamenti)
// ---------------------------------------------------------------------
function SchedaIscrizione({ iscrizione: i, dati, onChiudi, onCambiato }: {
  iscrizione: RigaIscrizione; dati: Dati; onChiudi: () => void; onCambiato: () => Promise<void>
}) {
  const { permessi, oratorio } = useSessione()
  const gestisce = permessi.has('iscrizioni.gestisci')
  const famigliaId = i.ragazzo.famiglia.id
  const extra = useCarica(async () => {
    const [c, s, co, pg, sal] = await Promise.all([
      supabase!.from('contatti').select('*').eq('famiglia_id', famigliaId),
      permessi.has('dati_sanitari.leggi') ? supabase!.from('ragazzi_dati_sanitari').select('*').eq('ragazzo_id', i.ragazzo_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      supabase!.rpc('costo_iscrizione', { p_iscrizione: i.id }),
      permessi.has('pagamenti.gestisci') ? supabase!.from('pagamenti').select('*').eq('famiglia_id', famigliaId).order('created_at') : Promise.resolve({ data: [], error: null }),
      supabase!.rpc('saldo_famiglia', { p_famiglia: famigliaId, p_edizione: i.edizione_id }),
    ])
    return {
      contatti: ok(c) as Contatto[], sanitari: ok(s) as DatiSanitari | null, costo: (ok(co) as Costo[])?.[0],
      pagamenti: ok(pg) as Pagamento[], saldo: (ok(sal) as { dovuto: number; pagato: number; da_pagare: number }[])?.[0],
    }
  }, [i.id])
  const [errore, setErrore] = useState<string | null>(null)
  const [tessera, setTessera] = useState(i.ragazzo.codice_tessera ?? '')
  const [noteSeg, setNoteSeg] = useState(i.note_segreteria ?? '')
  const [pag, setPag] = useState<{ importo: string; metodo: MetodoPagamento; note: string }>({ importo: '', metodo: 'contanti', note: '' })
  const sett = dati.settimaneIsc.filter((x) => x.iscrizione_id === i.id)
  const gite = dati.attivitaIsc.filter((a) => a.iscrizione_id === i.id)

  async function esegui(op: () => PromiseLike<{ error: { message: string } | null }>) {
    setErrore(null)
    const { error } = await op()
    if (error) setErrore(traduciErrore(error.message))
    await Promise.all([onCambiato(), extra.ricarica()])
  }

  async function conferma() {
    setErrore(null)
    try {
      ok(await supabase!.from('iscrizioni').update({ stato: 'confermata', note_segreteria: noteSeg || null }).eq('id', i.id))
      ok(await supabase!.from('iscrizioni_settimane').update({ stato: 'confermata' }).eq('iscrizione_id', i.id).eq('stato', 'richiesta'))
    } catch (e) {
      setErrore(traduciErrore((e as Error).message))
    }
    await Promise.all([onCambiato(), extra.ricarica()])
  }

  async function registraPagamento(e: FormEvent) {
    e.preventDefault()
    const importo = Number(pag.importo.replace(',', '.'))
    if (!importo) return
    await esegui(() => supabase!.from('pagamenti').insert({
      oratorio_id: oratorio!.id, famiglia_id: famigliaId, edizione_id: i.edizione_id, importo, metodo: pag.metodo,
      causale: `${dati.edizione!.nome}`, note: pag.note || null,
    }))
    setPag({ importo: '', metodo: pag.metodo, note: '' })
  }

  async function ricevuta(p: Pagamento) {
    const intestatario = prompt('Intestatario della ricevuta', p.intestatario ?? extra.dati?.contatti.find((c) => c.relazione !== 'delegato')?.nome + ' ' + (extra.dati?.contatti.find((c) => c.relazione !== 'delegato')?.cognome ?? ''))
    if (intestatario === null) return
    const { error } = await supabase!.rpc('emetti_ricevuta', { p_pagamento: p.id, p_intestatario: intestatario.trim() || null })
    if (error) return setErrore(traduciErrore(error.message))
    await extra.ricarica()
    window.open(`${import.meta.env.BASE_URL}ricevuta/${p.id}`, '_blank')
  }

  const e = extra.dati
  return (
    <Modale titolo={`${i.ragazzo.nome} ${i.ragazzo.cognome}`} aperta onChiudi={onChiudi} larga>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="order-last ml-auto"><PulsanteEmergenza ragazzoId={i.ragazzo_id} nome={`${i.ragazzo.nome} ${i.ragazzo.cognome}`} /></span>
        <Etichetta tono={i.stato === 'confermata' ? 'ok' : i.stato === 'annullata' ? 'errore' : 'brand'}>{i.stato === 'richiesta' ? 'da confermare' : i.stato}</Etichetta>
        <span className="text-sm text-ink-3">{i.ragazzo.famiglia.nome} · {nomeClasse(i.ragazzo.classe)} · nato/a il {dataLunga(i.ragazzo.data_nascita)}{i.ragazzo.luogo_nascita ? ` a ${i.ragazzo.luogo_nascita}` : ''}</span>
      </div>
      {errore && <div className="mb-4"><Avviso tipo="errore">{errore}</Avviso></div>}

      {e?.sanitari && (e.sanitari.allergie || e.sanitari.intolleranze || e.sanitari.farmaci || e.sanitari.note_sanitarie) && (
        <div className="mb-5 rounded-xl border border-accent/30 bg-accent/8 p-4 text-sm">
          <div className="mb-1 flex items-center gap-2 font-semibold"><HeartPulse className="h-4 w-4 text-accent" /> Da verificare con il genitore</div>
          {e.sanitari.allergie && <div><b>Allergie:</b> {e.sanitari.allergie}</div>}
          {e.sanitari.intolleranze && <div><b>Intolleranze:</b> {e.sanitari.intolleranze}</div>}
          {e.sanitari.farmaci && <div><b>Farmaci:</b> {e.sanitari.farmaci}</div>}
          {e.sanitari.note_sanitarie && <div><b>Note:</b> {e.sanitari.note_sanitarie}</div>}
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <section>
          <h3 className="mb-2 text-sm font-bold tracking-wide text-ink-3 uppercase">Settimane</h3>
          <ul className="flex flex-col gap-2">
            {dati.settimane.map((s) => {
              const x = sett.find((y) => y.settimana_id === s.id)
              return (
                <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                  <span>{s.nome}{x?.mezza_giornata ? ' · ½' : ''}{x?.piedibus ? ' · piedibus' : ''}</span>
                  {gestisce ? (
                    <select value={x?.stato ?? ''} className={`h-8 rounded-md border border-line bg-surface px-2 text-xs`}
                      onChange={(ev) => {
                        const v = ev.target.value as StatoSettimana | ''
                        if (!v) void esegui(() => supabase!.from('iscrizioni_settimane').delete().eq('iscrizione_id', i.id).eq('settimana_id', s.id))
                        else if (!x) void esegui(() => supabase!.from('iscrizioni_settimane').insert({ iscrizione_id: i.id, settimana_id: s.id, stato: v }))
                        else void esegui(() => supabase!.from('iscrizioni_settimane').update({ stato: v }).eq('iscrizione_id', i.id).eq('settimana_id', s.id))
                      }}>
                      <option value="">non iscritto</option>
                      <option value="richiesta">da confermare</option>
                      <option value="confermata">confermata</option>
                      <option value="in_attesa">lista d’attesa</option>
                      <option value="annullata">annullata</option>
                    </select>
                  ) : x ? <Etichetta tono={TONO_SETT[x.stato]}>{x.stato}</Etichetta> : <span className="text-ink-3">—</span>}
                </li>
              )
            })}
          </ul>
          {gite.length > 0 && (
            <p className="mt-3 text-sm">
              <b>Gite:</b> {gite.map((g) => `${dati.attivita.find((a) => a.id === g.attivita_id)?.titolo}${g.accompagnatore ? ' (genitore accompagnatore)' : ''}`).join(', ')}
            </p>
          )}
          <h3 className="mt-5 mb-2 text-sm font-bold tracking-wide text-ink-3 uppercase">Consensi</h3>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries({ privacy: 'Privacy', regolamento: 'Regolamento', foto: 'Foto', piscina: 'Piscina', gite: 'Gite', uscita_autonoma: 'Uscita autonoma', piedibus: 'Piedibus' }).map(([k, v]) => (
              <Etichetta key={k} tono={i.consensi?.[k as keyof typeof i.consensi] ? 'ok' : 'neutro'}>{i.consensi?.[k as keyof typeof i.consensi] ? '✓' : '✗'} {v}</Etichetta>
            ))}
          </div>
          {i.note_genitore && <p className="mt-3 rounded-lg bg-surface-2 p-3 text-sm"><b>Note del genitore:</b> {i.note_genitore}</p>}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-bold tracking-wide text-ink-3 uppercase">Contatti</h3>
          <ul className="mb-5 text-sm">
            {e?.contatti.map((c) => (
              <li key={c.id} className="py-1"><b>{c.nome} {c.cognome}</b> <span className="text-ink-3">({c.relazione})</span> {c.telefono && <a className="text-brand-ink" href={`tel:${c.telefono}`}>{c.telefono}</a>}</li>
            ))}
          </ul>
          {gestisce && (
            <>
              <h3 className="mb-2 text-sm font-bold tracking-wide text-ink-3 uppercase">Maglietta e tessera</h3>
              <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2">
                <span className="inline-flex items-center gap-2 text-sm"><Shirt className="h-4 w-4" /> Taglia {i.taglia_maglietta ?? '—'}</span>
                <Bottone variante={i.maglietta_consegnata ? 'secondario' : 'primario'} className="h-8 text-xs"
                  onClick={() => void esegui(() => supabase!.from('iscrizioni').update({ maglietta_consegnata: !i.maglietta_consegnata }).eq('id', i.id))}>
                  {i.maglietta_consegnata ? 'Consegnata ✓' : 'Segna consegnata'}
                </Bottone>
              </div>
              <form className="flex items-end gap-2" onSubmit={(ev) => { ev.preventDefault(); void esegui(() => supabase!.from('ragazzi').update({ codice_tessera: tessera.trim() || null }).eq('id', i.ragazzo_id)) }}>
                <Campo id="tes" etichetta="Codice tessera / braccialetto" className="flex-1" value={tessera} onChange={(ev) => setTessera(ev.target.value)}
                  placeholder="Avvicina il braccialetto al lettore" aiuto="Con un lettore NFC USB il codice si scrive da solo." />
                <Bottone type="button" variante="secondario" className="mb-6 h-11" onClick={() => setTessera(nuovoCodice())} title="Genera un codice per tessera QR">QR</Bottone>
                <Bottone type="submit" className="mb-6 h-11">Abbina</Bottone>
              </form>
              <AreaTesto id="ns" etichetta="Note della segreteria" rows={2} value={noteSeg} onChange={(ev) => setNoteSeg(ev.target.value)}
                onBlur={() => noteSeg !== (i.note_segreteria ?? '') && void esegui(() => supabase!.from('iscrizioni').update({ note_segreteria: noteSeg || null }).eq('id', i.id))} />
            </>
          )}
        </section>
      </div>

      {permessi.has('pagamenti.gestisci') && e && (
        <section className="mt-6 rounded-xl border border-line p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-bold">Pagamenti della famiglia</h3>
            <a className="inline-flex items-center gap-1 text-sm text-brand-ink hover:underline" target="_blank" rel="noreferrer"
              href={`${import.meta.env.BASE_URL}attestazione/${famigliaId}/${dati.edizione!.anno}`}>
              <Printer className="h-3.5 w-3.5" /> Attestazione per bonus INPS
            </a>
            <div className="text-sm">
              Questo ragazzo: <b>{euro(e.costo?.totale)}</b>{e.costo?.sconto ? ` (sconto ${euro(e.costo.sconto)})` : ''} · Famiglia: dovuto <b>{euro(e.saldo?.dovuto)}</b>, pagato <b>{euro(e.saldo?.pagato)}</b>,{' '}
              <span className={Number(e.saldo?.da_pagare) > 0 ? 'font-bold text-accent' : 'font-bold text-emerald-600'}>da pagare {euro(e.saldo?.da_pagare)}</span>
            </div>
          </div>
          {e.pagamenti.length > 0 && (
            <ul className="mb-3 divide-y divide-line text-sm">
              {e.pagamenti.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                  <span>{data(p.pagato_il)} · {p.metodo}{p.note ? ` · ${p.note}` : ''}</span>
                  <span className="flex items-center gap-3">
                    <b>{euro(p.importo)}</b>
                    {p.ricevuta_numero ? (
                      <a className="inline-flex items-center gap-1 text-brand-ink hover:underline" href={`${import.meta.env.BASE_URL}ricevuta/${p.id}`} target="_blank" rel="noreferrer">
                        <Printer className="h-3.5 w-3.5" /> n. {p.ricevuta_numero}/{p.ricevuta_anno}
                      </a>
                    ) : (
                      <button className="text-brand-ink hover:underline" onClick={() => void ricevuta(p)}>Ricevuta</button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={registraPagamento} className="grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
            <Campo id="pi" etichetta="Importo (€)" inputMode="decimal" value={pag.importo} placeholder={String(e.saldo?.da_pagare ?? '')}
              onChange={(ev) => setPag({ ...pag, importo: ev.target.value })} />
            <Selezione id="pm" etichetta="Metodo" value={pag.metodo} onChange={(ev) => setPag({ ...pag, metodo: ev.target.value as MetodoPagamento })}
              opzioni={[{ valore: 'contanti', etichetta: 'Contanti' }, { valore: 'carta', etichetta: 'Carta / POS' }, { valore: 'bonifico', etichetta: 'Bonifico' }, { valore: 'satispay', etichetta: 'Satispay' }, { valore: 'stripe', etichetta: 'Online (Stripe)' }]} />
            <Campo id="pn" etichetta="Note" value={pag.note} onChange={(ev) => setPag({ ...pag, note: ev.target.value })} />
            <Bottone type="submit" className="h-11">Registra</Bottone>
          </form>
        </section>
      )}

      {gestisce && (
        <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-line pt-4">
          {i.stato !== 'annullata' ? (
            <Bottone variante="testo" className="text-accent" onClick={() => confirm('Annullare l’iscrizione?') && void esegui(() => supabase!.from('iscrizioni').update({ stato: 'annullata' }).eq('id', i.id))}>
              Annulla iscrizione
            </Bottone>
          ) : (
            <Bottone variante="secondario" onClick={() => void esegui(() => supabase!.from('iscrizioni').update({ stato: 'richiesta' }).eq('id', i.id))}><Unlock className="h-4 w-4" /> Riattiva</Bottone>
          )}
          {i.stato === 'richiesta' && <Bottone onClick={() => void conferma()}><CheckCircle2 className="h-4 w-4" /> Conferma iscrizione</Bottone>}
        </div>
      )}
    </Modale>
  )
}
