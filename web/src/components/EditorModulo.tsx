import { ArrowDown, ArrowLeft, ArrowUp, Copy, Eye, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { CON_OPZIONI, nuovoCampo, TIPI_CAMPO, type Campo, type Risposte, type TipoCampo } from '../lib/moduli'
import type { AmbitoModulo, Modulo } from '../lib/tipi'
import { CampiModulo } from './CampiModulo'
import { Avviso, Bottone, Spunta } from './ui'

const AMBITI: Record<AmbitoModulo, string> = { estate: 'Oratorio estivo', catechismo: 'Catechismo', generale: 'Per tutti' }
const campoTesto = 'w-full rounded-lg border border-line bg-surface px-3 text-ink focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20'

/** Editor di moduli in stile Google Forms: una scheda per domanda, sposta, duplica, anteprima. */
export function EditorModulo({ modulo, onAnnulla, onSalva, errore, firmeEsistenti }: {
  modulo: Partial<Modulo> & { campi?: Campo[] }
  onAnnulla: () => void
  onSalva: (m: Partial<Modulo> & { campi: Campo[] }) => Promise<void>
  errore: string | null
  firmeEsistenti: number
}) {
  const [m, setM] = useState({ ...modulo, campi: modulo.campi ?? [] })
  const [attiva, setAttiva] = useState<string | null>(m.campi[0]?.id ?? null)
  const [anteprima, setAnteprima] = useState(false)
  const [prova, setProva] = useState<Risposte>({})
  const [salvo, setSalvo] = useState(false)

  const campi = m.campi
  const setCampi = (c: Campo[]) => setM({ ...m, campi: c })
  const aggiorna = (id: string, d: Partial<Campo>) => setCampi(campi.map((c) => (c.id === id ? { ...c, ...d } : c)))
  function aggiungi(tipo: TipoCampo) {
    const c = nuovoCampo(tipo)
    const i = campi.findIndex((x) => x.id === attiva)
    setCampi(i < 0 ? [...campi, c] : [...campi.slice(0, i + 1), c, ...campi.slice(i + 1)])
    setAttiva(c.id)
  }
  function sposta(i: number, d: -1 | 1) {
    const j = i + d
    if (j < 0 || j >= campi.length) return
    const c = [...campi]
    ;[c[i], c[j]] = [c[j], c[i]]
    setCampi(c)
  }
  const cambiato = !!modulo.id && JSON.stringify({ t: modulo.titolo, x: modulo.testo, c: modulo.campi }) !== JSON.stringify({ t: m.titolo, x: m.testo, c: m.campi })
  const vuote = campi.filter((c) => !c.etichetta.trim())

  return (
    <div className="mx-auto max-w-3xl">
      <div className="sticky top-0 z-10 -mx-2 mb-5 flex flex-wrap items-center gap-2 bg-bg/95 px-2 py-3 backdrop-blur">
        <Bottone variante="testo" onClick={onAnnulla}><ArrowLeft className="h-4 w-4" /> Moduli</Bottone>
        <div className="ml-auto flex gap-2">
          <Bottone variante="secondario" onClick={() => setAnteprima(!anteprima)}>
            {anteprima ? <><Pencil className="h-4 w-4" /> Modifica</> : <><Eye className="h-4 w-4" /> Anteprima</>}
          </Bottone>
          <Bottone disabled={salvo || !m.titolo?.trim() || vuote.length > 0} onClick={async () => { setSalvo(true); try { await onSalva(m) } finally { setSalvo(false) } }}>
            {salvo ? 'Salvo…' : 'Salva'}
          </Bottone>
        </div>
      </div>
      {errore && <div className="mb-4"><Avviso tipo="errore">{errore}</Avviso></div>}
      {cambiato && firmeEsistenti > 0 && (
        <div className="mb-4"><Avviso>Questo modulo ha già {firmeEsistenti} firme: salvando le modifiche nasce una nuova versione e quelle famiglie dovranno firmare di nuovo.</Avviso></div>
      )}
      {vuote.length > 0 && !anteprima && <div className="mb-4"><Avviso tipo="errore">Ci sono domande senza testo: scrivile o eliminale prima di salvare.</Avviso></div>}

      {anteprima ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <h1 className="text-2xl font-bold">{m.titolo || 'Modulo senza titolo'}</h1>
          {m.testo && <p className="mt-2 whitespace-pre-line text-ink-2">{m.testo}</p>}
          <div className="mt-6"><CampiModulo campi={campi} risposte={prova} onChange={setProva} /></div>
          <p className="mt-6 text-sm text-ink-3">Anteprima: le risposte di prova non vengono salvate.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* intestazione, come la prima scheda di Google Forms */}
          <div className="rounded-2xl border border-line border-t-8 border-t-brand bg-surface p-5">
            <input className="w-full border-b border-transparent bg-transparent pb-1 text-2xl font-bold focus:border-brand-ink focus:outline-none"
              placeholder="Titolo del modulo" value={m.titolo ?? ''} onChange={(e) => setM({ ...m, titolo: e.target.value })} aria-label="Titolo del modulo" />
            <textarea className="mt-3 w-full resize-y border-b border-transparent bg-transparent text-ink-2 focus:border-brand-ink focus:outline-none" rows={3}
              placeholder="Descrizione o testo da far leggere (facoltativo)" value={m.testo ?? ''} onChange={(e) => setM({ ...m, testo: e.target.value })} aria-label="Descrizione" />
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              <label className="flex items-center gap-2 text-sm">
                Per
                <select className="h-9 rounded-lg border border-line bg-surface px-2" value={m.ambito ?? 'estate'} onChange={(e) => setM({ ...m, ambito: e.target.value as AmbitoModulo })}>
                  {Object.entries(AMBITI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <Spunta id="eo" etichetta="Obbligatorio per tutti" checked={m.obbligatorio ?? false} onChange={(v) => setM({ ...m, obbligatorio: v })} />
              <Spunta id="ea" etichetta="Attivo" checked={m.attivo ?? true} onChange={(v) => setM({ ...m, attivo: v })} />
            </div>
          </div>

          {campi.map((c, i) => (
            <div key={c.id} onClick={() => setAttiva(c.id)}
              className={`rounded-2xl border bg-surface p-5 transition ${attiva === c.id ? 'border-l-4 border-brand-ink shadow-md' : 'border-line hover:border-ink-3'}`}>
              {attiva !== c.id ? (
                <div className={c.tipo === 'titolo' ? 'text-lg font-bold' : 'font-medium'}>
                  {c.etichetta || <span className="text-ink-3 italic">Domanda senza testo</span>}
                  {c.obbligatorio && c.tipo !== 'titolo' && <span className="text-accent"> *</span>}
                  <span className="ml-2 text-xs font-normal text-ink-3">{TIPI_CAMPO[c.tipo]}</span>
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-[1fr_15rem]">
                    <input autoFocus className={`${campoTesto} h-11`} placeholder={c.tipo === 'titolo' ? 'Titolo della sezione' : 'Domanda'} value={c.etichetta}
                      onChange={(e) => aggiorna(c.id, { etichetta: e.target.value })} aria-label="Testo della domanda" />
                    <select className={`${campoTesto} h-11`} value={c.tipo} aria-label="Tipo di domanda"
                      onChange={(e) => {
                        const tipo = e.target.value as TipoCampo
                        aggiorna(c.id, { tipo, opzioni: CON_OPZIONI.includes(tipo) ? (c.opzioni?.length ? c.opzioni : ['Opzione 1']) : undefined })
                      }}>
                      {Object.entries(TIPI_CAMPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  <input className={`${campoTesto} mt-2 h-9 text-sm`} placeholder="Descrizione (facoltativa)" value={c.descrizione ?? ''}
                    onChange={(e) => aggiorna(c.id, { descrizione: e.target.value || undefined })} aria-label="Descrizione della domanda" />
                  {CON_OPZIONI.includes(c.tipo) && (
                    <ul className="mt-3 flex flex-col gap-2">
                      {(c.opzioni ?? []).map((o, n) => (
                        <li key={n} className="flex items-center gap-2">
                          <span className="w-5 text-center text-ink-3">{c.tipo === 'caselle' ? '☐' : c.tipo === 'scelta' ? '○' : `${n + 1}.`}</span>
                          <input className={`${campoTesto} h-9 flex-1`} value={o} aria-label={`Opzione ${n + 1}`}
                            onChange={(e) => aggiorna(c.id, { opzioni: (c.opzioni ?? []).map((x, k) => (k === n ? e.target.value : x)) })} />
                          <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-ink-3 hover:bg-surface-2" aria-label="Togli opzione"
                            onClick={() => aggiorna(c.id, { opzioni: (c.opzioni ?? []).filter((_, k) => k !== n) })}><X className="h-4 w-4" /></button>
                        </li>
                      ))}
                      <li>
                        <button type="button" className="ml-7 text-sm font-semibold text-brand-ink hover:underline"
                          onClick={() => aggiorna(c.id, { opzioni: [...(c.opzioni ?? []), `Opzione ${(c.opzioni?.length ?? 0) + 1}`] })}>
                          + Aggiungi opzione
                        </button>
                      </li>
                    </ul>
                  )}
                  <div className="mt-4 flex flex-wrap items-center justify-end gap-1 border-t border-line pt-3">
                    <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 disabled:opacity-30" disabled={i === 0} onClick={() => sposta(i, -1)} aria-label="Sposta su"><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 disabled:opacity-30" disabled={i === campi.length - 1} onClick={() => sposta(i, 1)} aria-label="Sposta giù"><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-ink-3 hover:bg-surface-2" aria-label="Duplica"
                      onClick={() => { const d = { ...c, id: nuovoCampo().id }; setCampi([...campi.slice(0, i + 1), d, ...campi.slice(i + 1)]); setAttiva(d.id) }}><Copy className="h-4 w-4" /></button>
                    <button type="button" className="grid h-9 w-9 place-items-center rounded-lg text-ink-3 hover:bg-surface-2" aria-label="Elimina"
                      onClick={() => setCampi(campi.filter((x) => x.id !== c.id))}><Trash2 className="h-4 w-4" /></button>
                    {c.tipo !== 'titolo' && (
                      <span className="ml-3 border-l border-line pl-3"><Spunta id={`ob${c.id}`} etichetta="Obbligatoria" checked={c.obbligatorio ?? false} onChange={(v) => aggiorna(c.id, { obbligatorio: v })} /></span>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}

          <div className="flex flex-wrap gap-2 rounded-2xl border border-dashed border-line p-4">
            <span className="w-full text-sm text-ink-3">Aggiungi {campi.length ? 'sotto la domanda selezionata' : 'la prima domanda'}:</span>
            <Bottone variante="secondario" onClick={() => aggiungi('breve')}><Plus className="h-4 w-4" /> Domanda</Bottone>
            <Bottone variante="secondario" onClick={() => aggiungi('si_no')}><Plus className="h-4 w-4" /> Autorizzazione sì/no</Bottone>
            <Bottone variante="secondario" onClick={() => aggiungi('accetto')}><Plus className="h-4 w-4" /> “Ho letto e accetto”</Bottone>
            <Bottone variante="secondario" onClick={() => aggiungi('titolo')}><Plus className="h-4 w-4" /> Sezione</Bottone>
          </div>
        </div>
      )}
    </div>
  )
}
