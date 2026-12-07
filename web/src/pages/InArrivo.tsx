import { Scheda, Titolo } from '../components/ui'
import type { VoceMenu } from '../lib/menu'

export function InArrivo({ voce }: { voce: VoceMenu }) {
  return (
    <>
      <Titolo>{voce.etichetta}</Titolo>
      <Scheda className="text-ink-2">
        Questa sezione arriva con la tappa <strong className="text-ink">{voce.inArrivo}</strong> del piano di lavoro.
      </Scheda>
    </>
  )
}
