import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { Icona } from '../components/Icona'
import { Scheda, Titolo } from '../components/ui'
import { vociVisibili } from '../lib/menu'
import { useSessione } from '../lib/sessione'

function saluto(ora = new Date().getHours()) {
  if (ora < 13) return 'Buongiorno'
  if (ora < 18) return 'Buon pomeriggio'
  return 'Buonasera'
}

export function Home() {
  const { profilo, permessi, famigliaId } = useSessione()
  const sezioni = vociVisibili(permessi, famigliaId !== null).filter((v) => v.percorso !== '/')
  const staff = permessi.size > 0

  return (
    <>
      <Titolo sotto={staff ? 'Ecco le sezioni a cui hai accesso.' : 'Benvenuto nella piattaforma dell’oratorio.'}>
        {saluto()}
        {profilo?.nome ? `, ${profilo.nome}` : ''}
      </Titolo>

      {!famigliaId && (
        <Scheda className="mb-6 border-brand-ink/25 bg-brand-tint">
          <h2 className="text-lg font-bold">Sei un genitore?</h2>
          <p className="mt-1 text-ink-2">
            Crea il profilo della tua famiglia per aggiungere i figli e iscriverli all’oratorio estivo e al catechismo.
          </p>
          <Link to="/famiglia" className="mt-4 inline-flex items-center gap-2 font-semibold text-brand-ink hover:underline">
            Crea la famiglia <ArrowRight className="h-4 w-4" />
          </Link>
        </Scheda>
      )}

      {sezioni.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sezioni.map((s) => (
            <Link
              key={s.percorso}
              to={s.percorso}
              className="group flex items-start gap-4 rounded-xl border border-line bg-surface p-5 transition hover:border-brand-ink/40 hover:shadow-sm"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-tint text-brand-ink">
                <Icona nome={s.icona} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{s.etichetta}</span>
                <span className="block text-sm text-ink-3">{s.inArrivo ? `In arrivo (${s.inArrivo})` : 'Apri'}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
