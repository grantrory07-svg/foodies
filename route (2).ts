import { NextResponse } from 'next/server';
import Stripe from 'stripe';

export async function POST(req: Request) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  const origin = req.headers.get('origin') || 'http://localhost:3000';
  const { userId } = await req.json();

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        price_data: {
          currency: 'gbp',
          unit_amount: 299, // £2.99
          product_data: {
            name: 'Foodies Full City Guide + 5 Free Searches',
            description: 'Instant unlock of spots #2–#8 plus 5 free global searches when you sign in.'
          }
        },
        quantity: 1
      }
    ],
    adaptive_pricing: { enabled: true },
    metadata: { userId: userId || '' },
    success_url: `${origin}/?unlocked=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/`
  });

  return NextResponse.json({ url: session.url });
}