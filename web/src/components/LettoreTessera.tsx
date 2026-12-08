import { Camera, Nfc, ScanLine } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { daSerialeNFC, normalizzaCodice } from '../lib/tessera'
import { Avviso, Bottone } from './ui'

type NDEFReaderT = { scan: (o?: { signal?: AbortSignal }) => Promise<void>; onreading: ((e: { serialNumber: string }) => void) | null }
type BarcodeDetectorT = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> }

/**
 * Campo per leggere una tessera: lettore NFC USB (scrive come una tastiera),
 * NFC del telefono Android (Web NFC) o fotocamera per i QR. Restituisce il codice normalizzato.
 */
export function LettoreTessera({ onCodice, rifocalizza, segnaposto = 'Avvicina la tessera al lettore…' }: {
  onCodice: (codice: string) => void
  /** cambia valore per riportare il cursore nel campo (es. dopo ogni lettura) */
  rifocalizza?: unknown
  segnaposto?: string
}) {
  const [codice, setCodice] = useState('')
  const [nfcAttivo, setNfcAttivo] = useState(false)
  const [camera, setCamera] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const abort = useRef<AbortController | null>(null)
  const ultimo = useRef<{ c: string; t: number }>({ c: '', t: 0 })
  const haNFC = typeof window !== 'undefined' && 'NDEFReader' in window
  const haQR = typeof window !== 'undefined' && 'BarcodeDetector' in window

  const leggi = useCallback((grezzo: string) => {
    const c = normalizzaCodice(grezzo)
    if (!c) return
    const n = Date.now()
    if (c === ultimo.current.c && n - ultimo.current.t < 3000) return
    ultimo.current = { c, t: n }
    onCodice(c)
  }, [onCodice])

  useEffect(() => { inputRef.current?.focus() }, [rifocalizza])
  useEffect(() => () => abort.current?.abort(), [])

  async function avviaNFC() {
    setErrore(null)
    try {
      const Reader = (window as unknown as { NDEFReader: new () => NDEFReaderT }).NDEFReader
      const r = new Reader()
      abort.current?.abort()
      abort.current = new AbortController()
      await r.scan({ signal: abort.current.signal })
      r.onreading = (e) => leggi(daSerialeNFC(e.serialNumber))
      setNfcAttivo(true)
    } catch (e) {
      setErrore(`NFC non disponibile: ${(e as Error).message}`)
    }
  }

  useEffect(() => {
    if (!camera) return
    let stream: MediaStream | null = null
    let attivo = true
    const Det = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => BarcodeDetectorT }).BarcodeDetector
    const det = new Det({ formats: ['qr_code'] })
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!videoRef.current) return
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        const ciclo = async () => {
          if (!attivo || !videoRef.current) return
          try {
            const r = await det.detect(videoRef.current)
            if (r[0]) leggi(r[0].rawValue)
          } catch { /* fotogramma non pronto */ }
          setTimeout(() => void ciclo(), 250)
        }
        void ciclo()
      } catch (e) {
        setErrore(`Fotocamera non disponibile: ${(e as Error).message}`)
        setCamera(false)
      }
    })()
    return () => { attivo = false; stream?.getTracks().forEach((t) => t.stop()) }
  }, [camera, leggi])

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={(e) => { e.preventDefault(); leggi(codice); setCodice('') }} className="flex gap-2">
        <div className="relative flex-1">
          <ScanLine className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-ink-3" />
          <input ref={inputRef} value={codice} onChange={(e) => setCodice(e.target.value)} autoComplete="off" placeholder={segnaposto}
            className="h-12 w-full rounded-lg border-2 border-brand-ink/30 bg-surface pr-3 pl-10 font-mono text-lg focus:border-brand-ink focus:outline-none" />
        </div>
        <Bottone type="submit" className="h-12">OK</Bottone>
      </form>
      {(haNFC || haQR) && (
        <div className="flex flex-wrap gap-2">
          {haNFC && <Bottone variante={nfcAttivo ? 'primario' : 'secondario'} className="h-9" onClick={() => void avviaNFC()}><Nfc className="h-4 w-4" /> {nfcAttivo ? 'NFC attivo' : 'NFC del telefono'}</Bottone>}
          {haQR && <Bottone variante={camera ? 'primario' : 'secondario'} className="h-9" onClick={() => setCamera(!camera)}><Camera className="h-4 w-4" /> {camera ? 'Chiudi fotocamera' : 'Leggi QR'}</Bottone>}
        </div>
      )}
      {errore && <Avviso tipo="errore">{errore}</Avviso>}
      {camera && <video ref={videoRef} className="aspect-video w-full rounded-lg bg-black object-cover" muted playsInline />}
    </div>
  )
}
