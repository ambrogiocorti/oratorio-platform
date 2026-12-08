import { useState, type FormEvent } from 'react'
import { Avviso, Bottone, Campo } from '../components/ui'
import { SceltaTema } from '../components/SceltaTema'
import { supabase } from '../lib/supabase'
import { traduciErrore } from '../lib/errori'

type Modo = 'accedi' | 'registrati' | 'recupera'

export function Accesso() {
  const [modo, setModo] = useState<Modo>('accedi')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nome, setNome] = useState('')
  const [cognome, setCognome] = useState('')
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [messaggio, setMessaggio] = useState<string | null>(null)

  async function conGoogle() {
    setErrore(null)
    const { error } = await supabase!.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + import.meta.env.BASE_URL },
    })
    if (error) setErrore(traduciErrore(error.message))
  }

  async function invia(e: FormEvent) {
    e.preventDefault()
    setErrore(null)
    setMessaggio(null)
    setInvio(true)
    try {
      if (modo === 'accedi') {
        const { error } = await supabase!.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (modo === 'registrati') {
        const { data, error } = await supabase!.auth.signUp({
          email,
          password,
          options: { data: { nome, cognome }, emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
        })
        if (error) throw error
        if (!data.session) setMessaggio('Ti abbiamo mandato una email: apri il link per confermare l’indirizzo.')
      } else {
        const { error } = await supabase!.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}nuova-password`,
        })
        if (error) throw error
        setMessaggio('Se l’indirizzo è registrato, riceverai una email per scegliere una nuova password.')
      }
    } catch (err) {
      setErrore(traduciErrore((err as Error).message))
    } finally {
      setInvio(false)
    }
  }

  const titoli: Record<Modo, string> = {
    accedi: 'Accedi',
    registrati: 'Crea il tuo account',
    recupera: 'Recupera la password',
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* pannello identitario */}
      <div className="relative hidden overflow-hidden bg-brand p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/15">
            <svg viewBox="0 0 64 64" className="h-6 w-6" aria-hidden="true">
              <path d="M32 10v44M18 24h28" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
            </svg>
          </div>
          <span className="text-lg font-bold tracking-tight">Oratorio</span>
        </div>
        <div className="max-w-md">
          <p className="text-4xl font-bold leading-tight tracking-tight">
            Iscrizioni, presenze e vita dell’oratorio, in un solo posto.
          </p>
          <p className="mt-4 text-white/75">
            Comunità Pastorale Famiglia di Nazaret · Cernusco sul Naviglio
          </p>
        </div>
        {/* quattro colori delle squadre */}
        <div className="flex gap-2" aria-hidden="true">
          {['#dc2626', '#16a34a', '#eab308', '#2563eb'].map((c) => (
            <span key={c} className="h-1.5 w-12 rounded-full" style={{ background: c }} />
          ))}
        </div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-soft/20" />
        <div className="pointer-events-none absolute -right-8 top-1/3 h-40 w-40 rounded-full bg-accent/40 blur-2xl" />
      </div>

      {/* modulo */}
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex justify-end">
          <SceltaTema />
        </div>
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-2xl font-bold tracking-tight">{titoli[modo]}</h1>
          <p className="mt-1 text-sm text-ink-2">
            {modo === 'registrati'
              ? 'Un account per tutta la famiglia: potrai aggiungere i figli e iscriverli.'
              : modo === 'recupera'
                ? 'Inserisci l’email con cui ti sei registrato.'
                : 'Bentornato! Entra con il tuo account.'}
          </p>

          {modo !== 'recupera' && (
            <>
              <Bottone variante="secondario" className="mt-6 h-11 w-full" onClick={() => void conGoogle()} type="button">
                <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                  <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                </svg>
                Continua con Google
              </Bottone>
              <div className="my-6 flex items-center gap-3 text-xs text-ink-3">
                <span className="h-px flex-1 bg-line" /> oppure con email <span className="h-px flex-1 bg-line" />
              </div>
            </>
          )}

          <form onSubmit={invia} className="flex flex-col gap-4" noValidate={false}>
            {modo === 'registrati' && (
              <div className="grid grid-cols-2 gap-3">
                <Campo id="nome" etichetta="Nome" required value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="given-name" />
                <Campo id="cognome" etichetta="Cognome" required value={cognome} onChange={(e) => setCognome(e.target.value)} autoComplete="family-name" />
              </div>
            )}
            <Campo id="email" etichetta="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            {modo !== 'recupera' && (
              <Campo
                id="password"
                etichetta="Password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={modo === 'accedi' ? 'current-password' : 'new-password'}
                aiuto={modo === 'registrati' ? 'Almeno 8 caratteri.' : undefined}
              />
            )}
            {errore && <Avviso tipo="errore">{errore}</Avviso>}
            {messaggio && <Avviso tipo="ok">{messaggio}</Avviso>}
            <Bottone type="submit" disabled={invio} className="h-11">
              {invio ? 'Attendi…' : modo === 'accedi' ? 'Accedi' : modo === 'registrati' ? 'Crea account' : 'Invia email'}
            </Bottone>
          </form>

          <div className="mt-6 flex flex-col items-center gap-2 text-sm">
            {modo === 'accedi' && (
              <>
                <button className="text-brand-ink hover:underline" onClick={() => setModo('recupera')}>
                  Password dimenticata?
                </button>
                <p className="text-ink-2">
                  Non hai un account?{' '}
                  <button className="font-semibold text-brand-ink hover:underline" onClick={() => setModo('registrati')}>
                    Registrati
                  </button>
                </p>
              </>
            )}
            {modo !== 'accedi' && (
              <button className="text-brand-ink hover:underline" onClick={() => setModo('accedi')}>
                Torna all’accesso
              </button>
            )}
          </div>
        </div>
        <p className="text-center text-xs text-ink-3">
          I dati sono trattati dalla parrocchia secondo l’<a className="underline" href={`${import.meta.env.BASE_URL}privacy`}>informativa privacy</a>.
        </p>
      </div>
    </div>
  )
}
