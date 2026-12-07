import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export function Bottone({
  variante = 'primario',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secondario' | 'testo' | 'pericolo' }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 h-10 text-sm font-semibold transition',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        variante === 'primario' && 'bg-brand text-white hover:brightness-110 active:brightness-95',
        variante === 'secondario' && 'border border-line bg-surface text-ink hover:bg-surface-2',
        variante === 'testo' && 'text-brand-ink hover:bg-brand-tint',
        variante === 'pericolo' && 'bg-accent text-white hover:brightness-110',
        className,
      )}
    />
  )
}

export function Campo({
  etichetta,
  aiuto,
  id,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { etichetta: string; aiuto?: string; id: string }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink-2">
        {etichetta}
      </label>
      <input
        id={id}
        {...props}
        className="h-11 rounded-lg border border-line bg-surface px-3 text-ink placeholder:text-ink-3 focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20"
      />
      {aiuto && <p className="text-xs text-ink-3">{aiuto}</p>}
    </div>
  )
}

export function Scheda({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-xl border border-line bg-surface p-5 sm:p-6', className)}>{children}</section>
}

export function Avviso({ tipo = 'info', children }: { tipo?: 'info' | 'errore' | 'ok'; children: ReactNode }) {
  return (
    <div
      role={tipo === 'errore' ? 'alert' : 'status'}
      className={cx(
        'rounded-lg border px-4 py-3 text-sm',
        tipo === 'info' && 'border-brand-ink/20 bg-brand-tint text-ink',
        tipo === 'errore' && 'border-accent/30 bg-accent/10 text-ink',
        tipo === 'ok' && 'border-emerald-600/30 bg-emerald-600/10 text-ink',
      )}
    >
      {children}
    </div>
  )
}

export function Titolo({ children, sotto }: { children: ReactNode; sotto?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{children}</h1>
      {sotto && <p className="mt-1 text-ink-2">{sotto}</p>}
    </header>
  )
}

export function Caricamento() {
  return (
    <div className="grid min-h-[50vh] place-items-center" aria-busy="true">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand-ink" />
    </div>
  )
}
