import { useCallback, useEffect, useRef, useState } from 'react'
import { traduciErrore } from './errori'

/**
 * Carica dati asincroni e permette di ricaricarli.
 * `fn` deve lanciare un errore (o restituire { error }) in caso di problemi.
 */
export function useCarica<T>(fn: () => Promise<T>, dipendenze: unknown[]) {
  const [dati, setDati] = useState<T | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [caricamento, setCaricamento] = useState(true)
  const ultimo = useRef(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const esegui = useCallback(fn, dipendenze)

  const ricarica = useCallback(async () => {
    const id = ++ultimo.current
    setCaricamento(true)
    try {
      const r = await esegui()
      if (id === ultimo.current) {
        setDati(r)
        setErrore(null)
      }
    } catch (e) {
      if (id === ultimo.current) setErrore(traduciErrore((e as Error).message))
    } finally {
      if (id === ultimo.current) setCaricamento(false)
    }
  }, [esegui])

  useEffect(() => {
    void ricarica()
  }, [ricarica])

  return { dati, errore, caricamento, ricarica, setDati }
}

/** Estrae i dati da una risposta Supabase o lancia l'errore. */
export function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}
