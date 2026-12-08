import { Ban, CheckCircle2, Minus, Plus, Trash2, Undo2, Wallet, XCircle } from 'lucide-react'
import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { LettoreTessera } from '../components/LettoreTessera'
import { Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Statistica, Tabella, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { data, euro, nomeClasse, oggiISO, ora } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { BarMovimento, BarProdotto, BarSituazione, BarTrovato, MetodoPagamento, Ragazzo } from '../lib/tipi'
import { NOMI_METODI } from './Pagamenti'

async function caricaListino() {
  return ok(await supabase!.from('bar_prodotti').select('*').order('categoria', { nullsFirst: true }).order('ordine').order('nome')) as BarProdotto[]
}
async function modalitaBar(oratorioId: string | undefined) {
  if (!oratorioId) return 'credito'
  const r = ok(await supabase!.from('oratori').select('bar_modalita').eq('id', oratorioId).single()) as { bar_modalita: 'credito' | 'identificazione' }
  return r.bar_modalita
}

// ---------------------------------------------------------------------
// Cassa veloce
// ---------------------------------------------------------------------
type Esito = { ok: boolean; titolo: string; dettaglio?: string }

export function BarCassa() {
  const { oratorio } = useSessione()
  const { dati: listino, caricamento, errore } = useCarica(caricaListino, [])
  const { dati: modalita } = useCarica(() => modalitaBar(oratorio?.id), [oratorio?.id])
  const [cliente, setCliente] = useState<BarTrovato | null>(null)
  const [carrello, setCarrello] = useState<Map<string, number>>(new Map())
  const [esito, setEsito] = useState<Esito | null>(null)
  const [lavoro, setLavoro] = useState(false)

  const prodotti = useMemo(() => (listino ?? []).filter((p) => p.attivo), [listino])
  const categorie = useMemo(() => [...new Set(prodotti.map((p) => p.categoria ?? 'Altro'))], [prodotti])
  const totale = prodotti.reduce((s, p) => s + (carrello.get(p.id) ?? 0) * Number(p.prezzo), 0)

  const trova = useCallback(async (codice: string) => {
    setEsito(null)
    const { data: r, error } = await supabase!.rpc('bar_trova', { p_codice: codice })
    if (error) return setEsito({ ok: false, titolo: 'Errore', dettaglio: traduciErrore(error.message) })
    const t = (r as BarTrovato[])[0]
    if (!t) { navigator.vibrate?.([100, 60, 100]); return setEsito({ ok: false, titolo: 'Tessera non riconosciuta', dettaglio: codice }) }
    setCliente(t)
  }, [])

  function aggiungi(id: string, d: number) {
    setCarrello((c) => {
      const n = new Map(c)
      const q = (n.get(id) ?? 0) + d
      if (q <= 0) n.delete(id)
      else n.set(id, q)
      return n
    })
  }

  async function addebita() {
    if (!cliente) return
    setLavoro(true)
    const righe = [...carrello].map(([prodotto_id, quantita]) => ({ prodotto_id, quantita }))
    const { data: saldo, error } = await supabase!.rpc('bar_vendi', { p_ragazzo: cliente.ragazzo_id, p_righe: righe })
    setLavoro(false)
    if (error) { navigator.vibrate?.([100, 60, 100]); return setEsito({ ok: false, titolo: `${cliente.nome} ${cliente.cognome}`, dettaglio: traduciErrore(error.message) }) }
    navigator.vibrate?.(60)
    setEsito({ ok: true, titolo: `${euro(totale)} · ${cliente.nome} ${cliente.cognome}`, dettaglio: modalita === 'credito' ? `Credito rimasto: ${euro(Number(saldo))}` : 'Addebitato sul conto della famiglia' })
    setCliente(null)
    setCarrello(new Map())
  }

  if (caricamento && !listino) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>

  const restoLimite = cliente?.limite != null ? Number(cliente.limite) - Number(cliente.speso_oggi) : null

  return (
    <>
      <Titolo sotto={modalita === 'identificazione' ? 'Modalità identificazione: si addebita sul conto della famiglia.' : 'Modalità credito prepagato.'}>Cassa del bar</Titolo>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="order-2 lg:order-1">
          {prodotti.length === 0 ? <Vuoto titolo="Listino vuoto">Chi gestisce il bar aggiunge i prodotti da “Listino e incassi”.</Vuoto> : categorie.map((c) => (
            <div key={c} className="mb-5">
              <h2 className="mb-2 text-sm font-semibold tracking-wide text-ink-3 uppercase">{c}</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {prodotti.filter((p) => (p.categoria ?? 'Altro') === c).map((p) => {
                  const q = carrello.get(p.id) ?? 0
                  return (
                    <button key={p.id} onClick={() => aggiungi(p.id, 1)}
                      className={`relative flex min-h-20 flex-col items-start justify-between rounded-xl border p-3 text-left transition active:scale-[.98] ${q ? 'border-brand-ink bg-brand-tint' : 'border-line bg-surface hover:border-brand-ink/40'}`}>
                      <span className="font-semibold leading-tight">{p.nome}</span>
                      <span className="text-sm text-ink-2 tabular-nums">{euro(p.prezzo)}</span>
                      {q > 0 && <span className="absolute top-2 right-2 grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-xs font-bold text-white">{q}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="order-1 flex flex-col gap-4 lg:order-2">
          <Scheda>
            <LettoreTessera onCodice={(c) => void trova(c)} rifocalizza={cliente ?? esito} />
            {cliente && (
              <div className="mt-4 rounded-xl border border-line p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-lg font-bold">{cliente.nome} {cliente.cognome}</div>
                    <div className="text-sm text-ink-3">{nomeClasse(cliente.classe)}</div>
                  </div>
                  <button onClick={() => setCliente(null)} className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-2" title="Cambia"><XCircle className="h-5 w-5" /></button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Etichetta tono={Number(cliente.saldo) > 0 ? 'ok' : 'attesa'}>Credito {euro(cliente.saldo)}</Etichetta>
                  {restoLimite !== null && <Etichetta tono={restoLimite > 0 ? 'neutro' : 'errore'}>Oggi può spendere ancora {euro(Math.max(restoLimite, 0))}</Etichetta>}
                  {cliente.bloccato && <Etichetta tono="errore"><Ban className="h-3 w-3" /> Bloccato dai genitori</Etichetta>}
                </div>
              </div>
            )}
            {esito && (
              <div className={`mt-4 flex items-center gap-3 rounded-xl px-4 py-3 text-white ${esito.ok ? 'bg-emerald-600' : 'bg-accent'}`} aria-live="assertive">
                {esito.ok ? <CheckCircle2 className="h-8 w-8 shrink-0" /> : <XCircle className="h-8 w-8 shrink-0" />}
                <div><div className="font-bold">{esito.titolo}</div>{esito.dettaglio && <div className="text-sm opacity-90">{esito.dettaglio}</div>}</div>
              </div>
            )}
          </Scheda>

          <Scheda>
            <h2 className="mb-3 font-bold">Scontrino</h2>
            {carrello.size === 0 ? <p className="text-sm text-ink-3">Tocca i prodotti per aggiungerli.</p> : (
              <ul className="mb-3 flex flex-col gap-2">
                {prodotti.filter((p) => carrello.has(p.id)).map((p) => (
                  <li key={p.id} className="flex items-center gap-2">
                    <span className="flex-1">{p.nome}</span>
                    <button onClick={() => aggiungi(p.id, -1)} className="grid h-8 w-8 place-items-center rounded-lg border border-line" aria-label="Togli"><Minus className="h-4 w-4" /></button>
                    <span className="w-6 text-center font-semibold tabular-nums">{carrello.get(p.id)}</span>
                    <button onClick={() => aggiungi(p.id, 1)} className="grid h-8 w-8 place-items-center rounded-lg border border-line" aria-label="Aggiungi"><Plus className="h-4 w-4" /></button>
                    <span className="w-20 text-right tabular-nums">{euro(Number(p.prezzo) * (carrello.get(p.id) ?? 0))}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center justify-between border-t border-line pt-3 text-lg font-bold"><span>Totale</span><span className="tabular-nums">{euro(totale)}</span></div>
            <div className="mt-3 flex gap-2">
              <Bottone variante="secondario" onClick={() => setCarrello(new Map())} disabled={carrello.size === 0}>Svuota</Bottone>
              <Bottone className="h-12 flex-1 text-base" disabled={!cliente || totale <= 0 || lavoro} onClick={() => void addebita()}>
                {cliente ? `Addebita ${euro(totale)}` : 'Leggi prima la tessera'}
              </Bottone>
            </div>
          </Scheda>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------
// Listino, modalità e incassi del giorno (chi gestisce il bar)
// ---------------------------------------------------------------------
type MovConNome = BarMovimento & { ragazzo: { nome: string; cognome: string } | null }

export function BarListino() {
  const { oratorio, permessi } = useSessione()
  const puoScegliere = permessi.has('configurazione.gestisci')
  const [giorno, setGiorno] = useState(oggiISO())
  const { dati: listino, errore, ricarica } = useCarica(caricaListino, [])
  const { dati: modalita, setDati: setModalita } = useCarica(() => modalitaBar(oratorio?.id), [oratorio?.id])
  const { dati: movimenti, ricarica: ricaricaMov } = useCarica(
    async () => ok(await supabase!.from('bar_movimenti').select('*, ragazzo:ragazzi(nome, cognome)').eq('giorno', giorno).order('created_at', { ascending: false })) as MovConNome[],
    [giorno],
  )
  const [modifica, setModifica] = useState<Partial<BarProdotto> | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  async function esegui(f: () => PromiseLike<{ error: { message: string } | null }>) {
    setMsg(null)
    const { error } = await f()
    if (error) setMsg(traduciErrore(error.message))
    await ricarica()
    await ricaricaMov()
  }
  async function salva(e: FormEvent) {
    e.preventDefault()
    if (!modifica) return
    const riga = { oratorio_id: oratorio!.id, nome: modifica.nome?.trim(), categoria: modifica.categoria?.trim() || null, prezzo: Number(modifica.prezzo), attivo: modifica.attivo ?? true, ordine: Number(modifica.ordine ?? 0) }
    await esegui(() => (modifica.id ? supabase!.from('bar_prodotti').update(riga).eq('id', modifica.id) : supabase!.from('bar_prodotti').insert(riga)))
    setModifica(null)
  }
  async function cambiaModalita(m: string) {
    setMsg(null)
    const { error } = await supabase!.from('oratori').update({ bar_modalita: m }).eq('id', oratorio!.id)
    if (error) return setMsg(traduciErrore(error.message))
    setModalita(m as 'credito' | 'identificazione')
  }

  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!listino) return <Caricamento />
  const vendite = (movimenti ?? []).filter((m) => m.tipo === 'acquisto' || m.tipo === 'storno')
  const incasso = -vendite.reduce((s, m) => s + Number(m.importo), 0)
  const stornati = new Set((movimenti ?? []).filter((m) => m.tipo === 'storno').map((m) => m.descrizione?.replace('Storno ', '')))

  return (
    <>
      <Titolo sotto="Prodotti, prezzi e vendite del giorno.">Listino e incassi</Titolo>
      {msg && <div className="mb-4"><Avviso tipo="errore">{msg}</Avviso></div>}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Scheda>
          <h2 className="mb-2 font-bold">Come si paga al bar</h2>
          <div className="flex flex-col gap-3">
            <Spunta id="mc" etichetta="Credito prepagato" descrizione="Le famiglie ricaricano in segreteria; senza credito non si compra." checked={modalita === 'credito'} disabled={!puoScegliere} onChange={() => void cambiaModalita('credito')} />
            <Spunta id="mi" etichetta="Solo identificazione" descrizione="Si compra con la tessera e la famiglia salda a fine settimana." checked={modalita === 'identificazione'} disabled={!puoScegliere} onChange={() => void cambiaModalita('identificazione')} />
            {!puoScegliere && <p className="text-xs text-ink-3">La scelta spetta al don.</p>}
          </div>
        </Scheda>
        <div className="grid grid-cols-2 gap-3">
          <Statistica etichetta={`Incasso ${giorno === oggiISO() ? 'di oggi' : data(giorno)}`} valore={euro(incasso)} nota={`${vendite.filter((m) => m.tipo === 'acquisto').length} scontrini`} />
          <Campo id="bg" etichetta="Giorno" type="date" value={giorno} onChange={(e) => setGiorno(e.target.value)} />
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">Listino</h2>
        <Bottone onClick={() => setModifica({ attivo: true, ordine: 0 })}><Plus className="h-4 w-4" /> Prodotto</Bottone>
      </div>
      {listino.length === 0 ? <Vuoto titolo="Nessun prodotto" /> : (
        <Tabella>
          <thead><tr><th>Prodotto</th><th>Categoria</th><th className="text-right">Prezzo</th><th>Stato</th><th /></tr></thead>
          <tbody>
            {listino.map((p) => (
              <tr key={p.id} className="cursor-pointer hover:bg-surface-2" onClick={() => setModifica(p)}>
                <td className="font-semibold">{p.nome}</td><td>{p.categoria ?? '—'}</td>
                <td className="text-right tabular-nums">{euro(p.prezzo)}</td>
                <td>{p.attivo ? <Etichetta tono="ok">In vendita</Etichetta> : <Etichetta>Nascosto</Etichetta>}</td>
                <td className="text-right"><button onClick={(e) => { e.stopPropagation(); void esegui(() => supabase!.from('bar_prodotti').delete().eq('id', p.id)) }} className="rounded-lg p-2 text-ink-3 hover:text-accent" title="Elimina"><Trash2 className="h-4 w-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </Tabella>
      )}

      <h2 className="mt-8 mb-3 text-lg font-bold">Vendite del giorno</h2>
      {vendite.length === 0 ? <Vuoto titolo="Nessuna vendita" /> : (
        <Tabella>
          <thead><tr><th>Ora</th><th>Ragazzo</th><th>Prodotti</th><th className="text-right">Importo</th><th /></tr></thead>
          <tbody>
            {vendite.map((m) => (
              <tr key={m.id} className={m.tipo === 'storno' || stornati.has(m.id) ? 'text-ink-3' : ''}>
                <td>{ora(m.created_at)}</td>
                <td>{m.ragazzo ? `${m.ragazzo.cognome} ${m.ragazzo.nome}` : '—'}</td>
                <td>{m.tipo === 'storno' ? 'Storno' : m.descrizione}</td>
                <td className="text-right tabular-nums">{euro(-Number(m.importo))}</td>
                <td className="text-right">{m.tipo === 'acquisto' && !stornati.has(m.id) && (
                  <button onClick={() => void esegui(() => supabase!.rpc('bar_storna', { p_movimento: m.id }))} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-ink-3 hover:bg-surface-2 hover:text-ink"><Undo2 className="h-4 w-4" /> Storna</button>
                )}</td>
              </tr>
            ))}
          </tbody>
        </Tabella>
      )}

      <Modale titolo={modifica?.id ? 'Modifica prodotto' : 'Nuovo prodotto'} aperta={modifica !== null} onChiudi={() => setModifica(null)}>
        {modifica && (
          <form onSubmit={salva} className="grid gap-4 sm:grid-cols-2">
            <Campo id="pn" etichetta="Nome" required className="sm:col-span-2" value={modifica.nome ?? ''} onChange={(e) => setModifica({ ...modifica, nome: e.target.value })} />
            <Campo id="pc" etichetta="Categoria" placeholder="es. Bevande, Gelati" value={modifica.categoria ?? ''} onChange={(e) => setModifica({ ...modifica, categoria: e.target.value })} />
            <Campo id="pp" etichetta="Prezzo (€)" type="number" step="0.05" min="0" required value={modifica.prezzo ?? ''} onChange={(e) => setModifica({ ...modifica, prezzo: Number(e.target.value) })} />
            <Campo id="po" etichetta="Ordine" type="number" value={modifica.ordine ?? 0} onChange={(e) => setModifica({ ...modifica, ordine: Number(e.target.value) })} />
            <div className="flex items-end"><Spunta id="pa" etichetta="In vendita" checked={modifica.attivo ?? true} onChange={(v) => setModifica({ ...modifica, attivo: v })} /></div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Bottone type="button" variante="secondario" onClick={() => setModifica(null)}>Annulla</Bottone>
              <Bottone type="submit">Salva</Bottone>
            </div>
          </form>
        )}
      </Modale>
    </>
  )
}

// ---------------------------------------------------------------------
// Ricariche (segreteria)
// ---------------------------------------------------------------------
type RagazzoBreve = Pick<Ragazzo, 'id' | 'nome' | 'cognome' | 'classe' | 'codice_tessera'>

export function BarRicariche() {
  const [cerca, setCerca] = useState('')
  const [scelto, setScelto] = useState<RagazzoBreve | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; testo: string } | null>(null)
  const { dati: ragazzi } = useCarica(
    async () => ok(await supabase!.from('ragazzi').select('id, nome, cognome, classe, codice_tessera').order('cognome').order('nome')) as RagazzoBreve[],
    [],
  )
  const trovati = cerca.length < 2 ? [] : (ragazzi ?? []).filter((r) => `${r.nome} ${r.cognome}`.toLowerCase().includes(cerca.toLowerCase())).slice(0, 8)

  function daTessera(codice: string) {
    const r = (ragazzi ?? []).find((x) => x.codice_tessera === codice)
    if (r) { setScelto(r); setMsg(null) } else setMsg({ ok: false, testo: `Tessera non riconosciuta: ${codice}` })
  }

  return (
    <>
      <Titolo sotto="Ricarica il credito del bar. L’incasso finisce anche nei pagamenti della famiglia.">Ricariche bar</Titolo>
      <div className="grid gap-6 lg:grid-cols-2">
        <Scheda>
          <LettoreTessera onCodice={daTessera} rifocalizza={scelto} />
          <div className="mt-4">
            <Campo id="rc" etichetta="Oppure cerca per nome" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Nome o cognome" />
            {trovati.length > 0 && (
              <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
                {trovati.map((r) => (
                  <li key={r.id}><button onClick={() => { setScelto(r); setCerca(''); setMsg(null) }} className="w-full px-3 py-2 text-left hover:bg-surface-2">{r.cognome} {r.nome} <span className="text-sm text-ink-3">{nomeClasse(r.classe)}</span></button></li>
                ))}
              </ul>
            )}
          </div>
          {msg && <div className="mt-4"><Avviso tipo={msg.ok ? 'ok' : 'errore'}>{msg.testo}</Avviso></div>}
        </Scheda>
        {scelto ? <SchedaRicarica ragazzo={scelto} onFatto={(t) => setMsg({ ok: true, testo: t })} /> : <Vuoto titolo="Scegli un ragazzo">Leggi la tessera o cercalo per nome.</Vuoto>}
      </div>
    </>
  )
}

function SchedaRicarica({ ragazzo, onFatto }: { ragazzo: RagazzoBreve; onFatto: (t: string) => void }) {
  const { dati: sit, ricarica } = useCarica(async () => (ok(await supabase!.rpc('bar_situazione', { p_ragazzo: ragazzo.id })) as BarSituazione[])[0], [ragazzo.id])
  const [importo, setImporto] = useState('10')
  const [metodo, setMetodo] = useState<MetodoPagamento>('contanti')
  const [errore, setErrore] = useState<string | null>(null)
  async function conferma(segno: 1 | -1) {
    setErrore(null)
    const v = Number(importo.replace(',', '.'))
    if (!(v > 0)) return setErrore('Importo non valido')
    const { data: saldo, error } = await supabase!.rpc('bar_ricarica', { p_ragazzo: ragazzo.id, p_importo: segno * v, p_metodo: metodo })
    if (error) return setErrore(traduciErrore(error.message))
    await ricarica()
    onFatto(`${segno > 0 ? 'Ricaricati' : 'Restituiti'} ${euro(v)} a ${ragazzo.nome}: credito ${euro(Number(saldo))}`)
  }
  return (
    <Scheda>
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-tint text-brand-ink"><Wallet className="h-5 w-5" /></span>
        <div><div className="text-lg font-bold">{ragazzo.nome} {ragazzo.cognome}</div><div className="text-sm text-ink-3">{nomeClasse(ragazzo.classe)}</div></div>
      </div>
      {sit && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Statistica etichetta="Credito" valore={euro(sit.saldo)} />
          <Statistica etichetta="Speso oggi" valore={euro(sit.speso_oggi)} nota={sit.limite != null ? `limite ${euro(sit.limite)}` : 'nessun limite'} />
        </div>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Campo id="ri" etichetta="Importo (€)" inputMode="decimal" value={importo} onChange={(e) => setImporto(e.target.value)} />
        <Selezione id="rm" etichetta="Metodo" value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPagamento)}
          opzioni={(['contanti', 'carta', 'satispay', 'bonifico'] as MetodoPagamento[]).map((m) => ({ valore: m, etichetta: NOMI_METODI[m] }))} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {[5, 10, 20].map((v) => <Bottone key={v} variante="secondario" className="h-9" onClick={() => setImporto(String(v))}>{euro(v)}</Bottone>)}
      </div>
      {errore && <div className="mt-3"><Avviso tipo="errore">{errore}</Avviso></div>}
      <div className="mt-4 flex gap-2">
        <Bottone className="flex-1" onClick={() => void conferma(1)}>Ricarica</Bottone>
        <Bottone variante="secondario" onClick={() => void conferma(-1)} title="Restituisci il credito avanzato">Restituisci</Bottone>
      </div>
    </Scheda>
  )
}

// ---------------------------------------------------------------------
// Bar per i genitori: credito, limiti e movimenti dei figli
// ---------------------------------------------------------------------
export function BarFamiglia() {
  const { famigliaId } = useSessione()
  const { dati: figli, caricamento } = useCarica(
    async () => ok(await supabase!.from('ragazzi').select('*').eq('famiglia_id', famigliaId!).order('data_nascita')) as Ragazzo[],
    [famigliaId],
  )
  if (caricamento && !figli) return <Caricamento />
  return (
    <>
      <Titolo sotto="Credito, limite di spesa giornaliero e acquisti dei tuoi figli. Il credito si ricarica in segreteria.">Bar</Titolo>
      {!figli?.length ? <Vuoto titolo="Nessun figlio">Aggiungi i figli da “Figli e contatti”.</Vuoto> : (
        <div className="grid gap-4 lg:grid-cols-2">{figli.map((f) => <SchedaBarFiglio key={f.id} figlio={f} />)}</div>
      )}
    </>
  )
}

function SchedaBarFiglio({ figlio }: { figlio: Ragazzo }) {
  const { dati } = useCarica(async () => {
    const [s, m] = await Promise.all([
      supabase!.rpc('bar_situazione', { p_ragazzo: figlio.id }),
      supabase!.from('bar_movimenti').select('*').eq('ragazzo_id', figlio.id).order('created_at', { ascending: false }).limit(15),
    ])
    return { sit: (ok(s) as BarSituazione[])[0], mov: ok(m) as BarMovimento[] }
  }, [figlio.id])
  const [limite, setLimite] = useState(figlio.bar_limite_giornaliero != null ? String(figlio.bar_limite_giornaliero) : '')
  const [bloccato, setBloccato] = useState(!!figlio.bar_bloccato)
  const [msg, setMsg] = useState<{ ok: boolean; testo: string } | null>(null)

  async function salva() {
    setMsg(null)
    const v = limite.trim() === '' ? null : Number(limite.replace(',', '.'))
    if (v !== null && !(v >= 0)) return setMsg({ ok: false, testo: 'Limite non valido' })
    const { error } = await supabase!.from('ragazzi').update({ bar_limite_giornaliero: v, bar_bloccato: bloccato }).eq('id', figlio.id)
    setMsg(error ? { ok: false, testo: traduciErrore(error.message) } : { ok: true, testo: 'Salvato' })
  }

  return (
    <Scheda>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">{figlio.nome}</h2>
        {dati?.sit && <span className={`text-xl font-bold tabular-nums ${Number(dati.sit.saldo) < 0 ? 'text-accent' : ''}`}>{euro(dati.sit.saldo)}</span>}
      </div>
      {dati?.sit && Number(dati.sit.saldo) < 0 && <div className="mb-3"><Avviso tipo="errore">Da saldare in segreteria: {euro(-Number(dati.sit.saldo))}</Avviso></div>}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Campo id={`l-${figlio.id}`} etichetta="Limite di spesa al giorno (€)" aiuto="Vuoto = nessun limite" inputMode="decimal" value={limite} onChange={(e) => setLimite(e.target.value)} />
        <Bottone variante="secondario" onClick={() => void salva()}>Salva</Bottone>
      </div>
      <div className="mt-3"><Spunta id={`b-${figlio.id}`} etichetta="Blocca gli acquisti al bar" checked={bloccato} onChange={setBloccato} /></div>
      {msg && <div className="mt-3"><Avviso tipo={msg.ok ? 'ok' : 'errore'}>{msg.testo}</Avviso></div>}
      <h3 className="mt-5 mb-2 text-sm font-semibold tracking-wide text-ink-3 uppercase">Ultimi movimenti</h3>
      {!dati?.mov.length ? <p className="text-sm text-ink-3">Nessun movimento.</p> : (
        <ul className="divide-y divide-line text-sm">
          {dati.mov.map((m) => (
            <li key={m.id} className="flex justify-between gap-3 py-2">
              <span><span className="text-ink-3">{data(m.giorno)}</span> · {m.tipo === 'acquisto' ? m.descrizione : m.tipo === 'storno' ? 'Storno' : `${m.descrizione}${m.metodo ? ` (${NOMI_METODI[m.metodo]})` : ''}`}</span>
              <span className={`tabular-nums font-semibold ${Number(m.importo) < 0 ? '' : 'text-emerald-700 dark:text-emerald-400'}`}>{Number(m.importo) > 0 ? '+' : ''}{euro(m.importo)}</span>
            </li>
          ))}
        </ul>
      )}
    </Scheda>
  )
}
