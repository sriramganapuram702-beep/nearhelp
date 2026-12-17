import React, { useState } from 'react';
import { CheckCircle2, MapPin, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

/**
 * Mandatory fresh onboarding wizard for any newly registered email.
 * Enforces strict multi-user isolation so new users always configure their own profile & locality.
 */
export const OnboardingModal: React.FC = () => {
  const { user, setSessionUser } = useAuth();
  const [role, setRole] = useState<'customer' | 'provider'>(user?.role === 'provider' ? 'provider' : 'customer');
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Hyderabad');
  const [locality, setLocality] = useState('Madhapur');
  const [pinCode, setPinCode] = useState('500081');
  const [businessName, setBusinessName] = useState('');
  const [experienceYears, setExperienceYears] = useState('2');
  const [skillsText, setSkillsText] = useState('');
  const [consentPhone, setConsentPhone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || user.onboarding_completed) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await api.completeOnboarding({
        role,
        full_name: fullName.trim() || user.full_name,
        phone: phone.trim(),
        city: city.trim(),
        locality: locality.trim(),
        pin_code: pinCode.trim(),
        consent_phone_share: consentPhone,
        business_name: businessName.trim() || fullName.trim(),
        experience_years: Number(experienceYears) || 1,
        skills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setSessionUser(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete onboarding.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B33] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 bg-gradient-to-r from-[#0A192F] to-[#0D9488] text-white">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-200 uppercase tracking-wider">
            <Sparkles className="w-4 h-4" /> Fresh Account Onboarding
          </div>
          <h2 className="text-xl font-bold mt-1">Welcome, {user.email}</h2>
          <p className="text-xs text-slate-200 mt-0.5">
            Set up your isolated NearHelp profile so search, bookings, and your 2% transparent fee ledger stay synced.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl text-xs bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/30">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              How will you use NearHelp?
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRole('customer')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  role === 'customer'
                    ? 'border-teal-500 bg-teal-500/10 text-teal-800 dark:text-teal-200'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="font-bold text-sm">Service Seeker</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Find skills, compare quotes & book</div>
              </button>
              <button
                type="button"
                onClick={() => setRole('provider')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  role === 'provider'
                    ? 'border-teal-500 bg-teal-500/10 text-teal-800 dark:text-teal-200'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="font-bold text-sm">Service Provider</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">List any profession & receive bookings</div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Phone (Optional)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <MapPin className="w-3 h-3 inline mr-0.5 text-teal-500" /> City
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Locality</label>
              <input
                type="text"
                required
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">PIN Code</label>
              <input
                type="text"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          </div>

          {role === 'provider' && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Display / Business Name</label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Sri Sai Plumbing"
                    className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Experience (Years)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Key Skills (comma separated)</label>
                <input
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="e.g. Pipe Fitting, Tank Cleaning, Emergency Repair"
                  className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={consentPhone}
              onChange={(e) => setConsentPhone(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <span>
              I consent to sharing my phone number only when explicitly enabled or upon confirmed booking (protected from public scraping).
            </span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full nh-gradient-btn text-white py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {saving ? 'Saving Profile...' : 'Save & Launch NearHelp'}
          </button>
        </form>
      </div>
    </div>
  );
};
