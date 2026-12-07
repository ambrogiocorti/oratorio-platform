import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { applicaColori } from './colori'
import { supabase } from './supabase'

export type Profilo = {
  id: string
  oratorio_id: string
  nome: string
  cognome: string
  telefono: string | null
  email: string | null
}

export type Oratorio = {
  id: string
  nome: string
  colore_primario: string
  colore_accento: string
  colore_secondario: string
}

type StatoSessione = {
  caricamento: boolean
  sessione: Session | null
  profilo: Profilo | null
  oratorio: Oratorio | null
  permessi: ReadonlySet<string>
  famigliaId: string | null
  ricarica: () => Promise<void>
  esci: () => Promise<void>
}

const Contesto = createContext<StatoSessione | null>(null)

export function ProviderSessione({ children }: { children: ReactNode }) {
  const [caricamento, setCaricamento] = useState(true)
  const [sessione, setSessione] = useState<Session | null>(null)
  const [profilo, setProfilo] = useState<Profilo | null>(null)
  const [oratorio, setOratorio] = useState<Oratorio | null>(null)
  const [permessi, setPermessi] = useState<ReadonlySet<string>>(new Set())
  const [famigliaId, setFamigliaId] = useState<string | null>(null)

  const caricaDati = useCallback(async (s: Session | null) => {
    if (!supabase || !s) {
      setProfilo(null)
      setOratorio(null)
      setPermessi(new Set())
      setFamigliaId(null)
      return
    }
    const uid = s.user.id
    const [p, perm, fam] = await Promise.all([
      supabase.from('profili').select('id, oratorio_id, nome, cognome, telefono, email').eq('id', uid).maybeSingle(),
      supabase.rpc('miei_permessi'),
      supabase.from('famiglie_account').select('famiglia_id').eq('profilo_id', uid).maybeSingle(),
    ])
    setProfilo(p.data)
    setPermessi(new Set(((perm.data as string[] | null) ?? []).map(String)))
    setFamigliaId(fam.data?.famiglia_id ?? null)
    if (p.data) {
      const o = await supabase
        .from('oratori')
        .select('id, nome, colore_primario, colore_accento, colore_secondario')
        .eq('id', p.data.oratorio_id)
        .maybeSingle()
      setOratorio(o.data)
      if (o.data)
        applicaColori({
          primario: o.data.colore_primario,
          accento: o.data.colore_accento,
          secondario: o.data.colore_secondario,
        })
    }
  }, [])

  useEffect(() => {
    if (!supabase) {
      setCaricamento(false)
      return
    }
    let attivo = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!attivo) return
      setSessione(data.session)
      await caricaDati(data.session)
      if (attivo) setCaricamento(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      setSessione(s)
      // evita chiamate al DB dentro il callback (raccomandazione di supabase-js)
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED')
        setTimeout(() => void caricaDati(s), 0)
    })
    return () => {
      attivo = false
      sub.subscription.unsubscribe()
    }
  }, [caricaDati])

  const valore = useMemo<StatoSessione>(
    () => ({
      caricamento,
      sessione,
      profilo,
      oratorio,
      permessi,
      famigliaId,
      ricarica: () => caricaDati(sessione),
      esci: async () => {
        await supabase?.auth.signOut()
      },
    }),
    [caricamento, sessione, profilo, oratorio, permessi, famigliaId, caricaDati],
  )

  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}

export function useSessione() {
  const c = useContext(Contesto)
  if (!c) throw new Error('useSessione fuori da ProviderSessione')
  return c
}
