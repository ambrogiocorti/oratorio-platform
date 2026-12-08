import { Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Schede, Selezione, Spunta, Tabella, Titolo, Vuoto,
} from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { caricaEstate, propostaEstate } from '../lib/estate'
import { data, euro, nomeClasse, periodo } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import type { Attivita, Edizione, Fascia, Settimana } from '../lib/tipi'

type Scheda = 'generale' | 'settimane' | 'fasce' | 'attivita'

const STATI: { valore: Edizione['stato']; etichetta: string }[] = [
  { valore: 'bozza', etichetta: 'In preparazione (i genitori non la vedono)' },
  { valore: 'aperta', etichetta: 'Iscrizioni aperte' },
  { valore: 'chiusa', etichetta: 'Iscrizioni chiuse' },
]

export function Estate() {
  const { oratorio } = useSessione()
  const { dati, caricamento, errore, ricarica } = useCarica(() => caricaEstate(), [])
  const [scheda, setScheda] = useState<Scheda>('generale')
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null)

  async function esegui(op: () => PromiseLike<{ error: { message: string } | null }>, okTesto?: string) {
    setMsg(null)
    const { error } = await op()
    if (error) setMsg({ tipo: 'errore', testo: traduciErrore(error.message) })
    else {
      if (okTesto) setMsg({ tipo: 'ok', testo: okTesto })
      await ricarica()
    }
  }

  async function creaEstate() {
    const anno = new Date().getMonth() >= 8 ? new Date().getFullYear() + 1 : new Date().getFullYear()
    const p = propostaEstate(anno)
    setMsg(null)
    try {
      const e = ok(
        await supabase!.from('edizioni').insert({ oratorio_id: oratorio!.id, anno, nome: `Oratorio estivo ${anno}` }).select().single(),
      ) as Edizione
      ok(await supabase!.from('settimane').insert(p.settimane.map((s) => ({ ...s, edizione_id: e.id }))))
      ok(await supabase!.from('fasce').insert(p.fasce.map((f) => ({ ...f, edizione_id: e.id }))))
      await ricarica()
    } catch (err) {
      setMsg({ tipo: 'errore', testo: traduciErrore((err as Error).message) })
    }
  }

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>

  if (!dati?.edizione)
    return (
      <>
        <Titolo sotto="Settimane, fasce, prezzi, gite e piscina.">Configura l’estate</Titolo>
        <Scheda>
          <h2 className="text-lg font-bold">Nessuna estate configurata</h2>
          <p className="mt-1 text-ink-2">
            Creo una proposta di partenza: 5 settimane dalla seconda di giugno più una a settembre, le tre fasce
            (1ª-2ª, 3ª-4ª-5ª elementare, medie), €45 a settimana e €30 di sconto fratelli. Poi puoi cambiare tutto.
          </p>
          {msg && <div className="mt-4"><Avviso tipo={msg.tipo}>{msg.testo}</Avviso></div>}
          <Bottone className="mt-5" onClick={() => void creaEstate()}>Crea la proposta</Bottone>
        </Scheda>
      </>
    )

  const { edizione, settimane, fasce, attivita } = dati

  return (
    <>
      <Titolo
        sotto={
          <span className="inline-flex items-center gap-2">
            {edizione.nome}
            <Etichetta tono={edizione.stato === 'aperta' ? 'ok' : edizione.stato === 'chiusa' ? 'errore' : 'attesa'}>
              {STATI.find((s) => s.valore === edizione.stato)?.etichetta.split(' (')[0]}
            </Etichetta>
          </span>
        }
      >
        Configura l’estate
      </Titolo>
      <Schede<Scheda>
        attiva={scheda}
        onCambia={setScheda}
        schede={[
          { id: 'generale', etichetta: 'Generale e prezzi' },
          { id: 'settimane', etichetta: `Settimane (${settimane.length})` },
          { id: 'fasce', etichetta: `Fasce (${fasce.length})` },
          { id: 'attivita', etichetta: `Gite e piscina (${attivita.length})` },
        ]}
      />
      {msg && <div className="mb-4"><Avviso tipo={msg.tipo}>{msg.testo}</Avviso></div>}
      {scheda === 'generale' && <Generale edizione={edizione} esegui={esegui} />}
      {scheda === 'settimane' && <SezioneSettimane edizione={edizione} settimane={settimane} esegui={esegui} />}
      {scheda === 'fasce' && <SezioneFasce edizione={edizione} fasce={fasce} esegui={esegui} />}
      {scheda === 'attivita' && <SezioneAttivita settimane={settimane} fasce={fasce} attivita={attivita} esegui={esegui} />}
    </>
  )
}

type Esegui = (op: () => PromiseLike<{ error: { message: string } | null }>, okTesto?: string) => Promise<void>

function Generale({ edizione, esegui }: { edizione: Edizione; esegui: Esegui }) {
  const [e, setE] = useState(edizione)
  const salva = (ev: FormEvent) => {
    ev.preventDefault()
    void esegui(
      () =>
        supabase!
          .from('edizioni')
          .update({
            nome: e.nome, stato: e.stato, prezzo_settimana: e.prezzo_settimana, prezzo_mezza_giornata: e.prezzo_mezza_giornata,
            sconto_fratelli: e.sconto_fratelli, sconto_per_settimana: e.sconto_per_settimana,
            mezza_giornata_attiva: e.mezza_giornata_attiva, regolamento: e.regolamento,
          })
          .eq('id', e.id),
      'Impostazioni salvate.',
    )
  }
  const num = (v: string) => (v === '' ? 0 : Number(v))
  return (
    <Scheda>
      <form onSubmit={salva} className="grid gap-5 md:grid-cols-2">
        <Campo id="en" etichetta="Nome" value={e.nome} onChange={(x) => setE({ ...e, nome: x.target.value })} required />
        <Selezione id="es" etichetta="Stato delle iscrizioni" value={e.stato} opzioni={STATI}
          onChange={(x) => setE({ ...e, stato: x.target.value as Edizione['stato'] })} />
        <Campo id="ep" etichetta="Prezzo a settimana (€)" type="number" min={0} step="0.5" value={e.prezzo_settimana}
          onChange={(x) => setE({ ...e, prezzo_settimana: num(x.target.value) })} />
        <Campo id="em" etichetta="Prezzo mezza giornata (€)" type="number" min={0} step="0.5" value={e.prezzo_mezza_giornata}
          disabled={!e.mezza_giornata_attiva} onChange={(x) => setE({ ...e, prezzo_mezza_giornata: num(x.target.value) })} />
        <Campo id="ef" etichetta="Sconto fratelli (€)" type="number" min={0} step="0.5" value={e.sconto_fratelli}
          aiuto="Si applica a ogni figlio dopo il primo." onChange={(x) => setE({ ...e, sconto_fratelli: num(x.target.value) })} />
        <div className="flex flex-col justify-center gap-3">
          <Spunta id="esps" etichetta="Sconto per ogni settimana in comune" checked={e.sconto_per_settimana}
            descrizione="Altrimenti lo sconto vale una volta per tutta l’estate."
            onChange={(v) => setE({ ...e, sconto_per_settimana: v })} />
          <Spunta id="emga" etichetta="Offri la mezza giornata" checked={e.mezza_giornata_attiva}
            onChange={(v) => setE({ ...e, mezza_giornata_attiva: v })} />
        </div>
        <AreaTesto id="er" etichetta="Regolamento (lo leggono i genitori all’iscrizione)" className="md:col-span-2" rows={6}
          value={e.regolamento ?? ''} onChange={(x) => setE({ ...e, regolamento: x.target.value })} />
        <div className="md:col-span-2">
          <Bottone type="submit">Salva</Bottone>
        </div>
      </form>
    </Scheda>
  )
}

function SezioneSettimane({ edizione, settimane, esegui }: { edizione: Edizione; settimane: Settimana[]; esegui: Esegui }) {
  const [modifica, setModifica] = useState<Partial<Settimana> | null>(null)
  const salva = (ev: FormEvent) => {
    ev.preventDefault()
    const s = modifica!
    const riga = {
      edizione_id: edizione.id, numero: Number(s.numero), nome: s.nome, data_inizio: s.data_inizio, data_fine: s.data_fine,
      iscrizioni_fino: s.iscrizioni_fino || null, capienza: s.capienza ? Number(s.capienza) : null,
      lista_attesa: s.lista_attesa ?? true, piedibus_attivo: s.piedibus_attivo ?? false, bloccata: s.bloccata ?? false,
    }
    void esegui(() => (s.id ? supabase!.from('settimane').update(riga).eq('id', s.id) : supabase!.from('settimane').insert(riga))).then(
      () => setModifica(null),
    )
  }
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Bottone onClick={() => setModifica({ numero: settimane.length + 1, nome: `${settimane.length + 1}ª settimana`, lista_attesa: true })}>
          <Plus className="h-4 w-4" /> Aggiungi settimana
        </Bottone>
      </div>
      <Tabella>
        <thead>
          <tr><th>Settimana</th><th>Date</th><th>Iscrizioni fino al</th><th>Posti</th><th>Piedibus</th><th>Stato</th><th /></tr>
        </thead>
        <tbody>
          {settimane.map((s) => (
            <tr key={s.id} className="cursor-pointer hover:bg-surface-2" onClick={() => setModifica(s)}>
              <td className="font-semibold">{s.nome}</td>
              <td>{periodo(s.data_inizio, s.data_fine)}</td>
              <td>{s.iscrizioni_fino ? data(s.iscrizioni_fino) : '—'}</td>
              <td>{s.capienza ?? 'illimitati'}{s.capienza && s.lista_attesa ? ' + attesa' : ''}</td>
              <td>{s.piedibus_attivo ? <Etichetta tono="ok">attivo</Etichetta> : '—'}</td>
              <td>{s.bloccata ? <Etichetta tono="errore">bloccata</Etichetta> : <Etichetta>aperta</Etichetta>}</td>
              <td className="text-right text-brand-ink">Modifica</td>
            </tr>
          ))}
        </tbody>
      </Tabella>
      <Modale titolo={modifica?.id ? 'Modifica settimana' : 'Nuova settimana'} aperta={!!modifica} onChiudi={() => setModifica(null)}>
        {modifica && (
          <form onSubmit={salva} className="grid grid-cols-2 gap-4">
            <Campo id="sn" etichetta="N°" type="number" min={1} value={modifica.numero ?? ''} required
              onChange={(e) => setModifica({ ...modifica, numero: Number(e.target.value) })} />
            <Campo id="snm" etichetta="Nome" value={modifica.nome ?? ''} required onChange={(e) => setModifica({ ...modifica, nome: e.target.value })} />
            <Campo id="si" etichetta="Dal" type="date" value={modifica.data_inizio ?? ''} required onChange={(e) => setModifica({ ...modifica, data_inizio: e.target.value })} />
            <Campo id="sf" etichetta="Al" type="date" value={modifica.data_fine ?? ''} required onChange={(e) => setModifica({ ...modifica, data_fine: e.target.value })} />
            <Campo id="st" etichetta="Iscrizioni online fino al" type="date" value={modifica.iscrizioni_fino ?? ''}
              onChange={(e) => setModifica({ ...modifica, iscrizioni_fino: e.target.value })} />
            <Campo id="sc" etichetta="Posti (vuoto = illimitati)" type="number" min={1} value={modifica.capienza ?? ''}
              onChange={(e) => setModifica({ ...modifica, capienza: e.target.value ? Number(e.target.value) : null })} />
            <div className="col-span-2 flex flex-col gap-3">
              <Spunta id="sla" etichetta="Lista d’attesa quando i posti finiscono" checked={modifica.lista_attesa ?? true}
                onChange={(v) => setModifica({ ...modifica, lista_attesa: v })} />
              <Spunta id="spb" etichetta="Piedibus attivo" checked={modifica.piedibus_attivo ?? false}
                onChange={(v) => setModifica({ ...modifica, piedibus_attivo: v })} />
              <Spunta id="sbl" etichetta="Bloccata" descrizione="I genitori non possono più aggiungere o togliere questa settimana."
                checked={modifica.bloccata ?? false} onChange={(v) => setModifica({ ...modifica, bloccata: v })} />
            </div>
            <div className="col-span-2 flex justify-between gap-3">
              {modifica.id ? (
                <Bottone type="button" variante="testo" className="text-accent"
                  onClick={() => confirm('Eliminare la settimana e le relative iscrizioni?') &&
                    void esegui(() => supabase!.from('settimane').delete().eq('id', modifica.id!)).then(() => setModifica(null))}>
                  <Trash2 className="h-4 w-4" /> Elimina
                </Bottone>
              ) : <span />}
              <Bottone type="submit">Salva</Bottone>
            </div>
          </form>
        )}
      </Modale>
    </>
  )
}

function SezioneFasce({ edizione, fasce, esegui }: { edizione: Edizione; fasce: Fascia[]; esegui: Esegui }) {
  const { dati: sedi } = useCarica(async () => ok(await supabase!.from('sedi').select('id, nome').order('nome')) as { id: string; nome: string }[], [])
  const [modifica, setModifica] = useState<Partial<Fascia> | null>(null)
  const classi = [1, 2, 3, 4, 5, 6, 7, 8].map((c) => ({ valore: c, etichetta: nomeClasse(c) }))
  const salva = (ev: FormEvent) => {
    ev.preventDefault()
    const f = modifica!
    const riga = {
      edizione_id: edizione.id, nome: f.nome, classe_min: Number(f.classe_min), classe_max: Number(f.classe_max),
      sede_id: f.sede_id || null, orario: f.orario || null, pranzo: f.pranzo ?? 'pasta', ordine: Number(f.ordine ?? 0),
    }
    void esegui(() => (f.id ? supabase!.from('fasce').update(riga).eq('id', f.id) : supabase!.from('fasce').insert(riga))).then(() =>
      setModifica(null),
    )
  }
  const nomeSede = (id: string | null) => sedi?.find((s) => s.id === id)?.nome ?? '—'
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Bottone onClick={() => setModifica({ classe_min: 1, classe_max: 1, pranzo: 'pasta', ordine: fasce.length + 1 })}>
          <Plus className="h-4 w-4" /> Aggiungi fascia
        </Bottone>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {fasce.map((f) => (
          <button key={f.id} onClick={() => setModifica(f)} className="rounded-xl border border-line bg-surface p-5 text-left hover:border-brand-ink/40">
            <div className="text-lg font-bold">{f.nome}</div>
            <div className="mt-1 text-sm text-ink-3">{nomeClasse(f.classe_min)} → {nomeClasse(f.classe_max)}</div>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-ink-3">Sede</dt><dd>{nomeSede(f.sede_id)}</dd>
              <dt className="text-ink-3">Orario</dt><dd>{f.orario || '—'}</dd>
              <dt className="text-ink-3">Pranzo</dt><dd>{f.pranzo === 'pasta' ? 'Pasta inclusa' : f.pranzo === 'sacco' ? 'Al sacco' : 'Nessuno'}</dd>
            </dl>
          </button>
        ))}
      </div>
      <Modale titolo={modifica?.id ? 'Modifica fascia' : 'Nuova fascia'} aperta={!!modifica} onChiudi={() => setModifica(null)}>
        {modifica && (
          <form onSubmit={salva} className="grid grid-cols-2 gap-4">
            <Campo id="fn" etichetta="Nome" className="col-span-2" value={modifica.nome ?? ''} required onChange={(e) => setModifica({ ...modifica, nome: e.target.value })} />
            <Selezione id="fmin" etichetta="Dalla classe" opzioni={classi} value={modifica.classe_min} onChange={(e) => setModifica({ ...modifica, classe_min: Number(e.target.value) })} />
            <Selezione id="fmax" etichetta="Alla classe" opzioni={classi} value={modifica.classe_max} onChange={(e) => setModifica({ ...modifica, classe_max: Number(e.target.value) })} />
            <Selezione id="fs" etichetta="Sede" vuota="—" opzioni={(sedi ?? []).map((s) => ({ valore: s.id, etichetta: s.nome }))}
              value={modifica.sede_id ?? ''} onChange={(e) => setModifica({ ...modifica, sede_id: e.target.value || null })} />
            <Campo id="fo" etichetta="Orario" placeholder="8:30-17:00" value={modifica.orario ?? ''} onChange={(e) => setModifica({ ...modifica, orario: e.target.value })} />
            <Selezione id="fp" etichetta="Pranzo" value={modifica.pranzo}
              opzioni={[{ valore: 'pasta', etichetta: 'Pasta inclusa' }, { valore: 'sacco', etichetta: 'Pranzo al sacco' }, { valore: 'nessuno', etichetta: 'Nessuno' }]}
              onChange={(e) => setModifica({ ...modifica, pranzo: e.target.value as Fascia['pranzo'] })} />
            <Campo id="ford" etichetta="Ordine" type="number" value={modifica.ordine ?? 0} onChange={(e) => setModifica({ ...modifica, ordine: Number(e.target.value) })} />
            <div className="col-span-2 flex justify-between">
              {modifica.id ? (
                <Bottone type="button" variante="testo" className="text-accent"
                  onClick={() => confirm('Eliminare la fascia?') && void esegui(() => supabase!.from('fasce').delete().eq('id', modifica.id!)).then(() => setModifica(null))}>
                  <Trash2 className="h-4 w-4" /> Elimina
                </Bottone>
              ) : <span />}
              <Bottone type="submit">Salva</Bottone>
            </div>
          </form>
        )}
      </Modale>
    </>
  )
}

function SezioneAttivita({ settimane, fasce, attivita, esegui }: { settimane: Settimana[]; fasce: Fascia[]; attivita: Attivita[]; esegui: Esegui }) {
  const [modifica, setModifica] = useState<Partial<Attivita> | null>(null)
  const salva = (ev: FormEvent) => {
    ev.preventDefault()
    const a = modifica!
    const riga = {
      settimana_id: a.settimana_id, fascia_id: a.fascia_id || null, tipo: a.tipo, titolo: a.titolo, data: a.data,
      prezzo: Number(a.prezzo ?? 0), sesso: a.sesso || null, iscrizione_richiesta: a.iscrizione_richiesta ?? true,
      accompagnatori_richiesti: a.accompagnatori_richiesti ?? false, descrizione: a.descrizione || null,
    }
    void esegui(() => (a.id ? supabase!.from('attivita').update(riga).eq('id', a.id) : supabase!.from('attivita').insert(riga))).then(() =>
      setModifica(null),
    )
  }
  const nomeS = (id: string) => settimane.find((s) => s.id === id)?.nome ?? ''
  const nomeF = (id: string | null) => (id ? fasce.find((f) => f.id === id)?.nome : 'Tutte le fasce')
  if (settimane.length === 0) return <Vuoto titolo="Prima aggiungi le settimane" />
  return (
    <>
      <div className="mb-4 flex justify-end gap-2">
        <Bottone variante="secondario" onClick={() => setModifica({ tipo: 'piscina', titolo: 'Piscina', settimana_id: settimane[0].id, iscrizione_richiesta: false, prezzo: 0 })}>
          <Plus className="h-4 w-4" /> Piscina
        </Bottone>
        <Bottone onClick={() => setModifica({ tipo: 'gita', settimana_id: settimane[0].id, iscrizione_richiesta: true, prezzo: 30 })}>
          <Plus className="h-4 w-4" /> Gita
        </Bottone>
      </div>
      {attivita.length === 0 ? (
        <Vuoto titolo="Nessuna gita o piscina">Aggiungi le gite (con prezzo) e i giorni di piscina per fascia e genere.</Vuoto>
      ) : (
        <Tabella>
          <thead><tr><th>Data</th><th>Attività</th><th>Settimana</th><th>Per</th><th>Prezzo</th><th /></tr></thead>
          <tbody>
            {attivita.map((a) => (
              <tr key={a.id} className="cursor-pointer hover:bg-surface-2" onClick={() => setModifica(a)}>
                <td className="whitespace-nowrap">{data(a.data, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                <td><span className="font-semibold">{a.titolo}</span> <Etichetta tono={a.tipo === 'gita' ? 'brand' : 'neutro'}>{a.tipo}</Etichetta></td>
                <td>{nomeS(a.settimana_id)}</td>
                <td>{nomeF(a.fascia_id)}{a.sesso ? ` · ${a.sesso === 'M' ? 'maschi' : 'femmine'}` : ''}</td>
                <td>{a.prezzo > 0 ? euro(a.prezzo) : 'gratis'}</td>
                <td className="text-right text-brand-ink">Modifica</td>
              </tr>
            ))}
          </tbody>
        </Tabella>
      )}
      <Modale titolo={modifica?.id ? 'Modifica attività' : 'Nuova attività'} aperta={!!modifica} onChiudi={() => setModifica(null)}>
        {modifica && (
          <form onSubmit={salva} className="grid grid-cols-2 gap-4">
            <Selezione id="at" etichetta="Tipo" value={modifica.tipo}
              opzioni={[{ valore: 'gita', etichetta: 'Gita' }, { valore: 'piscina', etichetta: 'Piscina' }, { valore: 'altro', etichetta: 'Altro' }]}
              onChange={(e) => setModifica({ ...modifica, tipo: e.target.value as Attivita['tipo'] })} />
            <Campo id="atit" etichetta="Titolo" required value={modifica.titolo ?? ''} onChange={(e) => setModifica({ ...modifica, titolo: e.target.value })} />
            <Selezione id="as" etichetta="Settimana" value={modifica.settimana_id} opzioni={settimane.map((s) => ({ valore: s.id, etichetta: s.nome }))}
              onChange={(e) => setModifica({ ...modifica, settimana_id: e.target.value })} />
            <Campo id="ad" etichetta="Giorno" type="date" required value={modifica.data ?? ''} onChange={(e) => setModifica({ ...modifica, data: e.target.value })} />
            <Selezione id="af" etichetta="Fascia" vuota="Tutte le fasce" value={modifica.fascia_id ?? ''} opzioni={fasce.map((f) => ({ valore: f.id, etichetta: f.nome }))}
              onChange={(e) => setModifica({ ...modifica, fascia_id: e.target.value || null })} />
            <Selezione id="asx" etichetta="Genere" vuota="Tutti" value={modifica.sesso ?? ''}
              opzioni={[{ valore: 'M', etichetta: 'Solo maschi' }, { valore: 'F', etichetta: 'Solo femmine' }]}
              onChange={(e) => setModifica({ ...modifica, sesso: (e.target.value || null) as Attivita['sesso'] })} />
            <Campo id="ap" etichetta="Prezzo (€)" type="number" min={0} step="0.5" value={modifica.prezzo ?? 0} onChange={(e) => setModifica({ ...modifica, prezzo: Number(e.target.value) })} />
            <div className="col-span-2 flex flex-col gap-3">
              <Spunta id="air" etichetta="Serve l’iscrizione" descrizione="Se tolta, partecipano tutti gli iscritti alla settimana (es. piscina)."
                checked={modifica.iscrizione_richiesta ?? true} onChange={(v) => setModifica({ ...modifica, iscrizione_richiesta: v })} />
              <Spunta id="aac" etichetta="Servono accompagnatori adulti" descrizione="I genitori potranno offrirsi all’iscrizione."
                checked={modifica.accompagnatori_richiesti ?? false} onChange={(v) => setModifica({ ...modifica, accompagnatori_richiesti: v })} />
            </div>
            <AreaTesto id="ade" etichetta="Descrizione" className="col-span-2" value={modifica.descrizione ?? ''} onChange={(e) => setModifica({ ...modifica, descrizione: e.target.value })} />
            <div className="col-span-2 flex justify-between">
              {modifica.id ? (
                <Bottone type="button" variante="testo" className="text-accent"
                  onClick={() => confirm('Eliminare l’attività?') && void esegui(() => supabase!.from('attivita').delete().eq('id', modifica.id!)).then(() => setModifica(null))}>
                  <Trash2 className="h-4 w-4" /> Elimina
                </Bottone>
              ) : <span />}
              <Bottone type="submit">Salva</Bottone>
            </div>
          </form>
        )}
      </Modale>
    </>
  )
}
