import type { Campo, Risposte } from '../lib/moduli'
import { testoRisposta } from '../lib/moduli'

const input = 'h-11 w-full rounded-lg border border-line bg-surface px-3 text-ink focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20'

/** Compilazione di un modulo, come in Google Forms. Con `solaLettura` mostra le risposte date. */
export function CampiModulo({ campi, risposte, onChange, mancanti = [], solaLettura }: {
  campi: Campo[]
  risposte: Risposte
  onChange?: (r: Risposte) => void
  mancanti?: string[]
  solaLettura?: boolean
}) {
  const set = (id: string, v: Risposte[string]) => onChange?.({ ...risposte, [id]: v })
  return (
    <div className="flex flex-col gap-3">
      {campi.map((c) => {
        if (c.tipo === 'titolo') {
          return (
            <div key={c.id} className="mt-3 border-b-2 border-brand-ink/40 pb-1">
              <div className="text-lg font-bold">{c.etichetta}</div>
              {c.descrizione && <div className="text-sm text-ink-3">{c.descrizione}</div>}
            </div>
          )
        }
        const v = risposte[c.id]
        const errore = mancanti.includes(c.id)
        return (
          <fieldset key={c.id} className={`rounded-xl border p-4 ${errore ? 'border-accent bg-accent/5' : 'border-line bg-surface'}`}>
            {c.tipo !== 'accetto' && (
              <legend className="contents">
                <span className="block font-medium">{c.etichetta}{c.obbligatorio && <span className="text-accent"> *</span>}</span>
                {c.descrizione && <span className="mt-0.5 block text-sm text-ink-3">{c.descrizione}</span>}
              </legend>
            )}
            <div className={c.tipo === 'accetto' ? '' : 'mt-3'}>
              {solaLettura ? (
                <div className={c.tipo === 'accetto' ? 'font-medium' : 'text-ink-2'}>
                  {c.tipo === 'accetto' ? `${v === true ? '☑' : '☐'} ${c.etichetta}` : testoRisposta(c, v) || '—'}
                </div>
              ) : c.tipo === 'breve' ? (
                <input className={input} value={String(v ?? '')} onChange={(e) => set(c.id, e.target.value)} aria-label={c.etichetta} />
              ) : c.tipo === 'paragrafo' ? (
                <textarea rows={3} className={`${input} h-auto py-2`} value={String(v ?? '')} onChange={(e) => set(c.id, e.target.value)} aria-label={c.etichetta} />
              ) : c.tipo === 'data' ? (
                <input type="date" className={`${input} max-w-52`} value={String(v ?? '')} onChange={(e) => set(c.id, e.target.value)} aria-label={c.etichetta} />
              ) : c.tipo === 'tendina' ? (
                <select className={`${input} max-w-sm`} value={String(v ?? '')} onChange={(e) => set(c.id, e.target.value || null)} aria-label={c.etichetta}>
                  <option value="">Scegli…</option>
                  {(c.opzioni ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : c.tipo === 'scelta' ? (
                <div className="flex flex-col gap-2">
                  {(c.opzioni ?? []).map((o) => (
                    <label key={o} className="flex cursor-pointer items-center gap-3">
                      <input type="radio" name={c.id} checked={v === o} onChange={() => set(c.id, o)} className="h-4 w-4 accent-[var(--brand)]" /> {o}
                    </label>
                  ))}
                </div>
              ) : c.tipo === 'caselle' ? (
                <div className="flex flex-col gap-2">
                  {(c.opzioni ?? []).map((o) => {
                    const scelte = Array.isArray(v) ? v : []
                    return (
                      <label key={o} className="flex cursor-pointer items-center gap-3">
                        <input type="checkbox" checked={scelte.includes(o)} className="h-4 w-4 accent-[var(--brand)]"
                          onChange={(e) => set(c.id, e.target.checked ? [...scelte, o] : scelte.filter((x) => x !== o))} /> {o}
                      </label>
                    )
                  })}
                </div>
              ) : c.tipo === 'si_no' ? (
                <div className="flex gap-2">
                  {[true, false].map((b) => (
                    <button key={String(b)} type="button" onClick={() => set(c.id, b)} aria-pressed={v === b}
                      className={`h-10 min-w-20 rounded-lg border px-4 font-semibold ${v === b ? (b ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-accent bg-accent text-white') : 'border-line hover:bg-surface-2'}`}>
                      {b ? 'Sì' : 'No'}
                    </button>
                  ))}
                </div>
              ) : (
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={v === true} onChange={(e) => set(c.id, e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--brand)]" />
                  <span>
                    <span className="font-medium">{c.etichetta}{c.obbligatorio && <span className="text-accent"> *</span>}</span>
                    {c.descrizione && <span className="block text-sm text-ink-3">{c.descrizione}</span>}
                  </span>
                </label>
              )}
            </div>
            {errore && <div className="mt-2 text-sm font-medium text-accent">Questa domanda è obbligatoria</div>}
          </fieldset>
        )
      })}
    </div>
  )
}
