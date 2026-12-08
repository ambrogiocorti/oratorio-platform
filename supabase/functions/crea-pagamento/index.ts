// Crea una sessione di pagamento Stripe per il saldo dell'estate di una famiglia.
// Variabili da impostare in Supabase (Edge Functions → Secrets) quando si collega l'account:
//   STRIPE_SECRET_KEY, SITO_URL (es. https://ambrogiocorti.github.io/oratorio-platform/)
import { createClient } from 'npm:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const risposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const chiave = Deno.env.get('STRIPE_SECRET_KEY')
    if (!chiave) return risposta({ errore: 'Pagamenti online non ancora attivi' }, 503)
    const { famiglia_id, edizione_id } = await req.json()

    // client con i permessi dell'utente: la RLS garantisce che la famiglia sia la sua
    const utente = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: attivi } = await utente.rpc('pagamenti_online_attivi')
    if (!attivi) return risposta({ errore: 'Pagamenti online non attivi' }, 403)
    const { data: famiglia, error: e1 } = await utente.from('famiglie').select('id, nome, oratorio_id').eq('id', famiglia_id).single()
    if (e1 || !famiglia) return risposta({ errore: 'Famiglia non trovata' }, 404)
    const { data: edizione } = await utente.from('edizioni').select('nome').eq('id', edizione_id).single()
    const { data: saldo, error: e2 } = await utente.rpc('saldo_famiglia', { p_famiglia: famiglia_id, p_edizione: edizione_id })
    if (e2) throw e2
    const daPagare = Number(saldo?.[0]?.da_pagare ?? 0)
    if (daPagare <= 0) return risposta({ errore: 'Niente da pagare' }, 400)

    const sito = Deno.env.get('SITO_URL') ?? 'https://ambrogiocorti.github.io/oratorio-platform/'
    const stripe = new Stripe(chiave)
    const sessione = await stripe.checkout.sessions.create({
      mode: 'payment',
      locale: 'it',
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: Math.round(daPagare * 100),
          product_data: { name: `${edizione?.nome ?? 'Oratorio estivo'} · ${famiglia.nome}` },
        },
      }],
      metadata: { famiglia_id, edizione_id, oratorio_id: famiglia.oratorio_id, causale: edizione?.nome ?? 'Oratorio estivo' },
      success_url: `${sito}famiglia?pagamento=ok`,
      cancel_url: `${sito}famiglia?pagamento=annullato`,
    })
    return risposta({ url: sessione.url })
  } catch (e) {
    return risposta({ errore: (e as Error).message }, 500)
  }
})
