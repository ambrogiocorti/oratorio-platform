import { ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { menuRaggruppato, type VoceMenu } from '../lib/menu'
import { useSessione } from '../lib/sessione'
import { Icona } from './Icona'
import { SceltaTema } from './SceltaTema'

function Marchio() {
  return (
    <NavLink to="/" className="flex shrink-0 items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand">
        <svg viewBox="0 0 64 64" className="h-5 w-5" aria-hidden="true">
          <path d="M32 10v44M18 24h28" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="text-[15px] font-bold tracking-tight text-ink">Oratorio</div>
        <div className="text-xs text-ink-3">Cernusco sul Naviglio</div>
      </div>
    </NavLink>
  )
}

function Presto() {
  return <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-ink-3 uppercase">presto</span>
}

function Voce({ v, onClick }: { v: VoceMenu; onClick?: () => void }) {
  return (
    <NavLink
      to={v.percorso}
      end={v.percorso === '/'}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium whitespace-nowrap transition ${
          isActive ? 'bg-brand-tint text-brand-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
        }`
      }
    >
      <Icona nome={v.icona} className="h-[18px] w-[18px] shrink-0" />
      <span className="flex-1">{v.etichetta}</span>
      {v.inArrivo && <Presto />}
    </NavLink>
  )
}

/** Chiude un menu a tendina cliccando fuori o premendo Esc. */
function useChiudiFuori(aperto: boolean, chiudi: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aperto) return
    const clic = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) chiudi() }
    const tasto = (e: KeyboardEvent) => { if (e.key === 'Escape') chiudi() }
    document.addEventListener('mousedown', clic)
    document.addEventListener('keydown', tasto)
    return () => { document.removeEventListener('mousedown', clic); document.removeEventListener('keydown', tasto) }
  }, [aperto, chiudi])
  return ref
}

export function Layout() {
  const { profilo, permessi, famigliaId, esci } = useSessione()
  const { pathname } = useLocation()
  const [cassetto, setCassetto] = useState(false)
  const [tendina, setTendina] = useState<string | null>(null)
  const [mobileAperto, setMobileAperto] = useState<string | null>(null)
  const { principali, gruppi } = menuRaggruppato(permessi, famigliaId !== null)
  const chiudi = () => setTendina(null)
  const refNav = useChiudiFuori(tendina !== null, chiudi)
  const gruppoAttivo = gruppi.find((g) => g.voci.some((v) => pathname.startsWith(v.percorso)))?.id

  // cambiando pagina si chiudono tendine e cassetto
  const [ultimo, setUltimo] = useState(pathname)
  if (ultimo !== pathname) { setUltimo(pathname); setTendina(null); setCassetto(false) }

  const nomeUtente = profilo?.nome || profilo?.cognome ? `${profilo?.nome ?? ''} ${profilo?.cognome ?? ''}`.trim() : 'Il mio profilo'

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur print:hidden">
        <div ref={refNav} className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Marchio />

          {/* barra desktop: voci principali + sottomenu a tendina */}
          <nav aria-label="Principale" className="hidden flex-1 items-center gap-1 lg:flex">
            {principali.map((v) => (
              <NavLink key={v.percorso} to={v.percorso} end={v.percorso === '/'}
                className={({ isActive }) => `rounded-lg px-3 py-2 text-[15px] font-medium ${isActive ? 'text-brand-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'}`}>
                {v.etichetta}
              </NavLink>
            ))}
            {gruppi.map((g) =>
              g.voci.length === 1 ? (
                <NavLink key={g.id} to={g.voci[0].percorso}
                  className={({ isActive }) => `rounded-lg px-3 py-2 text-[15px] font-medium whitespace-nowrap ${isActive ? 'text-brand-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'}`}>
                  {g.voci[0].etichetta}
                </NavLink>
              ) : (
                <div key={g.id} className="relative">
                  <button
                    onClick={() => setTendina(tendina === g.id ? null : g.id)}
                    aria-expanded={tendina === g.id}
                    className={`flex items-center gap-1 rounded-lg px-3 py-2 text-[15px] font-medium whitespace-nowrap ${
                      gruppoAttivo === g.id ? 'text-brand-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
                    }`}
                  >
                    {g.etichetta}
                    <ChevronDown className={`h-4 w-4 transition ${tendina === g.id ? 'rotate-180' : ''}`} />
                  </button>
                  {tendina === g.id && (
                    <div className="absolute top-full left-0 mt-2 w-72 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
                      {g.voci.map((v) => <Voce key={v.percorso} v={v} onClick={chiudi} />)}
                    </div>
                  )}
                </div>
              ),
            )}
          </nav>

          {/* profilo, tema, esci */}
          <div className="relative ml-auto hidden lg:block">
            <button onClick={() => setTendina(tendina === 'profilo' ? null : 'profilo')} aria-expanded={tendina === 'profilo'}
              className="flex max-w-56 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink">
              <UserRound className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">{nomeUtente}</span>
              <ChevronDown className="h-4 w-4 shrink-0" />
            </button>
            {tendina === 'profilo' && (
              <div className="absolute top-full right-0 mt-2 flex w-64 flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-lg">
                <div className="truncate px-1 text-xs text-ink-3">{profilo?.email}</div>
                <NavLink to="/profilo" onClick={chiudi} className="rounded-lg px-2 py-2 text-sm font-medium hover:bg-surface-2">Il mio profilo</NavLink>
                <div className="flex items-center justify-between px-1"><span className="text-sm text-ink-2">Tema</span><SceltaTema /></div>
                <button onClick={() => void esci()} className="flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium text-accent hover:bg-surface-2">
                  <LogOut className="h-4 w-4" /> Esci
                </button>
              </div>
            )}
          </div>

          <button onClick={() => setCassetto(true)} className="ml-auto grid h-10 w-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-2 lg:hidden" aria-label="Apri menu">
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* cassetto mobile: sottomenu a fisarmonica, uno aperto alla volta */}
      {cassetto && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setCassetto(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[85%] max-w-xs flex-col gap-4 overflow-y-auto bg-surface px-4 py-5 shadow-xl">
            <div className="flex items-center justify-between">
              <Marchio />
              <button onClick={() => setCassetto(false)} className="grid h-10 w-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-2" aria-label="Chiudi menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Principale" className="flex flex-col gap-0.5">
              {principali.map((v) => <Voce key={v.percorso} v={v} />)}
              {gruppi.map((g) => {
                const aperto = (mobileAperto ?? gruppoAttivo) === g.id
                return (
                  <div key={g.id}>
                    <button onClick={() => setMobileAperto(aperto ? '' : g.id)} aria-expanded={aperto}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-semibold text-ink hover:bg-surface-2">
                      <Icona nome={g.icona} className="h-[18px] w-[18px] shrink-0" />
                      <span className="flex-1 text-left">{g.etichetta}</span>
                      <ChevronDown className={`h-4 w-4 transition ${aperto ? 'rotate-180' : ''}`} />
                    </button>
                    {aperto && <div className="ml-4 border-l border-line pl-2">{g.voci.map((v) => <Voce key={v.percorso} v={v} />)}</div>}
                  </div>
                )
              })}
            </nav>
            <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
              <div className="flex items-center justify-between">
                <NavLink to="/profilo" className="min-w-0 text-sm hover:underline">
                  <div className="truncate font-semibold text-ink">{nomeUtente}</div>
                  <div className="truncate text-xs text-ink-3">{profilo?.email}</div>
                </NavLink>
                <button onClick={() => void esci()} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink" title="Esci">
                  <LogOut className="h-[18px] w-[18px]" />
                </button>
              </div>
              <SceltaTema />
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10 print:max-w-none print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
