import { ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react'
import { useState } from 'react'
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

function Voce({ v, onClick, piccola }: { v: VoceMenu; onClick?: () => void; piccola?: boolean }) {
  return (
    <NavLink
      to={v.percorso}
      end={v.percorso === '/'}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 ${piccola ? 'py-1.5 text-sm' : 'py-2 text-[15px]'} font-medium whitespace-nowrap transition ${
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

export function Layout() {
  const { profilo, permessi, famigliaId, esci } = useSessione()
  const { pathname } = useLocation()
  const [cassetto, setCassetto] = useState(false)
  const { principali, gruppi } = menuRaggruppato(permessi, famigliaId !== null)
  const gruppoAttivo = gruppi.find((g) => g.voci.some((v) => pathname === v.percorso || pathname.startsWith(v.percorso + '/')))?.id ?? null
  // una sola sezione aperta alla volta, così il menu non scorre mai
  const [aperto, setAperto] = useState<string | null>(gruppoAttivo)

  // cambiando pagina: si chiude il cassetto e si apre la sezione della pagina
  const [ultimo, setUltimo] = useState(pathname)
  if (ultimo !== pathname) { setUltimo(pathname); setCassetto(false); if (gruppoAttivo) setAperto(gruppoAttivo) }

  const nomeUtente = profilo?.nome || profilo?.cognome ? `${profilo?.nome ?? ''} ${profilo?.cognome ?? ''}`.trim() : 'Il mio profilo'

  const menu = (
    <>
      <nav aria-label="Principale" className="flex flex-col gap-0.5">
        {principali.map((v) => <Voce key={v.percorso} v={v} />)}
        {gruppi.map((g) => {
          const espanso = aperto === g.id
          return (
            <div key={g.id} className="mt-1">
              <button
                onClick={() => setAperto(espanso ? null : g.id)}
                aria-expanded={espanso}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-semibold transition ${
                  gruppoAttivo === g.id ? 'text-brand-ink' : 'text-ink hover:bg-surface-2'
                }`}
              >
                <Icona nome={g.icona} className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1 text-left">{g.etichetta}</span>
                <ChevronDown className={`h-4 w-4 text-ink-3 transition ${espanso ? 'rotate-180' : ''}`} />
              </button>
              {espanso && (
                <div className="mt-0.5 ml-[21px] flex flex-col gap-0.5 border-l border-line pl-3">
                  {g.voci.map((v) => <Voce key={v.percorso} v={v} piccola />)}
                </div>
              )}
            </div>
          )
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-2">
          <NavLink to="/profilo" className="flex min-w-0 items-center gap-2.5 rounded-lg p-1 hover:bg-surface-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-tint text-sm font-bold text-brand-ink">
              {(profilo?.nome?.[0] ?? '') + (profilo?.cognome?.[0] ?? '') || <UserRound className="h-4 w-4" />}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink">{nomeUtente}</span>
              <span className="block truncate text-xs text-ink-3">{profilo?.email}</span>
            </span>
          </NavLink>
          <button onClick={() => void esci()} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink" title="Esci">
            <LogOut className="h-[18px] w-[18px]" />
            <span className="sr-only">Esci</span>
          </button>
        </div>
        <SceltaTema />
      </div>
    </>
  )

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr] print:block">
      {/* barra laterale desktop */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto border-r border-line bg-surface px-3 py-5 lg:flex print:hidden">
        <div className="px-2"><Marchio /></div>
        {menu}
      </aside>

      {/* barra superiore mobile */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden print:hidden">
        <Marchio />
        <button onClick={() => setCassetto(true)} className="grid h-10 w-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-2" aria-label="Apri menu">
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {cassetto && (
        <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setCassetto(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[85%] max-w-xs flex-col gap-5 overflow-y-auto bg-surface px-3 py-5 shadow-xl">
            <div className="flex items-center justify-between px-2">
              <Marchio />
              <button onClick={() => setCassetto(false)} className="grid h-10 w-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-2" aria-label="Chiudi menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {menu}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10 print:max-w-none print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
