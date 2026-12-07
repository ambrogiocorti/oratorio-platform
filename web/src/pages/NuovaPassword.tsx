import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Avviso, Bottone, Campo, Scheda, Titolo } from '../components/ui'
import { traduciErrore } from '../lib/errori'
import { supabase } from '../lib/supabase'

export function NuovaPassword() {
  const [password, setPassword] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const naviga = useNavigate()

  async function invia(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.auth.updateUser({ password })
    if (error) setErrore(traduciErrore(error.message))
    else naviga('/')
  }

  return (
    <div className="mx-auto max-w-md">
      <Titolo>Nuova password</Titolo>
      <Scheda>
        <form onSubmit={invia} className="flex flex-col gap-4">
          <Campo id="np" etichetta="Nuova password" type="password" minLength={8} required value={password}
            onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          {errore && <Avviso tipo="errore">{errore}</Avviso>}
          <Bottone type="submit">Salva</Bottone>
        </form>
      </Scheda>
    </div>
  )
}
