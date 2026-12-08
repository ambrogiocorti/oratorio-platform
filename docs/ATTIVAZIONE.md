# Attivazioni finali

Questi servizi sono già predisposti nel codice. Si collegano alla fine, quando ci sono gli account.

## Pagamenti online (Stripe)

1. Nella dashboard di Stripe, apri **Sviluppatori → Chiavi API** e copia la **chiave segreta** (inizia con `sk_live_`, oppure con `sk_test_` per le prove).
2. Su Supabase, apri **Edge Functions → Secrets** e aggiungi:
   - `STRIPE_SECRET_KEY` con la chiave appena copiata;
   - `SITO_URL` con l'indirizzo del sito, che finisce con `/`.
3. Pubblica le funzioni `crea-pagamento` e `stripe-webhook`, che stanno in `supabase/functions/`.
   - `stripe-webhook` va pubblicata **senza verifica JWT**.
   - Questo passaggio lo fa Claude.
4. In Stripe, apri **Sviluppatori → Webhook** e aggiungi un endpoint:
   - indirizzo: `https://uigavmjjzuitgcxwpifn.supabase.co/functions/v1/stripe-webhook`;
   - evento: `checkout.session.completed`.

   Copia il **segreto di firma** (inizia con `whsec_`) e aggiungilo su Supabase come secret `STRIPE_WEBHOOK_SECRET`.
5. Accendi i pagamenti online eseguendo questa riga nel SQL Editor:
   `update oratori set pagamenti_online = true;`

Da quel momento le famiglie vedono **Paga online** nella pagina "Figli e contatti". Ogni pagamento si registra da solo nel registro della segreteria, con il metodo "Online".

## Email (Resend)

Quando ci sono un account su resend.com e un dominio verificato, le email partono per:
- le ricevute;
- le copie dei moduli firmati;
- gli avvisi importanti.

## Notifiche Telegram

Serve il token di un bot creato con BotFather: le famiglie scrivono al bot e da quel momento ricevono gli avvisi.
