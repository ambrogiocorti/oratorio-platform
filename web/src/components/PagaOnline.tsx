import { CreditCard } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ok, useCarica } from '../lib/dati'
import { caricaEstate } from '../lib/estate'
import { euro } from '../lib/formato'
import { supabase } from '../lib/supabase'
import { Avviso, Bottone, Scheda } from './ui'

/** Saldo dell'estate e, se attivi, pagamento online con carta (Stripe). */
export function SaldoEPagaOnline({ famigliaId }: { famigliaId: string }) {
  const [parametri] = useSearchParams()
  const [errore, setErrore] = useState<string | null>(null)
  const [attesa, setAttesa] = useState(false)
  const { dati } = useCarica(async () => {
    const e = await caricaEstate()
    if (!e.edizione) return null
    const [s, on] = await Promise.all([
      supabase!.rpc('saldo_famiglia', { p_famiglia: famigliaId, p_edizione: e.edizione.id }),
      supabase!.rpc('pagamenti_online_attivi'),
    ])
    const saldo = (ok(s) as { dovuto: number; pagato: number; da_pagare: number }[])[0]
    return { edizione: e.edizione, saldo, online: Boolean(on.data) }
  }, [famigliaId])
  if (!dati || !dati.saldo || Number(dati.saldo.dovuto) === 0) return null
  const daPagare = Number(dati.saldo.da_pagare)

  async function paga() {
    setAttesa(true); setErrore(null)
    const { data, error } = await supabase!.functions.invoke('crea-pagamento', { body: { famiglia_id: famigliaId, edizione_id: dati!.edizione.id } })
    setAttesa(false)
    if (error || !data?.url) return setErrore(data?.errore ?? 'Pagamento online non disponibile: puoi pagare in segreteria.')
    location.href = data.url
  }

  return (
    <Scheda className="mb-8">
      {parametri.get('pagamento') === 'ok' && <div className="mb-3"><Avviso tipo="ok">Pagamento ricevuto, grazie! Comparirà qui entro pochi minuti.</Avviso></div>}
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <div className="font-bold">{dati.edizione.nome}</div>
          <div className="text-sm text-ink-3">Totale {euro(Number(dati.saldo.dovuto))} · pagato {euro(Number(dati.saldo.pagato))}</div>
        </div>
        <div className={`text-xl font-bold ${daPagare > 0 ? 'text-accent' : 'text-emerald-600'}`}>{daPagare > 0 ? `Da pagare ${euro(daPagare)}` : 'Tutto pagato'}</div>
        {daPagare > 0 && dati.online && (
          <Bottone onClick={() => void paga()} disabled={attesa}><CreditCard className="h-4 w-4" /> {attesa ? 'Un attimo…' : 'Paga online'}</Bottone>
        )}
      </div>
      {daPagare > 0 && !dati.online && <p className="mt-2 text-sm text-ink-3">Si paga in segreteria: contanti, carta, bonifico o Satispay.</p>}
      {errore && <div className="mt-3"><Avviso tipo="errore">{errore}</Avviso></div>}
    </Scheda>
  )
}
