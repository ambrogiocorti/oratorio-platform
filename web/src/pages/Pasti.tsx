import { Printer } from 'lucide-react'
import { useState } from 'react'
import { Avviso, Bottone, Caricamento, Campo, Etichetta, Statistica, Tabella, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { COLORI_SQUADRE, data, oggiISO } from '../lib/formato'
import { supabase } from '../lib/supabase'

type RigaPasti = { fascia: string; pranzo: string; iscritti: number; presenti: number; mezza_giornata: number; senza_glutine: number; vegetariani: number; in_bianco: number }
type RigaTribu = Omit<RigaPasti, 'fascia'> & { fascia: string; tribu: string; squadra: string | null }
type Esigenza = {
  nome: string; cognome: string; fascia: string; allergie: string | null; intolleranze: string | null
  senza_glutine: boolean; vegetariana: boolean; in_bianco: boolean; presente: boolean; tribu: string | null
}

const PRANZO: Record<string, string> = { pasta: 'Pasta in oratorio', sacco: 'Pranzo al sacco', nessuno: 'Nessun pranzo' }

async function carica(giorno: string) {
  const [p, t, e] = await Promise.all([
    supabase!.rpc('pasti_del_giorno', { p_data: giorno }),
    supabase!.rpc('pasti_per_tribu', { p_data: giorno }),
    supabase!.rpc('esigenze_alimentari', { p_data: giorno }),
  ])
  const numeri = <T extends RigaPasti>(r: T): T => ({
    ...r, iscritti: Number(r.iscritti), presenti: Number(r.presenti), mezza_giornata: Number(r.mezza_giornata),
    senza_glutine: Number(r.senza_glutine), vegetariani: Number(r.vegetariani), in_bianco: Number(r.in_bianco),
  })
  return { pasti: (ok(p) as RigaPasti[]).map(numeri), tribu: (ok(t) as RigaTribu[]).map(numeri), esigenze: ok(e) as Esigenza[] }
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
          <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Statistica etichetta="Porzioni di pasta" valore={totale} nota={appelloFatto ? 'In base ai presenti di oggi' : 'Stima sugli iscritti (appello non ancora fatto)'} />
            <Statistica etichetta="Esigenze alimentari" valore={dati.esigenze.filter((e) => !appelloFatto || e.presente).length} nota="Allergie, intolleranze o diete" />
            <Statistica etichetta="Senza glutine" valore={conPasta.reduce((s, r) => s + r.senza_glutine, 0)} />
            <Statistica etichetta="Vegetariani" valore={conPasta.reduce((s, r) => s + r.vegetariani, 0)} />
            <Statistica etichetta="In bianco" valore={conPasta.reduce((s, r) => s + r.in_bianco, 0)} nota="Chiesti dai genitori per oggi" />
            <Statistica etichetta="Mezza giornata" valore={dati.pasti.reduce((s, r) => s + r.mezza_giornata, 0)} nota="Escono prima di pranzo" />
          </div>

          <h2 className="mb-2 text-lg font-bold">Per fascia</h2>
          <Tabella>
            <thead>
              <tr><th>Fascia</th><th>Pranzo</th><th className="text-right">Iscritti</th><th className="text-right">Presenti</th><th className="text-right">Mezza giornata</th><th className="text-right">Senza glutine</th><th className="text-right">Veg.</th><th className="text-right">Bianco</th><th className="text-right">Porzioni</th></tr>
            </thead>
            <tbody>
              {dati.pasti.map((r) => (
                <tr key={r.fascia}>
                  <td className="font-semibold">{r.fascia}</td>
                  <td>{PRANZO[r.pranzo] ?? r.pranzo}</td>
                  <td className="text-right tabular-nums">{r.iscritti}</td>
                  <td className="text-right tabular-nums">{r.presenti}</td>
                  <td className="text-right tabular-nums">{r.mezza_giornata}</td>
                  <td className="text-right tabular-nums">{r.senza_glutine || '—'}</td>
                  <td className="text-right tabular-nums">{r.vegetariani || '—'}</td>
                  <td className="text-right tabular-nums">{r.in_bianco || '—'}</td>
                  <td className="text-right font-bold tabular-nums">{r.pranzo === 'pasta' ? daPreparare(r) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </Tabella>

          <h2 className="mt-8 mb-1 text-lg font-bold">Per tribù</h2>
          <p className="mb-3 text-sm text-ink-3">Quante porzioni preparare per ogni tribù, con le diete da tenere a parte.</p>
          <div className="grid gap-4 lg:grid-cols-2">
            {conPasta.map((f) => {
              const righe = dati.tribu.filter((t) => t.fascia === f.fascia)
              return (
                <div key={f.fascia} className="break-inside-avoid">
                  <div className="mb-1 flex items-baseline justify-between">
                    <h3 className="font-semibold">{f.fascia}</h3>
                    <span className="text-sm text-ink-3">{daPreparare(f)} porzioni</span>
                  </div>
                  <Tabella>
                    <thead><tr><th>Tribù</th><th className="text-right">Porzioni</th><th className="text-right">Senza glutine</th><th className="text-right">Veg.</th><th className="text-right">Bianco</th></tr></thead>
                    <tbody>
                      {righe.map((t) => (
                        <tr key={t.tribu}>
                          <td className="font-semibold">
                            <span className="inline-flex items-center gap-2">
                              {t.squadra && <span className="h-3 w-3 rounded-full" style={{ background: COLORI_SQUADRE[t.squadra]?.colore }} />}
                              {t.tribu}
                            </span>
                          </td>
                          <td className="text-right text-lg font-bold tabular-nums">{daPreparare(t)}</td>
                          <td className="text-right tabular-nums">{t.senza_glutine || '—'}</td>
                          <td className="text-right tabular-nums">{t.vegetariani || '—'}</td>
                          <td className="text-right tabular-nums">{t.in_bianco || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Tabella>
                </div>
              )
            })}
          </div>
          {dati.tribu.some((t) => t.tribu === 'Senza tribù') && (
            <p className="mt-2 text-xs text-ink-3">"Senza tribù": ragazzi iscritti che non sono ancora stati assegnati a una tribù.</p>
          )}

          <h2 className="mt-8 mb-2 text-lg font-bold">Allergie, intolleranze e diete</h2>
          {dati.esigenze.length === 0 ? (
            <Vuoto titolo="Nessuna esigenza alimentare segnalata" />
          ) : (
            <Tabella>
              <thead>
                <tr><th>Ragazzo</th><th>Fascia</th><th>Tribù</th><th>Dieta</th><th>Allergie</th><th>Intolleranze</th><th>Oggi</th></tr>
              </thead>
              <tbody>
                {dati.esigenze.map((e, n) => (
                  <tr key={n} className={appelloFatto && !e.presente ? 'opacity-50' : ''}>
                    <td className="font-semibold">{e.cognome} {e.nome}</td>
                    <td>{e.fascia}</td>
                    <td>{e.tribu ?? '—'}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {e.senza_glutine && <Etichetta tono="attesa">Senza glutine</Etichetta>}
                        {e.vegetariana && <Etichetta>Vegetariana</Etichetta>}
                        {e.in_bianco && <Etichetta tono="brand">In bianco</Etichetta>}
                        {!e.senza_glutine && !e.vegetariana && !e.in_bianco && '—'}
                      </div>
                    </td>
                    <td className="text-red-700 dark:text-red-300">{e.allergie || '—'}</td>
                    <td>{e.intolleranze || '—'}</td>
                    <td>{e.presente ? <Etichetta tono="ok">Presente</Etichetta> : <Etichetta>Non ancora</Etichetta>}</td>
                  </tr>
                ))}
              </tbody>
            </Tabella>
          )}
          <p className="mt-3 text-xs text-ink-3">Qui compaiono solo allergie, intolleranze e diete: le altre note sanitarie restano riservate a segreteria e don.</p>
        </>
      )}
    </>
  )
}
