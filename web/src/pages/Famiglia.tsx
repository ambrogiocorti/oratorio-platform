import { useEffect, useState, type FormEvent } from 'react'
import { Avviso, Bottone, Campo, Scheda, Titolo } from '../components/ui'
import { traduciErrore } from '../lib/errori'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'

type Ragazzo = { id: string; nome: string; cognome: string; classe: number | null }

function nomeClasse(c: number | null) {
  if (!c) return '—'
  return c <= 5 ? `${c}ª elementare` : `${c - 5}ª media`
}

export function Famiglia() {
  const { profilo, famigliaId, ricarica } = useSessione()
  const [nomeFamiglia, setNomeFamiglia] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const [famiglia, setFamiglia] = useState<{ nome: string } | null>(null)
  const [ragazzi, setRagazzi] = useState<Ragazzo[]>([])

  useEffect(() => {
    if (profilo?.cognome) setNomeFamiglia(`Famiglia ${profilo.cognome}`)
  }, [profilo?.cognome])

  useEffect(() => {
    if (!famigliaId) return
    void supabase!.from('famiglie').select('nome').eq('id', famigliaId).maybeSingle().then(({ data }) => setFamiglia(data))
    void supabase!
      .from('ragazzi')
      .select('id, nome, cognome, classe')
      .eq('famiglia_id', famigliaId)
      .order('data_nascita')
      .then(({ data }) => setRagazzi(data ?? []))
  }, [famigliaId])

  async function crea(e: FormEvent) {
    e.preventDefault()
    setErrore(null)
    const { error } = await supabase!.rpc('crea_mia_famiglia', { p_nome: nomeFamiglia.trim() })
    if (error) setErrore(traduciErrore(error.message))
    else await ricarica()
  }

  if (!famigliaId)
    return (
      <div className="max-w-lg">
        <Titolo sotto="Un solo profilo per tutta la famiglia: più avanti potrai collegare anche l’altro genitore.">
          Crea la tua famiglia
        </Titolo>
        <Scheda>
          <form onSubmit={crea} className="flex flex-col gap-4">
            <Campo id="nf" etichetta="Nome della famiglia" required value={nomeFamiglia}
              onChange={(e) => setNomeFamiglia(e.target.value)} placeholder="Famiglia Rossi" />
            {errore && <Avviso tipo="errore">{errore}</Avviso>}
            <Bottone type="submit" disabled={!nomeFamiglia.trim()}>Crea famiglia</Bottone>
          </form>
        </Scheda>
      </div>
    )

  return (
    <>
      <Titolo sotto="I tuoi figli e i dati della famiglia.">{famiglia?.nome ?? 'La mia famiglia'}</Titolo>
      <Scheda>
        <h2 className="font-bold">Figli</h2>
        {ragazzi.length === 0 ? (
          <p className="mt-2 text-ink-2">
            Nessun figlio inserito. L’inserimento dei figli e l’iscrizione all’estivo arrivano con la prossima tappa (M1).
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {ragazzi.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-3">
                <span className="font-medium">{r.nome} {r.cognome}</span>
                <span className="text-sm text-ink-3">{nomeClasse(r.classe)}</span>
              </li>
            ))}
          </ul>
        )}
      </Scheda>
    </>
  )
}
