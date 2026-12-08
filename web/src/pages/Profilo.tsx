import { useEffect, useState, type FormEvent } from 'react'
import { Avviso, Bottone, Campo, Scheda, Titolo } from '../components/ui'
import { SceltaTema } from '../components/SceltaTema'
import { MieiDati } from './Privacy'
import { traduciErrore } from '../lib/errori'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'

export function Profilo() {
  const { profilo, ricarica } = useSessione()
  const [dati, setDati] = useState({ nome: '', cognome: '', telefono: '' })
  const [esito, setEsito] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null)

  useEffect(() => {
    if (profilo) setDati({ nome: profilo.nome, cognome: profilo.cognome, telefono: profilo.telefono ?? '' })
  }, [profilo])

  async function salva(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!
      .from('profili')
      .update({ nome: dati.nome.trim(), cognome: dati.cognome.trim(), telefono: dati.telefono.trim() || null })
      .eq('id', profilo!.id)
    setEsito(error ? { tipo: 'errore', testo: traduciErrore(error.message) } : { tipo: 'ok', testo: 'Profilo salvato.' })
    if (!error) await ricarica()
  }

  return (
    <div className="max-w-lg">
      <Titolo sotto={profilo?.email}>Il mio profilo</Titolo>
      <Scheda>
        <form onSubmit={salva} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Campo id="pn" etichetta="Nome" value={dati.nome} onChange={(e) => setDati({ ...dati, nome: e.target.value })} />
            <Campo id="pc" etichetta="Cognome" value={dati.cognome} onChange={(e) => setDati({ ...dati, cognome: e.target.value })} />
          </div>
          <Campo id="pt" etichetta="Telefono" type="tel" value={dati.telefono} onChange={(e) => setDati({ ...dati, telefono: e.target.value })} />
          {esito && <Avviso tipo={esito.tipo}>{esito.testo}</Avviso>}
          <Bottone type="submit">Salva</Bottone>
        </form>
      </Scheda>
      <Scheda className="mt-4 flex items-center justify-between">
        <span className="font-medium">Tema</span>
        <SceltaTema />
      </Scheda>
      <MieiDati />
    </div>
  )
}
