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

export function Selezione({
  etichetta,
  id,
  opzioni,
  vuota,
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  etichetta?: string
  id: string
  opzioni: { valore: string | number; etichetta: string }[]
  vuota?: string
}) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {etichetta && (
        <label htmlFor={id} className="text-sm font-medium text-ink-2">
          {etichetta}
        </label>
      )}
      <select
        id={id}
        {...props}
        className="h-11 rounded-lg border border-line bg-surface px-3 text-ink focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20"
      >
        {vuota !== undefined && <option value="">{vuota}</option>}
        {opzioni.map((o) => (
          <option key={o.valore} value={o.valore}>
            {o.etichetta}
          </option>
        ))}
      </select>
    </div>
  )
}

export function AreaTesto({
  etichetta,
  id,
  aiuto,
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { etichetta: string; id: string; aiuto?: string }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink-2">
        {etichetta}
      </label>
      <textarea
        id={id}
        rows={3}
        {...props}
        className="rounded-lg border border-line bg-surface px-3 py-2 text-ink placeholder:text-ink-3 focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20"
      />
      {aiuto && <p className="text-xs text-ink-3">{aiuto}</p>}
    </div>
  )
}

export function Spunta({
  etichetta,
  descrizione,
  checked,
  onChange,
  disabled,
  id,
}: {
  etichetta: ReactNode
  descrizione?: ReactNode
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  id: string
}) {
  return (
    <label htmlFor={id} className={cx('flex cursor-pointer items-start gap-3', disabled && 'cursor-not-allowed opacity-60')}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-line accent-[var(--brand)]"
      />
      <span className="min-w-0">
        <span className="block text-[15px] text-ink">{etichetta}</span>
        {descrizione && <span className="block text-sm text-ink-3">{descrizione}</span>}
      </span>
    </label>
  )
}

const TONI = {
  neutro: 'bg-surface-2 text-ink-2',
  brand: 'bg-brand-tint text-brand-ink',
  ok: 'bg-emerald-600/12 text-emerald-700 dark:text-emerald-400',
  attesa: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  errore: 'bg-accent/12 text-accent dark:text-red-400',
} as const

export function Etichetta({ tono = 'neutro', children }: { tono?: keyof typeof TONI; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', TONI[tono])}>
      {children}
    </span>
  )
}

export function Modale({
  titolo,
  aperta,
  onChiudi,
  children,
  larga,
}: {
  titolo: ReactNode
  aperta: boolean
  onChiudi: () => void
  children: ReactNode
  larga?: boolean
}) {
  if (!aperta) return null
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/45" onClick={onChiudi} />
      <div
        className={cx(
          'relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-2xl sm:rounded-2xl',
          larga ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        )}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="text-lg font-bold">{titolo}</h2>
          <button onClick={onChiudi} className="grid h-9 w-9 place-items-center rounded-lg text-ink-3 hover:bg-surface-2" aria-label="Chiudi">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  )
}

export function Schede<T extends string>({
  schede,
  attiva,
  onCambia,
}: {
  schede: { id: T; etichetta: ReactNode }[]
  attiva: T
  onCambia: (id: T) => void
}) {
  return (
    <div role="tablist" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {schede.map((s) => (
        <button
          key={s.id}
          role="tab"
          aria-selected={attiva === s.id}
          onClick={() => onCambia(s.id)}
          className={cx(
            '-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition',
            attiva === s.id ? 'border-brand-ink text-brand-ink' : 'border-transparent text-ink-3 hover:text-ink',
          )}
        >
          {s.etichetta}
        </button>
      ))}
    </div>
  )
}

export function Vuoto({ titolo, children }: { titolo: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-10 text-center">
      <p className="font-semibold text-ink">{titolo}</p>
      {children && <div className="mt-1 text-sm text-ink-3">{children}</div>}
    </div>
  )
}

export function Tabella({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-xs [&_th]:font-semibold [&_th]:tracking-wide [&_th]:text-ink-3 [&_th]:uppercase [&_thead]:bg-surface-2 [&_tr]:border-b [&_tr]:border-line [&_tbody_tr:last-child]:border-0">
        {children}
      </table>
    </div>
  )
}

export function Statistica({ etichetta, valore, nota }: { etichetta: string; valore: ReactNode; nota?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <div className="text-xs font-semibold tracking-wide text-ink-3 uppercase">{etichetta}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{valore}</div>
      {nota && <div className="text-xs text-ink-3">{nota}</div>}
    </div>
  )
}
