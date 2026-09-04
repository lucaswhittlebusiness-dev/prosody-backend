import { createUserRecord, upsertSubscriptionFromCheckout, updateSubscriptionStatus } from '@/lib/supabase';
import { stripe } from '@/lib/stripe';
import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';

export async function POST(request: NextRequest) {
  const body = await request.text();
  const sig = request.headers.get('stripe-signature');

  if (!sig) {
    return NextResponse.json({ error: 'No signature' }, { status: 400 });
  }

  try {
    const event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    );

    // This is the event that actually makes a subscription real: it is the
    // only one carrying `client_reference_id` (the Prosody user id set when
    // the app created the Checkout session) and the only one where nothing
    // in `subscriptions` has a `stripe_subscription_id` yet for the later
    // `customer.subscription.*` events to match against.
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.client_reference_id;
      const subscriptionId =
        typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;

      if (!userId || !subscriptionId) {
        console.error('[stripe-webhook] checkout.session.completed missing client_reference_id or subscription', session.id);
        return NextResponse.json({ received: true });
      }

      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      const email = session.customer_details?.email ?? session.customer_email ?? '';
      const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;

      await createUserRecord(userId, email, customerId);
      await upsertSubscriptionFromCheckout(userId, {
        stripeSessionId: session.id,
        stripeSubscriptionId: subscription.id,
        status: subscription.status,
        priceId: subscription.items.data[0]?.price.id,
        currentPeriodStart: new Date(subscription.current_period_start * 1000).toISOString(),
        currentPeriodEnd: new Date(subscription.current_period_end * 1000).toISOString(),
      });
    }

    if (event.type === 'customer.subscription.updated') {
      const subscription = event.data.object as Stripe.Subscription;

      await updateSubscriptionStatus(
        subscription.id,
        subscription.status,
        new Date(subscription.current_period_start * 1000).toISOString(),
        new Date(subscription.current_period_end * 1000).toISOString()
      );
    }

    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object as Stripe.Subscription;

      await updateSubscriptionStatus(
        subscription.id,
        'canceled',
        undefined,
        undefined,
        new Date().toISOString(),
      );
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return NextResponse.json({ error: 'Webhook failed' }, { status: 400 });
  }
}
