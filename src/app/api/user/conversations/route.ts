import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import { authOptions } from '../../../api/auth/[...nextauth]/route';

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const count = await prisma.conversation.count({
      where: {
        userId: session.user.id as string,
        createdAt: {
          gte: today,
        },
      },
    });

    const user = await prisma.user.findUnique({
      where: { id: session.user.id as string },
      include: { subscription: true },
    });

    const isPremium = user?.subscription?.status === 'active';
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
    const session = await getServerSession(authOptions);

    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    const conversation = await prisma.conversation.create({
      data: {
        userId: session.user.id as string,
        topic: body.topic,
        duration: body.duration,
      },
    });

    return NextResponse.json(conversation, { status: 201 });
  } catch (error) {
    console.error('Conversation error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
