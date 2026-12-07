import { Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Avviso, Bottone, Scheda, Titolo } from '../components/ui'
import { traduciErrore } from '../lib/errori'
import { supabase } from '../lib/supabase'

type Ruolo = { id: string; codice: string; nome: string; descrizione: string | null; ruoli_permessi: { permesso_codice: string }[] }
type Persona = { id: string; nome: string; cognome: string; email: string | null }
type Assegnazione = { id: string; profilo_id: string; ruolo_id: string; valido_dal: string | null; valido_al: string | null }

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : '')

export function Ruoli() {
  const [ruoli, setRuoli] = useState<Ruolo[]>([])
  const [persone, setPersone] = useState<Persona[]>([])
  const [assegnazioni, setAssegnazioni] = useState<Assegnazione[]>([])
  const [errore, setErrore] = useState<string | null>(null)
  const [nuova, setNuova] = useState({ profilo: '', ruolo: '', dal: '', al: '' })
  const [filtro, setFiltro] = useState('')

  const carica = useCallback(async () => {
    const [r, p, a] = await Promise.all([
      supabase!.from('ruoli').select('id, codice, nome, descrizione, ruoli_permessi(permesso_codice)').order('nome'),
      supabase!.from('profili').select('id, nome, cognome, email').order('cognome'),
      supabase!.from('assegnazioni_ruolo').select('id, profilo_id, ruolo_id, valido_dal, valido_al'),
    ])
    setRuoli((r.data as Ruolo[]) ?? [])
    setPersone(p.data ?? [])
    setAssegnazioni(a.data ?? [])
  }, [])

  useEffect(() => {
    void carica()
  }, [carica])

  const nomeRuolo = useMemo(() => new Map(ruoli.map((r) => [r.id, r.nome])), [ruoli])
  const staff = useMemo(() => {
    const ids = new Set(assegnazioni.map((a) => a.profilo_id))
    const q = filtro.toLowerCase()
    return persone.filter((p) => ids.has(p.id) && `${p.nome} ${p.cognome} ${p.email}`.toLowerCase().includes(q))
  }, [persone, assegnazioni, filtro])

  async function assegna(e: FormEvent) {
    e.preventDefault()
    setErrore(null)
    const { error } = await supabase!.from('assegnazioni_ruolo').insert({
      profilo_id: nuova.profilo,
      ruolo_id: nuova.ruolo,
      valido_dal: nuova.dal || null,
      valido_al: nuova.al || null,
    })
    if (error) return setErrore(traduciErrore(error.message))
    setNuova({ profilo: '', ruolo: '', dal: '', al: '' })
    await carica()
  }

  async function togli(id: string) {
    setErrore(null)
    const { error } = await supabase!.from('assegnazioni_ruolo').delete().eq('id', id)
    if (error) setErrore(traduciErrore(error.message))
    await carica()
  }

  const select = 'h-11 rounded-lg border border-line bg-surface px-3 text-ink'

  return (
    <>
      <Titolo sotto="Chi fa cosa. I ruoli con validità limitata (es. capo fascia di una settimana) scadono da soli.">
        Ruoli e persone
      </Titolo>

      <Scheda className="mb-6">
        <h2 className="mb-4 font-bold">Assegna un ruolo</h2>
        <form onSubmit={assegna} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.3fr_1fr_1fr_auto] lg:items-end">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-2">
            Persona
            <select required className={select} value={nuova.profilo} onChange={(e) => setNuova({ ...nuova, profilo: e.target.value })}>
              <option value="">Scegli…</option>
              {persone.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.cognome} {p.nome} · {p.email}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-2">
            Ruolo
            <select required className={select} value={nuova.ruolo} onChange={(e) => setNuova({ ...nuova, ruolo: e.target.value })}>
              <option value="">Scegli…</option>
              {ruoli.map((r) => (
                <option key={r.id} value={r.id}>{r.nome}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-2">
            Dal (facoltativo)
            <input type="date" className={select} value={nuova.dal} onChange={(e) => setNuova({ ...nuova, dal: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-2">
            Al (facoltativo)
            <input type="date" className={select} value={nuova.al} onChange={(e) => setNuova({ ...nuova, al: e.target.value })} />
          </label>
          <Bottone type="submit" className="h-11">Assegna</Bottone>
        </form>
        {errore && <div className="mt-4"><Avviso tipo="errore">{errore}</Avviso></div>}
      </Scheda>

      <Scheda className="mb-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold">Staff ({staff.length})</h2>
          <input placeholder="Cerca…" value={filtro} onChange={(e) => setFiltro(e.target.value)}
            className="h-9 rounded-lg border border-line bg-surface px-3 text-sm" />
        </div>
        <ul className="divide-y divide-line">
          {staff.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-medium">{p.nome} {p.cognome}</div>
                <div className="text-sm text-ink-3">{p.email}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {assegnazioni.filter((a) => a.profilo_id === p.id).map((a) => (
                  <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-brand-tint py-1 pr-1 pl-3 text-sm text-brand-ink">
                    {nomeRuolo.get(a.ruolo_id)}
                    {(a.valido_dal || a.valido_al) && <span className="text-xs opacity-70">{fmt(a.valido_dal)}–{fmt(a.valido_al)}</span>}
                    <button onClick={() => void togli(a.id)} className="grid h-6 w-6 place-items-center rounded-full hover:bg-surface" title="Togli ruolo">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </Scheda>

      <Scheda>
        <h2 className="mb-4 font-bold">Ruoli e permessi</h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {ruoli.map((r) => (
            <li key={r.id} className="rounded-lg border border-line p-4">
              <div className="font-semibold">{r.nome}</div>
              <p className="text-sm text-ink-3">{r.descrizione}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {r.ruoli_permessi.map((p) => (
                  <code key={p.permesso_codice} className="rounded bg-surface-2 px-1.5 py-0.5 text-xs text-ink-2">{p.permesso_codice}</code>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-ink-3">La creazione di ruoli personalizzati arriva nella prossima tappa.</p>
      </Scheda>
    </>
  )
}
