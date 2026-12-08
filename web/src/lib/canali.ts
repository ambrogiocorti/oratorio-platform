import type { AvvisoBacheca } from './tipi'

/** Testo pronto da incollare su WhatsApp, Telegram o email. */
export function testoAvviso(a: Pick<AvvisoBacheca, 'titolo' | 'testo' | 'link'>, sito = location.origin + import.meta.env.BASE_URL) {
  return [`*${a.titolo.trim()}*`, a.testo.trim(), a.link?.trim(), `Bacheca dell'oratorio: ${sito}`].filter(Boolean).join('\n\n')
}

/** Numero di telefono nel formato richiesto da wa.me (solo cifre, con prefisso internazionale). */
export function numeroWhatsApp(tel: string) {
  const cifre = tel.replace(/[^\d+]/g, '')
  if (cifre.startsWith('+')) return cifre.slice(1)
  if (cifre.startsWith('00')) return cifre.slice(2)
  return cifre.startsWith('39') && cifre.length > 10 ? cifre : `39${cifre}`
}
