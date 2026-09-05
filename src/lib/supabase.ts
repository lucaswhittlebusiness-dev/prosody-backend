import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export async function createUserRecord(userId: string, email: string, stripeCustomerId?: string) {
  // Upsert on `id` (the primary key), not insert — a user completing
  // checkout may already have a row from signup, and re-subscribing after a
  // lapse should not fail on a duplicate-key error.
  const { error } = await supabase
    .from('users')
    .upsert(
      { id: userId, email, ...(stripeCustomerId ? { stripe_customer_id: stripeCustomerId } : {}) },
      { onConflict: 'id' },
    );

  if (error) throw error;
}

/**
 * Writes the subscription created by a completed Stripe Checkout session.
 *
 * This — not `updateSubscriptionStatus` below — is what first puts a real
 * `stripe_subscription_id` on the row. Without it, the `subscription.updated`
 * / `subscription.deleted` events that follow have nothing to match against
 * and silently no-op, which was the actual bug: a completed checkout never
 * flipped a user to premium because nothing ever populated this column.
 *
 * Selects-then-writes instead of `.upsert(..., { onConflict: 'user_id' })`
 * because that requires a unique constraint on `user_id` that may not exist
 * on this table — this works regardless.
 */
export async function upsertSubscriptionFromCheckout(
  userId: string,
  fields: {
    stripeSessionId: string;
    stripeSubscriptionId: string;
    status: string;
    priceId?: string;
    currentPeriodStart?: string;
    currentPeriodEnd?: string;
  },
) {
  const payload = {
    user_id: userId,
    stripe_session_id: fields.stripeSessionId,
    stripe_subscription_id: fields.stripeSubscriptionId,
    status: fields.status,
    price_id: fields.priceId,
    current_period_start: fields.currentPeriodStart,
    current_period_end: fields.currentPeriodEnd,
  };

  const { data: existing, error: selectError } = await supabase
    .from('subscriptions')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  if (selectError) throw selectError;

  const { error } = existing
    ? await supabase.from('subscriptions').update(payload).eq('id', existing.id)
    : await supabase.from('subscriptions').insert([payload]);
  if (error) throw error;
}

export async function updateSubscriptionStatus(
  stripeSubscriptionId: string,
  status: string,
  currentPeriodStart?: string,
  currentPeriodEnd?: string,
  canceledAt?: string,
) {
  const payload: Record<string, string> = { status };
  if (currentPeriodStart) payload.current_period_start = currentPeriodStart;
  if (currentPeriodEnd) payload.current_period_end = currentPeriodEnd;
  if (canceledAt) payload.canceled_at = canceledAt;

  const { error } = await supabase
    .from('subscriptions')
    .update(payload)
    .eq('stripe_subscription_id', stripeSubscriptionId);

  if (error) throw error;
}

export async function getConversationCount(userId: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const { count, error } = await supabase
    .from('conversations')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', today.toISOString());

  if (error) throw error;
  return count || 0;
}

export async function logConversation(
  userId: string,
  topic?: string,
  duration?: number
) {
  const { error } = await supabase
    .from('conversations')
    .insert([
      {
        user_id: userId,
        topic,
        duration,
      },
    ]);

  if (error) throw error;
}

/**
 * `maybeSingle`, not `single` — a user who has never checked out has no row
 * here at all, which is the common case, not an error condition. `single`
 * throws on zero rows, which would 500 this route for every free user.
 */
export async function getUserSubscription(userId: string) {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Apple requires in-app account deletion to actually delete the account, not
 * just deactivate it — removing only the `users`/`subscriptions`/
 * `conversations` rows would leave the person able to sign back in via
 * Google/Apple and find a blank profile instead of being gone. `auth.admin.
 * deleteUser` removes the real Supabase Auth identity; the app rows are
 * cleaned up first since they aren't cascaded from an auth-user delete.
 */
export async function deleteUserAccount(userId: string) {
  const { error: conversationsError } = await supabase.from('conversations').delete().eq('user_id', userId);
  if (conversationsError) throw conversationsError;

  const { error: subscriptionError } = await supabase.from('subscriptions').delete().eq('user_id', userId);
  if (subscriptionError) throw subscriptionError;

  const { error: userError } = await supabase.from('users').delete().eq('id', userId);
  if (userError) throw userError;

  const { error: authError } = await supabase.auth.admin.deleteUser(userId);
  if (authError) throw authError;
}
