import { db } from '@/lib/db';
import { stripe } from '@/lib/stripe';
import { hash } from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password required' },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters' },
        { status: 400 }
      );
    }

    const existingUser = await db.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: 'User already exists' },
        { status: 400 }
      );
    }

    const hashedPassword = await hash(password, 10);

    const customer = await stripe.customers.create({
      email,
    });

    const user = await db.user.create({
      data: {
        email,
        password: hashedPassword,
        stripeCustomerId: customer.id,
      },
    });

    await db.subscription.create({
      data: {
        userId: user.id,
        status: 'inactive',
      },
    });

    return NextResponse.json(
      {
        userId: user.id,
        email: user.email,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json({ error: 'Signup failed' }, { status: 500 });
  }
}
