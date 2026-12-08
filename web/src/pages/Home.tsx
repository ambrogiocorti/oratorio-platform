import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { Icona } from '../components/Icona'
import { Scheda, Statistica, Titolo } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { caricaEstate } from '../lib/estate'
import { euro, oggiISO } from '../lib/formato'
import { menuRaggruppato } from '../lib/menu'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'

function saluto(ora = new Date().getHours()) {
  if (ora < 13) return 'Buongiorno'
  if (ora < 18) return 'Buon pomeriggio'
  return 'Buonasera'
}

type Numeri = { confermate?: number; daConfermare?: number; incassato?: number; incassatoOggi?: number; presentiOggi?: number; candidature?: number }

/** Numeri principali, ciascuno solo se l'utente ha il permesso di vederlo. */
async function caricaNumeri(permessi: ReadonlySet<string>): Promise<Numeri> {
  const n: Numeri = {}
  const e = await caricaEstate()
  const lavori: Promise<void>[] = []
  if (e.edizione && (permessi.has('iscrizioni.gestisci') || permessi.has('persone.leggi'))) {
    lavori.push((async () => {
      const r = ok(await supabase!.from('iscrizioni').select('stato').eq('edizione_id', e.edizione!.id)) as { stato: string }[]
      n.confermate = r.filter((x) => x.stato === 'confermata').length
      n.daConfermare = r.filter((x) => x.stato === 'richiesta').length
    })())
  }
  if (permessi.has('pagamenti.gestisci')) {
    lavori.push((async () => {
      const r = ok(await supabase!.from('pagamenti').select('importo, pagato_il')) as { importo: number; pagato_il: string }[]
      n.incassato = r.reduce((s, p) => s + Number(p.importo), 0)
      n.incassatoOggi = r.filter((p) => p.pagato_il === oggiISO()).reduce((s, p) => s + Number(p.importo), 0)
    })())
  }
  if (permessi.has('presenze.registra')) {
    lavori.push((async () => {
      const { count } = await supabase!.from('presenze').select('id', { count: 'exact', head: true }).eq('data', oggiISO())
      n.presentiOggi = count ?? 0
    })())
  }
  if (e.edizione && permessi.has('animatori.gestisci')) {
    lavori.push((async () => {
      const { count } = await supabase!.from('candidature_animatori').select('id', { count: 'exact', head: true }).eq('edizione_id', e.edizione!.id).eq('stato', 'inviata')
      n.candidature = count ?? 0
    })())
  }
  await Promise.all(lavori)
  return n
}

export function Home() {
  const { profilo, permessi, famigliaId } = useSessione()
  const { gruppi } = menuRaggruppato(permessi, famigliaId !== null)
  const staff = permessi.size > 0
  const { dati: numeri } = useCarica(() => (staff ? caricaNumeri(permessi) : Promise.resolve({} as Numeri)), [staff, permessi])

  const schede: { etichetta: string; valore: string | number; nota?: string; link: string }[] = []
  if (numeri?.daConfermare !== undefined) schede.push({ etichetta: 'Da confermare', valore: numeri.daConfermare, nota: 'iscrizioni in attesa', link: '/iscrizioni' })
  if (numeri?.confermate !== undefined) schede.push({ etichetta: 'Iscritti confermati', valore: numeri.confermate, link: '/iscrizioni' })
  if (numeri?.presentiOggi !== undefined) schede.push({ etichetta: 'Presenti oggi', valore: numeri.presentiOggi, link: '/presenze' })
  if (numeri?.incassatoOggi !== undefined) schede.push({ etichetta: 'Incassato oggi', valore: euro(numeri.incassatoOggi), nota: `totale ${euro(numeri.incassato ?? 0)}`, link: '/pagamenti' })
  if (numeri?.candidature !== undefined) schede.push({ etichetta: 'Candidature', valore: numeri.candidature, nota: 'animatori da valutare', link: '/animatori' })

  return (
    <>
      <Titolo sotto={staff ? 'Il riepilogo di oggi e le sezioni a cui hai accesso.' : 'Benvenuto nella piattaforma dell’oratorio.'}>
        {saluto()}
        {profilo?.nome ? `, ${profilo.nome}` : ''}
      </Titolo>

      {!famigliaId && !staff && (
        <Scheda className="mb-6 border-brand-ink/25 bg-brand-tint">
          <h2 className="text-lg font-bold">Sei un genitore?</h2>
          <p className="mt-1 text-ink-2">
            Crea il profilo della tua famiglia per aggiungere i figli e iscriverli all’oratorio estivo.
          </p>
          <Link to="/famiglia" className="mt-4 inline-flex items-center gap-2 font-semibold text-brand-ink hover:underline">
            Crea la famiglia <ArrowRight className="h-4 w-4" />
          </Link>
        </Scheda>
      )}

      <UltimiAvvisi />

      {schede.length > 0 && (
        <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {schede.map((s) => (
            <Link key={s.etichetta} to={s.link} className="transition hover:-translate-y-0.5">
              <Statistica etichetta={s.etichetta} valore={s.valore} nota={s.nota} />
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {gruppi.map((g) => (
          <Scheda key={g.id}>
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-wide text-ink-3 uppercase">
              <Icona nome={g.icona} className="h-4 w-4" /> {g.etichetta}
            </div>
            <ul className="flex flex-col">
              {g.voci.map((v) => (
                <li key={v.percorso}>
                  <Link to={v.percorso} className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-tint text-brand-ink">
                      <Icona nome={v.icona} className="h-4 w-4" />
                    </span>
                    <span className="flex-1 font-medium">{v.etichetta}</span>
                    <ArrowRight className="h-4 w-4 text-ink-3 opacity-0 transition group-hover:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          </Scheda>
        ))}
      </div>
    </>
  )
}

/** Gli avvisi più recenti, con quelli da confermare in evidenza. */
function UltimiAvvisi() {
  const { dati } = useCarica(async () => {
    const [a, l] = await Promise.all([
      supabase!.from('avvisi').select('id, titolo, importante, richiede_conferma, visibile_fino, created_at').order('created_at', { ascending: false }).limit(20),
      supabase!.from('avvisi_letture').select('avviso_id'),
    ])
    const letti = new Set(((l.data ?? []) as { avviso_id: string }[]).map((x) => x.avviso_id))
    const oggi = oggiISO()
    const validi = ((a.data ?? []) as { id: string; titolo: string; importante: boolean; richiede_conferma: boolean; visibile_fino: string | null }[])
      .filter((x) => !x.visibile_fino || x.visibile_fino >= oggi)
    return { ultimi: validi.slice(0, 3), daConfermare: validi.filter((x) => x.richiede_conferma && !letti.has(x.id)).length }
  }, [])
  if (!dati || dati.ultimi.length === 0) return null
  return (
    <Link to="/bacheca" className="mb-6 block">
      <Scheda className="transition hover:-translate-y-0.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-sm font-semibold tracking-wide text-ink-3 uppercase"><Icona nome="megaphone" className="h-4 w-4" /> Avvisi</span>
          {dati.daConfermare > 0 && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-white">{dati.daConfermare} da confermare</span>}
        </div>
        <ul className="flex flex-col gap-1">
          {dati.ultimi.map((a) => <li key={a.id} className={a.importante ? 'font-semibold text-accent' : 'font-medium'}>{a.titolo}</li>)}
        </ul>
      </Scheda>
    </Link>
  )
}
