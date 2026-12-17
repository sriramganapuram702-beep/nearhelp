import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Compass,
  MapPin,
  Mic,
  Navigation,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { UI_TEXT } from '../i18n/translations';
import { ProfessionItem, ProviderCard as ProviderCardType } from '../types';
import { ProviderCard } from '../components/ProviderCard';
import { PageRoute } from '../components/Navbar';

interface HomePageProps {
  onSearchNavigate: (query: string, category?: string) => void;
  onNavigate: (page: PageRoute) => void;
  onViewProvider: (id: number) => void;
  onBookProvider: (provider: ProviderCardType) => void;
  onOpenMissingRequest: (prefill?: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onSearchNavigate,
  onNavigate,
  onViewProvider,
  onBookProvider,
  onOpenMissingRequest,
}) => {
  const { language, location, setLocation, detectBrowserLocation } = useAuth();
  const t = UI_TEXT[language];
  const [query, setQuery] = useState('');
  const [locInput, setLocInput] = useState(location.locality || location.city || 'Madhapur');
  const [featuredProfs, setFeaturedProfs] = useState<ProfessionItem[]>([]);
  const [nearbySample, setNearbySample] = useState<ProviderCardType[]>([]);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    api
      .getProfessions(language)
      .then((res) => {
        const featured = res.professions.filter((p) => p.is_featured).slice(0, 8);
        setFeaturedProfs(featured.length > 0 ? featured : res.professions.slice(0, 8));
      })
      .catch(() => {});

    api
      .searchProviders({
        lat: location.lat ?? undefined,
        lng: location.lng ?? undefined,
        radius_km: location.radius_km,
        lang: language,
      })
      .then((res) => setNearbySample(res.providers.slice(0, 3)))
      .catch(() => {});
  }, [language, location.lat, location.lng, location.radius_km]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (locInput.trim() && locInput.trim() !== location.locality) {
      const resolved = await api.resolveLocation(locInput.trim(), locInput.trim()).catch(() => null);
      if (resolved?.found && resolved.location) {
        setLocation({
          city: resolved.location.city,
          locality: resolved.location.locality,
          pin_code: resolved.location.pin_code,
          lat: resolved.location.lat,
          lng: resolved.location.lng,
        });
      } else {
        setLocation({ city: locInput.trim(), locality: locInput.trim(), lat: null, lng: null });
      }
    }
    onSearchNavigate(query.trim());
  };

  const handleVoiceSearch = () => {
    const SpeechRec = (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRec as any)();
    recognition.lang = language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    setListening(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setQuery(transcript);
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0A192F] via-[#0F2C4C] to-[#0D9488] text-white">
        <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(circle_at_top_right,_#2DD4BF,_transparent_55%)]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-3xl"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-400/20 border border-teal-300/30 text-teal-200 text-xs font-semibold mb-4">
              <Sparkles className="w-3.5 h-3.5" /> {t.slogan}
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              {t.tagline}
            </h1>
            <p className="mt-3 text-base sm:text-lg text-slate-200 max-w-2xl">
              Discover any skill or profession near you—from plumbers, sweepers, and maths tutors to custom niche specialists. Transparent quotes, privacy-safe contact, and only a 2% platform charge.
            </p>
          </motion.div>

          {/* Search Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="mt-8 bg-white dark:bg-[#0F1B33] p-2.5 rounded-2xl shadow-2xl border border-white/20 grid grid-cols-1 md:grid-cols-12 gap-2.5 text-slate-900 dark:text-white"
          >
            <div className="md:col-span-6 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <Search className="w-5 h-5 text-teal-600 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={handleVoiceSearch}
                title="Voice Search"
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  listening ? 'bg-rose-500 text-white animate-pulse' : 'text-slate-400 hover:text-teal-600'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
              <input
                type="text"
                value={locInput}
                onChange={(e) => setLocInput(e.target.value)}
                placeholder="City, locality, or PIN code"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  const ok = await detectBrowserLocation();
                  if (ok) setLocInput('Current GPS Location');
                }}
                title={t.nearMeDetect}
                className="p-1.5 rounded-lg text-teal-600 hover:bg-teal-500/10 transition cursor-pointer"
              >
                <Navigation className="w-4 h-4" />
              </button>
            </div>

            <button
              type="submit"
              className="md:col-span-2 nh-gradient-btn text-white py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{t.searchBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Quick problem & local-term chips */}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-300 font-medium">Try searching:</span>
            {[
              'Plumber',
              'My bathroom tap is leaking',
              'Sweeper',
              'Mathematics Teacher',
              'Car Mechanic',
              'నల్లా (Telugu)',
            ].map((chip) => (
              <button
                key={chip}
                onClick={() => onSearchNavigate(chip.replace(' (Telugu)', ''))}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-teal-400/25 border border-white/15 transition cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Categories (Database-driven) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
          <div>
            <h2 className="text-2xl font-extrabold text-[#0A192F] dark:text-white">
              Open-Category Local Professions
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Loaded dynamically from our multilingual database—or register any unlisted profession in seconds.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onNavigate('professions')}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-teal-500 transition cursor-pointer"
            >
              Browse All Professions
            </button>
            <button
              onClick={() => onOpenMissingRequest()}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition cursor-pointer"
            >
              + Request Missing Service
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {featuredProfs.map((prof) => (
            <button
              key={prof.id}
              onClick={() => onSearchNavigate(prof.canonical_name)}
              className="nh-option-card text-left p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-300 flex items-center justify-center">
                  {prof.is_emergency ? <Zap className="w-5 h-5" /> : <Wrench className="w-5 h-5" />}
                </div>
                {prof.is_emergency && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-300">
                    Emergency
                  </span>
                )}
              </div>
              <div className="mt-3 font-bold text-slate-900 dark:text-white">{prof.display_name}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{prof.parent_category}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Nearby Showcase Providers */}
      {nearbySample.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-end justify-between gap-3 mb-6">
            <div>
              <h2 className="text-2xl font-extrabold text-[#0A192F] dark:text-white">
                Professionals Near {location.locality || location.city || 'You'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Ranked by proximity, responsiveness, review volume, and verified credentials. Demo accounts are clearly labeled.
              </p>
            </div>
            <button
              onClick={() => onSearchNavigate('')}
              className="text-sm font-semibold text-teal-600 dark:text-teal-300 hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All on Map <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {nearbySample.map((p) => (
              <ProviderCard
                key={p.id}
                provider={p}
                onViewProfile={onViewProvider}
                onBookNow={onBookProvider}
              />
            ))}
          </div>
        </section>
      )}

      {/* Trust & Dual-CTA Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-r from-[#0A192F] to-[#12355B] text-white p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              Have Any Legitimate Skill? List It—Even If It Isn’t In Our Category List Yet.
            </h2>
            <p className="text-slate-200 text-sm sm:text-base">
              Register as an individual worker, freelancer, tutor, technician, or registered business. Get your own QR business card, manage quotations, and track every completed work & 2% transparent app fee in your ledger.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                onClick={() => onNavigate('provider-register')}
                className="nh-gradient-btn border border-teal-400/40 px-5 py-3 rounded-xl text-sm font-bold cursor-pointer"
              >
                Register as a Provider
              </button>
              <button
                onClick={() => onOpenMissingRequest()}
                className="px-5 py-3 rounded-xl text-sm font-bold bg-white/10 hover:bg-white/20 transition cursor-pointer"
              >
                Request a Service Not Listed
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
            {[
              { icon: ShieldCheck, title: 'Privacy-First Contact', desc: 'Phone numbers stay hidden until consent or booking.' },
              { icon: BadgeCheck, title: 'Verified-Booking Reviews', desc: 'Only completed bookings unlock verified review badges.' },
              { icon: Compass, title: 'True Radius Discovery', desc: 'Haversine distance & interactive map filtering.' },
              { icon: Briefcase, title: '2% Flat App Fee', desc: 'Transparent per-work charge visible to both parties.' },
            ].map((item) => (
              <div key={item.title} className="p-4 rounded-2xl bg-white/8 border border-white/10">
                <item.icon className="w-5 h-5 text-teal-300 mb-2" />
                <div className="font-bold">{item.title}</div>
                <div className="text-xs text-slate-300 mt-1">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
