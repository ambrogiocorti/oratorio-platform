import { CheckCircle2, Download, XCircle } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Statistica, Tabella, Titolo, Vuoto } from '../components/ui'
import { aCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate } from '../lib/estate'
import { data, eta, oggiISO, periodo, TAGLIE } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { annoNascitaMassimoAnimatore, puoFareAnimatore } from '../lib/staff'
import { supabase } from '../lib/supabase'
import type { Candidatura as TCandidatura } from '../lib/tipi'

/** Modulo di candidatura come animatore: lo può compilare chiunque abbia un account. */
export function Candidatura() {
  const { profilo } = useSessione()
  const { dati, caricamento, errore, ricarica } = useCarica(async () => {
    const e = await caricaEstate()
    const mia = e.edizione
      ? (ok(await supabase!.from('candidature_animatori').select('*').eq('edizione_id', e.edizione.id).eq('profilo_id', profilo!.id).maybeSingle()) as TCandidatura | null)
      : null
    return { ...e, mia }
  }, [profilo?.id])
  const [c, setC] = useState<Partial<TCandidatura>>({})
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null)

  useEffect(() => {
    if (dati?.mia) setC(dati.mia)
    else if (profilo) setC({ nome: profilo.nome, cognome: profilo.cognome, telefono: profilo.telefono ?? '', settimane: [] })
  }, [dati?.mia, profilo])

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati?.edizione || dati.edizione.stato === 'bozza') return <Vuoto titolo="Le candidature non sono ancora aperte" />

  const minorenne = c.data_nascita ? eta(c.data_nascita) < 18 : false
  const troppoGiovane = !!c.data_nascita && !puoFareAnimatore(c.data_nascita, dati.edizione.anno)
  const bloccata = dati.mia && dati.mia.stato !== 'inviata'

  async function invia(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    const riga = {
      edizione_id: dati!.edizione!.id, profilo_id: profilo!.id, nome: c.nome?.trim(), cognome: c.cognome?.trim(), data_nascita: c.data_nascita,
      telefono: c.telefono?.trim(), settimane: c.settimane ?? [], competenze: c.competenze?.trim() || null,
      esperienze: c.esperienze?.trim() || null, taglia_maglietta: c.taglia_maglietta || null, genitore_nome: c.genitore_nome?.trim() || null,
      genitore_telefono: c.genitore_telefono?.trim() || null, autorizzazione_genitore: c.autorizzazione_genitore ?? false,
    }
    const { error } = dati!.mia
      ? await supabase!.from('candidature_animatori').update(riga).eq('id', dati!.mia.id)
      : await supabase!.from('candidature_animatori').insert(riga)
    if (error) return setMsg({ tipo: 'errore', testo: traduciErrore(error.message) })
    setMsg({ tipo: 'ok', testo: 'Candidatura inviata! I coordinatori ti contatteranno.' })
    await ricarica()
  }

  return (
    <div className="max-w-2xl">
      <Titolo sotto={`${dati.edizione.nome} · servono animatori per tutte le settimane`}>Diventa animatore</Titolo>
      {dati.mia && (
        <div className="mb-4">
          <Avviso tipo={dati.mia.stato === 'approvata' ? 'ok' : dati.mia.stato === 'rifiutata' ? 'errore' : 'info'}>
            {dati.mia.stato === 'approvata' ? 'La tua candidatura è stata approvata: benvenuto nello staff!' :
              dati.mia.stato === 'rifiutata' ? 'La tua candidatura non è stata accolta. Per informazioni rivolgiti ai coordinatori.' :
                `Candidatura inviata il ${data(dati.mia.created_at.slice(0, 10))}. Puoi ancora modificarla.`}
          </Avviso>
        </div>
      )}
      {!dati.mia && (
        <div className="mb-4">
          <Avviso>Possono fare gli animatori i ragazzi dalla 1ª superiore in su (nati nel {annoNascitaMassimoAnimatore(dati.edizione.anno)} o prima).</Avviso>
        </div>
      )}
      <Scheda>
        <form onSubmit={invia} className="grid gap-4 sm:grid-cols-2">
          <fieldset disabled={!!bloccata} className="contents">
            <Campo id="an" etichetta="Nome" required value={c.nome ?? ''} onChange={(e) => setC({ ...c, nome: e.target.value })} />
            <Campo id="ac" etichetta="Cognome" required value={c.cognome ?? ''} onChange={(e) => setC({ ...c, cognome: e.target.value })} />
            <Campo id="ad" etichetta="Data di nascita" type="date" required max={oggiISO()} value={c.data_nascita ?? ''} onChange={(e) => setC({ ...c, data_nascita: e.target.value })} />
            <Campo id="at" etichetta="Telefono" type="tel" required value={c.telefono ?? ''} onChange={(e) => setC({ ...c, telefono: e.target.value })} />
            <Selezione id="atg" etichetta="Taglia maglietta" vuota="—" value={c.taglia_maglietta ?? ''} opzioni={TAGLIE.slice(5).map((t) => ({ valore: t, etichetta: t }))} onChange={(e) => setC({ ...c, taglia_maglietta: e.target.value })} />
            <div className="sm:col-span-2">
              <div className="mb-2 text-sm font-medium text-ink-2">Settimane in cui ci sei</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {dati.settimane.map((s) => (
                  <Spunta key={s.id} id={`as${s.id}`} etichetta={`${s.nome} · ${periodo(s.data_inizio, s.data_fine)}`} checked={(c.settimane ?? []).includes(s.id)}
                    onChange={(v) => setC({ ...c, settimane: v ? [...(c.settimane ?? []), s.id] : (c.settimane ?? []).filter((x) => x !== s.id) })} />
                ))}
              </div>
            </div>
            <AreaTesto id="acm" etichetta="Cosa sai fare?" className="sm:col-span-2" placeholder="Sport, musica, teatro, lavoretti, primo soccorso…" value={c.competenze ?? ''} onChange={(e) => setC({ ...c, competenze: e.target.value })} />
            <AreaTesto id="aes" etichetta="Esperienze precedenti" className="sm:col-span-2" value={c.esperienze ?? ''} onChange={(e) => setC({ ...c, esperienze: e.target.value })} />
            {troppoGiovane && (
              <div className="sm:col-span-2">
                <Avviso tipo="errore">Per fare l’animatore devi frequentare almeno la 1ª superiore. Ti aspettiamo nei prossimi anni!</Avviso>
              </div>
            )}
            {minorenne && !troppoGiovane && (
              <div className="rounded-xl border border-line bg-surface-2/60 p-4 sm:col-span-2">
                <div className="mb-3 font-semibold">Sei minorenne: serve l’autorizzazione di un genitore</div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo id="agn" etichetta="Nome e cognome del genitore" required value={c.genitore_nome ?? ''} onChange={(e) => setC({ ...c, genitore_nome: e.target.value })} />
                  <Campo id="agt" etichetta="Telefono del genitore" type="tel" required value={c.genitore_telefono ?? ''} onChange={(e) => setC({ ...c, genitore_telefono: e.target.value })} />
                  <div className="sm:col-span-2">
                    <Spunta id="aga" etichetta="Il genitore autorizza la partecipazione come animatore" checked={c.autorizzazione_genitore ?? false} onChange={(v) => setC({ ...c, autorizzazione_genitore: v })} />
                  </div>
                </div>
              </div>
            )}
          </fieldset>
          {msg && <div className="sm:col-span-2"><Avviso tipo={msg.tipo}>{msg.testo}</Avviso></div>}
          {!bloccata && <div className="sm:col-span-2"><Bottone type="submit" disabled={(c.settimane ?? []).length === 0 || troppoGiovane}>{dati.mia ? 'Aggiorna candidatura' : 'Invia candidatura'}</Bottone></div>}
        </form>
      </Scheda>
    </div>
  )
}

/** Gestione candidature (coordinatori e don). */
export function Animatori() {
  const { dati, caricamento, errore, ricarica } = useCarica(async () => {
    const e = await caricaEstate()
    const c = e.edizione ? (ok(await supabase!.from('candidature_animatori').select('*').eq('edizione_id', e.edizione.id).order('cognome')) as TCandidatura[]) : []
    return { ...e, candidature: c }
  }, [])
  const [filtro, setFiltro] = useState<'tutte' | TCandidatura['stato']>('inviata')
  const [aperta, setAperta] = useState<TCandidatura | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati?.edizione) return <Vuoto titolo="Nessuna estate configurata" />

  const lista = dati.candidature.filter((c) => filtro === 'tutte' || c.stato === filtro)
  const approvate = dati.candidature.filter((c) => c.stato === 'approvata')

  async function decidi(c: TCandidatura, approva: boolean, note?: string) {
    setMsg(null)
    const { error } = approva
      ? await supabase!.rpc('approva_candidatura', { p_candidatura: c.id })
      : await supabase!.from('candidature_animatori').update({ stato: 'rifiutata', note_coordinatori: note ?? c.note_coordinatori }).eq('id', c.id)
    if (error) setMsg(traduciErrore(error.message))
    setAperta(null)
    await ricarica()
  }

  function esporta() {
    scaricaCSV(`animatori-${oggiISO()}.csv`, aCSV(
      ['Cognome', 'Nome', 'Età', 'Telefono', 'Taglia', 'Stato', ...dati!.settimane.map((s) => s.nome), 'Competenze'],
      dati!.candidature.map((c) => [c.cognome, c.nome, eta(c.data_nascita), c.telefono, c.taglia_maglietta, c.stato,
        ...dati!.settimane.map((s) => c.settimane.includes(s.id)), c.competenze]),
    ))
  }

  return (
    <>
      <Titolo sotto="Chi viene approvato riceve il ruolo di animatore per tutta l’estate.">Animatori</Titolo>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Statistica etichetta="Candidature" valore={dati.candidature.length} />
        <Statistica etichetta="Da valutare" valore={dati.candidature.filter((c) => c.stato === 'inviata').length} />
        <Statistica etichetta="Approvati" valore={approvate.length} />
        <Statistica etichetta="Minorenni approvati" valore={approvate.filter((c) => eta(c.data_nascita) < 18).length} />
      </div>
      <Scheda className="mb-6 !p-0">
        <div className="border-b border-line px-5 py-3 font-bold">Animatori approvati per settimana</div>
        <div className="grid grid-cols-3 gap-px bg-line sm:grid-cols-6">
          {dati.settimane.map((s) => (
            <div key={s.id} className="bg-surface px-4 py-3">
              <div className="text-xs text-ink-3">{s.nome}</div>
              <div className="text-xl font-bold">{approvate.filter((c) => c.settimane.includes(s.id)).length}</div>
            </div>
          ))}
        </div>
      </Scheda>
      {msg && <div className="mb-4"><Avviso tipo="errore">{msg}</Avviso></div>}
      <div className="mb-4 flex flex-wrap gap-2">
        {(['inviata', 'approvata', 'rifiutata', 'tutte'] as const).map((f) => (
          <Bottone key={f} variante={filtro === f ? 'primario' : 'secondario'} className="h-9" onClick={() => setFiltro(f)}>
            {f === 'inviata' ? 'Da valutare' : f === 'approvata' ? 'Approvati' : f === 'rifiutata' ? 'Non accolti' : 'Tutte'}
          </Bottone>
        ))}
        <Bottone variante="secondario" className="ml-auto h-9" onClick={esporta}><Download className="h-4 w-4" /> Excel</Bottone>
      </div>
      {lista.length === 0 ? <Vuoto titolo="Nessuna candidatura" /> : (
        <Tabella>
          <thead><tr><th>Nome</th><th>Età</th><th>Settimane</th><th>Competenze</th><th>Stato</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-surface-2" onClick={() => setAperta(c)}>
                <td><div className="font-semibold">{c.cognome} {c.nome}</div></td>
                <td>{eta(c.data_nascita)}{eta(c.data_nascita) < 18 && <span className="ml-1 text-xs text-ink-3">(min.)</span>}</td>
                <td><div className="flex gap-1">{dati.settimane.map((s) => (
                  <span key={s.id} className={`grid h-6 w-6 place-items-center rounded text-[11px] font-bold ${c.settimane.includes(s.id) ? 'bg-brand text-white' : 'bg-surface-2 text-ink-3'}`}>{s.numero}</span>
                ))}</div></td>
                <td className="max-w-64 truncate text-ink-2">{c.competenze}</td>
                <td><Etichetta tono={c.stato === 'approvata' ? 'ok' : c.stato === 'rifiutata' ? 'errore' : 'brand'}>{c.stato}</Etichetta></td>
              </tr>
            ))}
          </tbody>
        </Tabella>
      )}
      <Modale titolo={aperta ? `${aperta.nome} ${aperta.cognome}` : ''} aperta={!!aperta} onChiudi={() => setAperta(null)}>
        {aperta && (
          <div className="flex flex-col gap-3 text-sm">
            <div><b>Età:</b> {eta(aperta.data_nascita)} anni · <b>Telefono:</b> <a className="text-brand-ink" href={`tel:${aperta.telefono}`}>{aperta.telefono}</a></div>
            <div><b>Settimane:</b> {dati.settimane.filter((s) => aperta.settimane.includes(s.id)).map((s) => s.nome).join(', ') || '—'}</div>
            {aperta.competenze && <div><b>Competenze:</b> {aperta.competenze}</div>}
            {aperta.esperienze && <div><b>Esperienze:</b> {aperta.esperienze}</div>}
            {aperta.genitore_nome && <div><b>Genitore:</b> {aperta.genitore_nome} · {aperta.genitore_telefono} {aperta.autorizzazione_genitore ? '✓ autorizza' : '✗ non autorizza'}</div>}
            <div className="mt-3 flex justify-end gap-2 border-t border-line pt-4">
              {aperta.stato !== 'rifiutata' && <Bottone variante="secondario" onClick={() => void decidi(aperta, false)}><XCircle className="h-4 w-4" /> Non accogliere</Bottone>}
              {aperta.stato !== 'approvata' && <Bottone onClick={() => void decidi(aperta, true)}><CheckCircle2 className="h-4 w-4" /> Approva</Bottone>}
            </div>
          </div>
        )}
      </Modale>
    </>
  )
}
