export function Configura() {
  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-2xl font-bold">Manca la configurazione di Supabase</h1>
      <p className="mt-3 text-ink-2">
        Copia <code className="rounded bg-surface-2 px-1.5 py-0.5">web/.env.example</code> in{' '}
        <code className="rounded bg-surface-2 px-1.5 py-0.5">web/.env.local</code> e inserisci URL e chiave del progetto
        Supabase, poi riavvia <code className="rounded bg-surface-2 px-1.5 py-0.5">npm run dev</code>. Le istruzioni
        complete sono nel README.
      </p>
    </div>
  )
}
