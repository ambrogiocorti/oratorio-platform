import { HeartPulse, Pencil, Phone, Plus, Trash2, UserPlus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AreaTesto, Avviso, Bottone, Caricamento, Campo, Etichetta, Modale, Scheda, Selezione, Spunta, Titolo, Vuoto } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { traduciErrore } from '../lib/errori'
import { CLASSI, data, eta, nomeClasse, TAGLIE } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import { SaldoEPagaOnline } from '../components/PagaOnline'
import type { Contatto, DatiSanitari, Ragazzo } from '../lib/tipi'

export function Famiglia() {
  const { famigliaId } = useSessione()
  if (!famigliaId) return <CreaFamiglia />
  return <MiaFamiglia famigliaId={famigliaId} />
}

function CreaFamiglia() {
  const { profilo, ricarica } = useSessione()
  const [nome, setNome] = useState(profilo?.cognome ? `Famiglia ${profilo.cognome}` : '')
  const [relazione, setRelazione] = useState<Contatto['relazione']>('madre')
  const [telefono, setTelefono] = useState(profilo?.telefono ?? '')
  const [errore, setErrore] = useState<string | null>(null)
  async function crea(e: FormEvent) {
    e.preventDefault()
    setErrore(null)
    const { data: id, error } = await supabase!.rpc('crea_mia_famiglia', { p_nome: nome.trim() })
    if (error) return setErrore(traduciErrore(error.message))
    // il genitore che crea la famiglia diventa il primo contatto
    if (profilo)
      await supabase!.from('contatti').insert({
        famiglia_id: id, relazione, nome: profilo.nome, cognome: profilo.cognome,
        email: profilo.email, telefono: telefono.trim() || null, delegato_ritiro: true,
      })
    await ricarica()
  }
  return (
    <div className="max-w-lg">
      <Titolo sotto="Un profilo per tutta la famiglia: genitori, figli e iscrizioni in un unico posto.">Crea la tua famiglia</Titolo>
      <Scheda>
        <form onSubmit={crea} className="flex flex-col gap-4">
          <Campo id="nf" etichetta="Nome della famiglia" required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Famiglia Rossi" />
          <div className="grid grid-cols-2 gap-3">
            <Selezione id="nr" etichetta="Tu sei" value={relazione}
              opzioni={[{ valore: 'madre', etichetta: 'La madre' }, { valore: 'padre', etichetta: 'Il padre' }, { valore: 'tutore', etichetta: 'Tutore' }]}
              onChange={(e) => setRelazione(e.target.value as Contatto['relazione'])} />
            <Campo id="nt" etichetta="Il tuo telefono" type="tel" required value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          </div>
          {errore && <Avviso tipo="errore">{errore}</Avviso>}
          <Bottone type="submit" disabled={!nome.trim()}>Crea famiglia</Bottone>
        </form>
      </Scheda>
    </div>
  )
}

type DatiFamiglia = { nome: string; contatti: Contatto[]; ragazzi: Ragazzo[]; sanitari: DatiSanitari[] }

function MiaFamiglia({ famigliaId }: { famigliaId: string }) {
  const { dati, caricamento, errore, ricarica } = useCarica<DatiFamiglia>(async () => {
    const [f, c, r] = await Promise.all([
      supabase!.from('famiglie').select('nome').eq('id', famigliaId).single(),
      supabase!.from('contatti').select('*').eq('famiglia_id', famigliaId).order('created_at'),
      supabase!.from('ragazzi').select('*').eq('famiglia_id', famigliaId).order('data_nascita'),
    ])
    const ragazzi = ok(r) as Ragazzo[]
    const s = ragazzi.length
      ? (ok(await supabase!.from('ragazzi_dati_sanitari').select('*').in('ragazzo_id', ragazzi.map((x) => x.id))) as DatiSanitari[])
      : []
    return { nome: ok(f).nome, contatti: ok(c) as Contatto[], ragazzi, sanitari: s }
  }, [famigliaId])
  const [contatto, setContatto] = useState<Partial<Contatto> | null>(null)
  const [figlio, setFiglio] = useState<Partial<Ragazzo> | null>(null)

  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null

  return (
    <>
      <Titolo sotto="Genitori, delegati al ritiro e figli. Allergie e note sanitarie le vedono solo segreteria e don.">{dati.nome}</Titolo>

      <SaldoEPagaOnline famigliaId={famigliaId!} />
      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Figli</h2>
          <Bottone onClick={() => setFiglio({ famiglia_id: famigliaId, sesso: 'M', cognome: dati.ragazzi[0]?.cognome ?? '' })}>
            <Plus className="h-4 w-4" /> Aggiungi figlio
          </Bottone>
        </div>
        {dati.ragazzi.length === 0 ? (
          <Vuoto titolo="Nessun figlio inserito">Aggiungi i tuoi figli per poterli iscrivere.</Vuoto>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {dati.ragazzi.map((r) => {
              const s = dati.sanitari.find((x) => x.ragazzo_id === r.id)
              const allerta = s && (s.allergie || s.intolleranze || s.farmaci)
              return (
                <Scheda key={r.id} className="!p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-lg font-bold">{r.nome} {r.cognome}</div>
                      <div className="text-sm text-ink-3">
                        {nomeClasse(r.classe)} · {eta(r.data_nascita)} anni · nato/a il {data(r.data_nascita, { day: 'numeric', month: 'long', year: 'numeric' })}
                      </div>
                    </div>
                    <button onClick={() => setFiglio(r)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-3 hover:bg-surface-2" title="Modifica">
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {allerta ? <Etichetta tono="attesa"><HeartPulse className="h-3 w-3" /> Note sanitarie</Etichetta> : <Etichetta>Nessuna allergia segnalata</Etichetta>}
                    {r.taglia_maglietta && <Etichetta>Maglietta {r.taglia_maglietta}</Etichetta>}
                  </div>
                </Scheda>
              )
            })}
          </div>
        )}
        {dati.ragazzi.length > 0 && (
          <Link to="/iscrizione" className="mt-4 inline-flex items-center gap-2 font-semibold text-brand-ink hover:underline">
            Vai all’iscrizione all’oratorio estivo →
          </Link>
        )}
        {dati.ragazzi.length > 0 && (
          <div className="mt-2 text-sm text-ink-3">
            Attestazione delle spese per il bonus centri estivi INPS:{' '}
            {[new Date().getFullYear() - 1, new Date().getFullYear()].map((a) => (
              <Link key={a} to={`/attestazione/${famigliaId}/${a}`} className="mr-3 font-semibold text-brand-ink hover:underline">{a}</Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Genitori e delegati</h2>
          <Bottone variante="secondario" onClick={() => setContatto({ famiglia_id: famigliaId, relazione: 'padre', delegato_ritiro: true })}>
            <UserPlus className="h-4 w-4" /> Aggiungi
          </Bottone>
        </div>
        <Scheda className="!p-0">
          <ul className="divide-y divide-line">
            {dati.contatti.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="font-semibold">{c.nome} {c.cognome} <span className="font-normal text-ink-3">· {c.relazione}</span></div>
                  <div className="flex flex-wrap gap-x-4 text-sm text-ink-3">
                    {c.telefono && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{c.telefono}</span>}
                    {c.email && <span>{c.email}</span>}
                    {c.delegato_ritiro && <span>può ritirare</span>}
                  </div>
                </div>
                <button onClick={() => setContatto(c)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-surface-2" title="Modifica">
                  <Pencil className="h-4 w-4" />
                </button>
              </li>
            ))}
            {dati.contatti.length === 0 && <li className="px-5 py-6 text-center text-ink-3">Aggiungi almeno un genitore con il telefono.</li>}
          </ul>
        </Scheda>
      </section>

      <ModaleContatto contatto={contatto} onChiudi={() => setContatto(null)} onSalvato={ricarica} />
      <ModaleFiglio figlio={figlio} sanitari={dati.sanitari.find((s) => s.ragazzo_id === figlio?.id)} onChiudi={() => setFiglio(null)} onSalvato={ricarica} />
    </>
  )
}

function ModaleContatto({ contatto, onChiudi, onSalvato }: { contatto: Partial<Contatto> | null; onChiudi: () => void; onSalvato: () => Promise<void> }) {
  const [c, setC] = useState<Partial<Contatto> | null>(contatto)
  const [errore, setErrore] = useState<string | null>(null)
  useEffect(() => { setC(contatto); setErrore(null) }, [contatto])
  if (!c) return null
  async function salva(e: FormEvent) {
    e.preventDefault()
    const riga = {
      famiglia_id: c!.famiglia_id, relazione: c!.relazione, nome: c!.nome?.trim(), cognome: c!.cognome?.trim(),
      telefono: c!.telefono?.trim() || null, email: c!.email?.trim() || null, delegato_ritiro: c!.delegato_ritiro ?? false,
      data_nascita: c!.data_nascita || null,
    }
    const { error } = c!.id ? await supabase!.from('contatti').update(riga).eq('id', c!.id) : await supabase!.from('contatti').insert(riga)
    if (error) return setErrore(traduciErrore(error.message))
    await onSalvato()
    onChiudi()
  }
  async function elimina() {
    if (!confirm('Eliminare questo contatto?')) return
    const { error } = await supabase!.from('contatti').delete().eq('id', c!.id!)
    if (error) return setErrore(traduciErrore(error.message))
    await onSalvato()
    onChiudi()
  }
  return (
    <Modale titolo={c.id ? 'Modifica contatto' : 'Nuovo contatto'} aperta onChiudi={onChiudi}>
      <form onSubmit={salva} className="grid grid-cols-2 gap-4">
        <Selezione id="cr" etichetta="Chi è" className="col-span-2" value={c.relazione}
          opzioni={[{ valore: 'madre', etichetta: 'Madre' }, { valore: 'padre', etichetta: 'Padre' }, { valore: 'tutore', etichetta: 'Tutore' }, { valore: 'delegato', etichetta: 'Delegato al ritiro (nonni, amici…)' }]}
          onChange={(e) => setC({ ...c, relazione: e.target.value as Contatto['relazione'] })} />
        <Campo id="cn" etichetta="Nome" required value={c.nome ?? ''} onChange={(e) => setC({ ...c, nome: e.target.value })} />
        <Campo id="cc" etichetta="Cognome" required value={c.cognome ?? ''} onChange={(e) => setC({ ...c, cognome: e.target.value })} />
        <Campo id="ct" etichetta="Telefono" type="tel" required value={c.telefono ?? ''} onChange={(e) => setC({ ...c, telefono: e.target.value })} />
        <Campo id="ce" etichetta="Email" type="email" value={c.email ?? ''} onChange={(e) => setC({ ...c, email: e.target.value })} />
        {c.relazione === 'delegato' && (
          <Campo id="cdn" etichetta="Data di nascita" type="date" required value={c.data_nascita ?? ''}
            onChange={(e) => setC({ ...c, data_nascita: e.target.value })} />
        )}
        <div className="col-span-2">
          <Spunta id="cd" etichetta="Può ritirare i ragazzi" checked={c.delegato_ritiro ?? false} onChange={(v) => setC({ ...c, delegato_ritiro: v })} />
        </div>
        {errore && <div className="col-span-2"><Avviso tipo="errore">{errore}</Avviso></div>}
        <div className="col-span-2 flex justify-between">
          {c.id ? <Bottone type="button" variante="testo" className="text-accent" onClick={() => void elimina()}><Trash2 className="h-4 w-4" /> Elimina</Bottone> : <span />}
          <Bottone type="submit">Salva</Bottone>
        </div>
      </form>
    </Modale>
  )
}

function ModaleFiglio({ figlio, sanitari, onChiudi, onSalvato }: {
  figlio: Partial<Ragazzo> | null; sanitari?: DatiSanitari; onChiudi: () => void; onSalvato: () => Promise<void>
}) {
  const [r, setR] = useState<Partial<Ragazzo> | null>(figlio)
  const [s, setS] = useState<Partial<DatiSanitari>>(sanitari ?? {})
  const [errore, setErrore] = useState<string | null>(null)
  useEffect(() => { setR(figlio); setS(sanitari ?? {}); setErrore(null) }, [figlio, sanitari])
  if (!r) return null
  async function salva(e: FormEvent) {
    e.preventDefault()
    setErrore(null)
    const riga = {
      famiglia_id: r!.famiglia_id, nome: r!.nome?.trim(), cognome: r!.cognome?.trim(), sesso: r!.sesso,
      data_nascita: r!.data_nascita, luogo_nascita: r!.luogo_nascita?.trim() || null, classe: r!.classe ? Number(r!.classe) : null,
      taglia_maglietta: r!.taglia_maglietta || null, note: r!.note?.trim() || null,
    }
    try {
      const salvato = ok(
        r!.id
          ? await supabase!.from('ragazzi').update(riga).eq('id', r!.id).select('id').single()
          : await supabase!.from('ragazzi').insert(riga).select('id').single(),
      ) as { id: string }
      ok(
        await supabase!.from('ragazzi_dati_sanitari').upsert({
          ragazzo_id: salvato.id, allergie: s.allergie?.trim() || null, intolleranze: s.intolleranze?.trim() || null,
          farmaci: s.farmaci?.trim() || null, note_sanitarie: s.note_sanitarie?.trim() || null,
          codice_fiscale: s.codice_fiscale?.trim().toUpperCase() || null,
          senza_glutine: s.senza_glutine ?? false, vegetariana: s.vegetariana ?? false,
        }),
      )
      await onSalvato()
      onChiudi()
    } catch (err) {
      setErrore(traduciErrore((err as Error).message))
    }
  }
  return (
    <Modale titolo={r.id ? `${r.nome} ${r.cognome}` : 'Nuovo figlio'} aperta onChiudi={onChiudi} larga>
      <form onSubmit={salva} className="grid gap-4 sm:grid-cols-2">
        <Campo id="rn" etichetta="Nome" required value={r.nome ?? ''} onChange={(e) => setR({ ...r, nome: e.target.value })} />
        <Campo id="rc" etichetta="Cognome" required value={r.cognome ?? ''} onChange={(e) => setR({ ...r, cognome: e.target.value })} />
        <Campo id="rd" etichetta="Data di nascita" type="date" required value={r.data_nascita ?? ''} onChange={(e) => setR({ ...r, data_nascita: e.target.value })} />
        <Campo id="rl" etichetta="Luogo di nascita" value={r.luogo_nascita ?? ''} onChange={(e) => setR({ ...r, luogo_nascita: e.target.value })} />
        <Selezione id="rs" etichetta="Sesso" value={r.sesso} opzioni={[{ valore: 'M', etichetta: 'Maschio' }, { valore: 'F', etichetta: 'Femmina' }]}
          onChange={(e) => setR({ ...r, sesso: e.target.value as Ragazzo['sesso'] })} />
        <Selezione id="rcl" etichetta="Classe frequentata quest’anno" vuota="Scegli…" required value={r.classe ?? ''} opzioni={CLASSI}
          onChange={(e) => setR({ ...r, classe: e.target.value ? Number(e.target.value) : null })} />
        <Selezione id="rt" etichetta="Taglia maglietta" vuota="—" value={r.taglia_maglietta ?? ''} opzioni={TAGLIE.map((t) => ({ valore: t, etichetta: t }))}
          onChange={(e) => setR({ ...r, taglia_maglietta: e.target.value })} />
        <Campo id="rcf" etichetta="Codice fiscale" value={s.codice_fiscale ?? ''} onChange={(e) => setS({ ...s, codice_fiscale: e.target.value })} />
        <div className="sm:col-span-2 mt-2 rounded-xl border border-line bg-surface-2/60 p-4">
          <div className="mb-3 flex items-center gap-2 font-semibold"><HeartPulse className="h-4 w-4 text-accent" /> Salute e alimentazione</div>
          <p className="mb-4 text-sm text-ink-3">Queste informazioni le vedono solo la segreteria e il don. Ai cuochi arrivano solo allergie, intolleranze e dieta.</p>
          <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2">
            <Spunta id="sg" etichetta="Dieta senza glutine" checked={s.senza_glutine ?? false} onChange={(v) => setS({ ...s, senza_glutine: v })} />
            <Spunta id="sv" etichetta="Dieta vegetariana" checked={s.vegetariana ?? false} onChange={(v) => setS({ ...s, vegetariana: v })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <AreaTesto id="sa" etichetta="Allergie" rows={2} placeholder="es. arachidi, punture d’insetto" value={s.allergie ?? ''} onChange={(e) => setS({ ...s, allergie: e.target.value })} />
            <AreaTesto id="si" etichetta="Intolleranze" rows={2} placeholder="es. lattosio, niente maiale" value={s.intolleranze ?? ''} onChange={(e) => setS({ ...s, intolleranze: e.target.value })} />
            <AreaTesto id="sf" etichetta="Farmaci" rows={2} value={s.farmaci ?? ''} onChange={(e) => setS({ ...s, farmaci: e.target.value })} />
            <AreaTesto id="sn" etichetta="Altre note sanitarie" rows={2} value={s.note_sanitarie ?? ''} onChange={(e) => setS({ ...s, note_sanitarie: e.target.value })} />
          </div>
        </div>
        <AreaTesto id="rno" etichetta="Altre note per gli educatori" className="sm:col-span-2" rows={2} value={r.note ?? ''} onChange={(e) => setR({ ...r, note: e.target.value })} />
        {errore && <div className="sm:col-span-2"><Avviso tipo="errore">{errore}</Avviso></div>}
        <div className="sm:col-span-2 flex justify-end"><Bottone type="submit">Salva</Bottone></div>
      </form>
    </Modale>
  )
}
