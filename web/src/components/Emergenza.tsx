import { HeartPulse, MessageCircle, MessageSquare, Phone, Siren } from 'lucide-react'
import { useState } from 'react'
import { ok } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { DatiSanitari } from '../lib/tipi'
import { numeroWhatsApp } from '../lib/canali'
import { AreaTesto, Avviso, Bottone, Caricamento, Modale } from './ui'

type ContattoEmergenza = { nome: string; cognome: string; relazione: string; telefono: string; delegato_ritiro: boolean }
const RELAZIONI: Record<string, string> = { madre: 'Madre', padre: 'Padre', tutore: 'Tutore', delegato: 'Delegato' }

/**
 * Pulsante emergenza (segreteria e don): mostra subito i telefoni di genitori e delegati
 * con chiamata, SMS e WhatsApp. Ogni apertura resta nel registro.
 */
export function PulsanteEmergenza({ ragazzoId, nome, compatto }: { ragazzoId: string; nome: string; compatto?: boolean }) {
  const { permessi } = useSessione()
  const [aperto, setAperto] = useState(false)
  if (!permessi.has('emergenza.contatta')) return null
  return (
    <>
      <Bottone variante="testo" className={`h-9 text-accent ${compatto ? '!px-2' : ''}`} onClick={() => setAperto(true)} aria-label={`Emergenza: contatta la famiglia di ${nome}`}>
        <Siren className="h-4 w-4" /> {!compatto && 'Emergenza'}
      </Bottone>
      {aperto && <ModaleEmergenza ragazzoId={ragazzoId} nome={nome} onChiudi={() => setAperto(false)} />}
    </>
  )
}

function ModaleEmergenza({ ragazzoId, nome, onChiudi }: { ragazzoId: string; nome: string; onChiudi: () => void }) {
  const { permessi } = useSessione()
  const [motivo, setMotivo] = useState('')
  const [contatti, setContatti] = useState<ContattoEmergenza[] | null>(null)
  const [sanitari, setSanitari] = useState<DatiSanitari | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [attesa, setAttesa] = useState(false)

  async function apri() {
    setAttesa(true)
    try {
      const [c, s] = await Promise.all([
        supabase!.rpc('contatti_emergenza', { p_ragazzo: ragazzoId, p_motivo: motivo }),
        permessi.has('dati_sanitari.leggi')
          ? supabase!.from('ragazzi_dati_sanitari').select('*').eq('ragazzo_id', ragazzoId).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ])
      setContatti(ok(c) as ContattoEmergenza[])
      setSanitari(s.data as DatiSanitari | null)
    } catch (e) {
      setErrore(traduciErrore((e as Error).message))
    } finally {
      setAttesa(false)
    }
  }

  const messaggio = `Buongiorno, la contattiamo dall'oratorio per ${nome}${motivo.trim() ? `: ${motivo.trim()}` : ''}. Ci richiami appena può, grazie.`

  return (
    <Modale titolo={<span className="inline-flex items-center gap-2 text-accent"><Siren className="h-5 w-5" /> Emergenza: {nome}</span>} aperta onChiudi={onChiudi}>
      {errore && <div className="mb-4"><Avviso tipo="errore">{errore}</Avviso></div>}
      {!contatti ? (
        <div className="flex flex-col gap-4">
          <AreaTesto id="em" etichetta="Cosa è successo (facoltativo, resta nel registro)" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)}
            placeholder="es. febbre, caduta, si è fatto male" />
          {attesa ? <Caricamento /> : (
            <Bottone className="!bg-accent" onClick={() => void apri()}><Phone className="h-4 w-4" /> Mostra i numeri della famiglia</Bottone>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {sanitari && (sanitari.allergie || sanitari.farmaci || sanitari.note_sanitarie) && (
            <div className="rounded-xl border border-accent/30 bg-accent/8 p-4 text-sm">
              <div className="mb-1 flex items-center gap-2 font-semibold"><HeartPulse className="h-4 w-4 text-accent" /> Dati sanitari</div>
              {sanitari.allergie && <div><b>Allergie:</b> {sanitari.allergie}</div>}
              {sanitari.farmaci && <div><b>Farmaci:</b> {sanitari.farmaci}</div>}
              {sanitari.note_sanitarie && <div><b>Note:</b> {sanitari.note_sanitarie}</div>}
            </div>
          )}
          {contatti.length === 0 && <Avviso tipo="errore">La famiglia non ha lasciato numeri di telefono. Cerca i dati cartacei in segreteria.</Avviso>}
          <ul className="flex flex-col gap-3">
            {contatti.map((c, n) => {
              const tel = c.telefono.replace(/\s/g, '')
              return (
                <li key={n} className="rounded-xl border border-line p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold">{c.nome} {c.cognome}</span>
                    <span className="text-sm text-ink-3">{RELAZIONI[c.relazione] ?? c.relazione}</span>
                  </div>
                  <div className="mt-1 font-mono text-lg">{c.telefono}</div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <a href={`tel:${tel}`} className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-accent font-semibold text-white"><Phone className="h-4 w-4" /> Chiama</a>
                    <a href={`sms:${tel}?body=${encodeURIComponent(messaggio)}`} className="flex h-11 items-center justify-center gap-1.5 rounded-lg border border-line font-semibold"><MessageSquare className="h-4 w-4" /> SMS</a>
                    <a href={`https://wa.me/${numeroWhatsApp(c.telefono)}?text=${encodeURIComponent(messaggio)}`} target="_blank" rel="noreferrer"
                      className="flex h-11 items-center justify-center gap-1.5 rounded-lg border border-line font-semibold"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-ink-3">In caso di pericolo chiama prima il 112.</p>
        </div>
      )}
    </Modale>
  )
}
