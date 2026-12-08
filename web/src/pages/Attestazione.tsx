import { useParams } from 'react-router'
import { Avviso, Bottone, Caricamento } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { dataLunga, euro, periodo } from '../lib/formato'
import { pagamentiCentroEstivo } from '../lib/contabilita'
import { supabase } from '../lib/supabase'
import type { Contatto, Iscrizione, IscrizioneSettimana, Pagamento, Ragazzo, Settimana } from '../lib/tipi'
import { NOMI_METODI } from './Pagamenti'
import { inLettere } from './Stampe'

async function carica(famigliaId: string, anno: number) {
  const [ente, fam, contatti, ragazzi, pagamenti, edizioni] = await Promise.all([
    supabase!.rpc('dati_ente'),
    supabase!.from('famiglie').select('nome').eq('id', famigliaId).single(),
    supabase!.from('contatti').select('*').eq('famiglia_id', famigliaId).in('relazione', ['madre', 'padre', 'tutore']),
    supabase!.from('ragazzi').select('*').eq('famiglia_id', famigliaId).order('data_nascita'),
    supabase!.from('pagamenti').select('*').eq('famiglia_id', famigliaId).gte('pagato_il', `${anno}-01-01`).lte('pagato_il', `${anno}-12-31`).order('pagato_il'),
    supabase!.from('edizioni').select('id').eq('anno', anno),
  ])
  const r = ok(ragazzi) as Ragazzo[]
  const ed = (ok(edizioni) as { id: string }[]).map((e) => e.id)
  const isc = r.length && ed.length
    ? (ok(await supabase!.from('iscrizioni').select('*').in('edizione_id', ed).in('ragazzo_id', r.map((x) => x.id)).eq('stato', 'confermata')) as Iscrizione[])
    : []
  const [sett, isSett, cf] = await Promise.all([
    ed.length ? supabase!.from('settimane').select('*').in('edizione_id', ed).order('numero') : Promise.resolve({ data: [], error: null }),
    isc.length ? supabase!.from('iscrizioni_settimane').select('*').in('iscrizione_id', isc.map((i) => i.id)).eq('stato', 'confermata') : Promise.resolve({ data: [], error: null }),
    r.length ? supabase!.from('ragazzi_dati_sanitari').select('ragazzo_id, codice_fiscale').in('ragazzo_id', r.map((x) => x.id)) : Promise.resolve({ data: [], error: null }),
  ])
  return {
    ente: (ok(ente) as { nome: string; ente_nome: string | null; ente_codice_fiscale: string | null; ente_indirizzo: string | null }[])[0],
    famiglia: (ok(fam) as { nome: string }).nome,
    genitori: ok(contatti) as Contatto[],
    ragazzi: r, iscrizioni: isc,
    settimane: ok(sett) as Settimana[],
    iscrizioniSettimane: ok(isSett) as IscrizioneSettimana[],
    cf: new Map((ok(cf) as { ragazzo_id: string; codice_fiscale: string | null }[]).map((x) => [x.ragazzo_id, x.codice_fiscale])),
    pagamenti: pagamentiCentroEstivo(ok(pagamenti) as Pagamento[]),
  }
}

/** Attestazione delle spese per il centro estivo, per la domanda del bonus INPS o la dichiarazione dei redditi. */
export function Attestazione() {
  const { famigliaId, anno } = useParams()
  const a = Number(anno)
  const { dati, errore } = useCarica(() => carica(famigliaId!, a), [famigliaId, a])
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  const totale = dati.pagamenti.reduce((s, p) => s + Number(p.importo), 0)
  const frequentanti = dati.ragazzi
    .map((r) => {
      const i = dati.iscrizioni.find((x) => x.ragazzo_id === r.id)
      const sett = i ? dati.iscrizioniSettimane.filter((x) => x.iscrizione_id === i.id).map((x) => dati.settimane.find((s) => s.id === x.settimana_id)).filter((s) => !!s) : []
      return { r, sett }
    })
    .filter((x) => x.sett.length > 0)
  const genitori = dati.genitori.map((g) => `${g.nome} ${g.cognome}`).join(' e ') || dati.famiglia

  return (
    <div className="mx-auto max-w-2xl bg-white p-10 text-black print:p-0">
      <div className="mb-6 flex justify-end print:hidden"><Bottone onClick={() => window.print()}>Stampa / salva PDF</Bottone></div>
      <div className="border-b-2 border-black pb-4">
        <div className="text-xl font-bold">{dati.ente.ente_nome || dati.ente.nome}</div>
        {dati.ente.ente_indirizzo && <div className="text-sm">{dati.ente.ente_indirizzo}</div>}
        {dati.ente.ente_codice_fiscale && <div className="text-sm">Codice fiscale {dati.ente.ente_codice_fiscale}</div>}
      </div>
      <h1 className="mt-8 text-2xl font-bold">Attestazione di frequenza e di spesa · centro estivo {a}</h1>
      {!dati.ente.ente_codice_fiscale && (
        <div className="mt-4 print:hidden"><Avviso tipo="errore">Mancano i dati dell’ente (nome e codice fiscale): il don li inserisce in Impostazioni.</Avviso></div>
      )}
      <p className="mt-6 leading-7">
        Si attesta che i seguenti minori, figli di <b>{genitori}</b>, hanno frequentato il centro estivo dell’oratorio nei periodi indicati:
      </p>
      <table className="mt-4 w-full border-collapse text-sm">
        <thead><tr className="border-b border-black text-left"><th className="py-1">Nome e cognome</th><th>Codice fiscale</th><th>Nato/a il</th><th>Periodi</th></tr></thead>
        <tbody>
          {frequentanti.map(({ r, sett }) => (
            <tr key={r.id} className="border-b border-black/30 align-top">
              <td className="py-1.5 font-semibold">{r.nome} {r.cognome}</td>
              <td className="font-mono">{dati.cf.get(r.id) || '—'}</td>
              <td>{dataLunga(r.data_nascita)}</td>
              <td>{sett.map((s) => <div key={s!.id}>{periodo(s!.data_inizio, s!.data_fine)}</div>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-6 leading-7">
        e che per la frequenza è stata versata nell’anno {a} la somma complessiva di <b>{euro(totale)}</b> (euro {inLettere(totale)}), come segue:
      </p>
      <table className="mt-3 w-full border-collapse text-sm">
        <thead><tr className="border-b border-black text-left"><th className="py-1">Data</th><th>Causale</th><th>Metodo</th><th className="text-right">Importo</th></tr></thead>
        <tbody>
          {dati.pagamenti.map((p) => (
            <tr key={p.id} className="border-b border-black/30">
              <td className="py-1">{dataLunga(p.pagato_il)}</td><td>{p.causale}</td><td>{NOMI_METODI[p.metodo]}</td>
              <td className="text-right tabular-nums">{euro(Number(p.importo))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-6 text-xs">Sono escluse le ricariche del bar. Documento rilasciato su richiesta dell’interessato per gli usi consentiti dalla legge.</p>
      <div className="mt-14 flex justify-between text-sm">
        <span>Cernusco sul Naviglio, {dataLunga(new Date().toISOString())}</span>
        <div className="w-64 border-t border-black pt-2 text-center">Il responsabile (timbro e firma)</div>
      </div>
    </div>
  )
}
