import { Download, FileText } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Avviso, Bottone, Caricamento, Campo, Etichetta, Selezione, Statistica, Tabella, Titolo, Vuoto } from '../components/ui'
import { aCSV, scaricaCSV } from '../lib/csv'
import { ok, useCarica } from '../lib/dati'
import { data, euro, oggiISO } from '../lib/formato'
import { supabase } from '../lib/supabase'
import { riepilogoMensile } from '../lib/contabilita'
import type { MetodoPagamento, Pagamento } from '../lib/tipi'

export const NOMI_METODI: Record<MetodoPagamento, string> = {
  contanti: 'Contanti', carta: 'Carta (POS)', bonifico: 'Bonifico', satispay: 'Satispay', stripe: 'Online',
}

type Riga = Pagamento & { famiglia: { nome: string } | null }

/** Registro di tutti gli incassi: filtri, totali per metodo, esportazione per la contabilità. */
export function Pagamenti() {
  const [metodo, setMetodo] = useState('')
  const [dal, setDal] = useState('')
  const [al, setAl] = useState('')
  const [cerca, setCerca] = useState('')
  const { dati, caricamento, errore } = useCarica(
    async () => ok(await supabase!.from('pagamenti').select('*, famiglia:famiglie(nome)').order('pagato_il', { ascending: false }).order('created_at', { ascending: false })) as Riga[],
    [],
  )
  if (caricamento && !dati) return <Caricamento />
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return null

  const righe = dati.filter((p) =>
    (!metodo || p.metodo === metodo) && (!dal || p.pagato_il >= dal) && (!al || p.pagato_il <= al) &&
    (!cerca || `${p.famiglia?.nome} ${p.causale} ${p.intestatario ?? ''}`.toLowerCase().includes(cerca.toLowerCase())))
  const totale = righe.reduce((s, p) => s + Number(p.importo), 0)
  const oggi = dati.filter((p) => p.pagato_il === oggiISO()).reduce((s, p) => s + Number(p.importo), 0)
  const perMetodo = (Object.keys(NOMI_METODI) as MetodoPagamento[])
    .map((m) => ({ m, tot: righe.filter((p) => p.metodo === m).reduce((s, p) => s + Number(p.importo), 0) }))
    .filter((x) => x.tot !== 0)

  function esporta() {
    scaricaCSV(`pagamenti-${oggiISO()}.csv`, aCSV(
      ['Data', 'Famiglia', 'Intestatario', 'Causale', 'Metodo', 'Importo', 'Ricevuta', 'Note'],
      righe.map((p) => [p.pagato_il, p.famiglia?.nome, p.intestatario, p.causale, NOMI_METODI[p.metodo],
        Number(p.importo).toFixed(2).replace('.', ','), p.ricevuta_numero ? `${p.ricevuta_numero}/${p.ricevuta_anno}` : '', p.note]),
    ))
  }

  function esportaMesi() {
    const metodi = Object.keys(NOMI_METODI) as MetodoPagamento[]
    const fmt = (n: number) => n.toFixed(2).replace('.', ',')
    scaricaCSV(`riepilogo-mensile-${oggiISO()}.csv`, aCSV(
      ['Mese', ...metodi.map((m) => NOMI_METODI[m]), 'Totale'],
      riepilogoMensile(righe).map((r) => [r.mese, ...metodi.map((m) => fmt(r.perMetodo[m] ?? 0)),
        fmt(Object.values(r.perMetodo).reduce((s, x) => s + x, 0))]),
    ))
  }

  return (
    <>
      <Titolo sotto="Tutti gli incassi registrati in segreteria e online. I rimborsi hanno importo negativo.">Pagamenti</Titolo>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Statistica etichetta="Totale filtrato" valore={euro(totale)} nota={`${righe.length} movimenti`} />
        <Statistica etichetta="Incassato oggi" valore={euro(oggi)} />
        <Statistica etichetta="Ricevute emesse" valore={righe.filter((p) => p.ricevuta_numero).length} />
      </div>
      {perMetodo.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {perMetodo.map((x) => <Etichetta key={x.m} tono="brand">{NOMI_METODI[x.m]}: {euro(x.tot)}</Etichetta>)}
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Selezione id="pm" etichetta="Metodo" vuota="Tutti" value={metodo} onChange={(e) => setMetodo(e.target.value)}
          opzioni={Object.entries(NOMI_METODI).map(([valore, etichetta]) => ({ valore, etichetta }))} />
        <Campo id="pd" etichetta="Dal" type="date" value={dal} onChange={(e) => setDal(e.target.value)} />
        <Campo id="pa" etichetta="Al" type="date" value={al} onChange={(e) => setAl(e.target.value)} />
        <Campo id="pc" etichetta="Cerca" placeholder="Famiglia o causale" value={cerca} onChange={(e) => setCerca(e.target.value)} />
        <Bottone variante="secondario" className="ml-auto h-11" onClick={esporta}><Download className="h-4 w-4" /> Esporta movimenti</Bottone>
        <Bottone variante="secondario" className="h-11" onClick={esportaMesi}><Download className="h-4 w-4" /> Riepilogo mensile</Bottone>
      </div>
      {righe.length === 0 ? <Vuoto titolo="Nessun pagamento">I pagamenti si registrano dalla scheda di ogni iscrizione.</Vuoto> : (
        <Tabella>
          <thead><tr><th>Data</th><th>Famiglia</th><th>Causale</th><th>Metodo</th><th className="text-right">Importo</th><th>Ricevuta</th></tr></thead>
          <tbody>
            {righe.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap">{data(p.pagato_il)}</td>
                <td className="font-semibold">{p.famiglia?.nome}{p.intestatario && <div className="text-xs font-normal text-ink-3">{p.intestatario}</div>}</td>
                <td>{p.causale}</td>
                <td>{NOMI_METODI[p.metodo]}</td>
                <td className={`text-right font-semibold tabular-nums ${Number(p.importo) < 0 ? 'text-accent' : ''}`}>{euro(Number(p.importo))}</td>
                <td>{p.ricevuta_numero
                  ? <Link to={`/ricevuta/${p.id}`} className="inline-flex items-center gap-1 text-brand-ink hover:underline"><FileText className="h-4 w-4" /> n. {p.ricevuta_numero}/{p.ricevuta_anno}</Link>
                  : <span className="text-ink-3">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </Tabella>
      )}
    </>
  )
}
