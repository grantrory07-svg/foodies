'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const CURRENCIES: Record<string, { symbol: string; price: string; unit: 'mi' | 'km' }> = {
  GB: { symbol: '£', price: '£2.99', unit: 'mi' },
  US: { symbol: '$', price: '$3.99', unit: 'mi' },
  EU: { symbol: '€', price: '€3.49', unit: 'km' },
  AU: { symbol: 'A$', price: 'A$5.49', unit: 'km' },
  JP: { symbol: '¥', price: '¥550', unit: 'km' }
};

export default function FoodiesPage() {
  const [region, setRegion] = useState<'GB' | 'US' | 'EU' | 'AU' | 'JP'>('GB');
  const [unit, setUnit] = useState<'mi' | 'km'>('mi');
  const [location, setLocation] = useState('Soho, London');
  const [cuisine, setCuisine] = useState('All');
  const [budget, setBudget] = useState('Any');
  const [dietary, setDietary] = useState('Any');
  const [vibe, setVibe] = useState('Any');
  const [distance, setDistance] = useState(3);

  const [places, setPlaces] = useState<any[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [credits, setCredits] = useState<number>(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');

  // Auto-detect visitor locale & check Stripe return URL
  useEffect(() => {
    const lang = navigator.language || 'en-GB';
    if (lang.includes('US')) { setRegion('US'); setUnit('mi'); }
    else if (lang.includes('AU')) { setRegion('AU'); setUnit('km'); }
    else if (lang.includes('JP')) { setRegion('JP'); setUnit('km'); }
    else if (lang.includes('GB')) { setRegion('GB'); setUnit('mi'); }
    else { setRegion('EU'); setUnit('km'); }

    const params = new URLSearchParams(window.location.search);
    if (params.get('unlocked') === '1') {
      setUnlocked(true);
      setSessionId(params.get('session_id'));
      const saved = localStorage.getItem('foodies_last_results');
      if (saved) setPlaces(JSON.parse(saved));
    }

    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);
        fetchCredits(data.user.id);
      }
    });
  }, []);

  async function fetchCredits(uid: string) {
    const { data } = await supabase
      .from('user_credits')
      .select('credits')
      .eq('user_id', uid)
      .single();
    if (data) setCredits(data.credits);
  }

  async function handleSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setLoading(true);
    const distanceMeters = Math.round(distance * (unit === 'mi' ? 1609 : 1000));

    const res = await fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        location,
        cuisine,
        budget,
        dietary,
        vibe,
        distanceMeters,
        userId: user?.id
      })
    });
    const data = await res.json();
    setPlaces(data.places || []);
    setUnlocked(Boolean(data.unlockedAll));
    if (typeof data.remainingCredits === 'number' && user) {
      setCredits(data.remainingCredits);
    }
    localStorage.setItem('foodies_last_results', JSON.stringify(data.places || []));
    setLoading(false);
  }

  async function handlePay() {
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user?.id })
    });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
  }

  async function handleClaimAccount(e: React.FormEvent) {
    e.preventDefault();
    setAuthMsg('Creating account...');
    let authRes = await supabase.auth.signUp({ email, password });
    if (authRes.error) {
      authRes = await supabase.auth.signInWithPassword({ email, password });
    }
    if (authRes.error || !authRes.data.user) {
      setAuthMsg(authRes.error?.message || 'Could not sign in');
      return;
    }
    setUser(authRes.data.user);
    if (sessionId) {
      const claimRes = await fetch('/api/claim-credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          userId: authRes.data.user.id,
          email
        })
      });
      const claimData = await claimRes.json();
      if (claimData.credits) setCredits(claimData.credits);
    }
    setAuthMsg('5 free searches added to your account!');
  }

  const curr = CURRENCIES[region];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#0B1F3A] text-white font-bold flex items-center justify-center">
              F
            </div>
            <span className="font-bold text-xl tracking-tight text-[#0B1F3A]">foodies</span>
          </div>

          <div className="flex items-center gap-3 text-sm">
            {user && (
              <span className="px-3 py-1 rounded-full bg-blue-50 text-[#0B1F3A] font-semibold">
                {credits} Free Searches Left
              </span>
            )}
            <select
              value={region}
              onChange={(e) => {
                const r = e.target.value as any;
                setRegion(r);
                setUnit(CURRENCIES[r].unit);
              }}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 font-medium"
            >
              <option value="GB">UK (£ GBP)</option>
              <option value="US">US ($ USD)</option>
              <option value="EU">EU (€ EUR)</option>
              <option value="AU">AU (A$ AUD)</option>
              <option value="JP">JP (¥ JPY)</option>
            </select>
            <button
              onClick={() => setUnit(unit === 'mi' ? 'km' : 'mi')}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
            >
              {unit}
            </button>
          </div>
        </div>
      </header>

      {/* Search Hero */}
      <main className="max-w-5xl mx-auto px-4 py-10">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F3A] tracking-tight mb-3">
            Verified top restaurants, anywhere in the world.
          </h1>
          <p className="text-slate-600">
            Get the #1 highest-rated spot free with photos and menu highlights. Unlock the full curated top 8 list plus 5 free bonus searches.
          </p>
        </div>

        <form
          onSubmit={handleSearch}
          className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-10"
        >
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Town, city, or postcode..."
            required
            className="sm:col-span-2 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0B1F3A]"
          />
          <select value={cuisine} onChange={(e) => setCuisine(e.target.value)} className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm">
            <option value="All">All Cuisines</option>
            <option value="Italian">Italian</option>
            <option value="Japanese">Japanese</option>
            <option value="Indian">Indian</option>
            <option value="Steakhouse">Steakhouse</option>
            <option value="Seafood">Seafood</option>
            <option value="Street Food">Street Food</option>
          </select>
          <select value={dietary} onChange={(e) => setDietary(e.target.value)} className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm">
            <option value="Any">Any Dietary</option>
            <option value="Halal">Halal</option>
            <option value="Vegan">Vegan</option>
            <option value="Vegetarian">Vegetarian</option>
            <option value="Gluten-Free">Gluten-Free</option>
          </select>
          <select value={vibe} onChange={(e) => setVibe(e.target.value)} className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm">
            <option value="Any">Any Vibe</option>
            <option value="Date Night">Date Night</option>
            <option value="Family Friendly">Family Friendly</option>
            <option value="Hidden Gem">Hidden Gem</option>
            <option value="Quick Lunch">Quick Lunch</option>
          </select>
          <button
            type="submit"
            disabled={loading}
            className="bg-[#0B1F3A] hover:bg-[#132f57] text-white font-semibold rounded-xl px-4 py-2.5 text-sm transition"
          >
            {loading ? 'Searching...' : `Find Top 8 (${distance}${unit})`}
          </button>
        </form>

        {/* Bonus Account Banner after £2.99 Payment */}
        {unlocked && sessionId && !user && (
          <form
            onSubmit={handleClaimAccount}
            className="mb-8 bg-[#0B1F3A] text-white p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4"
          >
            <div>
              <h3 className="font-bold text-lg">Payment complete! Claim your 5 Free Searches</h3>
              <p className="text-slate-300 text-sm">Create a quick password below to save 5 free global searches to your account.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="px-3 py-2 rounded-lg text-slate-900 text-sm"
              />
              <input
                type="password"
                required
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="px-3 py-2 rounded-lg text-slate-900 text-sm"
              />
              <button type="submit" className="bg-white text-[#0B1F3A] font-bold px-4 py-2 rounded-lg text-sm">
                Claim 5 Free Searches
              </button>
            </div>
            {authMsg && <p className="text-xs text-emerald-300">{authMsg}</p>}
          </form>
        )}

        {/* Results List */}
        <div className="space-y-5 relative">
          {places.map((place, idx) => {
            const isLocked = idx > 0 && !unlocked;
            return (
              <div
                key={place.id || idx}
                className={`bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex flex-col sm:flex-row ${
                  isLocked ? 'blur-sm select-none pointer-events-none opacity-75' : ''
                }`}
              >
                {place.photoUrl ? (
                  <img
                    src={place.photoUrl}
                    alt={place.name}
                    className="w-full sm:w-56 h-48 object-cover bg-slate-200"
                  />
                ) : (
                  <div className="w-full sm:w-56 h-48 bg-slate-100 flex items-center justify-center text-slate-400 text-sm">
                    Verified Venue
                  </div>
                )}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#0B1F3A] bg-slate-100 px-2.5 py-1 rounded-md">
                        #{idx + 1} {idx === 0 ? '• Free Top Pick' : ''}
                      </span>
                      <span className="text-sm font-bold text-amber-600">
                        ★ {place.rating} ({place.reviewsCount} reviews)
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-[#0B1F3A]">{place.name}</h2>
                    <p className="text-xs text-slate-500 mb-2">{place.address}</p>
                    <p className="text-sm text-slate-700 mb-3">{place.whyItFits}</p>
                    <div className="flex flex-wrap gap-2">
                      {(place.dishes || []).map((dish: string, i: number) => (
                        <span key={i} className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                          {dish}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex gap-3 text-xs font-semibold">
                    <a href={place.website} target="_blank" rel="noreferrer" className="text-[#0B1F3A] underline">
                      View Menu & Website →
                    </a>
                    <a href={place.mapsUrl} target="_blank" rel="noreferrer" className="text-slate-600 underline">
                      Open in Google Maps →
                    </a>
                  </div>
                </div>
              </div>
            );
          })}

          {/* £2.99 Paywall Overlay */}
          {places.length > 1 && !unlocked && (
            <div className="bg-white/95 backdrop-blur border-2 border-[#0B1F3A] rounded-2xl p-8 text-center shadow-xl max-w-lg mx-auto -mt-32 relative z-10">
              <h3 className="text-2xl font-extrabold text-[#0B1F3A] mb-2">
                Unlock Spots #2 – #{places.length}
              </h3>
              <p className="text-slate-600 text-sm mb-5">
                Get instant access to all {places.length} verified restaurants, photos, menu highlights, and direct booking links—plus <strong>5 free global searches</strong> when you create a free account.
              </p>
              <button
                onClick={handlePay}
                className="w-full bg-[#0B1F3A] hover:bg-[#132f57] text-white font-bold py-3.5 px-6 rounded-xl text-base transition shadow-md"
              >
                Unlock Full List Now — {curr.price}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
