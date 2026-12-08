import { Camera, CheckCircle2, DoorOpen, LogIn, Nfc, Printer, ScanLine, Search, XCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Statistica, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate, type DatiEstate } from '../lib/estate'
import { COLORI_SQUADRE, data, dataLunga, nomeClasse, oggiISO, ora } from '../lib/formato'
import { supabase } from '../lib/supabase'
import { PulsanteEmergenza } from '../components/Emergenza'
import { daSerialeNFC, normalizzaCodice } from '../lib/tessera'
import type { Iscrizione, IscrizioneAttivita, IscrizioneSettimana, Presenza, Ragazzo, Tribu } from '../lib/tipi'

type IscR = Iscrizione & { ragazzo: Ragazzo }
type Dati = DatiEstate & {
  iscrizioni: IscR[]
  settimanaIsc: IscrizioneSettimana[]
  attivitaIsc: IscrizioneAttivita[]
  tribu: Tribu[]
  tribuDi: Map<string, string>
  presenze: Presenza[]
}

async function carica(giorno: string): Promise<Dati> {
  const e = await caricaEstate()
  const vuoto = { ...e, iscrizioni: [], settimanaIsc: [], attivitaIsc: [], tribu: [], tribuDi: new Map(), presenze: [] }
  if (!e.edizione) return vuoto
  const sett = e.settimane.find((s) => giorno >= s.data_inizio && giorno <= s.data_fine)
  const [i, t, p] = await Promise.all([
    supabase!.from('iscrizioni').select('*, ragazzo:ragazzi(id, famiglia_id, nome, cognome, sesso, classe, codice_tessera, data_nascita)').eq('edizione_id', e.edizione.id).eq('stato', 'confermata'),
    supabase!.from('tribu').select('*').eq('edizione_id', e.edizione.id).order('ordine'),
    supabase!.from('presenze').select('*').eq('data', giorno),
  ])
  const tribu = ok(t) as Tribu[]
  const [si, tr, ai] = await Promise.all([
    sett ? supabase!.from('iscrizioni_settimane').select('*').eq('settimana_id', sett.id).eq('stato', 'confermata') : Promise.resolve({ data: [], error: null }),
    tribu.length ? supabase!.from('tribu_ragazzi').select('*').in('tribu_id', tribu.map((x) => x.id)) : Promise.resolve({ data: [], error: null }),
    e.attivita.length ? supabase!.from('iscrizioni_attivita').select('*').in('attivita_id', e.attivita.map((a) => a.id)) : Promise.resolve({ data: [], error: null }),
  ])
  return {
    ...e, iscrizioni: ok(i) as unknown as IscR[], settimanaIsc: ok(si) as IscrizioneSettimana[], attivitaIsc: ok(ai) as IscrizioneAttivita[], tribu,
    tribuDi: new Map((ok(tr) as { iscrizione_id: string; tribu_id: string }[]).map((x) => [x.iscrizione_id, x.tribu_id])),
    presenze: ok(p) as Presenza[],
  }
}

type Esito = { tipo: 'ok' | 'gia' | 'errore' | 'uscita'; titolo: string; dettaglio?: string }

export function Presenze() {
  const [giorno, setGiorno] = useState(oggiISO())
  const { dati, caricamento, errore, ricarica, setDati } = useCarica(() => carica(giorno), [giorno])
  const [modo, setModo] = useState<'ingresso' | 'uscita'>('ingresso')
  const [esito, setEsito] = useState<Esito | null>(null)
  const [uscita, setUscita] = useState<IscR | null>(null)
  const [fascia, setFascia] = useState('')
  const [tribuF, setTribuF] = useState('')
  const [cerca, setCerca] = useState('')

  const settimana = dati?.settimane.find((s) => giorno >= s.data_inizio && giorno <= s.data_fine)
  const attesi = useMemo(() => {
    if (!dati) return []
    const ids = new Set(dati.settimanaIsc.map((x) => x.iscrizione_id))
    return dati.iscrizioni.filter((i) => ids.has(i.id)).sort((a, b) => a.ragazzo.cognome.localeCompare(b.ragazzo.cognome))
  }, [dati])
  const perCodice = useMemo(() => new Map((dati?.iscrizioni ?? []).filter((i) => i.ragazzo.codice_tessera).map((i) => [i.ragazzo.codice_tessera!, i])), [dati])
  const presenzaDi = useCallback((ragazzoId: string) => dati?.presenze.find((p) => p.ragazzo_id === ragazzoId), [dati])

  const registraIngresso = useCallback(async (i: IscR) => {
    const { data: p, error } = await supabase!.from('presenze').insert({ ragazzo_id: i.ragazzo_id, data: giorno }).select().single()
    if (error) {
      if (error.code === '23505') return setEsito({ tipo: 'gia', titolo: `${i.ragazzo.nome} ${i.ragazzo.cognome}`, dettaglio: 'Già entrato oggi' })
      return setEsito({ tipo: 'errore', titolo: 'Errore', dettaglio: traduciErrore(error.message) })
    }
    setDati((d) => (d ? { ...d, presenze: [...d.presenze, p as Presenza] } : d))
    navigator.vibrate?.(60)
    setEsito({ tipo: 'ok', titolo: `${i.ragazzo.nome} ${i.ragazzo.cognome}`, dettaglio: `Entrato alle ${ora(new Date().toISOString())}` })
  }, [giorno, setDati])

  const gestisciCodice = useCallback((grezzo: string) => {
    const codice = normalizzaCodice(grezzo)
    if (!codice || !dati) return
    const i = perCodice.get(codice)
    if (!i) {
      navigator.vibrate?.([100, 60, 100])
      return setEsito({ tipo: 'errore', titolo: 'Tessera non riconosciuta', dettaglio: codice })
    }
    if (!dati.settimanaIsc.some((x) => x.iscrizione_id === i.id)) {
      navigator.vibrate?.([100, 60, 100])
      return setEsito({ tipo: 'errore', titolo: `${i.ragazzo.nome} ${i.ragazzo.cognome}`, dettaglio: 'Non iscritto/a a questa settimana' })
    }
    if (modo === 'uscita') {
      if (!presenzaDi(i.ragazzo_id)) return setEsito({ tipo: 'errore', titolo: `${i.ragazzo.nome} ${i.ragazzo.cognome}`, dettaglio: 'Non risulta entrato oggi' })
      setUscita(i)
      return
    }
    void registraIngresso(i)
  }, [dati, perCodice, modo, presenzaDi, registraIngresso])

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati?.edizione) return <Vuoto titolo="Nessuna estate configurata" />

  const nomeTribu = (iscId: string) => dati.tribu.find((t) => t.id === dati.tribuDi.get(iscId))
  const presenti = attesi.filter((i) => presenzaDi(i.ragazzo_id))
  const usciti = attesi.filter((i) => presenzaDi(i.ragazzo_id)?.uscita_anticipata_at)
  const lista = attesi.filter((i) =>
    (!fascia || i.fascia_id === fascia) && (!tribuF || dati.tribuDi.get(i.id) === tribuF) &&
    (!cerca || `${i.ragazzo.nome} ${i.ragazzo.cognome}`.toLowerCase().includes(cerca.toLowerCase())))

  return (
    <>
      <Titolo sotto={settimana ? `${settimana.nome} · ${data(giorno, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'Nessuna settimana di oratorio in questa data'}>
        Ingresso
      </Titolo>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Campo id="pg" etichetta="Giorno" type="date" value={giorno} onChange={(e) => setGiorno(e.target.value)} />
      </div>
      {!settimana ? (
        <Vuoto titolo="Nessuna settimana in questa data">Scegli un giorno compreso in una settimana di oratorio.</Vuoto>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-3 gap-3">
            <Statistica etichetta="Attesi" valore={attesi.length} />
            <Statistica etichetta="Presenti" valore={presenti.length} nota={attesi.length ? `${Math.round((presenti.length / attesi.length) * 100)}%` : undefined} />
            <Statistica etichetta="Usciti prima" valore={usciti.length} />
          </div>

          <Lettore modo={modo} setModo={setModo} onCodice={gestisciCodice} esito={esito} />

          <div className="mt-6 mb-3 flex flex-wrap items-end gap-3">
            <div className="relative min-w-52 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <input value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca un ragazzo…" className="h-11 w-full rounded-lg border border-line bg-surface pr-3 pl-9" />
            </div>
            <Selezione id="pf" vuota="Tutte le fasce" value={fascia} onChange={(e) => { setFascia(e.target.value); setTribuF('') }} opzioni={dati.fasce.map((f) => ({ valore: f.id, etichetta: f.nome }))} />
            <Selezione id="pt" vuota="Tutte le tribù" value={tribuF} onChange={(e) => setTribuF(e.target.value)} opzioni={dati.tribu.filter((t) => !fascia || t.fascia_id === fascia).map((t) => ({ valore: t.id, etichetta: t.nome }))} />
          </div>
          <Scheda className="!p-0">
            <ul className="divide-y divide-line">
              {lista.map((i) => {
                const p = presenzaDi(i.ragazzo_id)
                const t = nomeTribu(i.id)
                const x = dati.settimanaIsc.find((y) => y.iscrizione_id === i.id)
                return (
                  <li key={i.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p ? (p.uscita_anticipata_at ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-line'}`} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{i.ragazzo.cognome} {i.ragazzo.nome}</div>
                      <div className="truncate text-xs text-ink-3">
                        {nomeClasse(i.ragazzo.classe)}
                        {t && <> · <span style={{ color: COLORI_SQUADRE[t.squadra].colore }}>●</span> {t.nome}</>}
                        {x?.mezza_giornata && ' · mezza giornata'}{x?.piedibus && ' · piedibus'}
                        {p && ` · entrato ${ora(p.ingresso_at)}`}
                        {p?.uscita_anticipata_at && ` · uscito ${ora(p.uscita_anticipata_at)} con ${p.ritirato_da}`}
                      </div>
                    </div>
                    <PulsanteEmergenza compatto ragazzoId={i.ragazzo_id} nome={`${i.ragazzo.nome} ${i.ragazzo.cognome}`} />
                    {!p ? (
                      <Bottone variante="secondario" className="h-9" onClick={() => void registraIngresso(i)}><LogIn className="h-4 w-4" /> Entra</Bottone>
                    ) : !p.uscita_anticipata_at ? (
                      <Bottone variante="testo" className="h-9" onClick={() => setUscita(i)}><DoorOpen className="h-4 w-4" /> Esce prima</Bottone>
                    ) : <Etichetta tono="attesa">uscito</Etichetta>}
                  </li>
                )
              })}
              {lista.length === 0 && <li className="px-4 py-8 text-center text-ink-3">Nessun ragazzo</li>}
            </ul>
          </Scheda>
        </>
      )}

      {uscita && (
        <ModaleUscita iscrizione={uscita} presenza={presenzaDi(uscita.ragazzo_id)!} onChiudi={() => setUscita(null)}
          onFatto={async (nome) => { setUscita(null); setEsito({ tipo: 'uscita', titolo: `${uscita.ragazzo.nome} ${uscita.ragazzo.cognome}`, dettaglio: `Uscito con ${nome}` }); await ricarica() }} />
      )}
    </>
  )
}

// ---------------------------------------------------------------------
// Lettore: tastiera (lettore NFC USB), Web NFC (Android), fotocamera (QR)
// ---------------------------------------------------------------------
type NDEFReaderT = { scan: (o?: { signal?: AbortSignal }) => Promise<void>; onreading: ((e: { serialNumber: string }) => void) | null }
type BarcodeDetectorT = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> }

function Lettore({ modo, setModo, onCodice, esito }: { modo: 'ingresso' | 'uscita'; setModo: (m: 'ingresso' | 'uscita') => void; onCodice: (c: string) => void; esito: Esito | null }) {
  const [codice, setCodice] = useState('')
  const [nfcAttivo, setNfcAttivo] = useState(false)
  const [camera, setCamera] = useState(false)
  const [erroreLettore, setErroreLettore] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const abort = useRef<AbortController | null>(null)
  const ultimo = useRef<{ c: string; t: number }>({ c: '', t: 0 })
  const haNFC = typeof window !== 'undefined' && 'NDEFReader' in window
  const haQR = typeof window !== 'undefined' && 'BarcodeDetector' in window

  // evita doppie letture dello stesso codice entro 3 secondi
  const leggi = useCallback((c: string) => {
    const n = Date.now()
    if (c === ultimo.current.c && n - ultimo.current.t < 3000) return
    ultimo.current = { c, t: n }
    onCodice(c)
  }, [onCodice])

  useEffect(() => { inputRef.current?.focus() }, [esito])
  useEffect(() => () => abort.current?.abort(), [])

  async function avviaNFC() {
    setErroreLettore(null)
    try {
      const Reader = (window as unknown as { NDEFReader: new () => NDEFReaderT }).NDEFReader
      const r = new Reader()
      abort.current?.abort()
      abort.current = new AbortController()
      await r.scan({ signal: abort.current.signal })
      r.onreading = (e) => leggi(daSerialeNFC(e.serialNumber))
      setNfcAttivo(true)
    } catch (e) {
      setErroreLettore(`NFC non disponibile: ${(e as Error).message}`)
    }
  }

  useEffect(() => {
    if (!camera) return
    let stream: MediaStream | null = null
    let attivo = true
    const Det = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => BarcodeDetectorT }).BarcodeDetector
    const det = new Det({ formats: ['qr_code'] })
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!videoRef.current) return
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        const ciclo = async () => {
          if (!attivo || !videoRef.current) return
          try {
            const r = await det.detect(videoRef.current)
            if (r[0]) leggi(r[0].rawValue)
          } catch { /* fotogramma non pronto */ }
          setTimeout(() => void ciclo(), 250)
        }
        void ciclo()
      } catch (e) {
        setErroreLettore(`Fotocamera non disponibile: ${(e as Error).message}`)
        setCamera(false)
      }
    })()
    return () => { attivo = false; stream?.getTracks().forEach((t) => t.stop()) }
  }, [camera, leggi])

  const coloreEsito = esito?.tipo === 'ok' ? 'bg-emerald-600' : esito?.tipo === 'uscita' ? 'bg-amber-500' : esito?.tipo === 'gia' ? 'bg-brand' : 'bg-accent'

  return (
    <Scheda className="!p-0 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
          <button onClick={() => setModo('ingresso')} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${modo === 'ingresso' ? 'bg-emerald-600 text-white' : 'text-ink-3'}`}>Ingresso</button>
          <button onClick={() => setModo('uscita')} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${modo === 'uscita' ? 'bg-amber-500 text-white' : 'text-ink-3'}`}>Uscita anticipata</button>
        </div>
        <div className="ml-auto flex gap-2">
          {haNFC && <Bottone variante={nfcAttivo ? 'primario' : 'secondario'} className="h-9" onClick={() => void avviaNFC()}><Nfc className="h-4 w-4" /> {nfcAttivo ? 'NFC attivo' : 'NFC del telefono'}</Bottone>}
          {haQR && <Bottone variante={camera ? 'primario' : 'secondario'} className="h-9" onClick={() => setCamera(!camera)}><Camera className="h-4 w-4" /> {camera ? 'Chiudi fotocamera' : 'Leggi QR'}</Bottone>}
        </div>
      </div>
      <div className="grid gap-4 p-4 md:grid-cols-2">
        <div>
          <form onSubmit={(e) => { e.preventDefault(); leggi(codice); setCodice('') }} className="flex gap-2">
            <div className="relative flex-1">
              <ScanLine className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-ink-3" />
              <input ref={inputRef} value={codice} onChange={(e) => setCodice(e.target.value)} autoComplete="off"
                placeholder="Avvicina il braccialetto al lettore…" className="h-12 w-full rounded-lg border-2 border-brand-ink/30 bg-surface pr-3 pl-10 font-mono text-lg focus:border-brand-ink focus:outline-none" />
            </div>
            <Bottone type="submit" className="h-12">OK</Bottone>
          </form>
          <p className="mt-2 text-xs text-ink-3">Con un lettore NFC USB sul PC il codice si scrive da solo. Su Android puoi usare l’NFC del telefono, su qualsiasi telefono la fotocamera per le tessere QR.</p>
          {erroreLettore && <div className="mt-2"><Avviso tipo="errore">{erroreLettore}</Avviso></div>}
          {camera && <video ref={videoRef} className="mt-3 aspect-video w-full rounded-lg bg-black object-cover" muted playsInline />}
        </div>
        <div className={`flex min-h-28 items-center gap-4 rounded-xl px-5 py-4 text-white transition ${esito ? coloreEsito : 'bg-surface-2 !text-ink-3'}`} aria-live="assertive">
          {esito ? (
            <>
              {esito.tipo === 'ok' || esito.tipo === 'uscita' ? <CheckCircle2 className="h-10 w-10 shrink-0" /> : <XCircle className="h-10 w-10 shrink-0" />}
              <div><div className="text-xl font-bold">{esito.titolo}</div><div className="opacity-90">{esito.dettaglio}</div></div>
            </>
          ) : <div>In attesa di una tessera…</div>}
        </div>
      </div>
    </Scheda>
  )
}

function ModaleUscita({ iscrizione, presenza, onChiudi, onFatto }: { iscrizione: IscR; presenza: Presenza; onChiudi: () => void; onFatto: (nome: string) => Promise<void> }) {
  const { dati: delegati } = useCarica(async () => ok(await supabase!.rpc('delegati_ritiro', { p_ragazzo: iscrizione.ragazzo_id })) as { nome: string; cognome: string; relazione: string; data_nascita: string | null }[], [iscrizione.ragazzo_id])
  const [chi, setChi] = useState('')
  const [altro, setAltro] = useState('')
  const [note, setNote] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const nome = chi === '__altro' ? altro.trim() : chi
  async function conferma() {
    const { error } = await supabase!.from('presenze').update({ uscita_anticipata_at: new Date().toISOString(), ritirato_da: nome, note: note || null }).eq('id', presenza.id)
    if (error) return setErrore(traduciErrore(error.message))
    await onFatto(nome)
  }
  return (
    <Modale titolo={`Uscita anticipata: ${iscrizione.ragazzo.nome} ${iscrizione.ragazzo.cognome}`} aperta onChiudi={onChiudi}>
      <div className="flex flex-col gap-3">
        <div className="text-sm font-medium text-ink-2">Chi lo ritira?</div>
        {(delegati ?? []).map((d) => {
          const v = `${d.nome} ${d.cognome} (${d.relazione})`
          return (
            <label key={v} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 ${chi === v ? 'border-brand-ink bg-brand-tint' : 'border-line'}`}>
              <input type="radio" name="chi" checked={chi === v} onChange={() => setChi(v)} className="accent-[var(--brand)]" />
              <span className="flex-1">{v}</span>
              {d.data_nascita && <span className="text-sm text-ink-3">nato/a il {dataLunga(d.data_nascita)}</span>}
            </label>
          )
        })}
        <label className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 ${chi === '__altro' ? 'border-brand-ink bg-brand-tint' : 'border-line'}`}>
          <input type="radio" name="chi" checked={chi === '__altro'} onChange={() => setChi('__altro')} className="accent-[var(--brand)]" /> Un’altra persona
        </label>
        {chi === '__altro' && (
          <>
            <Campo id="ua" etichetta="Nome, cognome e documento" value={altro} onChange={(e) => setAltro(e.target.value)} />
            <Avviso>Persona non indicata dalla famiglia: verifica con un responsabile e con il genitore prima di consegnare il ragazzo.</Avviso>
          </>
        )}
        <AreaTesto id="un" etichetta="Note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        {errore && <Avviso tipo="errore">{errore}</Avviso>}
        <div className="flex justify-end"><Bottone onClick={() => void conferma()} disabled={!nome}>Registra uscita</Bottone></div>
      </div>
    </Modale>
  )
}

// ---------------------------------------------------------------------
// Elenchi stampabili: piscina, gite, piedibus
// ---------------------------------------------------------------------
function Elenchi({ dati, giorno, attesi }: { dati: Dati; giorno: string; attesi: IscR[] }) {
  const attivitaGiorno = dati.attivita.filter((a) => a.data === giorno)
  const settimana = dati.settimane.find((s) => giorno >= s.data_inizio && giorno <= s.data_fine)
  const piedibus = attesi.filter((i) => dati.settimanaIsc.find((x) => x.iscrizione_id === i.id)?.piedibus)
  const partecipanti = (a: (typeof attivitaGiorno)[number]) =>
    attesi.filter((i) =>
      (!a.fascia_id || i.fascia_id === a.fascia_id) && (!a.sesso || i.ragazzo.sesso === a.sesso) &&
      (a.iscrizione_richiesta ? dati.attivitaIsc.some((x) => x.attivita_id === a.id && x.iscrizione_id === i.id) : true))
  const consenso = (i: IscR, tipo: string) => (tipo === 'piscina' ? i.consensi?.piscina : tipo === 'gita' ? i.consensi?.gite : true)

  if (!settimana) return <Vuoto titolo="Nessuna settimana in questa data" />
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end print:hidden"><Bottone variante="secondario" onClick={() => window.print()}><Printer className="h-4 w-4" /> Stampa</Bottone></div>
      {attivitaGiorno.length === 0 && <Vuoto titolo="Nessuna gita o piscina in questo giorno" />}
      {attivitaGiorno.map((a) => {
        const p = partecipanti(a)
        const accompagnatori = dati.attivitaIsc.filter((x) => x.attivita_id === a.id && x.accompagnatore).length
        return (
          <Scheda key={a.id} className="break-inside-avoid">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg font-bold">{a.titolo} <span className="text-sm font-normal text-ink-3">{dati.fasce.find((f) => f.id === a.fascia_id)?.nome ?? 'tutte le fasce'}{a.sesso ? ` · ${a.sesso === 'M' ? 'maschi' : 'femmine'}` : ''}</span></h3>
              <span className="text-sm">{p.length} ragazzi{a.accompagnatori_richiesti ? ` · ${accompagnatori} genitori accompagnatori` : ''}</span>
            </div>
            <ol className="grid list-decimal gap-x-8 pl-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {p.map((i) => (
                <li key={i.id} className={consenso(i, a.tipo) ? '' : 'text-accent'}>
                  {i.ragazzo.cognome} {i.ragazzo.nome}{!consenso(i, a.tipo) && ' — manca autorizzazione'}
                </li>
              ))}
            </ol>
          </Scheda>
        )
      })}
      <Scheda className="break-inside-avoid">
        <h3 className="mb-3 text-lg font-bold">Piedibus · {settimana.nome} <span className="text-sm font-normal text-ink-3">{piedibus.length} ragazzi</span></h3>
        {!settimana.piedibus_attivo ? <p className="text-ink-3">Piedibus non attivo questa settimana.</p> : (
          <ol className="grid list-decimal gap-x-8 pl-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {piedibus.map((i) => <li key={i.id}>{i.ragazzo.cognome} {i.ragazzo.nome} <span className="text-ink-3">({nomeClasse(i.ragazzo.classe)})</span></li>)}
          </ol>
        )}
      </Scheda>
    </div>
  )
}

/** Pagina: elenchi stampabili del giorno (gite, piscina, piedibus). */
export function ElenchiGiorno() {
  const [giorno, setGiorno] = useState(oggiISO())
  const { dati, caricamento, errore } = useCarica(() => carica(giorno), [giorno])
  const attesi = useMemo(() => {
    if (!dati) return []
    const ids = new Set(dati.settimanaIsc.map((x) => x.iscrizione_id))
    return dati.iscrizioni.filter((i) => ids.has(i.id)).sort((a, b) => a.ragazzo.cognome.localeCompare(b.ragazzo.cognome))
  }, [dati])
  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati?.edizione) return <Vuoto titolo="Nessuna estate configurata" />
  return (
    <>
      <Titolo sotto={data(giorno, { weekday: 'long', day: 'numeric', month: 'long' })}>Gite, piscina, piedibus</Titolo>
      <div className="mb-4 print:hidden">
        <Campo id="eg" etichetta="Giorno" type="date" value={giorno} onChange={(e) => setGiorno(e.target.value)} />
      </div>
      <Elenchi dati={dati} giorno={giorno} attesi={attesi} />
    </>
  )
}
