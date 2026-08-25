import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export async function createUserRecord(userId: string, email: string, stripeCustomerId: string) {
  const { error } = await supabase
    .from('users')
    .insert([
      {
        id: userId,
        email,
        stripe_customer_id: stripeCustomerId,
      },
    ]);

  if (error) throw error;
}

export async function createSubscription(userId: string) {
  const { error } = await supabase
    .from('subscriptions')
    .insert([
      {
        user_id: userId,
        status: 'inactive',
      },
    ]);

  if (error) throw error;
}

export async function updateSubscriptionStatus(
  stripeSubscriptionId: string,
  status: string,
  currentPeriodStart?: string,
  currentPeriodEnd?: string
) {
  const { error } = await supabase
    .from('subscriptions')
    .update({
      status,
      stripe_subscription_id: stripeSubscriptionId,
      current_period_start: currentPeriodStart,
      current_period_end: currentPeriodEnd,
    })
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

export async function getUserSubscription(userId: string) {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) throw error;
  return data;
}
