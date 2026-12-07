/**
 * Assegnazione automatica dei ragazzi alle tribù.
 *
 * Regole:
 *  - un ragazzo va solo in tribù della sua fascia e compatibili con il suo sesso
 *    (le tribù con sesso = null sono miste);
 *  - si riempie sempre la tribù compatibile meno numerosa (rispettando la capienza);
 *  - a parità, quella con meno compagni della stessa classe (classi bilanciate);
 *  - fratelli: "insieme" li tiene nella stessa tribù, "separati" li divide se possibile;
 *  - chi è già assegnato resta dov'è (si possono ricalcolare solo i nuovi).
 * Il risultato è deterministico: stessi dati, stessa assegnazione.
 */
export type RagazzoDaAssegnare = {
  iscrizione_id: string
  fascia_id: string | null
  sesso: 'M' | 'F'
  classe: number | null
  famiglia_id: string
  cognome: string
  nome: string
}

export type TribuDisponibile = {
  id: string
  fascia_id: string
  sesso: 'M' | 'F' | null
  capienza: number | null
  ordine: number
}

export type OpzioniAssegnazione = {
  fratelli: 'insieme' | 'separati' | 'indifferente'
}

export type Esito = {
  assegnazioni: Map<string, string> // iscrizione_id -> tribu_id
  nonAssegnati: { iscrizione_id: string; motivo: string }[]
}

export function assegnaTribu(
  ragazzi: RagazzoDaAssegnare[],
  tribu: TribuDisponibile[],
  giaAssegnati: Map<string, string>,
  opzioni: OpzioniAssegnazione,
): Esito {
  const assegnazioni = new Map(giaAssegnati)
  const nonAssegnati: Esito['nonAssegnati'] = []
  const perId = new Map(ragazzi.map((r) => [r.iscrizione_id, r]))
  const membri = new Map<string, RagazzoDaAssegnare[]>(tribu.map((t) => [t.id, []]))
  for (const [isc, t] of giaAssegnati) {
    const r = perId.get(isc)
    if (r && membri.has(t)) membri.get(t)!.push(r)
  }

  const compatibili = (gruppo: RagazzoDaAssegnare[]) =>
    tribu.filter(
      (t) =>
        gruppo.every((r) => r.fascia_id === t.fascia_id && (t.sesso === null || t.sesso === r.sesso)) &&
        (t.capienza === null || membri.get(t.id)!.length + gruppo.length <= t.capienza),
    )

  const punteggio = (t: TribuDisponibile, gruppo: RagazzoDaAssegnare[]) => {
    const m = membri.get(t.id)!
    const stessaClasse = m.filter((x) => gruppo.some((r) => r.classe === x.classe)).length
    const fratelli = m.filter((x) => gruppo.some((r) => r.famiglia_id === x.famiglia_id)).length
    let p = m.length * 1000 + stessaClasse * 10
    if (opzioni.fratelli === 'separati') p += fratelli * 100000
    return p
  }

  // gruppi da assegnare: singoli o famiglie (se "insieme")
  const daFare = ragazzi
    .filter((r) => !assegnazioni.has(r.iscrizione_id))
    .sort((a, b) =>
      (a.fascia_id ?? '').localeCompare(b.fascia_id ?? '') ||
      (a.classe ?? 0) - (b.classe ?? 0) ||
      a.cognome.localeCompare(b.cognome) ||
      a.nome.localeCompare(b.nome) ||
      a.iscrizione_id.localeCompare(b.iscrizione_id),
    )
  const gruppi: RagazzoDaAssegnare[][] = []
  if (opzioni.fratelli === 'insieme') {
    const perFamiglia = new Map<string, RagazzoDaAssegnare[]>()
    for (const r of daFare) {
      const k = `${r.famiglia_id}|${r.fascia_id}`
      if (!perFamiglia.has(k)) perFamiglia.set(k, [])
      perFamiglia.get(k)!.push(r)
    }
    gruppi.push(...[...perFamiglia.values()].sort((a, b) => b.length - a.length))
  } else {
    gruppi.push(...daFare.map((r) => [r]))
  }

  for (const gruppo of gruppi) {
    // se i fratelli non stanno insieme da nessuna parte (es. tribù divise M/F), si assegnano uno per uno
    const unita = gruppo.length === 1 || compatibili(gruppo).length > 0 ? [gruppo] : gruppo.map((r) => [r])
    for (const u of unita) {
      const c = compatibili(u)
      if (c.length === 0) {
        for (const r of u)
          nonAssegnati.push({
            iscrizione_id: r.iscrizione_id,
            motivo: r.fascia_id ? 'nessuna tribù compatibile con posti liberi' : 'senza fascia',
          })
        continue
      }
      const migliore = [...c].sort((a, b) => punteggio(a, u) - punteggio(b, u) || a.ordine - b.ordine || a.id.localeCompare(b.id))[0]
      for (const r of u) {
        assegnazioni.set(r.iscrizione_id, migliore.id)
        membri.get(migliore.id)!.push(r)
      }
    }
  }
  return { assegnazioni, nonAssegnati }
}
