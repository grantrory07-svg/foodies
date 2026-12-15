import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: Request) {
  try {
    const { location, cuisine, budget, dietary, vibe, distanceMeters, userId } = await req.json();

    // 1. Query Google Places API (New) for real, verified venues
    const query = `${dietary !== 'Any' ? dietary + ' ' : ''}${cuisine !== 'All' ? cuisine + ' ' : ''}restaurants in ${location} ${vibe !== 'Any' ? vibe : ''}`.trim();

    const placesRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': process.env.GOOGLE_PLACES_KEY!,
        'X-Goog-FieldMask': [
          'places.id',
          'places.displayName',
          'places.formattedAddress',
          'places.rating',
          'places.userRatingCount',
          'places.priceLevel',
          'places.photos',
          'places.reviews',
          'places.websiteUri',
          'places.googleMapsUri'
        ].join(',')
      },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: 12,
        minRating: 4.1
      })
    });

    const placesData = await placesRes.json();
    const rawPlaces = (placesData.places || []).slice(0, 10);

    if (!rawPlaces.length) {
      return NextResponse.json({ places: [], unlockedAll: false });
    }

    // 2. Build clean verified records (never let AI invent names, ratings, or links)
    const verified = rawPlaces.map((p: any) => ({
      id: p.id,
      name: p.displayName?.text || 'Local Restaurant',
      address: p.formattedAddress || location,
      rating: p.rating || 4.5,
      reviewsCount: p.userRatingCount || 0,
      priceLevel: p.priceLevel || 'PRICE_LEVEL_MODERATE',
      website: p.websiteUri || p.googleMapsUri,
      mapsUrl: p.googleMapsUri,
      photoUrl: p.photos?.[0]?.name
        ? `/api/photo?name=${encodeURIComponent(p.photos[0].name)}`
        : '',
      reviewSnippets: (p.reviews || []).slice(0, 3).map((r: any) => r.text?.text).filter(Boolean)
    }));

    // 3. Use Gemini strictly to rank & summarize real review highlights
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    const prompt = `You are a restaurant curator. Rank the top 8 venues from ONLY this verified JSON list for someone wanting "${cuisine}" food, budget "${budget}", dietary "${dietary}", vibe "${vibe}" within ${Math.round((distanceMeters || 5000) / 1000)}km of ${location}.
STRICT RULE: Never invent restaurant names, ratings, or dishes not mentioned in reviewSnippets. If specific dishes aren't mentioned in reviewSnippets, write "See live menu on website".
Return valid JSON array of up to 8 objects: [{"id":"...","whyItFits":"1 short sentence","dishes":["dish 1","dish 2"]}].
Verified list: ${JSON.stringify(verified)}`;

    const aiRes = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: { responseMimeType: 'application/json' }
    });

    const curated: any[] = JSON.parse(aiRes.text || '[]');
    const merged = curated
      .map((c) => {
        const base = verified.find((v: any) => v.id === c.id);
        return base ? { ...base, whyItFits: c.whyItFits, dishes: c.dishes || [] } : null;
      })
      .filter(Boolean);

    const finalList = merged.length ? merged : verified.slice(0, 8).map((v: any) => ({
      ...v,
      whyItFits: 'Top-rated local match based on verified diner reviews.',
      dishes: ['See live menu on website']
    }));

    // 4. Check if signed-in user has free search credits remaining
    let unlockedAll = false;
    let remainingCredits = 0;

    if (userId && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabaseAdmin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );
      const { data } = await supabaseAdmin
        .from('user_credits')
        .select('credits')
        .eq('user_id', userId)
        .single();

      if (data && data.credits > 0) {
        remainingCredits = data.credits - 1;
        unlockedAll = true;
        await supabaseAdmin
          .from('user_credits')
          .update({ credits: remainingCredits })
          .eq('user_id', userId);
      }
    }

    return NextResponse.json({ places: finalList, unlockedAll, remainingCredits });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Search failed' }, { status: 500 });
  }
}