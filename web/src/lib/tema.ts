import { useCallback, useEffect, useState } from 'react'

export type Tema = 'chiaro' | 'scuro' | 'sistema'

function scuroAttivo(t: Tema) {
  return t === 'scuro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches)
}

export function useTema() {
  const [tema, setTemaState] = useState<Tema>(() => (localStorage.getItem('tema') as Tema) || 'sistema')

  useEffect(() => {
    const applica = () => document.documentElement.classList.toggle('dark', scuroAttivo(tema))
    applica()
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', applica)
    return () => mq.removeEventListener('change', applica)
  }, [tema])

  const setTema = useCallback((t: Tema) => {
    if (t === 'sistema') localStorage.removeItem('tema')
    else localStorage.setItem('tema', t)
    setTemaState(t)
  }, [])

  return { tema, setTema }
}
