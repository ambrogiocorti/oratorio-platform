/** Esporta righe in CSV compatibile con Excel italiano (separatore ;, BOM UTF-8). */
export function aCSV(intestazioni: string[], righe: (string | number | boolean | null | undefined)[][]): string {
  const cella = (v: string | number | boolean | null | undefined) => {
    if (v === null || v === undefined) return ''
    const s = typeof v === 'boolean' ? (v ? 'sì' : 'no') : String(v)
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + [intestazioni, ...righe].map((r) => r.map(cella).join(';')).join('\r\n')
}

export function scaricaCSV(nomeFile: string, contenuto: string) {
  const url = URL.createObjectURL(new Blob([contenuto], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nomeFile
  a.click()
  URL.revokeObjectURL(url)
}

/** Legge un CSV (separatore ; o , riconosciuto dalla prima riga, virgolette come Excel). */
export function leggiCSV(testo: string): string[][] {
  const t = testo.replace(/^﻿/, '')
  const primaRiga = t.split(/\r?\n/, 1)[0] ?? ''
  const sep = (primaRiga.match(/;/g)?.length ?? 0) >= (primaRiga.match(/,/g)?.length ?? 0) ? ';' : ','
  const righe: string[][] = []
  let riga: string[] = []
  let cella = ''
  let virgolette = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (virgolette) {
      if (c === '"' && t[i + 1] === '"') { cella += '"'; i++ }
      else if (c === '"') virgolette = false
      else cella += c
    } else if (c === '"') virgolette = true
    else if (c === sep) { riga.push(cella); cella = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      riga.push(cella); righe.push(riga); riga = []; cella = ''
    } else cella += c
  }
  if (cella !== '' || riga.length) { riga.push(cella); righe.push(riga) }
  return righe.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''))
}
