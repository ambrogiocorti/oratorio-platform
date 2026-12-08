/** Data e ora correnti in Italia (il limite per il bianco è in ora italiana). */
export function adessoInItalia(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(d).map((x) => [x.type, x.value]),
  )
  return { data: `${p.year}-${p.month}-${p.day}`, ora: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` }
}

function piuGiorni(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/**
 * Giorni feriali (lun–ven) delle settimane indicate, da oggi in poi.
 * Oggi è modificabile solo prima dell'orario limite.
 */
export function giorniPrenotabili(
  settimane: { data_inizio: string; data_fine: string }[],
  entro: string,
  adesso = adessoInItalia(),
): { data: string; modificabile: boolean }[] {
  const giorni = new Set<string>()
  for (const s of settimane) {
    for (let g = s.data_inizio; g <= s.data_fine; g = piuGiorni(g, 1)) {
      const dow = new Date(`${g}T12:00:00Z`).getUTCDay()
      if (dow >= 1 && dow <= 5 && g >= adesso.data) giorni.add(g)
    }
  }
  return [...giorni].sort().map((g) => ({ data: g, modificabile: g > adesso.data || adesso.ora < entro.slice(0, 5) }))
}
