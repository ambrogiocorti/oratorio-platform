import { ArrowLeft, Download, FilePlus2, FileSignature, FileText, ListChecks, Pencil, PenLine, Plus, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { CampiModulo } from '../components/CampiModulo'
import { EditorModulo } from '../components/EditorModulo'
import { Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Spunta, Tabella, Titolo, Vuoto } from '../components/ui'
import { aCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate } from '../lib/estate'
import { dataLunga, nomeClasse, oggiISO, ora } from '../lib/formato'
import { domandeMancanti, MODELLI_MODULO, nuovoCampo, statoModuli, testoRisposta, type Campo as CampoModulo, type Risposte } from '../lib/moduli'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { AmbitoModulo, FirmaModulo, Modulo, Ragazzo } from '../lib/tipi'

type ModuloInModifica = Partial<Modulo> & { campi: CampoModulo[] }

const AMBITI: Record<AmbitoModulo, string> = { estate: 'Oratorio estivo', catechismo: 'Catechismo', generale: 'Per tutti' }

async function datiEnte() {
  return (ok(await supabase!.rpc('dati_ente')) as { nome: string; ente_nome: string | null; ente_codice_fiscale: string | null; ente_indirizzo: string | null; moduli_online: boolean }[])[0]
}

// ---------------------------------------------------------------------
// Segreteria e don: modelli, attivazione online, situazione firme
// ---------------------------------------------------------------------
type Iscritto = { ragazzo: Pick<Ragazzo, 'id' | 'nome' | 'cognome' | 'classe'> & { famiglia: { nome: string } } }

async function caricaGestione() {
  const [m, f, ente, estate] = await Promise.all([
    supabase!.from('moduli').select('*').order('created_at'),
    supabase!.from('moduli_firme').select('*').is('revocata_at', null),
    datiEnte(),
    caricaEstate(),
  ])
  const iscritti = estate.edizione
    ? (ok(await supabase!.from('iscrizioni').select('ragazzo:ragazzi(id, nome, cognome, classe, famiglia:famiglie(nome))')
        .eq('edizione_id', estate.edizione.id).eq('stato', 'confermata')) as unknown as Iscritto[])
    : []
  return { moduli: ok(m) as Modulo[], firme: ok(f) as FirmaModulo[], ente, iscritti }
}

export function GestioneModuli() {
  const { oratorio } = useSessione()
  const { dati, errore, ricarica } = useCarica(caricaGestione, [])
  const [modifica, setModifica] = useState<ModuloInModifica | null>(null)
  const [scegli, setScegli] = useState(false)
  const [risposteDi, setRisposteDi] = useState<Modulo | null>(null)
  const [erroreSalva, setErroreSalva] = useState<string | null>(null)
  const [cartaPer, setCartaPer] = useState<{ ragazzo: Iscritto['ragazzo']; modulo: Modulo } | null>(null)
  const [cerca, setCerca] = useState('')
  const [soloMancanti, setSoloMancanti] = useState(true)
  const [erroreAz, setErroreAz] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />

  if (modifica) {
    return (
      <EditorModulo key={modifica.id ?? 'nuovo'} modulo={modifica} errore={erroreSalva}
        firmeEsistenti={modifica.id ? dati.firme.filter((f) => f.modulo_id === modifica.id).length : 0}
        onAnnulla={() => { setModifica(null); setErroreSalva(null) }}
        onSalva={async (m) => {
          const riga = { oratorio_id: oratorio!.id, titolo: m.titolo?.trim(), testo: m.testo?.trim() ?? '', ambito: m.ambito, obbligatorio: m.obbligatorio ?? false, attivo: m.attivo ?? true, campi: m.campi }
          const { error } = m.id ? await supabase!.from('moduli').update(riga).eq('id', m.id) : await supabase!.from('moduli').insert(riga)
          if (error) return setErroreSalva(traduciErrore(error.message))
          setErroreSalva(null)
          setModifica(null)
          await ricarica()
        }} />
    )
  }
  if (risposteDi) return <RisposteModulo modulo={risposteDi} onIndietro={() => setRisposteDi(null)} />

  const daFirmare = dati.moduli.filter((m) => m.attivo && m.ambito !== 'catechismo')
  const righe = dati.iscritti
    .map((i) => ({ ...i, stato: statoModuli(daFirmare, dati.firme, i.ragazzo.id) }))
    .filter((i) => `${i.ragazzo.cognome} ${i.ragazzo.nome} ${i.ragazzo.famiglia.nome}`.toLowerCase().includes(cerca.toLowerCase()))
    .filter((i) => !soloMancanti || i.stato.mancantiObbligatori > 0)
    .sort((a, b) => a.ragazzo.cognome.localeCompare(b.ragazzo.cognome))

  async function attivaOnline(v: boolean) {
    const { error } = await supabase!.rpc('imposta_moduli_online', { p_attivo: v })
    if (error) return setErroreAz(traduciErrore(error.message))
    await ricarica()
  }
  function esporta() {
    scaricaCSV(`firme-moduli-${oggiISO()}.csv`, aCSV(
      ['Cognome', 'Nome', 'Famiglia', ...daFirmare.map((m) => m.titolo)],
      dati!.iscritti.map((i) => {
        const s = statoModuli(daFirmare, dati!.firme, i.ragazzo.id)
        return [i.ragazzo.cognome, i.ragazzo.nome, i.ragazzo.famiglia.nome,
          ...daFirmare.map((m) => { const f = s.firme.get(m.id); return f ? `${f.modo} ${f.firmata_at.slice(0, 10)}${f.aggiornata ? '' : ' (versione vecchia)'}` : '' })]
      }),
    ))
  }

  return (
    <>
      <Titolo sotto="Moduli da far firmare alle famiglie: online, se lo attivi, oppure su carta in segreteria.">Moduli e firme</Titolo>
      {erroreAz && <div className="mb-4"><Avviso tipo="errore">{erroreAz}</Avviso></div>}
      <Scheda className="mb-6">
        <Spunta id="mo" etichetta="Firma online attiva"
          descrizione={dati.ente.moduli_online
            ? 'Le famiglie leggono e firmano dal proprio account. Resta sempre possibile firmare su carta in segreteria.'
            : 'Spenta: le famiglie vedono i moduli ma firmano solo su carta in segreteria.'}
          checked={dati.ente.moduli_online} onChange={(v) => void attivaOnline(v)} />
      </Scheda>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">Modelli</h2>
        <Bottone onClick={() => setScegli(true)}>
          <Plus className="h-4 w-4" /> Nuovo modulo
        </Bottone>
      </div>
      {dati.moduli.length === 0 ? (
        <Vuoto titolo="Nessun modulo">Crea il primo: puoi partire da un modello pronto (privacy, iscrizione all’oratorio estivo, catechismo) e modificarlo come in Google Moduli.</Vuoto>
      ) : (
        <ul className="mb-8 grid gap-3 sm:grid-cols-2">
          {dati.moduli.map((m) => (
            <li key={m.id}>
              <Scheda className={`!p-4 ${m.attivo ? '' : 'opacity-60'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{m.titolo}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Etichetta tono="brand">{AMBITI[m.ambito]}</Etichetta>
                      {m.obbligatorio && <Etichetta tono="attesa">Obbligatorio</Etichetta>}
                      {!m.attivo && <Etichetta>Disattivato</Etichetta>}
                      <Etichetta>Versione {m.versione}</Etichetta>
                      <Etichetta>{m.campi.filter((c) => c.tipo !== 'titolo').length} domande</Etichetta>
                    </div>
                  </div>
                  <Bottone variante="testo" onClick={() => setModifica({ ...m, campi: m.campi ?? [] })} aria-label="Modifica"><Pencil className="h-4 w-4" /></Bottone>
                </div>
                <div className="mt-3 flex gap-2 border-t border-line pt-3 text-sm">
                  <Bottone variante="testo" className="h-8 text-sm" onClick={() => setModifica({ ...m, campi: m.campi ?? [] })}><Pencil className="h-4 w-4" /> Modifica</Bottone>
                  <Bottone variante="testo" className="h-8 text-sm" onClick={() => setRisposteDi(m)}>
                    <ListChecks className="h-4 w-4" /> Risposte ({dati.firme.filter((f) => f.modulo_id === m.id).length})
                  </Bottone>
                </div>
              </Scheda>
            </li>
          ))}
        </ul>
      )}

      {daFirmare.length > 0 && (
        <>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <h2 className="mr-auto text-lg font-bold">Situazione firme (iscritti confermati)</h2>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <input value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca…" className="h-11 rounded-lg border border-line bg-surface pr-3 pl-9" />
            </div>
            <Spunta id="sm" etichetta="Solo chi deve ancora firmare" checked={soloMancanti} onChange={setSoloMancanti} />
            <Bottone variante="secondario" onClick={esporta}><Download className="h-4 w-4" /> CSV</Bottone>
          </div>
          {righe.length === 0 ? <Vuoto titolo={soloMancanti ? 'Tutti hanno firmato i moduli obbligatori' : 'Nessun iscritto'} /> : (
            <Tabella>
              <thead><tr><th>Ragazzo</th>{daFirmare.map((m) => <th key={m.id}>{m.titolo}</th>)}</tr></thead>
              <tbody>
                {righe.map((i) => (
                  <tr key={i.ragazzo.id}>
                    <td><div className="font-semibold">{i.ragazzo.cognome} {i.ragazzo.nome}</div><div className="text-xs text-ink-3">{nomeClasse(i.ragazzo.classe)} · {i.ragazzo.famiglia.nome}</div></td>
                    {daFirmare.map((m) => {
                      const f = i.stato.firme.get(m.id)
                      return (
                        <td key={m.id}>
                          {f?.aggiornata ? (
                            <Link to={`/modulo/${f.id}`} className="inline-flex items-center gap-1 text-sm text-emerald-700 hover:underline dark:text-emerald-400">
                              <FileText className="h-4 w-4" /> {f.modo === 'online' ? 'Online' : 'Carta'}
                            </Link>
                          ) : (
                            <Bottone variante="testo" className="h-8 text-sm" onClick={() => setCartaPer({ ragazzo: i.ragazzo, modulo: m })}>
                              <PenLine className="h-4 w-4" /> {f ? 'Da rifirmare' : 'Firma su carta'}
                            </Bottone>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </Tabella>
          )}
        </>
      )}

      <Modale titolo="Nuovo modulo" aperta={scegli} onChiudi={() => setScegli(false)} larga>
        <p className="mb-4 text-sm text-ink-2">Parti da un modulo vuoto o da un modello già pronto: poi puoi cambiare tutto.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" className="rounded-xl border-2 border-dashed border-line p-4 text-left hover:border-brand-ink"
            onClick={() => { setScegli(false); setModifica({ oratorio_id: oratorio!.id, titolo: '', testo: '', ambito: 'estate', obbligatorio: true, attivo: true, campi: [nuovoCampo('breve')] }) }}>
            <FilePlus2 className="mb-2 h-6 w-6 text-brand-ink" />
            <div className="font-semibold">Modulo vuoto</div>
            <div className="text-sm text-ink-3">Scrivi tu titolo, testo e domande.</div>
          </button>
          {MODELLI_MODULO.map((t) => (
            <button key={t.nome} type="button" className="rounded-xl border border-line p-4 text-left hover:border-brand-ink"
              onClick={() => { setScegli(false); setModifica({ oratorio_id: oratorio!.id, titolo: t.titolo, testo: t.testo, ambito: t.ambito, obbligatorio: true, attivo: true, campi: t.campi.map((c) => ({ ...nuovoCampo(c.tipo), ...c })) }) }}>
              <FileText className="mb-2 h-6 w-6 text-brand-ink" />
              <div className="font-semibold">{t.nome}</div>
              <div className="text-sm text-ink-3">{AMBITI[t.ambito]} · {t.campi.filter((c) => c.tipo !== 'titolo').length} domande</div>
            </button>
          ))}
        </div>
      </Modale>
      {cartaPer && (
        <ModaleFirma titolo={`Firma su carta: ${cartaPer.ragazzo.nome} ${cartaPer.ragazzo.cognome}`} modulo={cartaPer.modulo} ragazzoId={cartaPer.ragazzo.id}
          modo="carta" onChiudi={() => setCartaPer(null)} onFirmato={async () => { setCartaPer(null); await ricarica() }} />
      )}
    </>
  )
}

type FirmaConRagazzo = FirmaModulo & { ragazzo: Pick<Ragazzo, 'nome' | 'cognome'> }

/** Tutte le risposte a un modulo, come il foglio risposte di Google Moduli. */
function RisposteModulo({ modulo, onIndietro }: { modulo: Modulo; onIndietro: () => void }) {
  const { dati, errore } = useCarica(async () => ok(await supabase!.from('moduli_firme').select('*, ragazzo:ragazzi(nome, cognome)')
    .eq('modulo_id', modulo.id).is('revocata_at', null).order('firmata_at', { ascending: false })) as FirmaConRagazzo[], [modulo.id])
  const domande = modulo.campi.filter((c) => c.tipo !== 'titolo')
  // la domanda può non esistere più nella versione attuale: si usa quella firmata
  const valore = (f: FirmaConRagazzo, c: CampoModulo) => testoRisposta((f.campi_firmati ?? []).find((x) => x.id === c.id) ?? c, f.risposte?.[c.id])
  function esporta() {
    scaricaCSV(`risposte-${modulo.titolo.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${oggiISO()}.csv`, aCSV(
      ['Cognome', 'Nome', 'Firmato da', 'Modo', 'Data', 'Versione', ...domande.map((c) => c.etichetta)],
      (dati ?? []).map((f) => [f.ragazzo.cognome, f.ragazzo.nome, f.firmatario_nome, f.modo, f.firmata_at.slice(0, 10), String(f.versione), ...domande.map((c) => valore(f, c))]),
    ))
  }
  return (
    <>
      <Bottone variante="testo" className="mb-2" onClick={onIndietro}><ArrowLeft className="h-4 w-4" /> Moduli</Bottone>
      <Titolo sotto="Le risposte date dalle famiglie firmando online. Le firme su carta non hanno risposte: sono sul foglio in segreteria.">Risposte: {modulo.titolo}</Titolo>
      {errore && <Avviso tipo="errore">{errore}</Avviso>}
      {!dati ? <Caricamento /> : dati.length === 0 ? <Vuoto titolo="Ancora nessuna firma" /> : (
        <>
          <div className="mb-3 flex justify-end"><Bottone variante="secondario" onClick={esporta}><Download className="h-4 w-4" /> Scarica CSV (Excel)</Bottone></div>
          <Tabella>
            <thead><tr><th>Ragazzo</th><th>Firma</th>{domande.map((c) => <th key={c.id}>{c.etichetta}</th>)}</tr></thead>
            <tbody>
              {dati.map((f) => (
                <tr key={f.id}>
                  <td className="font-semibold"><Link to={`/modulo/${f.id}`} className="hover:underline">{f.ragazzo.cognome} {f.ragazzo.nome}</Link></td>
                  <td className="text-sm">{f.firmatario_nome}<div className="text-xs text-ink-3">{f.modo === 'online' ? 'Online' : 'Carta'} · {f.firmata_at.slice(0, 10)}{f.versione !== modulo.versione ? ` · v${f.versione}` : ''}</div></td>
                  {domande.map((c) => <td key={c.id} className="text-sm">{f.modo === 'carta' ? <span className="text-ink-3">sul foglio</span> : valore(f, c)}</td>)}
                </tr>
              ))}
            </tbody>
          </Tabella>
        </>
      )}
    </>
  )
}

function ModaleFirma({ titolo, modulo, ragazzoId, modo, nomeIniziale = '', onChiudi, onFirmato }: {
  titolo: string; modulo: Modulo; ragazzoId: string; modo: 'online' | 'carta'; nomeIniziale?: string
  onChiudi: () => void; onFirmato: () => Promise<void>
}) {
  const [nome, setNome] = useState(nomeIniziale)
  const [letto, setLetto] = useState(modo === 'carta')
  const [risposte, setRisposte] = useState<Risposte>({})
  const [mancanti, setMancanti] = useState<string[]>([])
  const [errore, setErrore] = useState<string | null>(null)
  const campi = modo === 'online' ? modulo.campi ?? [] : []
  async function firma(e: FormEvent) {
    e.preventDefault()
    const m = domandeMancanti(campi, risposte).map((c) => c.id)
    setMancanti(m)
    if (m.length) return setErrore(`Mancano ${m.length === 1 ? '1 risposta obbligatoria' : `${m.length} risposte obbligatorie`} (evidenziate in rosso).`)
    const { error } = await supabase!.from('moduli_firme').insert({ modulo_id: modulo.id, ragazzo_id: ragazzoId, firmatario_nome: nome.trim(), modo, ...(modo === 'online' ? { risposte } : {}) })
    if (error) return setErrore(traduciErrore(error.message))
    await onFirmato()
  }
  return (
    <Modale titolo={titolo} aperta onChiudi={onChiudi} larga>
      <form onSubmit={firma} className="flex flex-col gap-4">
        <div className="rounded-lg border-t-8 border-brand-ink bg-surface-2/50 p-4">
          <h3 className="font-bold">{modulo.titolo}</h3>
          {modulo.testo && <p className="mt-2 max-h-[35dvh] overflow-y-auto whitespace-pre-line text-sm leading-relaxed">{modulo.testo}</p>}
        </div>
        {campi.length > 0 && <CampiModulo campi={campi} risposte={risposte} mancanti={mancanti} onChange={(r) => { setRisposte(r); if (mancanti.length) setMancanti(domandeMancanti(campi, r).map((c) => c.id)) }} />}
        {modo === 'carta' && (modulo.campi ?? []).some((c) => c.tipo !== 'titolo') && <Avviso>Le risposte alle domande restano sul foglio firmato.</Avviso>}
        <Campo id="fn" etichetta={modo === 'carta' ? 'Nome di chi ha firmato il foglio' : 'Nome e cognome del genitore che firma'} required value={nome} onChange={(e) => setNome(e.target.value)} />
        {modo === 'online' && (
          <Spunta id="fl" etichetta="Ho letto il modulo e lo accetto" descrizione="Vale come firma: riceverai una copia da conservare." checked={letto} onChange={setLetto} />
        )}
        {modo === 'carta' && <Avviso>Conserva il foglio firmato in segreteria: qui registri solo che è stato firmato.</Avviso>}
        {errore && <Avviso tipo="errore">{errore}</Avviso>}
        <div className="flex justify-end"><Bottone type="submit" disabled={!letto || !nome.trim()}><FileSignature className="h-4 w-4" /> {modo === 'carta' ? 'Registra la firma' : 'Firma'}</Bottone></div>
      </form>
    </Modale>
  )
}

// ---------------------------------------------------------------------
// Famiglie: leggere e firmare
// ---------------------------------------------------------------------
async function caricaFamiglia(famigliaId: string) {
  const [r, m, ente] = await Promise.all([
    supabase!.from('ragazzi').select('*').eq('famiglia_id', famigliaId).order('data_nascita'),
    supabase!.from('moduli').select('*').eq('attivo', true).order('created_at'),
    datiEnte(),
  ])
  const ragazzi = ok(r) as Ragazzo[]
  const firme = ragazzi.length
    ? (ok(await supabase!.from('moduli_firme').select('*').in('ragazzo_id', ragazzi.map((x) => x.id)).is('revocata_at', null)) as FirmaModulo[])
    : []
  return { ragazzi, moduli: ok(m) as Modulo[], firme, online: ente.moduli_online }
}

export function ModuliFamiglia() {
  const { famigliaId, profilo } = useSessione()
  const { dati, errore, ricarica } = useCarica(() => caricaFamiglia(famigliaId!), [famigliaId])
  const [firma, setFirma] = useState<{ ragazzo: Ragazzo; modulo: Modulo } | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  return (
    <div className="max-w-3xl">
      <Titolo sotto={dati.online ? 'Leggi e firma qui i moduli dell’oratorio. Ogni firma ha la sua copia da scaricare.' : 'I moduli si firmano su carta in segreteria. Qui puoi leggerli prima e vedere quali risultano già firmati.'}>
        Moduli
      </Titolo>
      {dati.moduli.length === 0 || dati.ragazzi.length === 0 ? <Vuoto titolo="Nessun modulo da firmare" /> : (
        <div className="flex flex-col gap-5">
          {dati.ragazzi.map((r) => {
            const s = statoModuli(dati.moduli, dati.firme, r.id)
            return (
              <Scheda key={r.id}>
                <h2 className="mb-3 font-bold">{r.nome}</h2>
                <ul className="divide-y divide-line">
                  {dati.moduli.map((m) => {
                    const f = s.firme.get(m.id)
                    return (
                      <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium">{m.titolo}</div>
                          <div className="text-xs text-ink-3">{AMBITI[m.ambito]}{m.obbligatorio ? ' · obbligatorio' : ''}</div>
                        </div>
                        {f?.aggiornata ? (
                          <Link to={`/modulo/${f.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
                            <FileText className="h-4 w-4" /> Firmato · copia
                          </Link>
                        ) : dati.online ? (
                          <Bottone variante={m.obbligatorio ? 'primario' : 'secondario'} onClick={() => setFirma({ ragazzo: r, modulo: m })}>
                            <FileSignature className="h-4 w-4" /> {f ? 'Firma la nuova versione' : 'Leggi e firma'}
                          </Bottone>
                        ) : <Etichetta tono="attesa">Da firmare in segreteria</Etichetta>}
                      </li>
                    )
                  })}
                </ul>
              </Scheda>
            )
          })}
        </div>
      )}
      {firma && (
        <ModaleFirma titolo={`${firma.modulo.titolo}: ${firma.ragazzo.nome}`} modulo={firma.modulo} ragazzoId={firma.ragazzo.id} modo="online"
          nomeIniziale={`${profilo?.nome ?? ''} ${profilo?.cognome ?? ''}`.trim()}
          onChiudi={() => setFirma(null)} onFirmato={async () => { setFirma(null); await ricarica() }} />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Copia stampabile della firma
// ---------------------------------------------------------------------
export function CopiaModulo() {
  const { id } = useParams()
  const { dati, errore } = useCarica(async () => {
    const f = ok(await supabase!.from('moduli_firme').select('*, ragazzo:ragazzi(nome, cognome, data_nascita)').eq('id', id!).single()) as FirmaModulo & { ragazzo: Pick<Ragazzo, 'nome' | 'cognome' | 'data_nascita'> }
    return { f, ente: await datiEnte() }
  }, [id])
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  const { f, ente } = dati
  return (
    <div className="mx-auto max-w-2xl bg-white p-10 text-black print:p-0">
      <div className="mb-6 flex justify-end print:hidden"><Bottone onClick={() => window.print()}>Stampa / salva PDF</Bottone></div>
      <div className="border-b-2 border-black pb-4">
        <div className="text-xl font-bold">{ente.ente_nome || ente.nome}</div>
        {ente.ente_indirizzo && <div className="text-sm">{ente.ente_indirizzo}</div>}
      </div>
      <h1 className="mt-8 text-2xl font-bold">{f.titolo_firmato}</h1>
      <p className="mt-1 text-sm">Per: <b>{f.ragazzo.nome} {f.ragazzo.cognome}</b>, nato/a il {dataLunga(f.ragazzo.data_nascita)}</p>
      {f.testo_firmato && <div className="mt-6 whitespace-pre-line leading-relaxed">{f.testo_firmato}</div>}
      {f.modo === 'online' && (f.campi_firmati ?? []).length > 0 && (
        <div className="mt-6"><CampiModulo campi={f.campi_firmati!} risposte={f.risposte ?? {}} solaLettura /></div>
      )}
      <div className="mt-10 rounded border border-black/40 p-4 text-sm">
        {f.modo === 'online'
          ? <>Firmato online da <b>{f.firmatario_nome}</b> il {dataLunga(f.firmata_at)} alle {ora(f.firmata_at)}, dal proprio account sulla piattaforma dell’oratorio.</>
          : <>Firmato su carta da <b>{f.firmatario_nome}</b>; registrato in segreteria il {dataLunga(f.firmata_at)}.</>}
        <div className="mt-1 text-xs">Versione del modulo: {f.versione} · Codice firma: {f.id}</div>
        {f.revocata_at && <div className="mt-2 font-bold">Firma revocata il {dataLunga(f.revocata_at)}.</div>}
      </div>
    </div>
  )
}
