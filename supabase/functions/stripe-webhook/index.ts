// Riceve la conferma di Stripe e registra il pagamento (una sola volta per sessione).
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET. Da pubblicare con verify_jwt = false
// (Stripe non manda il token di Supabase: la firma la verifichiamo qui).
import { createClient } from 'npm:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

Deno.serve(async (req) => {
  const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!)
  const firma = req.headers.get('stripe-signature') ?? ''
  const corpo = await req.text()
  let evento: Stripe.Event
  try {
    evento = await stripe.webhooks.constructEventAsync(corpo, firma, Deno.env.get('STRIPE_WEBHOOK_SECRET')!)
  } catch {
    return new Response('firma non valida', { status: 400 })
  }
  if (evento.type === 'checkout.session.completed') {
    const s = evento.data.object as Stripe.Checkout.Session
    if (s.payment_status === 'paid' && s.metadata?.famiglia_id) {
      const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const { error } = await admin.from('pagamenti').insert({
        oratorio_id: s.metadata.oratorio_id,
        famiglia_id: s.metadata.famiglia_id,
        edizione_id: s.metadata.edizione_id || null,
        importo: (s.amount_total ?? 0) / 100,
        metodo: 'stripe',
        causale: s.metadata.causale ?? 'Pagamento online',
        intestatario: s.customer_details?.name ?? null,
        riferimento_esterno: s.id,
      })
      // 23505 = già registrato (Stripe può mandare lo stesso evento più volte)
      if (error && error.code !== '23505') return new Response(error.message, { status: 500 })
    }
  }
  return new Response('ok')
})
