import Stripe from 'stripe';

/**
 * Checkout session creation itself lives in the `server/` proxy (see the
 * main app repo) — it needs the `prosody://` deep-link redirect the mobile
 * app relies on, which this Vercel-hosted backend has no reason to know
 * about. This client exists only to verify and read the webhook events that
 * checkout produces.
 */
export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
