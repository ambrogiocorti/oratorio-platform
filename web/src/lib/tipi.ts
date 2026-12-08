import type { Campo, Risposte } from './moduli'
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
  punti_posizioni?: Record<string, number[]>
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
  bar_limite_giornaliero?: number | null
  bar_bloccato?: boolean
}

export type DatiSanitari = {
  ragazzo_id: string
  allergie: string | null
  intolleranze: string | null
  farmaci: string | null
  note_sanitarie: string | null
  codice_fiscale: string | null
  senza_glutine?: boolean
  vegetariana?: boolean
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
  data_nascita?: string | null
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

// ---------------------------------------------------------------------
// M4: bar, classifica, catechismo
// ---------------------------------------------------------------------
export type BarProdotto = { id: string; oratorio_id: string; nome: string; categoria: string | null; prezzo: number; attivo: boolean; ordine: number }
export type BarMovimento = {
  id: string
  ragazzo_id: string
  tipo: 'ricarica' | 'acquisto' | 'storno' | 'saldo'
  importo: number
  descrizione: string | null
  righe: { nome: string; prezzo: number; quantita: number }[] | null
  metodo: MetodoPagamento | null
  giorno: string
  creato_da: string | null
  created_at: string
}
export type BarSituazione = { saldo: number; speso_oggi: number; limite: number | null; bloccato: boolean }
export type BarTrovato = BarSituazione & { ragazzo_id: string; nome: string; cognome: string; classe: number | null }

export type TipoGioco = 'giocone' | 'piccolo' | 'altro'
export type Punteggio = {
  id: string
  tribu_id: string
  data: string
  tipo_gioco: TipoGioco
  posizione: number | null
  punti: number
  nota: string
  inserito_da: string | null
  created_at: string
}

export type CatGruppo = { id: string; oratorio_id: string; anno_pastorale: string; nome: string; classe: number | null; giorno_orario: string | null; sede_id: string | null; note: string | null }
export type CatIscritto = { gruppo_id: string; ragazzo_id: string; scuola: string | null; sezione: string | null; battezzato: boolean | null; parrocchia_battesimo: string | null; stato: 'richiesta' | 'confermata' }
export type CatIncontro = { id: string; gruppo_id: string; data: string; argomento: string | null }
export type Evento = {
  id: string
  oratorio_id: string
  titolo: string
  descrizione: string | null
  luogo: string | null
  inizio: string
  fine: string | null
  prezzo: number | null
  posti: number | null
  iscrizioni_fino: string | null
  iscrizione_aperta: boolean
  gruppi: string[] | null
  allegati: { nome: string; url: string }[]
}

export type Destinatari = 'tutti' | 'famiglie' | 'staff'
export type AvvisoBacheca = {
  id: string
  oratorio_id: string
  titolo: string
  testo: string
  link: string | null
  destinatari: Destinatari
  fascia_id: string | null
  settimana_id: string | null
  importante: boolean
  richiede_conferma: boolean
  visibile_fino: string | null
  pubblicato_da: string | null
  created_at: string
}
export type CanaliOratorio = {
  canale_whatsapp: string | null
  canale_telegram: string | null
  telefono_segreteria: string | null
  whatsapp_segreteria: string | null
  email_segreteria: string | null
}

export type AmbitoModulo = 'estate' | 'catechismo' | 'generale'
export type Modulo = {
  id: string; oratorio_id: string; titolo: string; testo: string; ambito: AmbitoModulo
  obbligatorio: boolean; attivo: boolean; versione: number; created_at: string
  campi: Campo[]
}
export type FirmaModulo = {
  id: string; modulo_id: string; ragazzo_id: string; versione: number; titolo_firmato: string; testo_firmato: string
  firmatario_nome: string; firmatario_profilo: string | null; modo: 'online' | 'carta'; registrata_da: string | null
  firmata_at: string; revocata_at: string | null
  campi_firmati: Campo[] | null; risposte: Risposte | null
}
