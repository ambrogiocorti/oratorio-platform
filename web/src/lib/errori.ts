/** Traduce in italiano i messaggi d'errore più comuni di Supabase Auth e del database. */
const TRADUZIONI: [RegExp, string][] = [
  [/invalid login credentials/i, 'Email o password non corretti.'],
  [/email not confirmed/i, 'Devi prima confermare l’email: controlla la posta.'],
  [/user already registered/i, 'Esiste già un account con questa email.'],
  [/password should be at least/i, 'La password deve avere almeno 8 caratteri.'],
  [/rate limit|too many requests/i, 'Troppi tentativi: riprova tra qualche minuto.'],
  [/unable to validate email|invalid email/i, 'L’indirizzo email non è valido.'],
  [/provider is not enabled/i, 'L’accesso con Google non è ancora attivo.'],
  [/hai già una famiglia/i, 'Hai già una famiglia collegata al tuo account.'],
  [/non puoi (concedere|assegnare)/i, 'Non puoi concedere permessi che non hai.'],
  [/row-level security|permission denied/i, 'Non hai i permessi per questa operazione.'],
  [/failed to fetch|network/i, 'Connessione assente: controlla internet e riprova.'],
]

export function traduciErrore(msg: string): string {
  for (const [re, it] of TRADUZIONI) if (re.test(msg)) return it
  return msg
}
