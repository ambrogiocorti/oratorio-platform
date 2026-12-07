/**
 * Codici delle tessere/braccialetti.
 * I lettori NFC USB si comportano come una tastiera e "scrivono" l'UID (es. 04A1B2C3 o 04:a1:b2:c3).
 * I QR stampati contengono "ORATORIO:<codice>" oppure solo il codice.
 */
export function normalizzaCodice(grezzo: string): string {
  let s = grezzo.trim()
  const m = s.match(/^ORATORIO:(.+)$/i)
  if (m) s = m[1]
  return s.replace(/[\s:-]/g, '').toUpperCase()
}

/** Contenuto da mettere nel QR di una tessera. */
export const contenutoQR = (codice: string) => `ORATORIO:${normalizzaCodice(codice)}`

/** Nuovo codice casuale per le tessere QR (senza caratteri ambigui). */
export function nuovoCodice(lunghezza = 8): string {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const v = new Uint32Array(lunghezza)
  crypto.getRandomValues(v)
  return [...v].map((n) => alfabeto[n % alfabeto.length]).join('')
}

/** Converte il numero di serie Web NFC (es. "04:a1:b2:c3") nel formato dei lettori USB. */
export const daSerialeNFC = (s: string) => normalizzaCodice(s)
