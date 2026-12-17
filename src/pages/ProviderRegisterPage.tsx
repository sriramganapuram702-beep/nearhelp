import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, PlusCircle, Search, Sparkles, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { ProfessionItem } from '../types';
import { PageRoute } from '../components/Navbar';

interface ProviderRegisterPageProps {
  onRequireAuth: () => void;
  onNavigate: (page: PageRoute) => void;
}

const PARENT_CATEGORIES = [
  'Home Services',
  'Education',
  'Automotive',
  'Technology',
  'Creative Services',
  'Personal and Community Services',
  'Professional Services',
  'Business Services',
  'General Services',
];

export const ProviderRegisterPage: React.FC<ProviderRegisterPageProps> = ({
  onRequireAuth,
  onNavigate,
}) => {
  const { user, language, refreshUser } = useAuth();
  const [professions, setProfessions] = useState<ProfessionItem[]>([]);
  const [profSearch, setProfSearch] = useState('');
  const [selectedProfId, setSelectedProfId] = useState<number | null>(null);
  const [useCustom, setUseCustom] = useState(false);

  const [customProfName, setCustomProfName] = useState('');
  const [parentCategory, setParentCategory] = useState('Home Services');
  const [serviceTitle, setServiceTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startingPrice, setStartingPrice] = useState('400');
  const [priceUnit, setPriceUnit] = useState<'per_visit' | 'per_hour' | 'fixed' | 'quote_only'>('per_visit');
  const [skillsText, setSkillsText] = useState('');
  const [synonymsText, setSynonymsText] = useState('');
  const [warrantyTerms, setWarrantyTerms] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);

  // Location fields
  const [city, setCity] = useState('Hyderabad');
  const [locality, setLocality] = useState('Madhapur');
  const [pinCode, setPinCode] = useState('500081');
  const [radiusKm, setRadiusKm] = useState('15');

  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getProfessions(language).then((res) => setProfessions(res.professions)).catch(() => {});
  }, [language]);

  const filteredProfs = useMemo(() => {
    const q = profSearch.trim().toLowerCase();
    if (!q) return professions.slice(0, 24);
    return professions.filter((p) =>
      `${p.canonical_name} ${p.display_name} ${p.aliases.map((a) => a.alias).join(' ')}`.toLowerCase().includes(q)
    );
  }, [professions, profSearch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setError(null);
    setResultMsg(null);
    try {
      const skills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const synonyms = synonymsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.addProviderService({
        profession_id: !useCustom ? selectedProfId : undefined,
        custom_profession_name: useCustom ? customProfName.trim() : undefined,
        parent_category: parentCategory,
        title: serviceTitle.trim(),
        description: description.trim(),
        starting_price: startingPrice ? Number(startingPrice) : null,
        price_unit: priceUnit,
        warranty_terms: warrantyTerms.trim(),
        is_emergency_supported: isEmergency,
        skills,
        synonyms,
      });

      if (city.trim() || locality.trim()) {
        await api.addProviderLocation({
          city: city.trim(),
          locality: locality.trim(),
          pin_code: pinCode.trim(),
          coverage_radius_km: Number(radiusKm) || 10,
          is_primary: true,
        });
      }

      await refreshUser();
      if (res.custom_submission) {
        setResultMsg(
          `Service added! Your custom profession "${customProfName}" was submitted for Admin approval & deduplication check, and is already attached to your provider profile.`
        );
      } else {
        setResultMsg('Service listing published to your Provider Profile!');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register service.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-[#0A192F] to-[#0D9488] text-white p-6 sm:p-8">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-200 uppercase">
          <Sparkles className="w-4 h-4" /> Dynamic Profession Registration
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Register Any Legitimate Profession or Skill</h1>
        <p className="text-sm text-teal-100 mt-1">
          Select an existing profession OR add a custom profession if yours is not listed yet. You can add multiple services and locations.
        </p>
      </div>

      {!user && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-4 flex items-center justify-between gap-3">
          <div className="text-sm text-amber-900 dark:text-amber-200">
            Sign in with your email OTP or password to save and publish your provider services.
          </div>
          <button onClick={onRequireAuth} className="nh-gradient-btn text-white px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer">
            Sign In / Register
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 space-y-5 shadow-sm">
        {error && <div className="p-3 rounded-xl text-xs bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/30">{error}</div>}
        {resultMsg && (
          <div className="p-4 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-800 dark:text-teal-200 text-sm space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-5 h-5 text-teal-500" /> {resultMsg}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('provider-dashboard')}
              className="px-4 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-bold cursor-pointer"
            >
              Open Provider Dashboard & Works Ledger
            </button>
          </div>
        )}

        {/* Mode Toggle: Existing vs Custom Profession */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setUseCustom(false)}
            className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
              !useCustom ? 'border-teal-500 bg-teal-500/10' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="font-bold text-sm flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-teal-500" /> Select Existing Profession
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Choose from approved database categories</div>
          </button>

          <button
            type="button"
            onClick={() => setUseCustom(true)}
            className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
              useCustom ? 'border-teal-500 bg-teal-500/10' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="font-bold text-sm flex items-center gap-1.5">
              <PlusCircle className="w-4 h-4 text-amber-500" /> Add Custom Profession Not Listed
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Submit a new profession for admin approval</div>
          </button>
        </div>

        {!useCustom ? (
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Search & Select Profession
            </label>
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={profSearch}
                onChange={(e) => setProfSearch(e.target.value)}
                placeholder="Type profession (e.g. Sweeper, Plumber, Maths Teacher)..."
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto p-1">
              {filteredProfs.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedProfId(p.id);
                    if (!serviceTitle) setServiceTitle(`${p.canonical_name} Service`);
                  }}
                  className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                    selectedProfId === p.id
                      ? 'border-teal-500 bg-teal-500/15 font-bold text-teal-800 dark:text-teal-200'
                      : 'border-slate-200 dark:border-slate-700 hover:border-teal-400'
                  }`}
                >
                  <div>{p.display_name}</div>
                  <div className="text-[10px] text-slate-400">{p.parent_category}</div>
                </button>
              ))}
            </div>
            {filteredProfs.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setCustomProfName(profSearch);
                  setUseCustom(true);
                }}
                className="text-xs font-semibold text-amber-600 dark:text-amber-300 hover:underline cursor-pointer"
              >
                &ldquo;{profSearch}&rdquo; not found? Click here to add it as a Custom Profession →
              </button>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-amber-500/8 border border-amber-500/25 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Custom Profession Name *</label>
                <input
                  type="text"
                  required
                  value={customProfName}
                  onChange={(e) => setCustomProfName(e.target.value)}
                  placeholder="e.g. Borewell Motor Mechanic, Drone Photographer"
                  className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Parent Category</label>
                <select
                  value={parentCategory}
                  onChange={(e) => setParentCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {PARENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Local Search Synonyms / Aliases (comma separated)</label>
              <input
                type="text"
                value={synonymsText}
                onChange={(e) => setSynonymsText(e.target.value)}
                placeholder="e.g. submersible pump repair, motor winding"
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>
        )}

        {/* Service Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Service Listing Title *</label>
            <input
              type="text"
              required
              value={serviceTitle}
              onChange={(e) => setServiceTitle(e.target.value)}
              placeholder="e.g. Residential Pipe & Tap Repair"
              className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Starting Price (₹)</label>
              <input
                type="number"
                min="0"
                value={startingPrice}
                onChange={(e) => setStartingPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Billing Unit</label>
              <select
                value={priceUnit}
                onChange={(e) => setPriceUnit(e.target.value as 'per_visit' | 'per_hour' | 'fixed' | 'quote_only')}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="per_visit">Per Visit</option>
                <option value="per_hour">Per Hour</option>
                <option value="fixed">Fixed Price</option>
                <option value="quote_only">Quote Only</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Service Description *</label>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what is included, tools you bring, and your field experience..."
            className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Skills (comma separated)</label>
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="e.g. Pipe Fitting, Soldering, Emergency Fix"
              className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Service Warranty (Optional)</label>
            <input
              type="text"
              value={warrantyTerms}
              onChange={(e) => setWarrantyTerms(e.target.value)}
              placeholder="e.g. 30-day workmanship guarantee"
              className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
          </div>
        </div>

        {/* Service Area */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs font-semibold mb-1">City</label>
            <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Locality</label>
            <input type="text" value={locality} onChange={(e) => setLocality(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">PIN Code</label>
            <input type="text" value={pinCode} onChange={(e) => setPinCode(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Coverage Radius (km)</label>
            <input type="number" min="1" value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input type="checkbox" checked={isEmergency} onChange={(e) => setIsEmergency(e.target.checked)} className="rounded" />
          <span>Support urgent / emergency repair requests</span>
        </label>

        <button
          type="submit"
          disabled={busy || (!useCustom && !selectedProfId)}
          className="w-full nh-gradient-btn text-white py-3 rounded-xl text-sm font-bold disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'Publishing Service...' : useCustom ? 'Submit Custom Profession & Publish Service' : 'Publish Service Listing'}
        </button>
      </form>
    </div>
  );
};
