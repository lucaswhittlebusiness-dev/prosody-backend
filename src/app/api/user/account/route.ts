import { getUserIdFromToken } from '@/lib/auth';
import { deleteUserAccount, getUserSubscription } from '@/lib/supabase';
import { stripe } from '@/lib/stripe';
import { NextRequest, NextResponse } from 'next/server';

export async function DELETE(request: NextRequest) {
  try {
    const userId = await getUserIdFromToken(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Cancel first — once the account rows are gone there is no longer a
    // `stripe_subscription_id` to look up, and a deleted user should not
    // keep being billed for an account they can no longer see or manage.
    const subscription = await getUserSubscription(userId);
    if (subscription?.stripe_subscription_id) {
      await stripe.subscriptions.cancel(subscription.stripe_subscription_id).catch((error) => {
        // Already canceled/nonexistent on Stripe's side is fine to ignore —
        // the account deletion itself should not fail over that.
        console.error('[delete-account] Stripe cancel failed:', error?.message ?? error);
      });
    }

    await deleteUserAccount(userId);

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('[delete-account] Error:', error);
    return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
  }
}
