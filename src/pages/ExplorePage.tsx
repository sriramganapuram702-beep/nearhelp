import React, { useCallback, useEffect, useState } from 'react';
import {
  Filter,
  ListFilter,
  Map as MapIcon,
  MapPin,
  Navigation,
  PlusCircle,
  Search,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { ProfessionItem, ProviderCard as ProviderCardType } from '../types';
import { ProviderCard } from '../components/ProviderCard';
import { InteractiveMap } from '../components/InteractiveMap';

interface ExplorePageProps {
  initialQuery: string;
  initialCategory?: string;
  onViewProvider: (id: number) => void;
  onBookProvider: (provider: ProviderCardType) => void;
  onOpenMissingRequest: (prefill?: string) => void;
  onRequireAuth: () => void;
}

export const ExplorePage: React.FC<ExplorePageProps> = ({
  initialQuery,
  initialCategory = '',
  onViewProvider,
  onBookProvider,
  onOpenMissingRequest,
  onRequireAuth,
}) => {
  const { user, language, location, setLocation, detectBrowserLocation, syncProfilePartial } = useAuth();
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [sortBy, setSortBy] = useState('relevance');
  const [providerType, setProviderType] = useState('');
  const [availableNow, setAvailableNow] = useState(false);
  const [availableToday, setAvailableToday] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [radiusKm, setRadiusKm] = useState<number>(location.radius_km || 15);
  const [customRadius, setCustomRadius] = useState('');
  const [locQuery, setLocQuery] = useState(location.locality || location.city || '');
  const [showMap, setShowMap] = useState(true);

  const [loading, setLoading] = useState(false);
  const [providers, setProviders] = useState<ProviderCardType[]>([]);
  const [matchedProfs, setMatchedProfs] = useState<ProfessionItem[]>([]);
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [selectedForQuote, setSelectedForQuote] = useState<number[]>([]);
  const [quoteStatusMsg, setQuoteStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.searchProviders({
        q: query.trim(),
        category: category.trim(),
        lat: location.lat ?? undefined,
        lng: location.lng ?? undefined,
        radius_km: radiusKm,
        city: location.lat == null ? location.city : undefined,
        sort_by: sortBy,
        provider_type: providerType,
        available_now: availableNow,
        available_today: availableToday,
        verified_only: verifiedOnly,
        lang: language,
      });
      setProviders(res.providers);
      setMatchedProfs(res.matched_professions);

      if (user && query.trim()) {
        const existing = user.customer_profile?.recent_searches || [];
        const updated = [query.trim(), ...existing.filter((x) => x.toLowerCase() !== query.trim().toLowerCase())].slice(0, 10);
        syncProfilePartial({ recent_searches: updated }).catch(() => {});
      }
    } catch {
      setProviders([]);
    } finally {
      setLoading(false);
    }
  }, [query, category, location.lat, location.lng, location.city, radiusKm, sortBy, providerType, availableNow, availableToday, verifiedOnly, language, user, syncProfilePartial]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  useEffect(() => {
    if (user) {
      api
        .syncProfileGet()
        .then((res) => setSavedIds(res.saved_provider_ids))
        .catch(() => {});
    }
  }, [user]);

  const handleApplyLocation = async () => {
    if (!locQuery.trim()) return;
    const res = await api.resolveLocation(locQuery.trim(), locQuery.trim()).catch(() => null);
    if (res?.found && res.location) {
      setLocation({
        city: res.location.city,
        locality: res.location.locality,
        pin_code: res.location.pin_code,
        lat: res.location.lat,
        lng: res.location.lng,
      });
    } else {
      setLocation({ city: locQuery.trim(), locality: locQuery.trim(), lat: null, lng: null });
    }
  };

  const handleToggleSave = async (providerId: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await api.toggleSavedProvider(providerId);
    setSavedIds((prev) => (res.saved ? [...prev, providerId] : prev.filter((id) => id !== providerId)));
  };

  const handleBroadcastMultiQuote = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const targetIds = selectedForQuote.length > 0 ? selectedForQuote : providers.slice(0, 3).map((p) => p.id);
    if (targetIds.length === 0) return;
    try {
      await api.createQuotationRequest({
        title: query.trim() || 'Local Service Quotation Request',
        description: `Looking for competitive estimates for: ${query.trim() || 'service work'} in ${location.locality || location.city}.`,
        city: location.city || 'Hyderabad',
        locality: location.locality || 'Local Area',
        preferred_date: new Date().toISOString().slice(0, 10),
        provider_ids: targetIds,
      });
      setQuoteStatusMsg(`Quotation request sent to ${targetIds.length} provider(s)! Check your Dashboard > Quotations to compare estimates.`);
      setSelectedForQuote([]);
    } catch (err) {
      setQuoteStatusMsg(err instanceof Error ? err.message : 'Could not send quotation request.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Search & Location Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            <Search className="w-4 h-4 text-teal-600 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search profession, skill, local term, or problem..."
              className="w-full bg-transparent text-sm focus:outline-none"
            />
          </div>

          <div className="lg:col-span-4 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
            <input
              type="text"
              value={locQuery}
              onChange={(e) => setLocQuery(e.target.value)}
              onBlur={handleApplyLocation}
              placeholder="City, locality or PIN code"
              className="w-full bg-transparent text-sm focus:outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                const ok = await detectBrowserLocation();
                if (ok) setLocQuery('Current GPS Location');
              }}
              className="text-xs font-semibold text-teal-600 hover:underline shrink-0 cursor-pointer flex items-center gap-1"
            >
              <Navigation className="w-3.5 h-3.5" /> GPS
            </button>
          </div>

          <div className="lg:col-span-3 flex items-center gap-2">
            <select
              value={[1, 3, 5, 10, 20, 50].includes(radiusKm) ? String(radiusKm) : 'custom'}
              onChange={(e) => {
                if (e.target.value !== 'custom') setRadiusKm(Number(e.target.value));
              }}
              className="flex-1 px-3 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              {[1, 3, 5, 10, 20, 50].map((r) => (
                <option key={r} value={r}>
                  Within {r} km
                </option>
              ))}
              <option value="custom">Custom km</option>
            </select>
            <input
              type="number"
              min="1"
              max="500"
              placeholder="km"
              value={customRadius}
              onChange={(e) => {
                setCustomRadius(e.target.value);
                if (Number(e.target.value) > 0) setRadiusKm(Number(e.target.value));
              }}
              className="w-20 px-2.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <button
              onClick={runSearch}
              className="nh-gradient-btn text-white px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              Search
            </button>
          </div>
        </div>

        {/* Advanced Filters Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
            <ListFilter className="w-3.5 h-3.5" /> Sort & Filter:
          </span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-medium"
          >
            <option value="relevance">Best Match (Relevance + Trust)</option>
            <option value="nearest">Nearest First</option>
            <option value="highest_rated">Highest Rated</option>
            <option value="most_reviewed">Most Reviewed</option>
            <option value="most_experienced">Most Experienced</option>
            <option value="lowest_price">Lowest Quoted Price</option>
            <option value="highest_rated_verified">Highest Rated Verified Providers</option>
          </select>

          <select
            value={providerType}
            onChange={(e) => setProviderType(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-medium"
          >
            <option value="">All Provider Types</option>
            <option value="individual">Individual Professionals</option>
            <option value="business">Registered Businesses</option>
          </select>

          <button
            onClick={() => setAvailableNow(!availableNow)}
            className={`px-3 py-1.5 rounded-xl font-semibold border transition cursor-pointer ${
              availableNow
                ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Available Now
          </button>

          <button
            onClick={() => setAvailableToday(!availableToday)}
            className={`px-3 py-1.5 rounded-xl font-semibold border transition cursor-pointer ${
              availableToday
                ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Available Today
          </button>

          <button
            onClick={() => setVerifiedOnly(!verifiedOnly)}
            className={`px-3 py-1.5 rounded-xl font-semibold border transition cursor-pointer ${
              verifiedOnly
                ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Verified Only
          </button>

          <button
            onClick={() => setShowMap(!showMap)}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/15 cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5 text-teal-500" />
            {showMap ? 'Hide Map' : 'Show Map'}
          </button>
        </div>
      </div>

      {/* Matched Categories Pill Strip */}
      {matchedProfs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Matched Categories:
          </span>
          {matchedProfs.map((mp) => (
            <button
              key={mp.id}
              onClick={() => setQuery(mp.canonical_name)}
              className="px-3 py-1 rounded-full bg-teal-500/12 text-teal-700 dark:text-teal-300 font-semibold hover:bg-teal-500/20 cursor-pointer"
            >
              {mp.display_name}
            </button>
          ))}
        </div>
      )}

      {/* Multi-Quotation Action Bar */}
      {providers.length > 0 && (
        <div className="rounded-2xl bg-gradient-to-r from-[#0A192F] to-[#123A5D] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm">
            <strong>Multiple Quotation System:</strong> Want to compare estimates? Broadcast one service request to nearby providers.
          </div>
          <button
            onClick={handleBroadcastMultiQuote}
            className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-[#0A192F] font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
          >
            <Send className="w-3.5 h-3.5" />
            Request Quotes from Top {Math.min(3, providers.length)} Providers
          </button>
        </div>
      )}

      {quoteStatusMsg && (
        <div className="p-3.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-800 dark:text-teal-200 text-xs font-medium">
          {quoteStatusMsg}
        </div>
      )}

      {/* Map + Results */}
      {showMap && location.lat != null && location.lng != null && (
        <InteractiveMap
          centerLat={location.lat}
          centerLng={location.lng}
          radiusKm={radiusKm}
          providers={providers}
          onSelectProvider={onViewProvider}
          onMapPickLocation={(lat, lng) => setLocation({ lat, lng, locality: 'Selected Map Point' })}
          heightClass="h-72"
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 animate-pulse p-5" />
          ))}
        </div>
      ) : providers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C33] p-10 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center mx-auto">
            <PlusCircle className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-bold text-[#0A192F] dark:text-white">
            No matching providers found within {radiusKm} km
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
            NearHelp never fabricates providers or ratings. Try expanding your search radius, clearing filters, or submit a <strong>Request a Service Not Listed</strong> so we can notify you as soon as a real professional joins.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setRadiusKm(50)}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer"
            >
              Expand Radius to 50 km
            </button>
            <button
              onClick={() => onOpenMissingRequest(query)}
              className="nh-gradient-btn text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              + Request &ldquo;{query || 'This Service'}&rdquo; Not Listed
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {providers.map((prov) => (
            <ProviderCard
              key={prov.id}
              provider={prov}
              isSaved={savedIds.includes(prov.id)}
              onToggleSave={handleToggleSave}
              onViewProfile={onViewProvider}
              onBookNow={onBookProvider}
            />
          ))}
        </div>
      )}
    </div>
  );
};
