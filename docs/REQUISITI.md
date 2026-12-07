# Piattaforma Oratorio — Requisiti e piano di lavoro

> Versione 0.1 · 7 dicembre 2026 · Ambrogio + Claude
> Nome del progetto ancora da scegliere (idee: Cortile, Oratix, Fischietto, Zainetto, Triboo). Nome provvisorio del repository: `oratorio-platform`.

## 1. Obiettivo

Una piattaforma web **completamente gratuita** (zero costi per famiglie e oratorio) per gestire oratorio estivo e catechismo della **Comunità Pastorale Famiglia di Nazaret, Cernusco sul Naviglio** (sedi Sacer e Paolo VI), ispirata a Sansone, Squby e MiaChiesa. Prima la web app (installabile come PWA), l'app nativa più avanti.

**Scadenza:** versione completa e presentabile alla comunità entro **fine febbraio 2027**.

Per ora un solo oratorio; il modello dati prevede comunque un `oratorio_id` su ogni tabella, così il passaggio a più oratori in futuro non richiede di riscrivere tutto.

## 2. Numeri di riferimento

| Voce | Valore |
|---|---|
| Ragazzi iscritti all'estivo | ~1000 (1ª elementare – 3ª media) |
| Animatori | 250–300, riassegnati ogni settimana |
| Settimane estive | 5 (2ª settimana di giugno – 2ª di luglio) + 1 a settembre |
| Picco di accessi | lunedì mattina all'ingresso, apertura iscrizioni |

## 3. Utenti e ruoli

| Ruolo | Cosa fa |
|---|---|
| **Don** | Tutto tranne la classifica (riservata ai capi fascia). Configura anno, settimane, prezzi, tribù, regole. Vede dati sanitari. |
| **Coordinatori** | Configurano tribù, assegnazioni, ruoli animatori. Non vedono dati sanitari. |
| **Segreteria** | Conferma iscrizioni, incassi, ricevute, magliette, gruppi di catechismo. Vede dati sanitari. |
| **Animatori** | Vedono la propria tribù della settimana (solo nome, foto, fascia; niente dati sanitari). Molti sono minorenni. |
| **Ruoli personalizzati** | Creati da don/coordinatori: capo tribù, capo fascia, responsabile laboratorio, ecc., con permessi configurabili. |
| **Baristi** | Cassa bar: lettura braccialetto, addebito. |
| **Cuochi** | Numero pasti del giorno per fascia/sede, allergie alimentari (solo l'informazione necessaria al pasto). |
| **Catechisti** | Il proprio gruppo di catechismo, presenze, comunicazioni. |
| **Genitori** | Account famiglia: figli, iscrizioni, pagamenti, credito bar, avvisi, calendario, documenti. |

Login: email + password oppure Google. Un account famiglia può avere più genitori collegati.

## 4. Oratorio estivo

### 4.1 Configurazione annuale (don / coordinatori)
- Settimane con date, stato (aperta / chiusa / bloccata), capienza e lista d'attesa opzionali.
- Settimana di settembre con iscrizione possibile anche il lunedì stesso.
- **Fasce**: 1-2 el., 3-4-5 el., medie, ciascuna con orari, sede, luoghi, giorni piscina (divisi per genere), gite.
- Opzione **mezza giornata**.
- **Pranzo**: pasta inclusa (elementari), pranzo al sacco (medie).
- **Squadre**: rossi, verdi, gialli, blu. **Tribù** per fascia, alcune divise M/F. La struttura cambia ogni anno.
- **Prezzi**: €45/settimana (modificabile), gite €25–40, sconto fratelli configurabile (default €30).
- **Piedibus**: attivabile settimana per settimana dal don, richiede autorizzazione del genitore.

### 4.2 Iscrizione online (genitori)
1. Il genitore crea l'account famiglia e inserisce i figli: nome, cognome, data e luogo di nascita, classe, sesso, allergie/intolleranze, note sanitarie, note.
2. Dati genitori: nomi, cognomi, telefoni, email; delegati al ritiro.
3. Sceglie le settimane, mezza giornata, gite, piedibus.
4. Accetta privacy, regolamento, liberatoria foto, autorizzazioni (uscita, piscina, gite, piedibus).
5. Riceve il riepilogo con l'importo calcolato (sconti inclusi). Nessuna preferenza su tribù o compagni.

### 4.3 Conferma in segreteria
- Nei giorni stabiliti: verifica dati e allergie, pagamento, consegna maglietta, abbinamento braccialetto/tessera.
- Dopo la conferma le settimane sono **bloccate** (modificabili solo dalla segreteria).
- Pagamenti: contanti, carta (POS), bonifico, Satispay, Stripe (online). Ricevuta PDF su richiesta.

### 4.4 Tribù e assegnazioni
- Assegnazione ragazzi **manuale o automatica** (scelta del don), con regole: fascia, genere dove serve, bilanciamento numeri ed età, fratelli insieme o separati.
- Animatori riassegnati ogni settimana, con ruoli (capo tribù, capo fascia, ecc.).

### 4.5 Presenze
- Ingresso con **braccialetto in silicone NFC o tessera con QR**.
- Lettori: PC con lettore NFC USB (funziona come tastiera), tablet/telefono Android (Web NFC su Chrome), qualunque telefono via fotocamera per il QR. iPhone non supporta Web NFC nel browser: lì si usa il QR.
- Registrata solo l'**uscita anticipata**, con chi ritira il ragazzo (delegato verificato).
- Nessuna giustificazione delle assenze.
- Liste giornaliere per fascia/tribù, conteggio pasti per i cuochi, lista piscina/gita.

### 4.6 Bar
- Modalità scelta dal don: **credito prepagato** oppure **solo identificazione** (addebito a fine settimana).
- Ricarica del credito in segreteria o online; limiti di spesa giornalieri impostati dal genitore.
- Listino prodotti, cassa veloce con lettura braccialetto, storico movimenti visibile al genitore.

### 4.7 Classifica live
- Integrazione (non embed) dell'attuale **OEClassifica / vincioe.it**: stesse funzioni (inserimento punti per fascia/tribù/sottogruppo, classifica generale, giornaliera, settimanale, storico, grafici), con lo stile del nuovo sito.
- Punti modificabili **solo dal capo fascia di quella settimana**; tracciabilità di chi inserisce.
- Classifica **non pubblica**: la vedono **solo i capi fascia** (nemmeno don, coordinatori, animatori o genitori), che la comunicano a voce ai ragazzi.

### 4.8 Animatori
- Modulo di candidatura separato sulla piattaforma (dati, disponibilità settimane, competenze, taglia maglietta, autorizzazione dei genitori se minorenni).
- Approvazione da don/coordinatori.

## 5. Catechismo
- Gruppi per anno creati dalla segreteria, con uno o più catechisti.
- Presenze opzionali.
- **Eventi** (ritiri, uscite, Comunione, Cresima): titolo, descrizione, allegati, iscrizione ed eventuale pagamento.
- Genitori: calendario, avvisi, documenti.

## 6. Privacy e sicurezza
- Titolare del trattamento: presumibilmente la parrocchia/oratorio (da confermare con il don). Da preparare: informativa, registro dei trattamenti, consensi.
- **Dati sanitari e personali sensibili visibili SOLO a segreteria e don**, tenuti in una tabella separata protetta da Row Level Security nel database, non solo nascosti nell'interfaccia.
- Animatori (spesso minorenni) vedono il minimo indispensabile.
- Log delle operazioni sensibili (chi ha visto o modificato cosa).
- Autenticazione a due fattori consigliata per don e segreteria.
- Backup cifrati automatici (vedi §8).

## 7. Design
- Pulito e serio, in stile Squby/MiaChiesa, tema **chiaro e scuro**.
- Colori dal logo dell'Oratorio Sacer, modificabili da pannello: blu navy `#1E3A8A`, rosso `#B3141C`, azzurro `#A8D8EA`.
- Mobile first: i genitori useranno quasi solo il telefono.
- Dominio `.it` più avanti (gratis il primo anno su Register; dal secondo anno ha un piccolo costo, unica voce non gratuita).

## 8. Stack proposto (costo zero)

| Parte | Scelta | Perché |
|---|---|---|
| Frontend | **React + Vite + TypeScript**, PWA, Tailwind | App statica installabile, nessun server da pagare; Ambrogio conosce già l'ecosistema web |
| Hosting | **GitHub Pages** (già usato da Ambrogio) + dominio su Register | Gratuito per repository pubblici, pubblicazione automatica da GitHub Actions |
| Database, login, file, realtime | **Supabase** (già usato per OEClassifica) | Postgres con Row Level Security, login email/Google, storage, realtime |
| Logica lato server | Supabase Edge Functions | Webhook di Stripe/Satispay, ricevute PDF, assegnazione automatica |
| Email | Resend (piano gratuito) o SMTP della parrocchia | Supabase da solo invia pochissime email l'ora |
| Backup e manutenzione | GitHub Actions | Dump notturno cifrato e "ping" per evitare la sospensione |

### Limiti del piano gratuito e come li gestiamo

| Servizio | Limite gratuito | Rischio per noi | Contromisura |
|---|---|---|---|
| Supabase DB | 500 MB | Basso: 1000 ragazzi + presenze + bar stanno in poche decine di MB | Niente foto nel DB |
| Supabase Storage | 1 GB | Medio se carichiamo foto e allegati | Immagini compresse, PDF leggeri, foto su Google Drive dell'oratorio |
| Supabase egress | 5 GB/mese (+5 GB in cache) | Basso | Paginazione, cache |
| Supabase utenti attivi | 50.000/mese | Nessuno | — |
| Supabase Realtime | 200 connessioni contemporanee | Basso: la classifica la vedono solo i capi fascia | Realtime riservato ai capi fascia |
| Supabase inattività | Progetto sospeso dopo 1 settimana senza attività | Medio fuori stagione | Ping automatico settimanale da GitHub Actions |
| Supabase backup | Non inclusi | **Alto** | Dump notturno cifrato con GitHub Actions |
| GitHub Pages | 100 GB/mese di banda, 1 GB di sito | Nessuno per un'app statica | — |
| Pagamenti | Stripe/Satispay hanno commissioni per transazione | Non sono costi della piattaforma | Da decidere chi le sostiene; contanti/bonifico restano gratuiti |

## 9. Milestone (8 dicembre 2026 → 28 febbraio 2027)

| # | Periodo | Contenuto |
|---|---|---|
| **M0** | 8 – 21 dic | Nome, repository, setup progetto, schema database, login, ruoli e permessi, design system chiaro/scuro |
| **M1** | 22 dic – 11 gen | Configurazione anno (settimane, fasce, prezzi, sconti), account famiglia, iscrizione online completa |
| **M2** | 12 – 25 gen | Segreteria: conferma, pagamenti manuali, ricevute PDF, blocco settimane, lista d'attesa, magliette; modulo animatori |
| **M3** | 26 gen – 8 feb | Tribù e assegnazione (manuale + automatica), presenze NFC/QR, uscite anticipate, piscina/gite/piedibus, lista pasti |
| **M4** | 9 – 22 feb | Bar con credito e limiti, classifica live integrata, catechismo (gruppi, eventi, avvisi, documenti) |
| **M5** | 23 – 28 feb | Pagamenti online Stripe/Satispay, documenti GDPR, dati demo, rifinitura, prova con il don, presentazione |

Rischi principali: tempi stretti per M4 (tre moduli insieme); se serve, il catechismo slitta a marzo senza toccare l'estivo, che è prioritario per giugno.

## 10. Decisioni aperte
1. Nome della piattaforma (e quindi del repository e del dominio).
2. Conferma dello stack (§8).
3. Chi sostiene le commissioni di Stripe/Satispay.
4. Titolare del trattamento e testo dell'informativa (con il don).
5. Formato dei braccialetti: NFC, QR stampato, o entrambi.
