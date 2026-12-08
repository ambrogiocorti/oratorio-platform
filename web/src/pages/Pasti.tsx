import { Printer } from 'lucide-react'
import { useState } from 'react'
import { Avviso, Bottone, Caricamento, Campo, Etichetta, Statistica, Tabella, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { data, oggiISO } from '../lib/formato'
import { supabase } from '../lib/supabase'

type RigaPasti = { fascia: string; pranzo: string; iscritti: number; presenti: number; mezza_giornata: number }
type Esigenza = { nome: string; cognome: string; fascia: string; allergie: string | null; intolleranze: string | null; presente: boolean }

const PRANZO: Record<string, string> = { pasta: 'Pasta in oratorio', sacco: 'Pranzo al sacco', nessuno: 'Nessun pranzo' }

async function carica(giorno: string) {
  const [p, e] = await Promise.all([
    supabase!.rpc('pasti_del_giorno', { p_data: giorno }),
    supabase!.rpc('esigenze_alimentari', { p_data: giorno }),
  ])
  return { pasti: (ok(p) as RigaPasti[]).map((r) => ({ ...r, iscritti: Number(r.iscritti), presenti: Number(r.presenti), mezza_giornata: Number(r.mezza_giornata) })), esigenze: ok(e) as Esigenza[] }
}

/** Pasti da preparare: chi resta a pranzo = iscritti a giornata intera (presenti, se l'appello è già fatto). */
export function Pasti() {
  const [giorno, setGiorno] = useState(oggiISO())
  const { dati, caricamento, errore } = useCarica(() => carica(giorno), [giorno])

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null

  const conPasta = dati.pasti.filter((r) => r.pranzo === 'pasta')
  const appelloFatto = dati.pasti.some((r) => r.presenti > 0)
  const daPreparare = (r: RigaPasti) => Math.max(0, (appelloFatto ? r.presenti : r.iscritti) - r.mezza_giornata)
  const totale = conPasta.reduce((s, r) => s + daPreparare(r), 0)

  return (
    <>
      <Titolo sotto={data(giorno, { weekday: 'long', day: 'numeric', month: 'long' })}>Pasti</Titolo>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <Campo id="pasti-giorno" etichetta="Giorno" type="date" value={giorno} onChange={(e) => setGiorno(e.target.value)} />
        <Bottone variante="secondario" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Stampa per la cucina
        </Bottone>
      </div>

      {dati.pasti.length === 0 ? (
        <Vuoto titolo="Nessun ragazzo atteso in questa data">Scegli un giorno compreso in una settimana di oratorio.</Vuoto>
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            <Statistica etichetta="Porzioni di pasta" valore={totale} nota={appelloFatto ? 'In base ai presenti di oggi' : 'Stima sugli iscritti (appello non ancora fatto)'} />
            <Statistica etichetta="Esigenze alimentari" valore={dati.esigenze.filter((e) => !appelloFatto || e.presente).length} nota="Allergie o intolleranze" />
            <Statistica etichetta="Mezza giornata" valore={dati.pasti.reduce((s, r) => s + r.mezza_giornata, 0)} nota="Escono prima di pranzo" />
          </div>

          <h2 className="mb-2 text-lg font-bold">Per fascia</h2>
          <Tabella>
            <thead>
              <tr><th>Fascia</th><th>Pranzo</th><th className="text-right">Iscritti</th><th className="text-right">Presenti</th><th className="text-right">Mezza giornata</th><th className="text-right">Porzioni</th></tr>
            </thead>
            <tbody>
              {dati.pasti.map((r) => (
                <tr key={r.fascia}>
                  <td className="font-semibold">{r.fascia}</td>
                  <td>{PRANZO[r.pranzo] ?? r.pranzo}</td>
                  <td className="text-right tabular-nums">{r.iscritti}</td>
                  <td className="text-right tabular-nums">{r.presenti}</td>
                  <td className="text-right tabular-nums">{r.mezza_giornata}</td>
                  <td className="text-right font-bold tabular-nums">{r.pranzo === 'pasta' ? daPreparare(r) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </Tabella>

          <h2 className="mt-8 mb-2 text-lg font-bold">Allergie e intolleranze</h2>
          {dati.esigenze.length === 0 ? (
            <Vuoto titolo="Nessuna esigenza alimentare segnalata" />
          ) : (
            <Tabella>
              <thead>
                <tr><th>Ragazzo</th><th>Fascia</th><th>Allergie</th><th>Intolleranze</th><th>Oggi</th></tr>
              </thead>
              <tbody>
                {dati.esigenze.map((e, n) => (
                  <tr key={n} className={appelloFatto && !e.presente ? 'opacity-50' : ''}>
                    <td className="font-semibold">{e.cognome} {e.nome}</td>
                    <td>{e.fascia}</td>
                    <td className="text-red-700 dark:text-red-300">{e.allergie || '—'}</td>
                    <td>{e.intolleranze || '—'}</td>
                    <td>{e.presente ? <Etichetta tono="ok">Presente</Etichetta> : <Etichetta>Non ancora</Etichetta>}</td>
                  </tr>
                ))}
              </tbody>
            </Tabella>
          )}
          <p className="mt-3 text-xs text-ink-3">Qui compaiono solo allergie e intolleranze: le altre note sanitarie restano riservate a segreteria e don.</p>
        </>
      )}
    </>
  )
}
