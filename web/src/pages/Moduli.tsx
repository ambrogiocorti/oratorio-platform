import { Download, FileSignature, FileText, Pencil, PenLine, Plus, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Tabella, Titolo, Vuoto } from '../components/ui'
import { aCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate } from '../lib/estate'
import { dataLunga, nomeClasse, oggiISO, ora } from '../lib/formato'
import { statoModuli } from '../lib/moduli'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { AmbitoModulo, FirmaModulo, Modulo, Ragazzo } from '../lib/tipi'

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
  const [modifica, setModifica] = useState<Partial<Modulo> | null>(null)
  const [cartaPer, setCartaPer] = useState<{ ragazzo: Iscritto['ragazzo']; modulo: Modulo } | null>(null)
  const [cerca, setCerca] = useState('')
  const [soloMancanti, setSoloMancanti] = useState(true)
  const [erroreAz, setErroreAz] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />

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
        <Bottone onClick={() => setModifica({ oratorio_id: oratorio!.id, ambito: 'estate', obbligatorio: true, attivo: true })}>
          <Plus className="h-4 w-4" /> Nuovo modulo
        </Bottone>
      </div>
      {dati.moduli.length === 0 ? (
        <Vuoto titolo="Nessun modulo">Esempi: patto educativo, autorizzazione alle uscite, regolamento della piscina.</Vuoto>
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
                    </div>
                  </div>
                  <Bottone variante="testo" onClick={() => setModifica(m)} aria-label="Modifica"><Pencil className="h-4 w-4" /></Bottone>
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

      <ModaleModulo modulo={modifica} onChiudi={() => setModifica(null)} onSalvato={ricarica} />
      {cartaPer && (
        <ModaleFirma titolo={`Firma su carta: ${cartaPer.ragazzo.nome} ${cartaPer.ragazzo.cognome}`} modulo={cartaPer.modulo} ragazzoId={cartaPer.ragazzo.id}
          modo="carta" onChiudi={() => setCartaPer(null)} onFirmato={async () => { setCartaPer(null); await ricarica() }} />
      )}
    </>
  )
}

function ModaleModulo({ modulo, onChiudi, onSalvato }: { modulo: Partial<Modulo> | null; onChiudi: () => void; onSalvato: () => Promise<void> }) {
  const [m, setM] = useState(modulo)
  const [visto, setVisto] = useState(modulo)
  const [errore, setErrore] = useState<string | null>(null)
  if (visto !== modulo) { setVisto(modulo); setM(modulo); setErrore(null) }
  if (!m) return null
  async function salva(e: FormEvent) {
    e.preventDefault()
    const riga = { oratorio_id: m!.oratorio_id, titolo: m!.titolo?.trim(), testo: m!.testo?.trim(), ambito: m!.ambito, obbligatorio: m!.obbligatorio ?? false, attivo: m!.attivo ?? true }
    const { error } = m!.id ? await supabase!.from('moduli').update(riga).eq('id', m!.id) : await supabase!.from('moduli').insert(riga)
    if (error) return setErrore(traduciErrore(error.message))
    onChiudi()
    await onSalvato()
  }
  const testoCambiato = !!modulo?.id && (m.testo !== modulo.testo || m.titolo !== modulo.titolo)
  return (
    <Modale titolo={m.id ? 'Modifica modulo' : 'Nuovo modulo'} aperta onChiudi={onChiudi} larga>
      <form onSubmit={salva} className="grid gap-4 sm:grid-cols-2">
        <Campo id="mt" etichetta="Titolo" required className="sm:col-span-2" value={m.titolo ?? ''} onChange={(e) => setM({ ...m, titolo: e.target.value })} />
        <AreaTesto id="mx" etichetta="Testo da firmare" required rows={10} className="sm:col-span-2" value={m.testo ?? ''} onChange={(e) => setM({ ...m, testo: e.target.value })} />
        <Selezione id="ma" etichetta="Per" value={m.ambito} opzioni={Object.entries(AMBITI).map(([valore, etichetta]) => ({ valore, etichetta }))}
          onChange={(e) => setM({ ...m, ambito: e.target.value as AmbitoModulo })} />
        <div className="flex flex-col justify-end gap-2">
          <Spunta id="mob" etichetta="Obbligatorio" checked={m.obbligatorio ?? false} onChange={(v) => setM({ ...m, obbligatorio: v })} />
          <Spunta id="mat" etichetta="Attivo" checked={m.attivo ?? true} onChange={(v) => setM({ ...m, attivo: v })} />
        </div>
        {testoCambiato && <div className="sm:col-span-2"><Avviso>Cambiando il testo nasce una nuova versione: chi ha firmato la precedente dovrà firmare di nuovo.</Avviso></div>}
        {errore && <div className="sm:col-span-2"><Avviso tipo="errore">{errore}</Avviso></div>}
        <div className="flex justify-end sm:col-span-2"><Bottone type="submit">Salva</Bottone></div>
      </form>
    </Modale>
  )
}

function ModaleFirma({ titolo, modulo, ragazzoId, modo, nomeIniziale = '', onChiudi, onFirmato }: {
  titolo: string; modulo: Modulo; ragazzoId: string; modo: 'online' | 'carta'; nomeIniziale?: string
  onChiudi: () => void; onFirmato: () => Promise<void>
}) {
  const [nome, setNome] = useState(nomeIniziale)
  const [letto, setLetto] = useState(modo === 'carta')
  const [errore, setErrore] = useState<string | null>(null)
  async function firma(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.from('moduli_firme').insert({ modulo_id: modulo.id, ragazzo_id: ragazzoId, firmatario_nome: nome.trim(), modo })
    if (error) return setErrore(traduciErrore(error.message))
    await onFirmato()
  }
  return (
    <Modale titolo={titolo} aperta onChiudi={onChiudi} larga>
      <form onSubmit={firma} className="flex flex-col gap-4">
        <div className="max-h-[45dvh] overflow-y-auto rounded-lg border border-line bg-surface-2/50 p-4">
          <h3 className="mb-2 font-bold">{modulo.titolo}</h3>
          <p className="whitespace-pre-line text-sm leading-relaxed">{modulo.testo}</p>
        </div>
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
      <div className="mt-6 whitespace-pre-line leading-relaxed">{f.testo_firmato}</div>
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
