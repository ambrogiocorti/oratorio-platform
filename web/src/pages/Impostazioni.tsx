import { useEffect, useState } from 'react'
import { Avviso, Bottone, Scheda, Titolo } from '../components/ui'
import { applicaColori, COLORI_PREDEFINITI, hexValido, testoBiancoLeggibile, type ColoriOratorio } from '../lib/colori'
import { traduciErrore } from '../lib/errori'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'

const CAMPI: { chiave: keyof ColoriOratorio; etichetta: string; uso: string }[] = [
  { chiave: 'primario', etichetta: 'Colore principale', uso: 'Pulsanti, barra, elementi attivi' },
  { chiave: 'accento', etichetta: 'Colore di accento', uso: 'Avvisi importanti, azioni delicate' },
  { chiave: 'secondario', etichetta: 'Colore secondario', uso: 'Sfondi e decorazioni leggere' },
]

export function Impostazioni() {
  const { oratorio, ricarica } = useSessione()
  const [colori, setColori] = useState<ColoriOratorio>(COLORI_PREDEFINITI)
  const [esito, setEsito] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null)

  useEffect(() => {
    if (oratorio)
      setColori({ primario: oratorio.colore_primario, accento: oratorio.colore_accento, secondario: oratorio.colore_secondario })
  }, [oratorio])

  // anteprima dal vivo; uscendo senza salvare si torna ai colori salvati
  useEffect(() => applicaColori(colori), [colori])
  useEffect(
    () => () => {
      if (oratorio)
        applicaColori({ primario: oratorio.colore_primario, accento: oratorio.colore_accento, secondario: oratorio.colore_secondario })
    },
    [oratorio],
  )

  async function salva() {
    const { error } = await supabase!
      .from('oratori')
      .update({ colore_primario: colori.primario, colore_accento: colori.accento, colore_secondario: colori.secondario })
      .eq('id', oratorio!.id)
    setEsito(error ? { tipo: 'errore', testo: traduciErrore(error.message) } : { tipo: 'ok', testo: 'Colori salvati per tutti.' })
    if (!error) await ricarica()
  }

  const illeggibile = !testoBiancoLeggibile(colori.primario)

  return (
    <div className="max-w-2xl">
      <Titolo sotto={oratorio?.nome}>Impostazioni</Titolo>
      <Scheda>
        <h2 className="font-bold">Colori</h2>
        <p className="mt-1 text-sm text-ink-3">Di partenza sono quelli del logo dell’Oratorio Sacer. Le modifiche si vedono subito in anteprima.</p>
        <div className="mt-5 flex flex-col gap-4">
          {CAMPI.map(({ chiave, etichetta, uso }) => (
            <div key={chiave} className="flex items-center gap-4">
              <input type="color" aria-label={etichetta} value={colori[chiave]}
                onChange={(e) => setColori({ ...colori, [chiave]: e.target.value.toUpperCase() })}
                className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-surface p-1" />
              <div className="flex-1">
                <div className="font-medium">{etichetta}</div>
                <div className="text-sm text-ink-3">{uso}</div>
              </div>
              <input value={colori[chiave]} maxLength={7}
                onChange={(e) => setColori({ ...colori, [chiave]: e.target.value })}
                className={`h-9 w-24 rounded-lg border bg-surface px-2 font-mono text-sm ${hexValido(colori[chiave]) ? 'border-line' : 'border-accent'}`} />
            </div>
          ))}
        </div>
        {illeggibile && (
          <div className="mt-4"><Avviso tipo="errore">Il colore principale è troppo chiaro: il testo bianco dei pulsanti sarebbe difficile da leggere.</Avviso></div>
        )}
        {esito && <div className="mt-4"><Avviso tipo={esito.tipo}>{esito.testo}</Avviso></div>}
        <div className="mt-5 flex gap-3">
          <Bottone onClick={() => void salva()} disabled={!CAMPI.every((c) => hexValido(colori[c.chiave]))}>Salva colori</Bottone>
          <Bottone variante="secondario" onClick={() => setColori(COLORI_PREDEFINITI)}>Ripristina originali</Bottone>
        </div>
      </Scheda>
    </div>
  )
}
