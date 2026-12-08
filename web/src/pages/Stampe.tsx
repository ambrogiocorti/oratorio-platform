import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Avviso, Bottone, Caricamento, Selezione } from '../components/ui'
import { ok, useCarica } from '../lib/dati'
import { caricaEstate } from '../lib/estate'
import { dataLunga, euro, nomeClasse } from '../lib/formato'
import { useSessione } from '../lib/sessione'
import { supabase } from '../lib/supabase'
import { contenutoQR } from '../lib/tessera'
import type { Pagamento } from '../lib/tipi'

const METODI: Record<string, string> = {
  contanti: 'contanti', carta: 'carta (POS)', bonifico: 'bonifico bancario', satispay: 'Satispay', stripe: 'pagamento online',
}

/** Importo in lettere, come si usa sulle ricevute. */
export function inLettere(n: number): string {
  const u = ['', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove']
  const d = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta']
  const sotto100 = (x: number): string => {
    if (x < 20) return u[x]
    const t = d[Math.floor(x / 10)]
    const r = x % 10
    return (r === 1 || r === 8 ? t.slice(0, -1) : t) + u[r]
  }
  const sotto1000 = (x: number): string => {
    const c = Math.floor(x / 100)
    const r = x % 100
    const pre = c === 0 ? '' : c === 1 ? 'cento' : u[c] + 'cento'
    // "centottanta": cento perde la o davanti a ottanta
    return (r >= 80 && r < 90 && pre ? pre.slice(0, -1) : pre) + sotto100(r)
  }
  const intero = Math.floor(Math.abs(n))
  const cent = Math.round((Math.abs(n) - intero) * 100)
  const mig = Math.floor(intero / 1000)
  const parte = (mig === 0 ? '' : mig === 1 ? 'mille' : sotto1000(mig) + 'mila') + sotto1000(intero % 1000)
  return `${parte || 'zero'}/${String(cent).padStart(2, '0')}`
}

export function Ricevuta() {
  const { id } = useParams()
  const { oratorio } = useSessione()
  const { dati, errore } = useCarica(async () => {
    const p = ok(await supabase!.from('pagamenti').select('*, famiglia:famiglie(nome)').eq('id', id!).single()) as Pagamento & { famiglia: { nome: string } }
    return p
  }, [id])
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  if (!dati.ricevuta_numero) return <Avviso tipo="errore">Ricevuta non ancora emessa.</Avviso>
  return (
    <div className="mx-auto max-w-2xl bg-white p-10 text-black print:p-0">
      <div className="mb-6 flex justify-end print:hidden"><Bottone onClick={() => window.print()}>Stampa / salva PDF</Bottone></div>
      <div className="border-b-2 border-black pb-4">
        <div className="text-xl font-bold">{oratorio?.nome}</div>
        <div className="text-sm">Oratorio · Cernusco sul Naviglio</div>
      </div>
      <h1 className="mt-8 text-2xl font-bold">Ricevuta n. {dati.ricevuta_numero}/{dati.ricevuta_anno}</h1>
      <p className="mt-1">Data: {dataLunga(dati.pagato_il)}</p>
      <p className="mt-8 leading-8">
        Si dichiara di aver ricevuto da <b>{dati.intestatario || dati.famiglia.nome}</b> la somma di{' '}
        <b>{euro(dati.importo)}</b> (euro {inLettere(Number(dati.importo))}) a titolo di <b>{dati.causale}</b>,
        versata tramite {METODI[dati.metodo]}.
      </p>
      {dati.note && <p className="mt-4">Note: {dati.note}</p>}
      <p className="mt-8 text-sm">Quota di partecipazione ad attività educative parrocchiali. Ricevuta non fiscale.</p>
      <div className="mt-16 flex justify-end">
        <div className="w-64 border-t border-black pt-2 text-center text-sm">Timbro e firma</div>
      </div>
    </div>
  )
}

type RigaTessera = { id: string; nome: string; cognome: string; classe: number | null; codice_tessera: string | null; fascia: string }

function QR({ testo }: { testo: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    void QRCode.toDataURL(testo, { margin: 0, width: 240, errorCorrectionLevel: 'M' }).then(setSrc)
  }, [testo])
  return src ? <img src={src} alt="" className="h-24 w-24" /> : <div className="h-24 w-24" />
}

export function Tessere() {
  const { oratorio } = useSessione()
  const [fascia, setFascia] = useState('')
  const { dati, errore } = useCarica(async () => {
    const e = await caricaEstate()
    if (!e.edizione) return { fasce: [], righe: [] as RigaTessera[] }
    const r = ok(
      await supabase!.from('iscrizioni').select('fascia_id, ragazzo:ragazzi(id, nome, cognome, classe, codice_tessera)').eq('edizione_id', e.edizione.id).eq('stato', 'confermata'),
    ) as unknown as { fascia_id: string; ragazzo: Omit<RigaTessera, 'fascia'> }[]
    return {
      fasce: e.fasce,
      righe: r.map((x) => ({ ...x.ragazzo, fascia: e.fasce.find((f) => f.id === x.fascia_id)?.nome ?? '', fascia_id: x.fascia_id }))
        .sort((a, b) => a.cognome.localeCompare(b.cognome)),
    }
  }, [])
  if (errore) return <Avviso tipo="errore">{errore}</Avviso>
  if (!dati) return <Caricamento />
  const righe = dati.righe.filter((r) => r.codice_tessera && (!fascia || r.fascia === dati.fasce.find((f) => f.id === fascia)?.nome))
  const senza = dati.righe.filter((r) => !r.codice_tessera).length
  return (
    <div className="bg-white p-6 text-black print:p-0">
      <div className="mb-6 flex flex-wrap items-end gap-3 print:hidden">
        <h1 className="mr-auto text-2xl font-bold">Tessere QR ({righe.length})</h1>
        <Selezione id="tf" vuota="Tutte le fasce" value={fascia} onChange={(e) => setFascia(e.target.value)} opzioni={dati.fasce.map((f) => ({ valore: f.id, etichetta: f.nome }))} />
        <Bottone onClick={() => window.print()}>Stampa</Bottone>
      </div>
      {senza > 0 && <p className="mb-4 text-sm print:hidden">{senza} iscritti confermati non hanno ancora un codice: assegnalo dalla scheda iscrizione (pulsante “QR”).</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3 print:gap-2">
        {righe.map((r) => (
          <div key={r.id} className="flex break-inside-avoid items-center gap-3 rounded-lg border border-black/30 p-3" style={{ height: '5.4cm' }}>
            <QR testo={contenutoQR(r.codice_tessera!)} />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wide">{oratorio?.nome?.split('·')[0]}</div>
              <div className="text-lg leading-tight font-bold">{r.nome}<br />{r.cognome}</div>
              <div className="text-xs">{nomeClasse(r.classe)} · {r.fascia}</div>
              <div className="mt-1 font-mono text-xs">{r.codice_tessera}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
