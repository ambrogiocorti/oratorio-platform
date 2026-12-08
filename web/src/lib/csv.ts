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
