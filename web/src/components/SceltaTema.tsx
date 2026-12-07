import { Monitor, Moon, Sun } from 'lucide-react'
import { useTema, type Tema } from '../lib/tema'

const OPZIONI: { valore: Tema; etichetta: string; Icona: typeof Sun }[] = [
  { valore: 'chiaro', etichetta: 'Chiaro', Icona: Sun },
  { valore: 'scuro', etichetta: 'Scuro', Icona: Moon },
  { valore: 'sistema', etichetta: 'Automatico', Icona: Monitor },
]

export function SceltaTema() {
  const { tema, setTema } = useTema()
  return (
    <div role="radiogroup" aria-label="Tema" className="inline-flex self-start rounded-lg border border-line bg-surface-2 p-0.5">
      {OPZIONI.map(({ valore, etichetta, Icona }) => (
        <button
          key={valore}
          role="radio"
          aria-checked={tema === valore}
          title={etichetta}
          onClick={() => setTema(valore)}
          className={`grid h-8 w-8 place-items-center rounded-md transition ${
            tema === valore ? 'bg-surface text-brand-ink shadow-sm' : 'text-ink-3 hover:text-ink'
          }`}
        >
          <Icona className="h-4 w-4" />
          <span className="sr-only">{etichetta}</span>
        </button>
      ))}
    </div>
  )
}
