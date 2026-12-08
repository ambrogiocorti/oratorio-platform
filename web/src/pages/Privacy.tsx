import { Download, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AreaTesto, Avviso, Bottone, Caricamento, Etichetta, Modale, Scheda, Selezione, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { data } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'

type Ente = { oratorio: string; ente_nome: string | null; ente_codice_fiscale: string | null; ente_indirizzo: string | null; privacy_email: string | null }

/** Informativa privacy: leggibile anche senza accesso. I dati dell'ente arrivano dalle Impostazioni. */
export function Informativa() {
  const { dati, errore, caricamento } = useCarica(async () => (ok(await supabase!.rpc('informativa_privacy')) as Ente[])[0] ?? null, [])
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (caricamento) return <Caricamento />
  const titolare = dati?.ente_nome || dati?.oratorio || 'la parrocchia'
  return (
    <article className="mx-auto max-w-3xl px-5 py-10 leading-relaxed [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="h-6 w-6 text-brand-ink" /> Informativa sul trattamento dei dati</h1>
      <p className="mt-2 text-sm text-ink-3">Ai sensi degli artt. 13-14 del Regolamento UE 2016/679 (GDPR) e del Decreto generale CEI sulla protezione dei dati.</p>

      <h2>Titolare del trattamento</h2>
      <p>
        {titolare}{dati?.ente_indirizzo ? `, ${dati.ente_indirizzo}` : ''}{dati?.ente_codice_fiscale ? `, C.F. ${dati.ente_codice_fiscale}` : ''}.
        {dati?.privacy_email && <> Contatto per la privacy: <a className="text-brand-ink underline" href={`mailto:${dati.privacy_email}`}>{dati.privacy_email}</a>.</>}
      </p>

      <h2>Quali dati trattiamo</h2>
      <ul>
        <li>Dati di genitori e delegati: nome, cognome, telefono, email, data di nascita dei delegati al ritiro.</li>
        <li>Dati dei ragazzi: anagrafica, classe, fascia, iscrizioni, presenze, consumi al bar.</li>
        <li>Dati relativi alla salute (allergie, intolleranze, diete, farmaci): solo quelli necessari alla sicurezza dei ragazzi.</li>
        <li>Pagamenti e ricevute; moduli firmati; risposte ai sondaggi (anonime quando indicato).</li>
        <li>Per animatori e volontari: disponibilità, incarichi, formazione.</li>
      </ul>
      <p>Non pubblichiamo né conserviamo foto dei ragazzi su questa piattaforma.</p>

      <h2>Perché</h2>
      <p>
        Per organizzare l’oratorio estivo, il catechismo e le attività educative della parrocchia (finalità di religione e di culto e
        attività connesse), per la sicurezza dei ragazzi, per gli adempimenti amministrativi e fiscali e, su richiesta, per le attestazioni
        di spesa. La base giuridica è l’iscrizione richiesta dalla famiglia, il consenso per i dati sulla salute e gli obblighi di legge.
      </p>

      <h2>Chi vede i dati</h2>
      <ul>
        <li>Allergie, farmaci e note sanitarie: solo segreteria e responsabile (il don). Ai cuochi arrivano solo allergie, intolleranze e diete.</li>
        <li>Telefoni ed email dei genitori: solo la segreteria e il responsabile.</li>
        <li>Animatori (molti dei quali minorenni): solo nome e tribù dei ragazzi loro affidati.</li>
        <li>I dati sono conservati su server nell’Unione Europea (Supabase) e non vengono ceduti a terzi né usati per pubblicità.</li>
      </ul>

      <h2>Per quanto tempo</h2>
      <p>Per il tempo necessario alle attività dell’anno e agli obblighi amministrativi (le ricevute fino a 10 anni). Dopo, i dati vengono cancellati o resi anonimi.</p>

      <h2>I tuoi diritti</h2>
      <p>
        Puoi chiedere di accedere ai tuoi dati, correggerli, cancellarli, limitarne il trattamento o opporti, e puoi revocare il consenso.
        Dal tuo profilo puoi scaricare una copia dei tuoi dati e inviare una richiesta. Puoi anche rivolgerti al Garante per la protezione dei dati personali.
      </p>
      <p className="mt-10 text-sm"><Link className="text-brand-ink underline" to="/">Torna alla piattaforma</Link></p>
    </article>
  )
}

// ---------------------------------------------------------------------
// Dal profilo: scarica i miei dati, invia una richiesta
// ---------------------------------------------------------------------
const TIPI: Record<string, string> = {
  accesso: 'Voglio sapere quali dati avete', rettifica: 'Correggere dei dati', cancellazione: 'Cancellare i miei dati (o quelli di un figlio)',
  opposizione: 'Oppormi a un trattamento', altro: 'Altro',
}

async function esportaDati(uid: string, famigliaId: string | null) {
  const q = async (t: string, colonna: string, valore: string | string[]) => {
    const r = Array.isArray(valore) ? await supabase!.from(t).select('*').in(colonna, valore) : await supabase!.from(t).select('*').eq(colonna, valore)
    return r.data ?? []
  }
  const dati: Record<string, unknown> = { esportato_il: new Date().toISOString(), profilo: await q('profili', 'id', uid) }
  if (famigliaId) {
    const ragazzi = (await q('ragazzi', 'famiglia_id', famigliaId)) as { id: string }[]
    const ids = ragazzi.map((r) => r.id)
    const iscrizioni = (ids.length ? await q('iscrizioni', 'ragazzo_id', ids) : []) as { id: string }[]
    Object.assign(dati, {
      famiglia: await q('famiglie', 'id', famigliaId),
      contatti: await q('contatti', 'famiglia_id', famigliaId),
      ragazzi,
      dati_sanitari: ids.length ? await q('ragazzi_dati_sanitari', 'ragazzo_id', ids) : [],
      iscrizioni,
      settimane: iscrizioni.length ? await q('iscrizioni_settimane', 'iscrizione_id', iscrizioni.map((i) => i.id)) : [],
      pagamenti: await q('pagamenti', 'famiglia_id', famigliaId),
      bar: ids.length ? await q('bar_movimenti', 'ragazzo_id', ids) : [],
      presenze: ids.length ? await q('presenze', 'ragazzo_id', ids) : [],
      moduli_firmati: ids.length ? await q('moduli_firme', 'ragazzo_id', ids) : [],
      pasti_in_bianco: ids.length ? await q('pasti_bianco', 'ragazzo_id', ids) : [],
      catechismo: ids.length ? await q('cat_iscritti', 'ragazzo_id', ids) : [],
    })
  }
  Object.assign(dati, {
    candidature: await q('candidature_animatori', 'profilo_id', uid),
    volontariato: await q('volontari', 'profilo_id', uid),
    letture_avvisi: await q('avvisi_letture', 'profilo_id', uid),
    risposte_sondaggi: await q('sondaggi_risposte', 'profilo_id', uid),
    richieste_privacy: await q('richieste_privacy', 'profilo_id', uid),
  })
  const blob = new Blob([JSON.stringify(dati, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `i-miei-dati-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

export function MieiDati() {
  const { sessione, famigliaId, oratorio } = useSessione()
  const uid = sessione!.user.id
  const { dati, ricarica } = useCarica(async () => ok(await supabase!.from('richieste_privacy').select('*').eq('profilo_id', uid).order('created_at', { ascending: false })) as { id: string; tipo: string; stato: string; risposta: string | null; created_at: string }[], [uid])
  const [tipo, setTipo] = useState('accesso')
  const [testo, setTesto] = useState('')
  const [esito, setEsito] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null)
  const [scarico, setScarico] = useState(false)

  async function invia(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.from('richieste_privacy').insert({ oratorio_id: oratorio!.id, tipo, testo: testo.trim() || null })
    setEsito(error ? { tipo: 'errore', testo: traduciErrore(error.message) } : { tipo: 'ok', testo: 'Richiesta inviata: la segreteria ti risponderà entro 30 giorni.' })
    if (!error) { setTesto(''); await ricarica() }
  }

  return (
    <Scheda className="mt-4">
      <h2 className="flex items-center gap-2 font-bold"><ShieldCheck className="h-4 w-4 text-brand-ink" /> Privacy e i tuoi dati</h2>
      <p className="mt-1 text-sm text-ink-3">Leggi l’<Link className="text-brand-ink underline" to="/privacy">informativa</Link>, scarica una copia di tutti i tuoi dati o scrivi alla segreteria.</p>
      <Bottone variante="secondario" className="mt-3" disabled={scarico} onClick={async () => { setScarico(true); try { await esportaDati(uid, famigliaId) } finally { setScarico(false) } }}>
        <Download className="h-4 w-4" /> {scarico ? 'Preparo…' : 'Scarica i miei dati'}
      </Bottone>
      <form onSubmit={invia} className="mt-5 flex flex-col gap-3">
        <Selezione id="rp" etichetta="Richiesta" value={tipo} onChange={(e) => setTipo(e.target.value)} opzioni={Object.entries(TIPI).map(([valore, etichetta]) => ({ valore, etichetta }))} />
        <AreaTesto id="rt" etichetta="Dettagli (facoltativi)" rows={2} value={testo} onChange={(e) => setTesto(e.target.value)} />
        {esito && <Avviso tipo={esito.tipo}>{esito.testo}</Avviso>}
        <div><Bottone type="submit">Invia richiesta</Bottone></div>
      </form>
      {dati && dati.length > 0 && (
        <ul className="mt-4 divide-y divide-line text-sm">
          {dati.map((r) => (
            <li key={r.id} className="py-2">
              <div className="flex items-center gap-2">{TIPI[r.tipo]} · {data(r.created_at)} <Etichetta tono={r.stato === 'chiusa' ? 'ok' : 'attesa'}>{r.stato}</Etichetta></div>
              {r.risposta && <div className="text-ink-3">{r.risposta}</div>}
            </li>
          ))}
        </ul>
      )}
    </Scheda>
  )
}

// ---------------------------------------------------------------------
// Richieste privacy (segreteria e don)
// ---------------------------------------------------------------------
type Richiesta = { id: string; tipo: string; testo: string | null; stato: string; risposta: string | null; created_at: string; chiusa_at: string | null; nome: string; email: string | null }

export function RichiestePrivacy() {
  const { dati, errore, ricarica } = useCarica(async () => ok(await supabase!.rpc('richieste_privacy_elenco')) as Richiesta[], [])
  const [aperta, setAperta] = useState<Richiesta | null>(null)
  const [risposta, setRisposta] = useState('')
  const [erroreAz, setErroreAz] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  async function chiudi() {
    const { error } = await supabase!.from('richieste_privacy').update({ stato: 'chiusa', risposta: risposta.trim() || null }).eq('id', aperta!.id)
    if (error) return setErroreAz(traduciErrore(error.message))
    setAperta(null); setRisposta('')
    await ricarica()
  }
  return (
    <div className="max-w-3xl">
      <Titolo sotto="Richieste di accesso, correzione o cancellazione dei dati. Per legge vanno evase entro 30 giorni.">Richieste privacy</Titolo>
      {dati.length === 0 ? <Vuoto titolo="Nessuna richiesta" /> : (
        <ul className="flex flex-col gap-2">
          {dati.map((r) => {
            const giorni = Math.floor((Date.parse(new Date().toISOString()) - Date.parse(r.created_at)) / 864e5)
            return (
              <li key={r.id}>
                <Scheda className="flex flex-wrap items-center gap-3 !p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{TIPI[r.tipo]}</span>
                      <Etichetta tono={r.stato === 'chiusa' ? 'ok' : giorni > 20 ? 'errore' : 'attesa'}>{r.stato === 'chiusa' ? 'chiusa' : `aperta da ${giorni} giorni`}</Etichetta>
                    </div>
                    <div className="text-sm text-ink-3">{r.nome || '—'}{r.email ? ` · ${r.email}` : ''} · {data(r.created_at)}</div>
                    {r.testo && <div className="mt-1 text-sm">{r.testo}</div>}
                    {r.risposta && <div className="mt-1 text-sm text-ink-3">Risposta: {r.risposta}</div>}
                  </div>
                  {r.stato !== 'chiusa' && <Bottone variante="secondario" onClick={() => setAperta(r)}>Chiudi</Bottone>}
                </Scheda>
              </li>
            )
          })}
        </ul>
      )}
      {aperta && (
        <Modale titolo="Chiudi la richiesta" aperta onChiudi={() => setAperta(null)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-3">Prima esegui quanto richiesto (es. correggi o cancella i dati dalla scheda della famiglia), poi scrivi la risposta: la persona la vede nel suo profilo.</p>
            <AreaTesto id="rr" etichetta="Risposta" rows={3} value={risposta} onChange={(e) => setRisposta(e.target.value)} />
            {erroreAz && <Avviso tipo="errore">{erroreAz}</Avviso>}
            <div className="flex justify-end"><Bottone onClick={() => void chiudi()}>Chiudi la richiesta</Bottone></div>
          </div>
        </Modale>
      )}
    </div>
  )
}
