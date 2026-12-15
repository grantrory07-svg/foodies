import { NextResponse } from 'next/server';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const name = searchParams.get('name');
  if (!name) return new NextResponse('Missing name', { status: 400 });

  const mediaUrl = `https://places.googleapis.com/v1/${name}/media?maxWidthPx=800&key=${process.env.GOOGLE_PLACES_KEY}`;
  const imgRes = await fetch(mediaUrl);
  const buffer = await imgRes.arrayBuffer();

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': imgRes.headers.get('Content-Type') || 'image/jpeg',
      'Cache-Control': 'public, max-age=86400'
    }
  });
}