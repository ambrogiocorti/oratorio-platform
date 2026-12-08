import { CalendarCheck, CheckCircle2, Clock, Footprints, Lock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AreaTesto, Avviso, Bottone, Caricamento, Etichetta, Modale, Scheda, Selezione, Spunta, Statistica, Titolo, Vuoto } from '../components/ui'
import { preventivo, type SceltaSettimana } from '../lib/costi'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate, type DatiEstate } from '../lib/estate'
import { data, euro, nomeClasse, oggiISO, periodo, TAGLIE, COLORI_SQUADRE } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type {
  Consensi, Costo, Iscrizione as TIscrizione, IscrizioneAttivita, IscrizioneSettimana, Pagamento, Ragazzo, Tribu,
} from '../lib/tipi'

type Dati = DatiEstate & {
  ragazzi: Ragazzo[]
  iscrizioni: TIscrizione[]
  settimaneIsc: IscrizioneSettimana[]
  attivitaIsc: IscrizioneAttivita[]
  costi: Record<string, Costo>
  saldo: { dovuto: number; pagato: number; da_pagare: number } | null
  pagamenti: Pagamento[]
  tribu: Record<string, Tribu>
}

async function carica(famigliaId: string): Promise<Dati> {
  const estate = await caricaEstate()
  const ragazzi = ok(await supabase!.from('ragazzi').select('*').eq('famiglia_id', famigliaId).order('data_nascita')) as Ragazzo[]
  const vuoto = { ...estate, ragazzi, iscrizioni: [], settimaneIsc: [], attivitaIsc: [], costi: {}, saldo: null, pagamenti: [], tribu: {} }
  if (!estate.edizione || ragazzi.length === 0) return vuoto
  const iscrizioni = ok(
    await supabase!.from('iscrizioni').select('*').eq('edizione_id', estate.edizione.id).in('ragazzo_id', ragazzi.map((r) => r.id)),
  ) as TIscrizione[]
  const ids = iscrizioni.map((i) => i.id)
  const [si, ai, pg, sal, tr] = await Promise.all([
    ids.length ? supabase!.from('iscrizioni_settimane').select('*').in('iscrizione_id', ids) : Promise.resolve({ data: [], error: null }),
    ids.length ? supabase!.from('iscrizioni_attivita').select('*').in('iscrizione_id', ids) : Promise.resolve({ data: [], error: null }),
    supabase!.from('pagamenti').select('*').eq('famiglia_id', famigliaId).eq('edizione_id', estate.edizione.id).order('pagato_il'),
    supabase!.rpc('saldo_famiglia', { p_famiglia: famigliaId, p_edizione: estate.edizione.id }),
    ids.length ? supabase!.from('tribu_ragazzi').select('iscrizione_id, tribu(*)').in('iscrizione_id', ids) : Promise.resolve({ data: [], error: null }),
  ])
  const costi: Record<string, Costo> = {}
  await Promise.all(
    iscrizioni.map(async (i) => {
      const c = ok(await supabase!.rpc('costo_iscrizione', { p_iscrizione: i.id })) as Costo[]
      if (c?.[0]) costi[i.id] = c[0]
    }),
  )
  const tribu: Record<string, Tribu> = {}
  for (const t of (ok(tr) ?? []) as unknown as { iscrizione_id: string; tribu: Tribu }[]) tribu[t.iscrizione_id] = t.tribu
  return {
    ...estate, ragazzi, iscrizioni,
    settimaneIsc: ok(si) as IscrizioneSettimana[], attivitaIsc: ok(ai) as IscrizioneAttivita[],
    costi, saldo: (ok(sal) as Dati['saldo'][])?.[0] ?? null, pagamenti: ok(pg) as Pagamento[], tribu,
  }
}

const STATO_SETTIMANA = {
  richiesta: { tono: 'brand', testo: 'da confermare' },
  confermata: { tono: 'ok', testo: 'confermata' },
  in_attesa: { tono: 'attesa', testo: 'lista d’attesa' },
  annullata: { tono: 'errore', testo: 'annullata' },
} as const

export function Iscrizione() {
  const { famigliaId } = useSessione()
  const { dati, caricamento, errore, ricarica } = useCarica(() => carica(famigliaId!), [famigliaId])
  const [aperta, setAperta] = useState<Ragazzo | null>(null)

  if (!famigliaId)
    return (
      <Vuoto titolo="Prima crea la tua famiglia">
        <Link to="/famiglia" className="text-brand-ink hover:underline">Vai a La mia famiglia</Link>
      </Vuoto>
    )
  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null
  const { edizione } = dati

  if (!edizione || edizione.stato === 'bozza')
    return (
      <>
        <Titolo>Oratorio estivo</Titolo>
        <Vuoto titolo="Le iscrizioni non sono ancora aperte">Ti avviseremo quando potrai iscrivere i tuoi figli.</Vuoto>
      </>
    )

  return (
    <>
      <Titolo sotto={`${dati.settimane.length} settimane · ${euro(edizione.prezzo_settimana)} a settimana`}>{edizione.nome}</Titolo>

      {edizione.stato === 'chiusa' && <div className="mb-4"><Avviso>Le iscrizioni online sono chiuse. Per modifiche rivolgiti alla segreteria.</Avviso></div>}

      {dati.saldo && dati.saldo.dovuto > 0 && (
        <div className="mb-6 grid grid-cols-3 gap-3">
          <Statistica etichetta="Totale" valore={euro(dati.saldo.dovuto)} />
          <Statistica etichetta="Pagato" valore={euro(dati.saldo.pagato)} />
          <Statistica etichetta="Da pagare" valore={euro(dati.saldo.da_pagare)} nota="in segreteria o con bonifico" />
        </div>
      )}

      {dati.ragazzi.length === 0 && (
        <Vuoto titolo="Nessun figlio inserito"><Link to="/famiglia" className="text-brand-ink hover:underline">Aggiungi i tuoi figli</Link></Vuoto>
      )}

      <div className="flex flex-col gap-4">
        {dati.ragazzi.map((r) => {
          const isc = dati.iscrizioni.find((i) => i.ragazzo_id === r.id && i.stato !== 'annullata')
          const fascia = dati.fasce.find((f) => (isc ? f.id === isc.fascia_id : r.classe != null && r.classe >= f.classe_min && r.classe <= f.classe_max))
          const sett = isc ? dati.settimaneIsc.filter((x) => x.iscrizione_id === isc.id) : []
          const tribu = isc ? dati.tribu[isc.id] : undefined
          const modificabile = edizione.stato === 'aperta' && (!isc || isc.stato === 'richiesta')
          return (
            <Scheda key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">{r.nome} {r.cognome}</h2>
                  <p className="text-sm text-ink-3">{nomeClasse(r.classe)} · {fascia?.nome ?? 'fascia non trovata'}</p>
                </div>
                <div className="flex items-center gap-2">
                  {isc?.stato === 'confermata' && <Etichetta tono="ok"><CheckCircle2 className="h-3.5 w-3.5" /> Confermata</Etichetta>}
                  {isc?.stato === 'richiesta' && <Etichetta tono="brand"><Clock className="h-3.5 w-3.5" /> Da confermare in segreteria</Etichetta>}
                  {tribu && (
                    <Etichetta tono="neutro">
                      <span className="h-2 w-2 rounded-full" style={{ background: COLORI_SQUADRE[tribu.squadra]?.colore }} /> Tribù {tribu.nome}
                    </Etichetta>
                  )}
                </div>
              </div>

              {isc ? (
                <div className="mt-4">
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {dati.settimane.filter((s) => sett.some((x) => x.settimana_id === s.id)).map((s) => {
                      const x = sett.find((y) => y.settimana_id === s.id)!
                      const st = STATO_SETTIMANA[x.stato]
                      return (
                        <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                          <span><span className="font-semibold">{s.nome}</span> <span className="text-ink-3">{periodo(s.data_inizio, s.data_fine)}</span></span>
                          <span className="flex gap-1">
                            {x.mezza_giornata && <Etichetta>½</Etichetta>}
                            {x.piedibus && <Etichetta><Footprints className="h-3 w-3" /></Etichetta>}
                            <Etichetta tono={st.tono}>{st.testo}</Etichetta>
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  {dati.attivitaIsc.filter((a) => a.iscrizione_id === isc.id).length > 0 && (
                    <p className="mt-3 text-sm text-ink-2">
                      Gite: {dati.attivitaIsc.filter((a) => a.iscrizione_id === isc.id).map((a) => dati.attivita.find((x) => x.id === a.attivita_id)?.titolo).join(', ')}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    <div className="text-sm">
                      {dati.costi[isc.id] && (
                        <>
                          <span className="text-ink-3">Costo: </span>
                          <span className="text-lg font-bold">{euro(dati.costi[isc.id].totale)}</span>
                          {dati.costi[isc.id].sconto > 0 && <span className="text-ink-3"> (sconto fratelli {euro(dati.costi[isc.id].sconto)})</span>}
                        </>
                      )}
                    </div>
                    {modificabile ? (
                      <Bottone variante="secondario" onClick={() => setAperta(r)}>Modifica</Bottone>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-sm text-ink-3"><Lock className="h-4 w-4" /> Per modifiche rivolgiti alla segreteria</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex items-center justify-between gap-3">
                  <p className="text-ink-2">Non ancora iscritto/a.</p>
                  {modificabile && <Bottone onClick={() => setAperta(r)}><CalendarCheck className="h-4 w-4" /> Iscrivi</Bottone>}
                </div>
              )}
            </Scheda>
          )
        })}
      </div>

      {dati.pagamenti.length > 0 && (
        <Scheda className="mt-6">
          <h2 className="mb-3 font-bold">Pagamenti registrati</h2>
          <ul className="divide-y divide-line text-sm">
            {dati.pagamenti.map((p) => (
              <li key={p.id} className="flex justify-between py-2">
                <span>{data(p.pagato_il)} · {p.metodo}{p.ricevuta_numero ? ` · ricevuta n. ${p.ricevuta_numero}/${p.ricevuta_anno}` : ''}</span>
                <span className="font-semibold">{euro(p.importo)}</span>
              </li>
            ))}
          </ul>
        </Scheda>
      )}

      {aperta && <Procedura ragazzo={aperta} dati={dati} onChiudi={() => setAperta(null)} onSalvato={ricarica} />}
    </>
  )
}

// ---------------------------------------------------------------------
// Procedura guidata di iscrizione
// ---------------------------------------------------------------------
type Scelta = { mezza_giornata: boolean; piedibus: boolean }

function Procedura({ ragazzo, dati, onChiudi, onSalvato }: { ragazzo: Ragazzo; dati: Dati; onChiudi: () => void; onSalvato: () => Promise<void> }) {
  const edizione = dati.edizione!
  const esistente = dati.iscrizioni.find((i) => i.ragazzo_id === ragazzo.id && i.stato !== 'annullata')
  const fascia = dati.fasce.find((f) =>
    esistente ? f.id === esistente.fascia_id : ragazzo.classe != null && ragazzo.classe >= f.classe_min && ragazzo.classe <= f.classe_max,
  )
  const oggi = oggiISO()
  const [passo, setPasso] = useState(0)
  const [scelte, setScelte] = useState<Map<string, Scelta>>(
    () => new Map(dati.settimaneIsc.filter((x) => x.iscrizione_id === esistente?.id && x.stato !== 'annullata').map((x) => [x.settimana_id, { mezza_giornata: x.mezza_giornata, piedibus: x.piedibus }])),
  )
  const [gite, setGite] = useState<Map<string, boolean>>(
    () => new Map(dati.attivitaIsc.filter((a) => a.iscrizione_id === esistente?.id).map((a) => [a.attivita_id, a.accompagnatore])),
  )
  const [consensi, setConsensi] = useState<Consensi>(esistente?.consensi ?? {})
  const [taglia, setTaglia] = useState(esistente?.taglia_maglietta ?? ragazzo.taglia_maglietta ?? '')
  const [note, setNote] = useState(esistente?.note_genitore ?? '')
  const [errore, setErrore] = useState<string | null>(null)
  const [invio, setInvio] = useState(false)

  const gitePossibili = dati.attivita.filter(
    (a) => a.iscrizione_richiesta && scelte.has(a.settimana_id) && (!a.fascia_id || a.fascia_id === fascia?.id) && (!a.sesso || a.sesso === ragazzo.sesso),
  )
  const piedibusScelto = [...scelte.values()].some((s) => s.piedibus)

  const prev = useMemo(() => {
    const mie: SceltaSettimana[] = [...scelte].map(([id, s]) => ({ settimana_id: id, mezza_giornata: s.mezza_giornata }))
    const prima = dati.iscrizioni
      .filter((i) => i.ragazzo_id !== ragazzo.id && i.stato !== 'annullata' && (!esistente || i.created_at < esistente.created_at))
      .map((i) => dati.settimaneIsc.filter((x) => x.iscrizione_id === i.id && x.stato !== 'annullata').map((x) => ({ settimana_id: x.settimana_id, mezza_giornata: x.mezza_giornata, in_attesa: x.stato === 'in_attesa' })))
    return preventivo(edizione, { settimane: mie, prezziAttivita: gitePossibili.filter((a) => gite.has(a.id)).map((a) => a.prezzo) }, prima)
  }, [scelte, gite, dati, edizione, ragazzo.id, esistente, gitePossibili])

  const consensiOk = consensi.privacy && consensi.regolamento && (!piedibusScelto || consensi.piedibus)

  async function salva() {
    setErrore(null)
    setInvio(true)
    try {
      const riga = { consensi, taglia_maglietta: taglia || null, note_genitore: note.trim() || null }
      const isc = esistente
        ? (ok(await supabase!.from('iscrizioni').update(riga).eq('id', esistente.id).select().single()) as TIscrizione)
        : (ok(await supabase!.from('iscrizioni').insert({ ...riga, edizione_id: edizione.id, ragazzo_id: ragazzo.id }).select().single()) as TIscrizione)
      const prima = dati.settimaneIsc.filter((x) => x.iscrizione_id === isc.id)
      const togliere = prima.filter((x) => !scelte.has(x.settimana_id)).map((x) => x.settimana_id)
      if (togliere.length) ok(await supabase!.from('iscrizioni_settimane').delete().eq('iscrizione_id', isc.id).in('settimana_id', togliere))
      for (const [sid, s] of scelte) {
        const c = prima.find((x) => x.settimana_id === sid)
        if (!c) ok(await supabase!.from('iscrizioni_settimane').insert({ iscrizione_id: isc.id, settimana_id: sid, ...s }))
        else if (c.mezza_giornata !== s.mezza_giornata || c.piedibus !== s.piedibus)
          ok(await supabase!.from('iscrizioni_settimane').update(s).eq('iscrizione_id', isc.id).eq('settimana_id', sid))
      }
      const gitePrima = dati.attivitaIsc.filter((a) => a.iscrizione_id === isc.id)
      const scelteGite = new Map([...gite].filter(([id]) => gitePossibili.some((a) => a.id === id)))
      const togliGite = gitePrima.filter((a) => !scelteGite.has(a.attivita_id)).map((a) => a.attivita_id)
      if (togliGite.length) ok(await supabase!.from('iscrizioni_attivita').delete().eq('iscrizione_id', isc.id).in('attivita_id', togliGite))
      const nuove = [...scelteGite].map(([attivita_id, accompagnatore]) => ({ iscrizione_id: isc.id, attivita_id, accompagnatore }))
      if (nuove.length) ok(await supabase!.from('iscrizioni_attivita').upsert(nuove))
      await onSalvato()
      setPasso(4)
    } catch (e) {
      setErrore(traduciErrore((e as Error).message))
    } finally {
      setInvio(false)
    }
  }

  const passi = ['Settimane', 'Gite', 'Consensi', 'Riepilogo']

  return (
    <Modale titolo={`Iscrizione di ${ragazzo.nome}`} aperta onChiudi={onChiudi} larga>
      {passo < 4 && (
        <ol className="mb-6 flex gap-2 text-xs font-semibold">
          {passi.map((p, i) => (
            <li key={p} className={`flex-1 border-t-4 pt-2 ${i <= passo ? 'border-brand text-brand-ink' : 'border-line text-ink-3'}`}>{i + 1}. {p}</li>
          ))}
        </ol>
      )}

      {passo === 0 && (
        <div className="flex flex-col gap-2">
          {!fascia && <Avviso tipo="errore">Nessuna fascia per {nomeClasse(ragazzo.classe)}: controlla la classe nella scheda del figlio.</Avviso>}
          {dati.settimane.map((s) => {
            const chiusa = s.bloccata || (s.iscrizioni_fino != null && oggi > s.iscrizioni_fino)
            const sc = scelte.get(s.id)
            return (
              <div key={s.id} className={`rounded-xl border p-4 ${sc ? 'border-brand-ink/40 bg-brand-tint' : 'border-line'} ${chiusa && !sc ? 'opacity-55' : ''}`}>
                <Spunta id={`w${s.id}`} checked={!!sc} disabled={chiusa}
                  etichetta={<span className="font-semibold">{s.nome} <span className="font-normal text-ink-3">· {periodo(s.data_inizio, s.data_fine)}</span></span>}
                  descrizione={chiusa ? 'Iscrizioni chiuse' : s.iscrizioni_fino ? `Iscrizioni entro il ${data(s.iscrizioni_fino)}` : undefined}
                  onChange={(v) => {
                    const m = new Map(scelte)
                    if (v) m.set(s.id, { mezza_giornata: false, piedibus: false })
                    else m.delete(s.id)
                    setScelte(m)
                  }} />
                {sc && (edizione.mezza_giornata_attiva || s.piedibus_attivo) && (
                  <div className="mt-3 ml-8 flex flex-wrap gap-x-6 gap-y-2">
                    {edizione.mezza_giornata_attiva && (
                      <Spunta id={`m${s.id}`} checked={sc.mezza_giornata} etichetta={`Mezza giornata (${euro(edizione.prezzo_mezza_giornata)})`}
                        onChange={(v) => setScelte(new Map(scelte).set(s.id, { ...sc, mezza_giornata: v }))} />
                    )}
                    {s.piedibus_attivo && (
                      <Spunta id={`p${s.id}`} checked={sc.piedibus} etichetta="Piedibus"
                        onChange={(v) => setScelte(new Map(scelte).set(s.id, { ...sc, piedibus: v }))} />
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {passo === 1 && (
        gitePossibili.length === 0 ? (
          <Vuoto titolo="Nessuna gita nelle settimane scelte" />
        ) : (
          <div className="flex flex-col gap-2">
            {gitePossibili.map((a) => (
              <div key={a.id} className="rounded-xl border border-line p-4">
                <Spunta id={`g${a.id}`} checked={gite.has(a.id)}
                  etichetta={<span className="font-semibold">{a.titolo} · {euro(a.prezzo)}</span>}
                  descrizione={`${data(a.data, { weekday: 'long', day: 'numeric', month: 'long' })}${a.descrizione ? ` · ${a.descrizione}` : ''}`}
                  onChange={(v) => { const m = new Map(gite); if (v) m.set(a.id, false); else m.delete(a.id); setGite(m) }} />
                {gite.has(a.id) && a.accompagnatori_richiesti && (
                  <div className="mt-3 ml-8">
                    <Spunta id={`ga${a.id}`} checked={gite.get(a.id)!} etichetta="Mi offro come accompagnatore adulto"
                      onChange={(v) => setGite(new Map(gite).set(a.id, v))} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {passo === 2 && (
        <div className="flex flex-col gap-4">
          {edizione.regolamento && (
            <div className="max-h-48 overflow-y-auto rounded-xl border border-line bg-surface-2/60 p-4 text-sm whitespace-pre-line">{edizione.regolamento}</div>
          )}
          <Spunta id="c1" checked={!!consensi.privacy} onChange={(v) => setConsensi({ ...consensi, privacy: v })}
            etichetta="Ho letto l’informativa privacy e acconsento al trattamento dei dati (obbligatorio)" />
          <Spunta id="c2" checked={!!consensi.regolamento} onChange={(v) => setConsensi({ ...consensi, regolamento: v })}
            etichetta="Accetto il regolamento dell’oratorio estivo (obbligatorio)" />
          <Spunta id="c3" checked={!!consensi.foto} onChange={(v) => setConsensi({ ...consensi, foto: v })}
            etichetta="Autorizzo foto e video per le attività dell’oratorio" />
          <Spunta id="c4" checked={!!consensi.piscina} onChange={(v) => setConsensi({ ...consensi, piscina: v })}
            etichetta="Autorizzo la partecipazione alla piscina" />
          <Spunta id="c5" checked={!!consensi.gite} onChange={(v) => setConsensi({ ...consensi, gite: v })}
            etichetta="Autorizzo le uscite e le gite" />
          {ragazzo.classe != null && ragazzo.classe >= 6 && (
            <Spunta id="c6" checked={!!consensi.uscita_autonoma} onChange={(v) => setConsensi({ ...consensi, uscita_autonoma: v })}
              etichetta="Autorizzo l’uscita autonoma a fine giornata" />
          )}
          {piedibusScelto && (
            <Spunta id="c7" checked={!!consensi.piedibus} onChange={(v) => setConsensi({ ...consensi, piedibus: v })}
              etichetta="Autorizzo il piedibus (obbligatorio se scelto)" />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Selezione id="tg" etichetta="Taglia maglietta" vuota="Scegli…" value={taglia} opzioni={TAGLIE.map((t) => ({ valore: t, etichetta: t }))} onChange={(e) => setTaglia(e.target.value)} />
          </div>
          <AreaTesto id="nt" etichetta="Note per la segreteria" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </div>
      )}

      {passo === 3 && (
        <div>
          <dl className="divide-y divide-line rounded-xl border border-line">
            <div className="flex justify-between px-4 py-3"><dt>Settimane ({scelte.size})</dt><dd className="font-semibold">{euro(prev.settimane)}</dd></div>
            {prev.attivita > 0 && <div className="flex justify-between px-4 py-3"><dt>Gite</dt><dd className="font-semibold">{euro(prev.attivita)}</dd></div>}
            {prev.sconto > 0 && <div className="flex justify-between px-4 py-3 text-emerald-700 dark:text-emerald-400"><dt>Sconto fratelli</dt><dd className="font-semibold">−{euro(prev.sconto)}</dd></div>}
            <div className="flex justify-between bg-surface-2 px-4 py-3 text-lg"><dt className="font-bold">Totale</dt><dd className="font-bold">{euro(prev.totale)}</dd></div>
          </dl>
          <p className="mt-4 text-sm text-ink-2">
            L’iscrizione diventa definitiva quando la confermi in segreteria, dove paghi, verifichi le allergie e ritiri la maglietta.
            Se una settimana è al completo finisci in lista d’attesa e non la paghi.
          </p>
          {errore && <div className="mt-4"><Avviso tipo="errore">{errore}</Avviso></div>}
        </div>
      )}

      {passo === 4 && (
        <div className="py-6 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h3 className="mt-3 text-xl font-bold">Richiesta inviata!</h3>
          <p className="mt-1 text-ink-2">Ricordati di passare in segreteria per confermare e pagare.</p>
          <Bottone className="mt-6" onClick={onChiudi}>Chiudi</Bottone>
        </div>
      )}

      {passo < 4 && (
        <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
          <Bottone variante="testo" onClick={() => (passo === 0 ? onChiudi() : setPasso(passo - 1))}>{passo === 0 ? 'Annulla' : 'Indietro'}</Bottone>
          <div className="flex items-center gap-4">
            <span className="text-sm text-ink-3">Totale <strong className="text-ink">{euro(prev.totale)}</strong></span>
            {passo < 3 ? (
              <Bottone onClick={() => setPasso(passo + 1)} disabled={(passo === 0 && (scelte.size === 0 || !fascia)) || (passo === 2 && !consensiOk)}>Avanti</Bottone>
            ) : (
              <Bottone onClick={() => void salva()} disabled={invio}>{invio ? 'Invio…' : esistente ? 'Salva modifiche' : 'Invia iscrizione'}</Bottone>
            )}
          </div>
        </div>
      )}
    </Modale>
  )
}
