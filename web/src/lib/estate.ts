import { useCarica, ok } from './dati'
import { supabase } from './supabase'
import type { Attivita, Edizione, Fascia, Settimana } from './tipi'

export type DatiEstate = {
  edizione: Edizione | null
  settimane: Settimana[]
  fasce: Fascia[]
  attivita: Attivita[]
}

/** Carica l'estate più recente (o quella indicata) con settimane, fasce e attività. */
export async function caricaEstate(edizioneId?: string): Promise<DatiEstate> {
  const q = supabase!.from('edizioni').select('*').order('anno', { ascending: false }).limit(1)
  const e = ok(await (edizioneId ? supabase!.from('edizioni').select('*').eq('id', edizioneId) : q))
  const edizione = (e?.[0] as Edizione | undefined) ?? null
  if (!edizione) return { edizione: null, settimane: [], fasce: [], attivita: [] }
  const [s, f] = await Promise.all([
    supabase!.from('settimane').select('*').eq('edizione_id', edizione.id).order('numero'),
    supabase!.from('fasce').select('*').eq('edizione_id', edizione.id).order('ordine'),
  ])
  const settimane = ok(s) as Settimana[]
  const a = settimane.length
    ? ok(await supabase!.from('attivita').select('*').in('settimana_id', settimane.map((x) => x.id)).order('data'))
    : []
  return { edizione, settimane, fasce: ok(f) as Fascia[], attivita: a as Attivita[] }
}

export function useEstate() {
  return useCarica(() => caricaEstate(), [])
}

/** Lunedì della n-esima settimana di un mese (0 = gennaio). */
export function lunediDelMese(anno: number, mese: number, n: number): Date {
  const d = new Date(anno, mese, 1)
  const primoLunedi = 1 + ((8 - d.getDay()) % 7)
  return new Date(anno, mese, primoLunedi + 7 * (n - 1))
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * Proposta di partenza: 5 settimane dalla 2ª di giugno + 1 a settembre
 * (iscrizioni a settembre aperte fino al lunedì stesso), 3 fasce.
 */
export function propostaEstate(anno: number) {
  const settimane = Array.from({ length: 5 }, (_, i) => {
    const lun = lunediDelMese(anno, 5, 2 + i)
    const ven = new Date(lun.getFullYear(), lun.getMonth(), lun.getDate() + 4)
    const termine = new Date(lun.getFullYear(), lun.getMonth(), lun.getDate() - 3)
    return { numero: i + 1, nome: `${i + 1}ª settimana`, data_inizio: iso(lun), data_fine: iso(ven), iscrizioni_fino: iso(termine) }
  })
  const set = lunediDelMese(anno, 8, 1)
  settimane.push({
    numero: 6,
    nome: 'Settimana di settembre',
    data_inizio: iso(set),
    data_fine: iso(new Date(set.getFullYear(), set.getMonth(), set.getDate() + 4)),
    iscrizioni_fino: iso(set),
  })
  const fasce = [
    { nome: '1ª-2ª elementare', classe_min: 1, classe_max: 2, pranzo: 'pasta' as const, orario: '8:30-17:00', ordine: 1 },
    { nome: '3ª-4ª-5ª elementare', classe_min: 3, classe_max: 5, pranzo: 'pasta' as const, orario: '8:30-17:30', ordine: 2 },
    { nome: 'Medie', classe_min: 6, classe_max: 8, pranzo: 'sacco' as const, orario: '9:00-17:30', ordine: 3 },
  ]
  return { settimane, fasce }
}
