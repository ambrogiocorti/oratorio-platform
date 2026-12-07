import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { Caricamento } from './components/ui'
import { MENU } from './lib/menu'
import { puo } from './lib/permessi'
import { ProviderSessione, useSessione } from './lib/sessione'
import { supabase } from './lib/supabase'
import { Accesso } from './pages/Accesso'
import { Configura } from './pages/Configura'
import { Famiglia } from './pages/Famiglia'
import { Home } from './pages/Home'
import { Impostazioni } from './pages/Impostazioni'
import { InArrivo } from './pages/InArrivo'
import { NuovaPassword } from './pages/NuovaPassword'
import { Profilo } from './pages/Profilo'
import { Ruoli } from './pages/Ruoli'

const PAGINE: Record<string, () => React.JSX.Element> = {
  '/famiglia': Famiglia,
  '/ruoli': Ruoli,
  '/impostazioni': Impostazioni,
}

function Rotte() {
  const { caricamento, sessione, permessi } = useSessione()
  if (caricamento) return <Caricamento />
  if (!sessione) return <Accesso />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="profilo" element={<Profilo />} />
        <Route path="nuova-password" element={<NuovaPassword />} />
        {MENU.filter((v) => v.percorso !== '/').map((v) => {
          // la famiglia è sempre raggiungibile (serve per crearla)
          const consentita = v.soloFamiglia || puo(permessi, v.permessi)
          const Pagina = PAGINE[v.percorso]
          return (
            <Route
              key={v.percorso}
              path={v.percorso.slice(1)}
              element={!consentita ? <Navigate to="/" replace /> : Pagina ? <Pagina /> : <InArrivo voce={v} />}
            />
          )
        })}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  if (!supabase) return <Configura />
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <ProviderSessione>
        <Rotte />
      </ProviderSessione>
    </BrowserRouter>
  )
}
