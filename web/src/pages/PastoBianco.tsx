import { Clock, Soup } from 'lucide-react'
import { useState } from 'react'
import { Avviso, Caricamento, Scheda, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate } from '../lib/estate'
import { data } from '../lib/formato'
import { giorniPrenotabili } from '../lib/pasti'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { Iscrizione, IscrizioneSettimana, Ragazzo } from '../lib/tipi'

async function carica(famigliaId: string) {
  const estate = await caricaEstate()
  const ragazzi = ok(await supabase!.from('ragazzi').select('*').eq('famiglia_id', famigliaId).order('data_nascita')) as Ragazzo[]
  const ids = ragazzi.map((r) => r.id)
  if (!estate.edizione || ids.length === 0) return { estate, ragazzi, iscrizioni: [], settimane: [], bianco: [], entro: '09:30' }
  const isc = ok(await supabase!.from('iscrizioni').select('*').eq('edizione_id', estate.edizione.id).in('ragazzo_id', ids).eq('stato', 'confermata')) as Iscrizione[]
  const [s, b, e] = await Promise.all([
    isc.length ? supabase!.from('iscrizioni_settimane').select('*').in('iscrizione_id', isc.map((i) => i.id)).eq('stato', 'confermata') : Promise.resolve({ data: [], error: null }),
    supabase!.from('pasti_bianco').select('ragazzo_id, data').in('ragazzo_id', ids),
    supabase!.rpc('bianco_entro'),
  ])
  return {
    estate, ragazzi, iscrizioni: isc,
    settimane: ok(s) as IscrizioneSettimana[],
    bianco: ok(b) as { ragazzo_id: string; data: string }[],
    entro: String(ok(e) ?? '09:30').slice(0, 5),
  }
}

/** Il genitore chiede il pasto in bianco giorno per giorno, entro l'orario fissato dal don. */
export function PastoBianco() {
  const { famigliaId } = useSessione()
  const { dati, errore, ricarica } = useCarica(() => carica(famigliaId!), [famigliaId])
  const [erroreAzione, setErroreAzione] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />

  async function cambia(ragazzoId: string, giorno: string, attivo: boolean) {
    setErroreAzione(null)
    const { error } = attivo
      ? await supabase!.from('pasti_bianco').delete().eq('ragazzo_id', ragazzoId).eq('data', giorno)
      : await supabase!.from('pasti_bianco').insert({ ragazzo_id: ragazzoId, data: giorno })
    if (error) setErroreAzione(traduciErrore(error.message))
    await ricarica()
  }

  const figli = dati.ragazzi
    .map((r) => {
      const isc = dati.iscrizioni.find((i) => i.ragazzo_id === r.id)
      const fascia = dati.estate.fasce.find((f) => f.id === isc?.fascia_id)
      if (!isc || fascia?.pranzo !== 'pasta') return null
      const settimane = dati.settimane
        .filter((x) => x.iscrizione_id === isc.id && !x.mezza_giornata)
        .map((x) => dati.estate.settimane.find((s) => s.id === x.settimana_id))
        .filter((s) => !!s)
      return { ragazzo: r, giorni: giorniPrenotabili(settimane, dati.entro) }
    })
    .filter((x) => x && x.giorni.length > 0) as { ragazzo: Ragazzo; giorni: { data: string; modificabile: boolean }[] }[]

  return (
    <div className="max-w-3xl">
      <Titolo sotto={<span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" /> Per oggi si può chiedere entro le {dati.entro}; per i giorni successivi quando vuoi.</span>}>
        Pasto in bianco
      </Titolo>
      {erroreAzione && <div className="mb-4"><Avviso tipo="errore">{erroreAzione}</Avviso></div>}
      {figli.length === 0 ? (
        <Vuoto titolo="Nessun pranzo da prenotare">
          Il pasto in bianco si chiede per i figli con l’iscrizione confermata, a giornata intera, nelle fasce che pranzano in oratorio.
        </Vuoto>
      ) : (
        <div className="flex flex-col gap-5">
          {figli.map(({ ragazzo, giorni }) => (
            <Scheda key={ragazzo.id}>
              <h2 className="mb-3 font-bold">{ragazzo.nome}</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {giorni.map((g) => {
                  const attivo = dati.bianco.some((b) => b.ragazzo_id === ragazzo.id && b.data === g.data)
                  return (
                    <button key={g.data} disabled={!g.modificabile} onClick={() => void cambia(ragazzo.id, g.data, attivo)}
                      aria-pressed={attivo}
                      className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        attivo ? 'border-brand-ink bg-brand-tint text-brand-ink' : 'border-line hover:bg-surface-2'}`}>
                      <span className="text-sm font-semibold capitalize">{data(g.data, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                      <span className="inline-flex items-center gap-1 text-xs">{attivo ? <><Soup className="h-3 w-3" /> in bianco</> : 'normale'}</span>
                    </button>
                  )
                })}
              </div>
            </Scheda>
          ))}
        </div>
      )}
    </div>
  )
}
