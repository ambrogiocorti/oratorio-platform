import { useEffect, useState, type FormEvent } from 'react'
import { Avviso, Bottone, Campo, Scheda, Titolo } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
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
      {oratorio && <CanaliEPasti oratorioId={oratorio.id} />}
    </div>
  )
}

type Contatti = {
  telefono_segreteria: string | null
  whatsapp_segreteria: string | null
  email_segreteria: string | null
  canale_whatsapp: string | null
  canale_telegram: string | null
  bianco_entro: string
  ente_nome: string | null
  ente_codice_fiscale: string | null
  ente_indirizzo: string | null
  privacy_email: string | null
}
type CampoTesto = Exclude<keyof Contatti, 'bianco_entro'>
const CAMPI_ENTE: { chiave: CampoTesto; etichetta: string; tipo: string; aiuto?: string }[] = [
  { chiave: 'ente_nome', etichetta: 'Ente (intestazione di attestazioni e moduli)', tipo: 'text', aiuto: 'es. Parrocchia Santa Maria Assunta' },
  { chiave: 'ente_codice_fiscale', etichetta: 'Codice fiscale dell’ente', tipo: 'text' },
  { chiave: 'ente_indirizzo', etichetta: 'Indirizzo', tipo: 'text' },
  { chiave: 'privacy_email', etichetta: 'Email per la privacy', tipo: 'email', aiuto: 'Compare nell’informativa come contatto del titolare' },
]
const CAMPI_CANALI: { chiave: CampoTesto; etichetta: string; tipo: string; aiuto?: string }[] = [
  { chiave: 'telefono_segreteria', etichetta: 'Telefono della segreteria', tipo: 'tel' },
  { chiave: 'whatsapp_segreteria', etichetta: 'WhatsApp Business della segreteria', tipo: 'tel', aiuto: 'Il numero fisso usato con WhatsApp Business, con il prefisso (es. +39 02 1234567)' },
  { chiave: 'email_segreteria', etichetta: 'Email della segreteria', tipo: 'email' },
  { chiave: 'canale_whatsapp', etichetta: 'Link al canale WhatsApp', tipo: 'url', aiuto: 'Inizia con https://whatsapp.com/channel/…' },
  { chiave: 'canale_telegram', etichetta: 'Link al canale Telegram', tipo: 'url', aiuto: 'Inizia con https://t.me/…' },
]

function CanaliEPasti({ oratorioId }: { oratorioId: string }) {
  const { dati, setDati, errore } = useCarica(
    async () => ok(await supabase!.from('oratori')
      .select('telefono_segreteria, whatsapp_segreteria, email_segreteria, canale_whatsapp, canale_telegram, bianco_entro, ente_nome, ente_codice_fiscale, ente_indirizzo, privacy_email')
      .eq('id', oratorioId).single()) as Contatti,
    [oratorioId],
  )
  const [esito, setEsito] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null)
  if (errore) return <div className="mt-6"><Avviso tipo="errore">{errore}</Avviso></div>
  if (!dati) return null
  async function salva(e: FormEvent) {
    e.preventDefault()
    const riga = Object.fromEntries([...CAMPI_CANALI, ...CAMPI_ENTE].map((c) => [c.chiave, dati![c.chiave]?.trim() || null]))
    const { error } = await supabase!.from('oratori').update({ ...riga, bianco_entro: dati!.bianco_entro }).eq('id', oratorioId)
    setEsito(error ? { tipo: 'errore', testo: traduciErrore(error.message) } : { tipo: 'ok', testo: 'Salvato.' })
  }
  return (
    <form onSubmit={salva}>
      <Scheda className="mt-6">
        <h2 className="font-bold">Contatti e canali</h2>
        <p className="mt-1 text-sm text-ink-3">Compaiono in bacheca, così le famiglie sanno dove seguire l’oratorio e come scrivere alla segreteria.</p>
        <div className="mt-5 grid gap-4">
          {CAMPI_CANALI.map((c) => (
            <Campo key={c.chiave} id={c.chiave} etichetta={c.etichetta} type={c.tipo} aiuto={c.aiuto} value={dati[c.chiave] ?? ''}
              onChange={(e) => setDati({ ...dati, [c.chiave]: e.target.value })} />
          ))}
        </div>
        <h2 className="mt-8 font-bold">Dati dell’ente</h2>
        <p className="mt-1 text-sm text-ink-3">Compaiono sulle attestazioni di spesa per il bonus INPS e sulle copie dei moduli firmati.</p>
        <div className="mt-4 grid gap-4">
          {CAMPI_ENTE.map((c) => (
            <Campo key={c.chiave} id={c.chiave} etichetta={c.etichetta} type={c.tipo} aiuto={c.aiuto} value={dati[c.chiave] ?? ''}
              onChange={(e) => setDati({ ...dati, [c.chiave]: e.target.value })} />
          ))}
        </div>
        <h2 className="mt-8 font-bold">Pasto in bianco</h2>
        <p className="mt-1 text-sm text-ink-3">I genitori possono chiedere il pasto in bianco per il giorno stesso fino a quest’ora. Per i giorni successivi sempre.</p>
        <div className="mt-4 max-w-40">
          <Campo id="bianco_entro" etichetta="Entro le ore" type="time" required value={dati.bianco_entro.slice(0, 5)}
            onChange={(e) => setDati({ ...dati, bianco_entro: e.target.value })} />
        </div>
        {esito && <div className="mt-4"><Avviso tipo={esito.tipo}>{esito.testo}</Avviso></div>}
        <div className="mt-5"><Bottone type="submit">Salva</Bottone></div>
      </Scheda>
    </form>
  )
}
