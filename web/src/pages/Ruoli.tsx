import { Download, FileSpreadsheet, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Tabella, Titolo, Vuoto } from '../components/ui'
import { leggiCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate } from '../lib/estate'
import { data } from '../lib/formato'
import {
  incarichiCSV, interpretaIncarichi, modelloIncarichiCSV,
  type Incarico, type PersonaRif, type Riferimenti, type RigaImport, type TribuRif,
} from '../lib/incarichi'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'

type Ruolo = { id: string; codice: string; nome: string; descrizione: string | null; di_sistema: boolean; ruoli_permessi: { permesso_codice: string }[] }
type Permesso = { codice: string; descrizione: string }
type Dati = Riferimenti & { ruoliCompleti: Ruolo[]; permessi: Permesso[]; incarichi: (Incarico & { id: string })[] }

async function carica(): Promise<Dati> {
  const [r, p, a, pe, e] = await Promise.all([
    supabase!.from('ruoli').select('id, codice, nome, descrizione, di_sistema, ruoli_permessi(permesso_codice)').order('nome'),
    supabase!.from('profili').select('id, nome, cognome, email').order('cognome').order('nome'),
    supabase!.from('assegnazioni_ruolo').select('id, profilo_id, ruolo_id, settimana_id, valido_dal, valido_al, fascia_id, tribu_id'),
    supabase!.from('permessi').select('codice, descrizione').order('codice'),
    caricaEstate(),
  ])
  const tribu = e.edizione
    ? (ok(await supabase!.from('tribu').select('id, nome, fascia_id').eq('edizione_id', e.edizione.id).order('ordine')) as TribuRif[])
    : []
  const ruoli = ok(r) as Ruolo[]
  return {
    ruoliCompleti: ruoli, ruoli, persone: ok(p) as PersonaRif[], incarichi: ok(a) as Dati['incarichi'],
    permessi: ok(pe) as Permesso[], settimane: e.settimane, fasce: e.fasce, tribu,
  }
}

/** Tiene allineata la tabella delle tribù (animatori per settimana) con gli incarichi. */
async function allineaTribu(i: Incarico, nomeRuolo: string) {
  if (!i.tribu_id || !i.settimana_id) return
  ok(await supabase!.from('tribu_animatori').upsert(
    { tribu_id: i.tribu_id, settimana_id: i.settimana_id, profilo_id: i.profilo_id, incarico: nomeRuolo.toLowerCase() },
    { onConflict: 'settimana_id,profilo_id' },
  ))
}

function useDatiRuoli() {
  return useCarica(carica, [])
}

/** Pagina: chi fa cosa, settimana per settimana (con CSV). */
export function PaginaIncarichi() {
  const { dati, caricamento, errore, ricarica } = useDatiRuoli()
  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null
  return (
    <>
      <Titolo sotto="Chi fa cosa, settimana per settimana. Gli incarichi legati a una settimana scadono da soli.">Incarichi settimanali</Titolo>
      <Incarichi dati={dati} ricarica={ricarica} />
    </>
  )
}

/** Pagina: ruoli e permessi. */
export function Ruoli() {
  const { dati, caricamento, errore, ricarica } = useDatiRuoli()
  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null
  return (
    <>
      <Titolo sotto="Cosa può fare ogni ruolo. Le persone si assegnano da Incarichi settimanali.">Ruoli e permessi</Titolo>
      <RuoliPermessi dati={dati} ricarica={ricarica} />
    </>
  )
}

// ---------------------------------------------------------------------------
// Incarichi
// ---------------------------------------------------------------------------
function Incarichi({ dati, ricarica }: { dati: Dati; ricarica: () => Promise<void> }) {
  const [settimana, setSettimana] = useState('')
  const [ruolo, setRuolo] = useState('')
  const [cerca, setCerca] = useState('')
  const [modifica, setModifica] = useState<Partial<Incarico> | null>(null)
  const [importa, setImporta] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  const persona = useMemo(() => new Map(dati.persone.map((p) => [p.id, p])), [dati.persone])
  const nomeRuolo = useMemo(() => new Map(dati.ruoli.map((r) => [r.id, r.nome])), [dati.ruoli])
  const nomeSett = useMemo(() => new Map(dati.settimane.map((s) => [s.id, s.nome])), [dati.settimane])
  const nomeFascia = useMemo(() => new Map(dati.fasce.map((f) => [f.id, f.nome])), [dati.fasce])
  const nomeTribu = useMemo(() => new Map(dati.tribu.map((t) => [t.id, t.nome])), [dati.tribu])

  const righe = dati.incarichi
    .filter((i) => (settimana === '' ? true : settimana === 'sempre' ? !i.settimana_id : i.settimana_id === settimana))
    .filter((i) => !ruolo || i.ruolo_id === ruolo)
    .filter((i) => {
      if (!cerca) return true
      const p = persona.get(i.profilo_id)
      return `${p?.nome} ${p?.cognome} ${p?.email}`.toLowerCase().includes(cerca.toLowerCase())
    })
    .sort((a, b) => {
      const pa = persona.get(a.profilo_id), pb = persona.get(b.profilo_id)
      return `${pa?.cognome} ${pa?.nome}`.localeCompare(`${pb?.cognome} ${pb?.nome}`)
    })

  async function togli(i: Incarico & { id: string }) {
    setErrore(null)
    try {
      ok(await supabase!.from('assegnazioni_ruolo').delete().eq('id', i.id))
      if (i.tribu_id && i.settimana_id) {
        ok(await supabase!.from('tribu_animatori').delete().eq('settimana_id', i.settimana_id).eq('profilo_id', i.profilo_id).eq('tribu_id', i.tribu_id))
      }
      await ricarica()
    } catch (e) {
      setErrore(traduciErrore((e as Error).message))
    }
  }

  const periodo = (i: Incarico) =>
    i.settimana_id ? nomeSett.get(i.settimana_id)
      : i.valido_dal || i.valido_al ? `${i.valido_dal ? data(i.valido_dal) : '…'} – ${i.valido_al ? data(i.valido_al) : '…'}`
      : 'Sempre'

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Selezione id="fs" etichetta="Settimana" value={settimana} onChange={(e) => setSettimana(e.target.value)} vuota="Tutte"
          opzioni={[{ valore: 'sempre', etichetta: 'Senza settimana' }, ...dati.settimane.map((s) => ({ valore: s.id, etichetta: s.nome }))]} />
        <Selezione id="fr" etichetta="Ruolo" value={ruolo} onChange={(e) => setRuolo(e.target.value)} vuota="Tutti"
          opzioni={dati.ruoli.map((r) => ({ valore: r.id, etichetta: r.nome }))} />
        <Campo id="fc" etichetta="Cerca" placeholder="Nome o email" value={cerca} onChange={(e) => setCerca(e.target.value)} />
        <div className="ml-auto flex flex-wrap gap-2">
          <Bottone variante="secondario" onClick={() => setImporta(true)}><Upload className="h-4 w-4" /> Carica CSV</Bottone>
          <Bottone variante="secondario" onClick={() => scaricaCSV('incarichi.csv', incarichiCSV(righe, dati))}><Download className="h-4 w-4" /> Scarica CSV</Bottone>
          <Bottone onClick={() => setModifica({ settimana_id: settimana && settimana !== 'sempre' ? settimana : null })}><Plus className="h-4 w-4" /> Nuovo incarico</Bottone>
        </div>
      </div>
      {errore && <div className="mb-4"><Avviso tipo="errore">{errore}</Avviso></div>}

      {righe.length === 0 ? (
        <Vuoto titolo="Nessun incarico">Aggiungine uno o carica un file CSV con tutti gli incarichi della settimana.</Vuoto>
      ) : (
        <Tabella>
          <thead><tr><th>Persona</th><th>Ruolo</th><th>Periodo</th><th>Fascia</th><th>Tribù</th><th className="w-24" /></tr></thead>
          <tbody>
            {righe.map((i) => {
              const p = persona.get(i.profilo_id)
              return (
                <tr key={i.id}>
                  <td><div className="font-semibold">{p?.cognome} {p?.nome}</div><div className="text-xs text-ink-3">{p?.email}</div></td>
                  <td><Etichetta tono="brand">{nomeRuolo.get(i.ruolo_id)}</Etichetta></td>
                  <td className="whitespace-nowrap">{periodo(i)}</td>
                  <td>{i.fascia_id ? nomeFascia.get(i.fascia_id) : <span className="text-ink-3">—</span>}</td>
                  <td>{i.tribu_id ? nomeTribu.get(i.tribu_id) : <span className="text-ink-3">—</span>}</td>
                  <td className="text-right whitespace-nowrap">
                    <button onClick={() => setModifica(i)} className="rounded-lg p-2 text-ink-3 hover:bg-surface-2 hover:text-ink" title="Modifica"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => void togli(i)} className="rounded-lg p-2 text-ink-3 hover:bg-surface-2 hover:text-accent" title="Togli"><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </Tabella>
      )}
      <p className="mt-3 text-sm text-ink-3">{righe.length} incarichi mostrati. Il file CSV si apre e si modifica con Excel; ricaricandolo, gli incarichi già presenti non vengono duplicati.</p>

      <ModaleIncarico incarico={modifica} dati={dati} onChiudi={() => setModifica(null)} onSalvato={ricarica} />
      <ModaleImporta aperta={importa} dati={dati} onChiudi={() => setImporta(false)} onSalvato={ricarica} />
    </>
  )
}

function ModaleIncarico({ incarico, dati, onChiudi, onSalvato }: {
  incarico: Partial<Incarico> | null; dati: Dati; onChiudi: () => void; onSalvato: () => Promise<void>
}) {
  const [i, setI] = useState<Partial<Incarico>>({})
  const [aperto, setAperto] = useState<Partial<Incarico> | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  if (incarico !== aperto) { setAperto(incarico); setI(incarico ?? {}); setErrore(null) }
  if (!incarico) return null

  const tribuFascia = dati.tribu.filter((t) => !i.fascia_id || t.fascia_id === i.fascia_id)
  async function salva(e: FormEvent) {
    e.preventDefault()
    setErrore(null)
    const riga = {
      profilo_id: i.profilo_id!, ruolo_id: i.ruolo_id!, settimana_id: i.settimana_id || null,
      // con la settimana le date le mette il database
      valido_dal: i.settimana_id ? null : i.valido_dal || null, valido_al: i.settimana_id ? null : i.valido_al || null,
      fascia_id: i.fascia_id || null, tribu_id: i.tribu_id || null,
    }
    if (riga.tribu_id && !riga.settimana_id) return setErrore('Per assegnare una tribù scegli anche la settimana.')
    try {
      ok(i.id ? await supabase!.from('assegnazioni_ruolo').update(riga).eq('id', i.id) : await supabase!.from('assegnazioni_ruolo').insert(riga))
      await allineaTribu(riga, dati.ruoli.find((r) => r.id === riga.ruolo_id)?.nome ?? 'animatore')
      await onSalvato()
      onChiudi()
    } catch (err) {
      setErrore(traduciErrore((err as Error).message))
    }
  }
  return (
    <Modale titolo={i.id ? 'Modifica incarico' : 'Nuovo incarico'} aperta onChiudi={onChiudi} larga>
      <form onSubmit={salva} className="grid gap-4 sm:grid-cols-2">
        <Selezione id="ip" etichetta="Persona" className="sm:col-span-2" required vuota="Scegli…" value={i.profilo_id ?? ''}
          onChange={(e) => setI({ ...i, profilo_id: e.target.value })}
          opzioni={dati.persone.map((p) => ({ valore: p.id, etichetta: `${p.cognome} ${p.nome} · ${p.email ?? ''}` }))} />
        <Selezione id="ir" etichetta="Ruolo" required vuota="Scegli…" value={i.ruolo_id ?? ''} onChange={(e) => setI({ ...i, ruolo_id: e.target.value })}
          opzioni={dati.ruoli.map((r) => ({ valore: r.id, etichetta: r.nome }))} />
        <Selezione id="is" etichetta="Settimana" vuota="Nessuna (scegli le date)" value={i.settimana_id ?? ''}
          onChange={(e) => setI({ ...i, settimana_id: e.target.value || null })}
          opzioni={dati.settimane.map((s) => ({ valore: s.id, etichetta: `${s.nome} (${data(s.data_inizio)} – ${data(s.data_fine)})` }))} />
        {!i.settimana_id && (
          <>
            <Campo id="id" etichetta="Dal (facoltativo)" type="date" value={i.valido_dal ?? ''} onChange={(e) => setI({ ...i, valido_dal: e.target.value })} />
            <Campo id="ia" etichetta="Al (facoltativo)" type="date" value={i.valido_al ?? ''} onChange={(e) => setI({ ...i, valido_al: e.target.value })} />
          </>
        )}
        <Selezione id="if" etichetta="Fascia (facoltativa)" vuota="—" value={i.fascia_id ?? ''}
          onChange={(e) => setI({ ...i, fascia_id: e.target.value || null, tribu_id: null })}
          opzioni={dati.fasce.map((f) => ({ valore: f.id, etichetta: f.nome }))} />
        <Selezione id="it" etichetta="Tribù (facoltativa)" vuota="—" value={i.tribu_id ?? ''}
          onChange={(e) => {
            const t = dati.tribu.find((x) => x.id === e.target.value)
            setI({ ...i, tribu_id: t?.id ?? null, fascia_id: t?.fascia_id ?? i.fascia_id ?? null })
          }}
          opzioni={tribuFascia.map((t) => ({ valore: t.id, etichetta: t.nome }))} />
        <p className="text-sm text-ink-3 sm:col-span-2">
          Senza settimana né date l’incarico vale sempre. Con la tribù, la persona compare anche tra gli animatori di quella tribù nella pagina Tribù.
        </p>
        {errore && <div className="sm:col-span-2"><Avviso tipo="errore">{errore}</Avviso></div>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Bottone type="button" variante="secondario" onClick={onChiudi}>Annulla</Bottone>
          <Bottone type="submit">Salva</Bottone>
        </div>
      </form>
    </Modale>
  )
}

function ModaleImporta({ aperta, dati, onChiudi, onSalvato }: { aperta: boolean; dati: Dati; onChiudi: () => void; onSalvato: () => Promise<void> }) {
  const [righe, setRighe] = useState<RigaImport[] | null>(null)
  const [nomeFile, setNomeFile] = useState('')
  const [lavoro, setLavoro] = useState(false)
  const [esito, setEsito] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)

  function chiudi() { setRighe(null); setNomeFile(''); setEsito(null); onChiudi() }
  async function leggi(f: File | undefined) {
    if (!f) return
    setEsito(null)
    setNomeFile(f.name)
    setRighe(interpretaIncarichi(leggiCSV(await f.text()), dati, dati.incarichi))
  }
  const buone = righe?.filter((r) => r.incarico && !r.doppione && r.errori.length === 0) ?? []
  const doppie = righe?.filter((r) => r.doppione).length ?? 0
  const sbagliate = righe?.filter((r) => r.errori.length > 0) ?? []

  async function conferma() {
    setLavoro(true)
    setEsito(null)
    try {
      const nuove = buone.map((r) => r.incarico!)
      for (let k = 0; k < nuove.length; k += 200) {
        ok(await supabase!.from('assegnazioni_ruolo').insert(nuove.slice(k, k + 200)))
      }
      const nomi = new Map(dati.ruoli.map((r) => [r.id, r.nome]))
      const perTribu = nuove.filter((n) => n.tribu_id && n.settimana_id)
        .map((n) => ({ tribu_id: n.tribu_id!, settimana_id: n.settimana_id!, profilo_id: n.profilo_id, incarico: (nomi.get(n.ruolo_id) ?? 'animatore').toLowerCase() }))
      if (perTribu.length) ok(await supabase!.from('tribu_animatori').upsert(perTribu, { onConflict: 'settimana_id,profilo_id' }))
      await onSalvato()
      setEsito({ tipo: 'ok', testo: `Importati ${nuove.length} incarichi.` })
      setRighe(null)
    } catch (e) {
      setEsito({ tipo: 'errore', testo: traduciErrore((e as Error).message) })
    } finally {
      setLavoro(false)
    }
  }

  return (
    <Modale titolo="Carica incarichi da CSV" aperta={aperta} onChiudi={chiudi} larga>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-2">
          Prepara il file con Excel con le colonne <b>Email, Cognome, Nome, Ruolo, Settimana, Dal, Al, Fascia, Tribù</b> e salvalo come “CSV”.
          Le persone devono essersi già registrate sulla piattaforma. Prima di salvare vedrai l’anteprima.
        </p>
        <div className="flex flex-wrap gap-2">
          <input ref={file} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { void leggi(e.target.files?.[0]); e.target.value = '' }} />
          <Bottone onClick={() => file.current?.click()}><FileSpreadsheet className="h-4 w-4" /> Scegli il file</Bottone>
          <Bottone variante="secondario" onClick={() => scaricaCSV('modello-incarichi.csv', modelloIncarichiCSV())}><Download className="h-4 w-4" /> Scarica il modello</Bottone>
        </div>
        {esito && <Avviso tipo={esito.tipo}>{esito.testo}</Avviso>}
        {righe && (
          <>
            <div className="text-sm"><b>{nomeFile}</b>: {buone.length} da importare, {doppie} già presenti, {sbagliate.length} con errori.</div>
            {sbagliate.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-lg border border-line">
                <ul className="divide-y divide-line text-sm">
                  {sbagliate.map((r) => (
                    <li key={r.riga} className="px-3 py-2">
                      <span className="font-semibold">Riga {r.riga}</span> <span className="text-ink-3">{r.testo}</span>
                      <div className="text-accent">{r.errori.join(' · ')}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Bottone variante="secondario" onClick={chiudi}>Annulla</Bottone>
              <Bottone disabled={lavoro || buone.length === 0} onClick={() => void conferma()}>
                {lavoro ? 'Importo…' : `Importa ${buone.length} incarichi`}
              </Bottone>
            </div>
            {sbagliate.length > 0 && buone.length > 0 && <p className="text-xs text-ink-3">Le righe con errori vengono saltate: correggile nel file e ricaricalo, quelle già importate non si duplicano.</p>}
          </>
        )}
      </div>
    </Modale>
  )
}

// ---------------------------------------------------------------------------
// Ruoli e permessi
// ---------------------------------------------------------------------------
function RuoliPermessi({ dati, ricarica }: { dati: Dati; ricarica: () => Promise<void> }) {
  const { permessi: miei, oratorio } = useSessione()
  const [errore, setErrore] = useState<string | null>(null)
  const [nuovo, setNuovo] = useState<{ id?: string; nome: string; descrizione: string } | null>(null)

  async function cambia(r: Ruolo, codice: string, attivo: boolean) {
    setErrore(null)
    try {
      ok(attivo
        ? await supabase!.from('ruoli_permessi').insert({ ruolo_id: r.id, permesso_codice: codice })
        : await supabase!.from('ruoli_permessi').delete().eq('ruolo_id', r.id).eq('permesso_codice', codice))
      await ricarica()
    } catch (e) {
      setErrore(traduciErrore((e as Error).message))
    }
  }
  async function salvaRuolo(e: FormEvent) {
    e.preventDefault()
    if (!nuovo) return
    setErrore(null)
    try {
      if (nuovo.id) {
        ok(await supabase!.from('ruoli').update({ nome: nuovo.nome.trim(), descrizione: nuovo.descrizione.trim() || null }).eq('id', nuovo.id))
      } else {
        const codice = nuovo.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
        ok(await supabase!.from('ruoli').insert({ oratorio_id: oratorio!.id, codice, nome: nuovo.nome.trim(), descrizione: nuovo.descrizione.trim() || null }))
      }
      setNuovo(null)
      await ricarica()
    } catch (err) {
      setErrore(traduciErrore((err as Error).message))
    }
  }
  async function elimina(r: Ruolo) {
    setErrore(null)
    try {
      ok(await supabase!.from('ruoli').delete().eq('id', r.id))
      await ricarica()
    } catch (e) {
      setErrore(traduciErrore((e as Error).message))
    }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-3">Spunta i permessi di ogni ruolo. I dati sanitari e la gestione dei ruoli li può concedere solo chi li ha già.</p>
        <Bottone onClick={() => setNuovo({ nome: '', descrizione: '' })}><Plus className="h-4 w-4" /> Nuovo ruolo</Bottone>
      </div>
      {errore && <div className="mb-4"><Avviso tipo="errore">{errore}</Avviso></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        {dati.ruoliCompleti.map((r) => {
          const attivi = new Set(r.ruoli_permessi.map((p) => p.permesso_codice))
          const persone = new Set(dati.incarichi.filter((i) => i.ruolo_id === r.id).map((i) => i.profilo_id)).size
          return (
            <Scheda key={r.id}>
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 font-bold">{r.nome} {r.di_sistema && <Etichetta>di base</Etichetta>}</div>
                  <p className="text-sm text-ink-3">{r.descrizione}</p>
                  <p className="text-xs text-ink-3">{persone === 1 ? '1 persona' : `${persone} persone`} con questo ruolo</p>
                </div>
                <div className="flex shrink-0">
                  <button onClick={() => setNuovo({ id: r.id, nome: r.nome, descrizione: r.descrizione ?? '' })} className="rounded-lg p-2 text-ink-3 hover:bg-surface-2 hover:text-ink" title="Rinomina"><Pencil className="h-4 w-4" /></button>
                  {!r.di_sistema && (
                    <button onClick={() => void elimina(r)} className="rounded-lg p-2 text-ink-3 hover:bg-surface-2 hover:text-accent" title="Elimina ruolo"><Trash2 className="h-4 w-4" /></button>
                  )}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {dati.permessi.map((p) => {
                  const delicato = (p.codice === 'dati_sanitari.leggi' || p.codice === 'ruoli.gestisci') && !miei.has(p.codice)
                  return (
                    <Spunta key={p.codice} id={`${r.id}-${p.codice}`} etichetta={<span className="text-sm">{p.descrizione}</span>}
                      checked={attivi.has(p.codice)} disabled={delicato} onChange={(v) => void cambia(r, p.codice, v)} />
                  )
                })}
              </div>
            </Scheda>
          )
        })}
      </div>

      <Modale titolo={nuovo?.id ? 'Modifica ruolo' : 'Nuovo ruolo'} aperta={nuovo !== null} onChiudi={() => setNuovo(null)}>
        {nuovo && (
          <form onSubmit={salvaRuolo} className="flex flex-col gap-4">
            <Campo id="rn" etichetta="Nome" required placeholder="es. Responsabile laboratori" value={nuovo.nome} onChange={(e) => setNuovo({ ...nuovo, nome: e.target.value })} />
            <AreaTesto id="rd" etichetta="Descrizione" rows={2} value={nuovo.descrizione} onChange={(e) => setNuovo({ ...nuovo, descrizione: e.target.value })} />
            {!nuovo.id && <p className="text-sm text-ink-3">Dopo averlo creato, spunta i permessi del nuovo ruolo.</p>}
            <div className="flex justify-end gap-2">
              <Bottone type="button" variante="secondario" onClick={() => setNuovo(null)}>Annulla</Bottone>
              <Bottone type="submit">Salva</Bottone>
            </div>
          </form>
        )}
      </Modale>
    </>
  )
}
