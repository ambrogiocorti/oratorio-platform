import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { Caricamento } from './components/ui'
import { MENU } from './lib/menu'
import { puo } from './lib/permessi'
import { ProviderSessione, useSessione } from './lib/sessione'
import { supabase } from './lib/supabase'
import { Accesso } from './pages/Accesso'
import { Animatori, Candidatura } from './pages/Animatori'
import { Estate } from './pages/Estate'
import { Configura } from './pages/Configura'
import { Famiglia } from './pages/Famiglia'
import { Home } from './pages/Home'
import { Impostazioni } from './pages/Impostazioni'
import { InArrivo } from './pages/InArrivo'
import { Iscrizione } from './pages/Iscrizione'
import { NuovaPassword } from './pages/NuovaPassword'
import { Pasti } from './pages/Pasti'
import { ElenchiGiorno, Presenze } from './pages/Presenze'
import { Profilo } from './pages/Profilo'
import { PaginaIncarichi, Ruoli } from './pages/Ruoli'
import { Segreteria } from './pages/Segreteria'
import { Ricevuta, Tessere } from './pages/Stampe'
import { Pagamenti } from './pages/Pagamenti'
import { Tribu } from './pages/Tribu'
import { BarCassa, BarFamiglia, BarListino, BarRicariche } from './pages/Bar'
import { Classifica } from './pages/Classifica'
import { Bacheca, GestioneAvvisi } from './pages/Bacheca'
import { PastoBianco } from './pages/PastoBianco'
import { CopiaModulo, GestioneModuli, ModuliFamiglia } from './pages/Moduli'
import { Attestazione } from './pages/Attestazione'
import { Formazione, MioCalendario, NoteAnimatori } from './pages/Staff'
import { Informativa, RichiestePrivacy } from './pages/Privacy'
import { FaiIlVolontario, GestioneSondaggi, OggettiSmarriti, Sondaggi, TurniVolontari } from './pages/Comunita'
import { CatechismoFamiglia, CatechismoGruppi, Eventi, MioGruppo } from './pages/Catechismo'

const PAGINE: Record<string, () => React.JSX.Element | null> = {
  '/famiglia': Famiglia,
  '/iscrizione': Iscrizione,
  '/estate': Estate,
  '/iscrizioni': Segreteria,
  '/animatori': Animatori,
  '/tribu': Tribu,
  '/presenze': Presenze,
  '/pasti': Pasti,
  '/elenchi': ElenchiGiorno,
  '/pagamenti': Pagamenti,
  '/tessere': Tessere,
  '/incarichi': PaginaIncarichi,
  '/candidatura': Candidatura,
  '/ruoli': Ruoli,
  '/impostazioni': Impostazioni,
  '/classifica': Classifica,
  '/bacheca': Bacheca,
  '/avvisi': GestioneAvvisi,
  '/pasto-bianco': PastoBianco,
  '/moduli': GestioneModuli,
  '/moduli-famiglia': ModuliFamiglia,
  '/smarriti': OggettiSmarriti,
  '/sondaggi': Sondaggi,
  '/volontario': FaiIlVolontario,
  '/sondaggi-gestione': GestioneSondaggi,
  '/calendario': MioCalendario,
  '/formazione': Formazione,
  '/volontari': TurniVolontari,
  '/note-animatori': NoteAnimatori,
  '/richieste-privacy': RichiestePrivacy,
  '/bar': BarCassa,
  '/bar/ricariche': BarRicariche,
  '/bar/listino': BarListino,
  '/bar-famiglia': BarFamiglia,
  '/catechismo': CatechismoGruppi,
  '/eventi': Eventi,
  '/mio-gruppo': MioGruppo,
  '/catechismo-famiglia': CatechismoFamiglia,
}

function Rotte() {
  const { caricamento, sessione, permessi } = useSessione()
  if (caricamento) return <Caricamento />
  // l'informativa si legge anche senza accesso
  if (!sessione) return (
    <Routes>
      <Route path="privacy" element={<Informativa />} />
      <Route path="*" element={<Accesso />} />
    </Routes>
  )

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="profilo" element={<Profilo />} />
        <Route path="privacy" element={<Informativa />} />
        <Route path="nuova-password" element={<NuovaPassword />} />
        {/* stampabili: la ricevuta la vede chi può leggere il pagamento (famiglia o segreteria, via RLS) */}
        <Route path="ricevuta/:id" element={<Ricevuta />} />
        {/* copia del modulo firmato e attestazione spese: anche qui decide la RLS */}
        <Route path="modulo/:id" element={<CopiaModulo />} />
        <Route path="attestazione/:famigliaId/:anno" element={<Attestazione />} />
        {MENU.filter((v) => v.percorso !== '/').map((v) => {
          // la famiglia e la candidatura sono sempre raggiungibili
          const consentita = v.soloFamiglia || v.nascostaAlloStaff || puo(permessi, v.permessi)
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
