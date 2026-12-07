# oratorio-platform

Piattaforma web gratuita per l'oratorio della Comunità Pastorale Famiglia di Nazaret (Cernusco sul Naviglio): oratorio estivo, catechismo, presenze, bar e classifica. Nome definitivo ancora da scegliere.

- Requisiti e piano di lavoro: [docs/REQUISITI.md](docs/REQUISITI.md)

## Struttura

| Cartella | Contenuto |
|---|---|
| `web/` | App React + Vite + TypeScript + Tailwind, installabile come PWA |
| `supabase/migrations/` | Schema del database, ruoli, permessi e regole di sicurezza (RLS) |
| `supabase/tests/` | Test dei permessi: chi può vedere e modificare cosa |

## Avvio in locale

```bash
cd web
cp .env.example .env.local   # inserisci URL e chiave del progetto Supabase
npm install
npm run dev
```

Comandi utili: `npm test` (test dell'interfaccia), `npm run build`, `npm run lint`, e dalla radice `supabase/tests/run.sh` (migrazioni + test dei permessi su un Postgres locale).

## Messa in funzione (una volta sola)

1. **Supabase** (piano gratuito): crea un progetto nella regione *Central EU (Frankfurt)*.
2. Nel **SQL Editor** esegui in ordine i file di `supabase/migrations/` (oppure `supabase db push` con la CLI).
3. **Authentication → URL Configuration**: imposta il *Site URL* dell'app e aggiungi `http://localhost:5173` ai redirect.
4. **Accesso con Google** (facoltativo): crea le credenziali OAuth su Google Cloud Console e incollale in *Authentication → Providers → Google*.
5. Registrati dall'app, poi nel SQL Editor nominati don:
   ```sql
   select private.nomina_ruolo('tua@email.it', 'don');
   ```
   Da lì in poi i ruoli si assegnano dalla pagina *Ruoli e persone*.
6. **GitHub Pages**: il workflow `.github/workflows/pubblica.yml` pubblica il sito a ogni modifica su `main`. In *Settings → Pages* scegli *Source: GitHub Actions*. GitHub Pages gratuito richiede un repository pubblico.
7. **Dominio** (Register): in *Settings → Pages → Custom domain* inserisci il dominio, crea su Register il record DNS indicato da GitHub e imposta la variabile del repository `PAGES_BASE` a `/`.
8. Su Supabase, *Authentication → URL Configuration*: *Site URL* = indirizzo del sito.

## Sicurezza dei dati

- Ogni tabella ha la Row Level Security attiva: i permessi sono controllati dal database, non solo dall'interfaccia.
- Allergie, farmaci, note sanitarie e codice fiscale stanno in `ragazzi_dati_sanitari`, leggibile solo da chi ha il permesso `dati_sanitari.leggi` (don e segreteria) e dalla famiglia del ragazzo. Ogni modifica è registrata.
- Nessuno può concedere i permessi `dati_sanitari.leggi` o `ruoli.gestisci` se non li ha già.
- La classifica è visibile solo ai capi fascia (permesso `classifica.gestisci`), nemmeno al don.
