/** Tipi delle righe del database usati dall'interfaccia. */

export type StatoEdizione = 'bozza' | 'aperta' | 'chiusa'
export type Edizione = {
  id: string
  oratorio_id: string
  anno: number
  nome: string
  stato: StatoEdizione
  prezzo_settimana: number
  prezzo_mezza_giornata: number
  sconto_fratelli: number
  sconto_per_settimana: boolean
  mezza_giornata_attiva: boolean
  regolamento: string | null
}

export type Settimana = {
  id: string
  edizione_id: string
  numero: number
  nome: string
  data_inizio: string
  data_fine: string
  iscrizioni_fino: string | null
  capienza: number | null
  lista_attesa: boolean
  piedibus_attivo: boolean
  bloccata: boolean
}

export type Pranzo = 'pasta' | 'sacco' | 'nessuno'
export type Fascia = {
  id: string
  edizione_id: string
  nome: string
  classe_min: number
  classe_max: number
  sede_id: string | null
  orario: string | null
  pranzo: Pranzo
  ordine: number
}

export type TipoAttivita = 'gita' | 'piscina' | 'altro'
export type Attivita = {
  id: string
  settimana_id: string
  fascia_id: string | null
  tipo: TipoAttivita
  titolo: string
  data: string
  prezzo: number
  sesso: 'M' | 'F' | null
  iscrizione_richiesta: boolean
  accompagnatori_richiesti: boolean
  descrizione: string | null
}

export type Sesso = 'M' | 'F'
export type Ragazzo = {
  id: string
  famiglia_id: string
  nome: string
  cognome: string
  sesso: Sesso
  data_nascita: string
  luogo_nascita: string | null
  classe: number | null
  taglia_maglietta: string | null
  note: string | null
  codice_tessera?: string | null
}

export type DatiSanitari = {
  ragazzo_id: string
  allergie: string | null
  intolleranze: string | null
  farmaci: string | null
  note_sanitarie: string | null
  codice_fiscale: string | null
}

export type Relazione = 'madre' | 'padre' | 'tutore' | 'delegato'
export type Contatto = {
  id: string
  famiglia_id: string
  relazione: Relazione
  nome: string
  cognome: string
  telefono: string | null
  email: string | null
  delegato_ritiro: boolean
}

export type StatoIscrizione = 'richiesta' | 'confermata' | 'annullata'
export type StatoSettimana = 'richiesta' | 'in_attesa' | 'confermata' | 'annullata'

export type Consensi = {
  privacy?: boolean
  regolamento?: boolean
  foto?: boolean
  uscita_autonoma?: boolean
  piscina?: boolean
  gite?: boolean
  piedibus?: boolean
}

export type Iscrizione = {
  id: string
  edizione_id: string
  ragazzo_id: string
  fascia_id: string | null
  stato: StatoIscrizione
  consensi: Consensi
  taglia_maglietta: string | null
  maglietta_consegnata: boolean
  note_genitore: string | null
  note_segreteria: string | null
  created_at: string
  confermata_at: string | null
}

export type IscrizioneSettimana = {
  iscrizione_id: string
  settimana_id: string
  stato: StatoSettimana
  mezza_giornata: boolean
  piedibus: boolean
}

export type IscrizioneAttivita = { iscrizione_id: string; attivita_id: string; accompagnatore: boolean }

export type Costo = { settimane: number; attivita: number; sconto: number; totale: number }

export type MetodoPagamento = 'contanti' | 'carta' | 'bonifico' | 'satispay' | 'stripe'
export type Pagamento = {
  id: string
  oratorio_id: string
  famiglia_id: string
  edizione_id: string | null
  importo: number
  metodo: MetodoPagamento
  causale: string
  pagato_il: string
  ricevuta_anno: number | null
  ricevuta_numero: number | null
  intestatario: string | null
  note: string | null
  created_at: string
}

export type Squadra = 'rossi' | 'verdi' | 'gialli' | 'blu'
export type Tribu = {
  id: string
  edizione_id: string
  fascia_id: string
  squadra: Squadra
  nome: string
  sesso: Sesso | null
  capienza: number | null
  ordine: number
}

export type Presenza = {
  id: string
  ragazzo_id: string
  data: string
  ingresso_at: string
  uscita_anticipata_at: string | null
  ritirato_da: string | null
  note: string | null
}

export type Candidatura = {
  id: string
  edizione_id: string
  profilo_id: string
  nome: string
  cognome: string
  data_nascita: string
  telefono: string
  scuola_classe: string | null
  settimane: string[]
  competenze: string | null
  esperienze: string | null
  taglia_maglietta: string | null
  genitore_nome: string | null
  genitore_telefono: string | null
  autorizzazione_genitore: boolean
  stato: 'inviata' | 'approvata' | 'rifiutata'
  note_coordinatori: string | null
  created_at: string
}
