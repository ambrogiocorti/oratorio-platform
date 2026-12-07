/** Formattazione all'italiana di date, importi e classi. */

export const euro = (n: number | null | undefined) =>
  new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(Number(n ?? 0))

/** Accetta 'YYYY-MM-DD' senza spostamenti di fuso orario. */
export function data(d: string | null | undefined, opzioni: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  if (!d) return ''
  const [a, m, g] = d.slice(0, 10).split('-').map(Number)
  return new Date(a, m - 1, g).toLocaleDateString('it-IT', opzioni)
}

export const dataLunga = (d: string | null | undefined) => data(d, { day: 'numeric', month: 'long', year: 'numeric' })

export function ora(ts: string | null | undefined) {
  if (!ts) return ''
  return new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
}

export function periodo(inizio: string, fine: string) {
  return `${data(inizio)} – ${data(fine)}`
}

export function nomeClasse(c: number | null | undefined) {
  if (!c) return '—'
  return c <= 5 ? `${c}ª elementare` : `${c - 5}ª media`
}

export const CLASSI = [1, 2, 3, 4, 5, 6, 7, 8].map((c) => ({ valore: c, etichetta: nomeClasse(c) }))

/** Data di oggi come 'YYYY-MM-DD' nel fuso locale. */
export function oggiISO(d = new Date()) {
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

export function eta(nascita: string, al = new Date()) {
  const [a, m, g] = nascita.split('-').map(Number)
  let e = al.getFullYear() - a
  if (al.getMonth() + 1 < m || (al.getMonth() + 1 === m && al.getDate() < g)) e--
  return e
}

export const TAGLIE = ['XS bambino', 'S bambino', 'M bambino', 'L bambino', 'XL bambino', 'S', 'M', 'L', 'XL', 'XXL']

export const COLORI_SQUADRE: Record<string, { nome: string; colore: string }> = {
  rossi: { nome: 'Rossi', colore: '#dc2626' },
  verdi: { nome: 'Verdi', colore: '#16a34a' },
  gialli: { nome: 'Gialli', colore: '#ca8a04' },
  blu: { nome: 'Blu', colore: '#2563eb' },
}
