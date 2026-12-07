import { LogOut, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { vociVisibili } from '../lib/menu'
import { useSessione } from '../lib/sessione'
import { Icona } from './Icona'
import { SceltaTema } from './SceltaTema'

function Marchio() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand">
        <svg viewBox="0 0 64 64" className="h-5 w-5" aria-hidden="true">
          <path d="M32 10v44M18 24h28" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="text-[15px] font-bold tracking-tight text-ink">Oratorio</div>
        <div className="text-xs text-ink-3">Cernusco sul Naviglio</div>
      </div>
    </div>
  )
}

export function Layout() {
  const { profilo, permessi, famigliaId, esci } = useSessione()
  const [aperto, setAperto] = useState(false)
  const voci = vociVisibili(permessi, famigliaId !== null)

  const navigazione = (
    <nav aria-label="Principale" className="flex flex-col gap-0.5">
      {voci.map((v) => (
        <NavLink
          key={v.percorso}
          to={v.percorso}
          end={v.percorso === '/'}
          onClick={() => setAperto(false)}
          className={({ isActive }) =>
            `group flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition ${
              isActive ? 'bg-brand-tint text-brand-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
            }`
          }
        >
          <Icona nome={v.icona} className="h-[18px] w-[18px] shrink-0" />
          <span className="flex-1">{v.etichetta}</span>
          {v.inArrivo && (
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-3">
              presto
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  )

  const piede = (
    <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex items-center justify-between">
        <NavLink to="/profilo" onClick={() => setAperto(false)} className="min-w-0 text-sm hover:underline">
          <div className="truncate font-semibold text-ink">
            {profilo?.nome || profilo?.cognome ? `${profilo?.nome} ${profilo?.cognome}` : 'Il mio profilo'}
          </div>
          <div className="truncate text-xs text-ink-3">{profilo?.email}</div>
        </NavLink>
        <button
          onClick={() => void esci()}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink"
          title="Esci"
        >
          <LogOut className="h-[18px] w-[18px]" />
          <span className="sr-only">Esci</span>
        </button>
      </div>
      <SceltaTema />
    </div>
  )

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr] print:block">
      {/* barra laterale desktop */}
      <aside className="print:hidden sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line bg-surface px-4 py-5 lg:flex">
        <Marchio />
        {navigazione}
        {piede}
      </aside>

      {/* barra superiore mobile */}
      <header className="print:hidden sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/90 px-4 py-3 backdrop-blur lg:hidden">
        <Marchio />
        <button
          onClick={() => setAperto(true)}
          className="grid h-10 w-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-2"
          aria-label="Apri menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {aperto && (
        <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setAperto(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[85%] max-w-xs flex-col gap-6 bg-surface px-4 py-5 shadow-xl">
            <div className="flex items-center justify-between">
              <Marchio />
              <button
                onClick={() => setAperto(false)}
                className="grid h-10 w-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-2"
                aria-label="Chiudi menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {navigazione}
            {piede}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10 print:max-w-none print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
