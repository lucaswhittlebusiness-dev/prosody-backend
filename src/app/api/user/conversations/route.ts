import { getConversationCount, getUserSubscription, logConversation } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { getUserIdFromToken } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserIdFromToken(request);

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const count = await getConversationCount(userId);

    const subscription = await getUserSubscription(userId);
    const isPremium = subscription?.status === 'active';
    const limit = isPremium ? 999 : 5;
    const remaining = Math.max(0, limit - count);

    return NextResponse.json({
      used: count,
      limit,
      remaining,
      isPremium,
    });
  } catch (error) {
    console.error('Conversation error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getUserIdFromToken(request);

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    await logConversation(userId, body.topic, body.duration);

    return NextResponse.json(
      { userId, topic: body.topic, duration: body.duration },
      { status: 201 }
    );
  } catch (error) {
    console.error('Conversation error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
