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
| **Animatori** | Vedono il proprio calendario (settimane, tribù, incarico) e la propria tribù (solo nome e fascia; niente dati sanitari). Non registrano le presenze. Molti sono minorenni. |
| **Ingresso** | Aiuta la segreteria al cancello: registra ingressi e uscite anticipate, senza dati riservati. |
| **Volontari adulti** | Cucina, bar, pulizie, assistenza, ecc.: si candidano e ricevono i turni. |
| **Ruoli personalizzati** | Creati da don/coordinatori: capo tribù, capo fascia, responsabile laboratorio, ecc., con permessi configurabili. Capi tribù e capi fascia sono animatori che cambiano ogni settimana: gli incarichi si caricano anche da file CSV. |
| **Baristi** | Cassa bar: lettura braccialetto, addebito. |
| **Cuochi** | Numero pasti del giorno per fascia/sede, diete (senza glutine, vegetariana, in bianco) e allergie: solo l'informazione necessaria al pasto. |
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
1. Il genitore crea l'account famiglia e inserisce i figli: nome, cognome, data e luogo di nascita, classe (serve solo a scegliere la fascia), sesso, allergie/intolleranze, dieta (senza glutine, vegetariana), note sanitarie, note.
2. Dati genitori: nomi, cognomi, telefoni, email. **Delegati al ritiro**: nome, cognome, data di nascita, telefono.
3. Sceglie le settimane, mezza giornata, gite, piedibus.
4. Accetta privacy, regolamento, autorizzazioni (uscita, piscina, gite, piedibus). Niente foto sulla piattaforma.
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
- Le presenze le prende **la segreteria all'ingresso** (o chi ha il ruolo Ingresso), non gli animatori.
- Registrata solo l'**uscita anticipata**, con chi ritira il ragazzo (delegato verificato).
- Nessuna giustificazione delle assenze.
- Liste giornaliere per fascia/tribù, conteggio pasti per i cuochi, lista piscina/gita.
- **Pasti**: nessun menu sulla piattaforma. Diete: senza glutine, vegetariana, in bianco. Il pasto **in bianco** il genitore lo chiede giorno per giorno, entro un orario stabilito dal don.
- Il programma della giornata non è sulla piattaforma: lo decidono la regia (animatori più grandi) e il don.
- **Pulsante emergenza** per segreteria e don: dalla scheda del ragazzo, chiamata o messaggio immediato ai genitori e ai delegati.

### 4.6 Bar
- Modalità scelta dal don: **credito prepagato** oppure **solo identificazione** (addebito a fine settimana).
- Ricarica del credito in segreteria o online; limiti di spesa giornalieri impostati dal genitore.
- Listino prodotti, cassa veloce con lettura braccialetto, storico movimenti visibile al genitore.

### 4.7 Classifica live
- Integrazione (non embed) dell'attuale **OEClassifica / vincioe.it**: stesse funzioni (inserimento punti per fascia/tribù/sottogruppo, classifica generale, giornaliera, settimanale, storico, grafici), con lo stile del nuovo sito.
- Punti modificabili **solo dal capo fascia di quella settimana**; tracciabilità di chi inserisce.
- Classifica **non pubblica**: la vedono **solo i capi fascia** (nemmeno don, coordinatori, animatori o genitori), che la comunicano a voce ai ragazzi.

### 4.8 Animatori e volontari
- Modulo di candidatura separato sulla piattaforma (dati, disponibilità settimane, competenze, taglia maglietta, autorizzazione dei genitori se minorenni). Niente dati sulla scuola.
- Approvazione da don/coordinatori.
- **Calendario personale**: per ogni settimana la tribù e l'incarico.
- **Formazione**: incontri e materiali, con presenze; senza attestati.
- **Note e valutazioni** sugli animatori: attivabili a scelta del don, visibili solo a chi le gestisce.
- **Volontari adulti** (cucina, bar, pulizie, assistenza, ecc.): candidatura e turni.

### 4.9 Comunicazioni
- **Bacheca avvisi** per famiglie, animatori e volontari, filtrabile per fascia o settimana, con **conferma di lettura**.
- Canali: **email**, **notifiche push** (app installata sul telefono), link al **canale WhatsApp** dell'oratorio, **Telegram** (bot gratuito) e **WhatsApp Business** sul numero fisso della segreteria. L'invio automatico su WhatsApp ha un costo per messaggio: per restare gratuiti la piattaforma prepara il testo e apre WhatsApp, l'invio lo fa la segreteria.
- **Oggetti smarriti**, **sondaggi** e **feedback** delle famiglie a fine settimana.

### 4.10 Moduli e firme
- Don o segreteria decidono se i moduli (autorizzazioni, regolamento, privacy) si possono firmare **online**.
- Se sì: firma online oppure su carta in segreteria, a scelta della famiglia. Se no: solo su carta.
- In ogni caso alla famiglia arriva una **email con la copia dei documenti firmati**.

### 4.11 Numeri e contabilità
- **Cruscotto** per don e segreteria: iscritti per settimana e fascia, presenze, incassi, saldi aperti, pasti.
- **Esportazione contabile** (incassi per metodo e periodo) e **attestazioni di pagamento** per bonus centri estivi INPS e detrazioni.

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
| Notifiche | Web Push (PWA) e bot Telegram | Entrambi gratuiti, inviati da Edge Functions |
| Backup e manutenzione | GitHub Actions | Dump notturno cifrato e "ping" per evitare la sospensione |

### Limiti del piano gratuito e come li gestiamo

| Servizio | Limite gratuito | Rischio per noi | Contromisura |
|---|---|---|---|
| Supabase DB | 500 MB | Basso: 1000 ragazzi + presenze + bar stanno in poche decine di MB | Niente foto nel DB |
| Supabase Storage | 1 GB | Basso: niente foto, solo allegati e moduli firmati | PDF leggeri |
| Supabase egress | 5 GB/mese (+5 GB in cache) | Basso | Paginazione, cache |
| Supabase utenti attivi | 50.000/mese | Nessuno | — |
| Supabase Realtime | 200 connessioni contemporanee | Basso: la classifica la vedono solo i capi fascia | Realtime riservato ai capi fascia |
| Supabase inattività | Progetto sospeso dopo 1 settimana senza attività | Medio fuori stagione | Ping automatico settimanale da GitHub Actions |
| Supabase backup | Non inclusi | **Alto** | Dump notturno cifrato con GitHub Actions |
| GitHub Pages | 100 GB/mese di banda, 1 GB di sito | Nessuno per un'app statica | — |
| Pagamenti | Stripe/Satispay hanno commissioni per transazione | Non sono costi della piattaforma | Da decidere chi le sostiene; contanti/bonifico restano gratuiti |

## 9. Milestone (8 → 24 dicembre 2026)

M0–M3 sono state completate in anticipo l'8 dicembre. Su richiesta di Ambrogio il resto è anticipato per **finire entro Natale**; la presentazione alla comunità resta libera da fissare.

| # | Periodo | Contenuto | Stato |
|---|---|---|---|
| **M0** | 8 dic | Repository, schema database, login, ruoli e permessi, design chiaro/scuro | ✅ fatto |
| **M1** | 8 dic | Configurazione estate, account famiglia, iscrizione online | ✅ fatto |
| **M2** | 8 dic | Segreteria: conferme, pagamenti, ricevute, tessere, blocco settimane, lista d'attesa, magliette; candidature animatori | ✅ fatto |
| **M3** | 8 dic | Tribù (manuale + automatica), presenze NFC/QR all'ingresso, uscite anticipate, piscina/gite/piedibus, pasti; incarichi settimanali con CSV; menu laterale a sezioni, cruscotto, registro pagamenti | ✅ fatto |
| **M4** | 9 – 12 dic | Bar con credito e limiti, classifica live integrata (solo capi fascia), catechismo (gruppi, eventi, documenti) | |
| **M5** | 13 – 16 dic | Comunicazioni: bacheca avvisi con conferma di lettura, email, notifiche push, Telegram, link WhatsApp; pulsante emergenza; diete e richiesta "in bianco" con orario limite; deleghe con data di nascita | |
| **M6** | 17 – 19 dic | Moduli e firme online (attivabili dal don), email con copia firmata; esportazione contabile e attestazioni per bonus INPS | |
| **M7** | 20 – 22 dic | Animatori e volontari: calendario personale, formazione, note e valutazioni (a scelta del don), volontari adulti con turni; oggetti smarriti, sondaggi, feedback | |
| **M8** | 23 – 24 dic | Pagamenti online Stripe/Satispay, documenti GDPR, dati demo, rifinitura, prova con il don | |

Cose che servono da Ambrogio per stare nei tempi (non le può fare Claude):
- **Email (M5)**: account gratuito Resend e dominio (quello su Register) per spedire dalle email dell'oratorio.
- **Telegram (M5)**: creare il bot con @BotFather (2 minuti) e passare il token.
- **Pagamenti online (M8)**: account Stripe e/o Satispay Business intestati all'oratorio. Se non sono pronti entro il 23, i pagamenti online si attivano dopo Natale senza bloccare il resto.
- **GDPR (M8)**: conferma del titolare del trattamento con il don.

Tutto resta gratuito: email con il piano gratuito di Resend (circa 3.000 al mese e 100 al giorno, da riverificare quando si attiva), push e Telegram senza costi, WhatsApp solo con invio manuale.
Rischio principale: M5 e M6 dipendono dall'invio di email. Con 1000 ragazzi il limite giornaliero non basta nei giorni di apertura delle iscrizioni, quindi gli avvisi di massa passano da push, Telegram e bacheca, e le email restano per ricevute e moduli firmati. In alternativa si usa l'SMTP della parrocchia.

## 10. Decisioni aperte
1. Nome della piattaforma (e quindi del repository e del dominio).
2. Conferma dello stack (§8).
3. Chi sostiene le commissioni di Stripe/Satispay.
4. Titolare del trattamento e testo dell'informativa (con il don).
5. Formato dei braccialetti: NFC, QR stampato, o entrambi.
6. Orario limite per la richiesta del pasto in bianco (lo fissa il don).
7. Se attivare note e valutazioni sugli animatori (scelta del don).
