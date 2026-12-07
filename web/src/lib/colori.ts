/** Utility per i colori del tema configurabili dal pannello. */

export function hexValido(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex)
}

function canale(c: number): number {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function luminanza(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * canale((n >> 16) & 255) + 0.7152 * canale((n >> 8) & 255) + 0.0722 * canale(n & 255)
}

/** Rapporto di contrasto WCAG tra due colori (1..21). */
export function contrasto(a: string, b: string): number {
  const [l1, l2] = [luminanza(a), luminanza(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

/** Il testo bianco sopra questo colore è leggibile (AA, testo normale)? */
export function testoBiancoLeggibile(hex: string): boolean {
  return contrasto(hex, '#ffffff') >= 4.5
}

export type ColoriOratorio = { primario: string; accento: string; secondario: string }

export const COLORI_PREDEFINITI: ColoriOratorio = {
  primario: '#1E3A8A',
  accento: '#B3141C',
  secondario: '#A8D8EA',
}

export function applicaColori(c: ColoriOratorio, radice: HTMLElement = document.documentElement) {
  if (hexValido(c.primario)) radice.style.setProperty('--brand', c.primario)
  if (hexValido(c.accento)) radice.style.setProperty('--accent', c.accento)
  if (hexValido(c.secondario)) radice.style.setProperty('--soft', c.secondario)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.primario)
}
