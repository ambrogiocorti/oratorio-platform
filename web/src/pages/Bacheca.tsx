import { CheckCircle2, Copy, Download, ExternalLink, Mail, MessageCircle, Pencil, Phone, Plus, Send, Trash2, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Titolo, Vuoto } from '../components/ui'
import { aCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate } from '../lib/estate'
import { data, dataLunga, ora } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { AvvisoBacheca, CanaliOratorio, Destinatari } from '../lib/tipi'
import { numeroWhatsApp, testoAvviso } from '../lib/canali'

const NOMI_DESTINATARI: Record<Destinatari, string> = { tutti: 'Tutti', famiglie: 'Famiglie', staff: 'Staff e volontari' }

// ---------------------------------------------------------------------
// Bacheca: per tutti
// ---------------------------------------------------------------------
async function caricaBacheca() {
  const [a, l, c] = await Promise.all([
    supabase!.from('avvisi').select('*').order('importante', { ascending: false }).order('created_at', { ascending: false }).limit(100),
    supabase!.from('avvisi_letture').select('avviso_id'),
    supabase!.rpc('canali_oratorio'),
  ])
  const oggi = new Date().toISOString().slice(0, 10)
  // chi gestisce gli avvisi li vede tutti: in bacheca mostriamo solo quelli ancora validi
  const avvisi = (ok(a) as AvvisoBacheca[]).filter((x) => !x.visibile_fino || x.visibile_fino >= oggi)
  return {
    avvisi,
    letti: new Set((ok(l) as { avviso_id: string }[]).map((x) => x.avviso_id)),
    canali: ((ok(c) as CanaliOratorio[])[0] ?? null) as CanaliOratorio | null,
  }
}

export function Bacheca() {
  const { dati, errore, ricarica } = useCarica(caricaBacheca, [])
  const [erroreLettura, setErroreLettura] = useState<string | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />

  async function confermaLettura(id: string) {
    const { error } = await supabase!.from('avvisi_letture').insert({ avviso_id: id })
    if (error) return setErroreLettura(traduciErrore(error.message))
    await ricarica()
  }

  const daConfermare = dati.avvisi.filter((a) => a.richiede_conferma && !dati.letti.has(a.id)).length
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div>
        <Titolo sotto={daConfermare > 0 ? `${daConfermare} avvis${daConfermare === 1 ? 'o' : 'i'} da confermare` : 'Comunicazioni dell’oratorio'}>Avvisi</Titolo>
        {erroreLettura && <div className="mb-4"><Avviso tipo="errore">{erroreLettura}</Avviso></div>}
        {dati.avvisi.length === 0 ? (
          <Vuoto titolo="Nessun avviso per ora">Quando la segreteria o il don pubblicano qualcosa per te, lo trovi qui.</Vuoto>
        ) : (
          <ul className="flex flex-col gap-4">
            {dati.avvisi.map((a) => {
              const letto = dati.letti.has(a.id)
              return (
                <li key={a.id}>
                  <Scheda className={a.importante ? 'border-accent/50' : ''}>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                      {a.importante && <Etichetta tono="errore">Importante</Etichetta>}
                      <span>{dataLunga(a.created_at)}</span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold">{a.titolo}</h2>
                    {a.testo && <p className="mt-2 whitespace-pre-line text-ink-2">{a.testo}</p>}
                    {a.link && (
                      <a href={a.link} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 font-semibold text-brand-ink hover:underline">
                        Apri il link <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                    {a.richiede_conferma && (
                      <div className="mt-4 border-t border-line pt-4">
                        {letto ? (
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" /> Lettura confermata
                          </span>
                        ) : (
                          <Bottone onClick={() => void confermaLettura(a.id)}><CheckCircle2 className="h-4 w-4" /> Ho letto</Bottone>
                        )}
                      </div>
                    )}
                  </Scheda>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <Canali canali={dati.canali} />
    </div>
  )
}

function Canali({ canali }: { canali: CanaliOratorio | null }) {
  if (!canali) return null
  const voci = [
    canali.canale_whatsapp && { href: canali.canale_whatsapp, icona: MessageCircle, testo: 'Canale WhatsApp', sotto: 'Segui gli avvisi sul telefono' },
    canali.canale_telegram && { href: canali.canale_telegram, icona: Send, testo: 'Canale Telegram', sotto: 'Segui gli avvisi sul telefono' },
    canali.whatsapp_segreteria && { href: `https://wa.me/${numeroWhatsApp(canali.whatsapp_segreteria)}`, icona: MessageCircle, testo: 'Scrivi alla segreteria', sotto: 'WhatsApp' },
    canali.telefono_segreteria && { href: `tel:${canali.telefono_segreteria.replace(/\s/g, '')}`, icona: Phone, testo: 'Chiama la segreteria', sotto: canali.telefono_segreteria },
    canali.email_segreteria && { href: `mailto:${canali.email_segreteria}`, icona: Mail, testo: 'Email alla segreteria', sotto: canali.email_segreteria },
  ].filter(Boolean) as { href: string; icona: typeof Phone; testo: string; sotto: string }[]
  if (voci.length === 0) return null
  return (
    <aside className="lg:pt-16">
      <Scheda>
        <h2 className="font-bold">Resta in contatto</h2>
        <ul className="mt-3 flex flex-col gap-1">
          {voci.map((v) => (
            <li key={v.testo}>
              <a href={v.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-surface-2">
                <v.icona className="h-5 w-5 shrink-0 text-brand-ink" />
                <span className="min-w-0">
                  <span className="block font-medium">{v.testo}</span>
                  <span className="block truncate text-sm text-ink-3">{v.sotto}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Scheda>
    </aside>
  )
}

// ---------------------------------------------------------------------
// Gestione avvisi: segreteria, don, coordinatori
// ---------------------------------------------------------------------
async function caricaGestione() {
  const [a, estate, c] = await Promise.all([
    supabase!.from('avvisi').select('*').order('created_at', { ascending: false }),
    caricaEstate(),
    supabase!.rpc('canali_oratorio'),
  ])
  return { avvisi: ok(a) as AvvisoBacheca[], estate, canali: ((ok(c) as CanaliOratorio[])[0] ?? null) as CanaliOratorio | null }
}

export function GestioneAvvisi() {
  const { oratorio } = useSessione()
  const { dati, errore, ricarica } = useCarica(caricaGestione, [])
  const [modifica, setModifica] = useState<Partial<AvvisoBacheca> | null>(null)
  const [letture, setLetture] = useState<AvvisoBacheca | null>(null)
  const [condividi, setCondividi] = useState<AvvisoBacheca | null>(null)
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />

  const nomeFascia = (id: string | null) => dati.estate.fasce.find((f) => f.id === id)?.nome
  const nomeSettimana = (id: string | null) => dati.estate.settimane.find((s) => s.id === id)?.nome
  const oggi = new Date().toISOString().slice(0, 10)

  return (
    <>
      <Titolo sotto="Pubblica in bacheca, chiedi la conferma di lettura e condividi su WhatsApp, Telegram o email.">Avvisi</Titolo>
      <div className="mb-5">
        <Bottone onClick={() => setModifica({ oratorio_id: oratorio!.id, destinatari: 'famiglie', testo: '', importante: false, richiede_conferma: false })}>
          <Plus className="h-4 w-4" /> Nuovo avviso
        </Bottone>
      </div>
      {dati.avvisi.length === 0 ? (
        <Vuoto titolo="Nessun avviso pubblicato" />
      ) : (
        <ul className="flex flex-col gap-3">
          {dati.avvisi.map((a) => {
            const scaduto = !!a.visibile_fino && a.visibile_fino < oggi
            return (
              <li key={a.id}>
                <Scheda className={scaduto ? 'opacity-60' : ''}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Etichetta tono="brand">{NOMI_DESTINATARI[a.destinatari]}</Etichetta>
                        {nomeFascia(a.fascia_id) && <Etichetta>{nomeFascia(a.fascia_id)}</Etichetta>}
                        {nomeSettimana(a.settimana_id) && <Etichetta>{nomeSettimana(a.settimana_id)}</Etichetta>}
                        {a.importante && <Etichetta tono="errore">Importante</Etichetta>}
                        {scaduto && <Etichetta>Scaduto</Etichetta>}
                        <span className="text-ink-3">{data(a.created_at)} · {ora(a.created_at)}</span>
                      </div>
                      <h2 className="mt-2 font-bold">{a.titolo}</h2>
                      {a.testo && <p className="mt-1 line-clamp-2 text-sm text-ink-2">{a.testo}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {a.richiede_conferma && (
                        <Bottone variante="secondario" onClick={() => setLetture(a)}><Users className="h-4 w-4" /> Letture</Bottone>
                      )}
                      <Bottone variante="secondario" onClick={() => setCondividi(a)}><Send className="h-4 w-4" /> Condividi</Bottone>
                      <Bottone variante="testo" onClick={() => setModifica(a)} aria-label="Modifica"><Pencil className="h-4 w-4" /></Bottone>
                    </div>
                  </div>
                </Scheda>
              </li>
            )
          })}
        </ul>
      )}
      <ModaleAvviso avviso={modifica} fasce={dati.estate.fasce} settimane={dati.estate.settimane}
        onChiudi={() => setModifica(null)}
        onSalvato={async (a, nuovo) => { await ricarica(); if (nuovo) setCondividi(a) }} />
      {letture && <ModaleLetture avviso={letture} onChiudi={() => setLetture(null)} />}
      {condividi && <ModaleCondividi avviso={condividi} canali={dati.canali} onChiudi={() => setCondividi(null)} />}
    </>
  )
}

function ModaleAvviso({ avviso, fasce, settimane, onChiudi, onSalvato }: {
  avviso: Partial<AvvisoBacheca> | null
  fasce: { id: string; nome: string }[]
  settimane: { id: string; nome: string }[]
  onChiudi: () => void
  onSalvato: (a: AvvisoBacheca, nuovo: boolean) => Promise<void>
}) {
  const [a, setA] = useState<Partial<AvvisoBacheca> | null>(avviso)
  const [errore, setErrore] = useState<string | null>(null)
  const [visto, setVisto] = useState(avviso)
  if (visto !== avviso) { setVisto(avviso); setA(avviso); setErrore(null) }
  if (!a) return null

  async function salva(e: FormEvent) {
    e.preventDefault()
    const famiglie = a!.destinatari !== 'staff'
    const riga = {
      oratorio_id: a!.oratorio_id, titolo: a!.titolo?.trim(), testo: a!.testo?.trim() ?? '', link: a!.link?.trim() || null,
      destinatari: a!.destinatari, importante: a!.importante ?? false, richiede_conferma: a!.richiede_conferma ?? false,
      fascia_id: famiglie ? a!.fascia_id || null : null, settimana_id: famiglie ? a!.settimana_id || null : null,
      visibile_fino: a!.visibile_fino || null,
    }
    const r = a!.id
      ? await supabase!.from('avvisi').update(riga).eq('id', a!.id).select('*').single()
      : await supabase!.from('avvisi').insert(riga).select('*').single()
    if (r.error) return setErrore(traduciErrore(r.error.message))
    onChiudi()
    await onSalvato(r.data as AvvisoBacheca, !a!.id)
  }
  async function elimina() {
    if (!confirm('Eliminare questo avviso? Sparisce dalla bacheca di tutti.')) return
    const { error } = await supabase!.from('avvisi').delete().eq('id', a!.id!)
    if (error) return setErrore(traduciErrore(error.message))
    onChiudi()
    await onSalvato(a as AvvisoBacheca, false)
  }

  return (
    <Modale titolo={a.id ? 'Modifica avviso' : 'Nuovo avviso'} aperta onChiudi={onChiudi} larga>
      <form onSubmit={salva} className="grid gap-4 sm:grid-cols-2">
        <Campo id="at" etichetta="Titolo" required className="sm:col-span-2" value={a.titolo ?? ''} onChange={(e) => setA({ ...a, titolo: e.target.value })} />
        <AreaTesto id="ax" etichetta="Testo" rows={5} className="sm:col-span-2" value={a.testo ?? ''} onChange={(e) => setA({ ...a, testo: e.target.value })} />
        <Campo id="al" etichetta="Link (facoltativo)" type="url" placeholder="https://…" className="sm:col-span-2" value={a.link ?? ''}
          onChange={(e) => setA({ ...a, link: e.target.value })} />
        <Selezione id="ad" etichetta="Per chi" value={a.destinatari}
          opzioni={(Object.keys(NOMI_DESTINATARI) as Destinatari[]).map((d) => ({ valore: d, etichetta: NOMI_DESTINATARI[d] }))}
          onChange={(e) => setA({ ...a, destinatari: e.target.value as Destinatari })} />
        <Campo id="av" etichetta="Visibile fino al (facoltativo)" type="date" value={a.visibile_fino ?? ''} onChange={(e) => setA({ ...a, visibile_fino: e.target.value })} />
        {a.destinatari !== 'staff' && (
          <>
            <Selezione id="af" etichetta="Solo famiglie della fascia" vuota="Tutte le fasce" value={a.fascia_id ?? ''}
              opzioni={fasce.map((f) => ({ valore: f.id, etichetta: f.nome }))} onChange={(e) => setA({ ...a, fascia_id: e.target.value || null })} />
            <Selezione id="as" etichetta="Solo iscritti alla settimana" vuota="Tutte le settimane" value={a.settimana_id ?? ''}
              opzioni={settimane.map((s) => ({ valore: s.id, etichetta: s.nome }))} onChange={(e) => setA({ ...a, settimana_id: e.target.value || null })} />
          </>
        )}
        <div className="flex flex-col gap-3 sm:col-span-2">
          <Spunta id="ai" etichetta="Importante" descrizione="Compare in cima alla bacheca, in evidenza" checked={a.importante ?? false}
            onChange={(v) => setA({ ...a, importante: v })} />
          <Spunta id="ac" etichetta="Chiedi la conferma di lettura" descrizione="Ognuno deve premere “Ho letto”; tu vedi chi l’ha fatto"
            checked={a.richiede_conferma ?? false} onChange={(v) => setA({ ...a, richiede_conferma: v })} />
        </div>
        {errore && <div className="sm:col-span-2"><Avviso tipo="errore">{errore}</Avviso></div>}
        <div className="flex justify-between sm:col-span-2">
          {a.id ? <Bottone type="button" variante="testo" className="text-accent" onClick={() => void elimina()}><Trash2 className="h-4 w-4" /> Elimina</Bottone> : <span />}
          <Bottone type="submit">{a.id ? 'Salva' : 'Pubblica'}</Bottone>
        </div>
      </form>
    </Modale>
  )
}

function ModaleLetture({ avviso, onChiudi }: { avviso: AvvisoBacheca; onChiudi: () => void }) {
  const { dati, errore } = useCarica(
    async () => ok(await supabase!.rpc('avviso_letture', { p_avviso: avviso.id })) as { profilo_id: string; nome: string; letto_at: string | null }[],
    [avviso.id],
  )
  const letti = (dati ?? []).filter((x) => x.letto_at)
  const mancanti = (dati ?? []).filter((x) => !x.letto_at)
  function esporta() {
    scaricaCSV(`letture-${avviso.titolo.slice(0, 30)}.csv`,
      aCSV(['Nome', 'Letto', 'Quando'], (dati ?? []).map((x) => [x.nome || '(senza nome)', x.letto_at ? 'sì' : 'no', x.letto_at ? `${data(x.letto_at)} ${ora(x.letto_at)}` : ''])))
  }
  return (
    <Modale titolo={`Letture: ${avviso.titolo}`} aperta onChiudi={onChiudi}>
      {errore && <Avviso tipo="errore">{errore}</Avviso>}
      {!dati ? <Caricamento /> : (
        <>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="font-semibold">{letti.length} su {dati.length} hanno confermato</p>
            <Bottone variante="secondario" onClick={esporta}><Download className="h-4 w-4" /> CSV</Bottone>
          </div>
          {mancanti.length > 0 && (
            <>
              <h3 className="mb-1 text-sm font-semibold text-ink-2">Non ancora ({mancanti.length})</h3>
              <ul className="mb-4 text-sm">{mancanti.map((x) => <li key={x.profilo_id} className="py-1">{x.nome || '(senza nome)'}</li>)}</ul>
            </>
          )}
          <h3 className="mb-1 text-sm font-semibold text-ink-2">Hanno letto ({letti.length})</h3>
          <ul className="text-sm">
            {letti.map((x) => (
              <li key={x.profilo_id} className="flex justify-between py-1"><span>{x.nome || '(senza nome)'}</span><span className="text-ink-3">{data(x.letto_at)} {ora(x.letto_at)}</span></li>
            ))}
          </ul>
        </>
      )}
    </Modale>
  )
}

function ModaleCondividi({ avviso, canali, onChiudi }: { avviso: AvvisoBacheca; canali: CanaliOratorio | null; onChiudi: () => void }) {
  const testo = testoAvviso(avviso)
  const [copiato, setCopiato] = useState(false)
  async function copia() {
    await navigator.clipboard.writeText(testo)
    setCopiato(true)
  }
  const azioni = [
    { href: `https://wa.me/?text=${encodeURIComponent(testo)}`, icona: MessageCircle, testo: 'WhatsApp', sotto: 'Scegli il canale o il gruppo e invia' },
    { href: `https://t.me/share/url?url=${encodeURIComponent(location.origin + import.meta.env.BASE_URL)}&text=${encodeURIComponent(testo)}`, icona: Send, testo: 'Telegram', sotto: 'Scegli il canale e invia' },
    { href: `mailto:${canali?.email_segreteria ?? ''}?subject=${encodeURIComponent(avviso.titolo)}&body=${encodeURIComponent(testo.replace(/\*/g, ''))}`, icona: Mail, testo: 'Email', sotto: 'Apre il programma di posta' },
  ]
  return (
    <Modale titolo="Condividi l’avviso" aperta onChiudi={onChiudi}>
      <p className="mb-4 text-sm text-ink-3">
        L’avviso è già in bacheca. Per mandarlo anche sui canali, scegli dove: il testo è pronto, l’invio lo fai tu (così resta gratuito).
      </p>
      <pre className="mb-4 max-h-48 overflow-auto rounded-lg bg-surface-2 p-3 text-sm whitespace-pre-wrap">{testo}</pre>
      <div className="grid gap-2">
        {azioni.map((a) => (
          <a key={a.testo} href={a.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg border border-line px-4 py-3 hover:bg-surface-2">
            <a.icona className="h-5 w-5 text-brand-ink" />
            <span><span className="block font-semibold">{a.testo}</span><span className="block text-sm text-ink-3">{a.sotto}</span></span>
          </a>
        ))}
        <Bottone variante="secondario" onClick={() => void copia()}><Copy className="h-4 w-4" /> {copiato ? 'Copiato!' : 'Copia il testo'}</Bottone>
      </div>
    </Modale>
  )
}
