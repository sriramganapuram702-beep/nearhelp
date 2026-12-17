import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Award, Briefcase, CheckCircle2, PlusCircle, RefreshCw, Save, ShieldCheck, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { BookingItem, ProviderDetail, WorksSummary } from '../types';
import { WorksLedgerCard } from '../components/WorksLedgerCard';
import { formatCurrencyINR } from '../lib/dateUtils';
import { PageRoute } from '../components/Navbar';

interface ProviderDashboardPageProps {
  onNavigate: (page: PageRoute) => void;
}

export const ProviderDashboardPage: React.FC<ProviderDashboardPageProps> = ({ onNavigate }) => {
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState<'overview' | 'bookings' | 'quotes' | 'profile' | 'verifications'>('overview');
  const [provider, setProvider] = useState<ProviderDetail | null>(null);
  const [worksSummary, setWorksSummary] = useState<WorksSummary | null>(null);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [submissions, setSubmissions] = useState<Record<string, unknown>[]>([]);
  const [quoteReqs, setQuoteReqs] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  // Profile edit state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [expYears, setExpYears] = useState('1');
  const [phoneMode, setPhoneMode] = useState<'public' | 'booking_only' | 'hidden'>('booking_only');
  const [waEnabled, setWaEnabled] = useState(false);
  const [availNow, setAvailNow] = useState(true);
  const [skillsText, setSkillsText] = useState('');

  // Quote submission
  const [activeQuoteReqId, setActiveQuoteReqId] = useState<number | null>(null);
  const [labourCharge, setLabourCharge] = useState('400');
  const [materialCharge, setMaterialCharge] = useState('200');
  const [completionTime, setCompletionTime] = useState('Same day (2-3 hrs)');

  // Credential submission
  const [credTitle, setCredTitle] = useState('');
  const [credIssuer, setCredIssuer] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, qrs] = await Promise.all([api.getProviderDashboard(), api.getQuotationRequests()]);
      setProvider(dash.provider);
      setWorksSummary(dash.works_summary);
      setBookings(dash.bookings);
      setSubmissions(dash.custom_profession_submissions);
      setQuoteReqs(qrs.requests);

      setDisplayName(dash.provider.display_name);
      setBio(dash.provider.bio);
      setExpYears(String(dash.provider.experience_years));
      setPhoneMode((dash.provider.contact.phone_public_mode as 'public' | 'booking_only' | 'hidden') || 'booking_only');
      setWaEnabled(dash.provider.contact.whatsapp_enabled);
      setAvailNow(dash.provider.is_available_now);
      setSkillsText(dash.provider.skills.join(', '));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleBookingUpdate = async (bookingId: number, status: string, finalPrice?: number) => {
    await api.updateBookingStatus(bookingId, { status, final_price: finalPrice });
    setNotice(`Booking updated to ${status}.`);
    await refreshUser();
    await loadDashboard();
  };

  const handleSaveProviderProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.updateProviderProfile({
      display_name: displayName.trim(),
      bio: bio.trim(),
      experience_years: Number(expYears) || 0,
      phone_public_mode: phoneMode,
      whatsapp_enabled: waEnabled,
      is_available_now: availNow,
      availability_status: availNow ? 'available_now' : 'available_today',
      skills: skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setNotice('Provider profile & contact privacy preferences saved.');
    await refreshUser();
    await loadDashboard();
  };

  const chartData = (worksSummary?.works || []).slice(0, 7).map((w) => ({
    name: w.date,
    Gross: w.gross_price,
    AppFee2Pct: w.app_fee_deducted,
    Net: w.net_amount,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A192F] dark:text-white">
            Provider Hub & Works Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {provider?.display_name || user?.full_name} • Tier: <strong className="uppercase">{provider?.subscription_tier || 'free'}</strong> • Verification: <strong>{provider?.verification_status || 'unverified'}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onNavigate('provider-register')}
            className="nh-gradient-btn text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" /> Add Service / Custom Profession
          </button>
          <button onClick={loadDashboard} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['overview', 'Profile Works Done & Earnings (2% Fee)'],
            ['bookings', `Booking Requests (${bookings.length})`],
            ['quotes', `Quotation Broadcasts (${quoteReqs.length})`],
            ['profile', 'Edit Business & Privacy'],
            ['verifications', 'Credentials & Plans'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === k
                ? 'nh-gradient-btn text-white'
                : 'bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-800 dark:text-teal-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-500" /> {notice}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Mandatory Provider Works Done + Date + Price + 2% App Charge Ledger */}
          <WorksLedgerCard worksSummary={worksSummary} loading={loading} />

          {/* Analytics Chart & Custom Profession Status */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5">
              <h3 className="font-bold text-sm mb-3">Gross Price vs Net Payout (After 2% App Charge)</h3>
              {chartData.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-slate-400">Complete works to view earnings chart.</div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="Gross" fill="#0A192F" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Net" fill="#0D9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 space-y-3">
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-teal-500" /> Custom Profession Submissions ({submissions.length})
              </h3>
              {submissions.length === 0 ? (
                <div className="text-xs text-slate-500">All your services are using approved categories.</div>
              ) : (
                submissions.map((s) => (
                  <div key={String(s.id)} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs flex justify-between items-center">
                    <div>
                      <div className="font-bold">{String(s.proposed_name)}</div>
                      <div className="text-slate-400">{String(s.parent_category)}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 uppercase">
                      {String(s.status)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div key={b.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-teal-600 dark:text-teal-300">{b.booking_code} • {b.status.toUpperCase()}</div>
                <div className="font-bold text-base">{b.service_title}</div>
                <div className="text-xs text-slate-500">
                  Customer: {b.customer_name} • {b.preferred_date} {b.preferred_time} • {b.service_location_text}
                </div>
                <div className="text-xs mt-1">
                  Price: {formatCurrencyINR(b.effective_price)} | 2% App Charge: -{formatCurrencyINR(b.app_fee_amount)} | Net Payout: <strong>{formatCurrencyINR(b.net_provider_amount)}</strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {['pending', 'provider_notified'].includes(b.status) && (
                  <>
                    <button onClick={() => handleBookingUpdate(b.id, 'accepted')} className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer">Accept</button>
                    <button onClick={() => handleBookingUpdate(b.id, 'rejected')} className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-600 text-xs font-semibold cursor-pointer">Decline</button>
                  </>
                )}
                {['accepted', 'confirmed'].includes(b.status) && (
                  <button onClick={() => handleBookingUpdate(b.id, 'work_started')} className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer">Start Work</button>
                )}
                {['accepted', 'confirmed', 'work_started'].includes(b.status) && (
                  <button
                    onClick={() => {
                      const val = window.prompt('Confirm final price (INR) — 2% app fee will be deducted:', String(b.effective_price || 500));
                      if (val !== null) handleBookingUpdate(b.id, 'completed', Number(val));
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'quotes' && (
        <div className="space-y-4">
          {quoteReqs.map((qr) => (
            <div key={String(qr.id)} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold">{String(qr.title)}</div>
                  <div className="text-xs text-slate-500">{String(qr.locality)}, {String(qr.city)} • Preferred Date: {String(qr.preferred_date)}</div>
                </div>
                <button
                  onClick={() => setActiveQuoteReqId(Number(qr.id))}
                  className="nh-gradient-btn text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Submit Estimate
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{String(qr.description)}</p>

              {activeQuoteReqId === Number(qr.id) && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const labour = Number(labourCharge) || 0;
                    const mat = Number(materialCharge) || 0;
                    await api.submitQuotation({
                      quotation_request_id: activeQuoteReqId,
                      labour_charges: labour,
                      material_charges: mat,
                      estimated_price: labour + mat,
                      expected_completion_time: completionTime,
                    });
                    setActiveQuoteReqId(null);
                    setNotice('Itemized estimate submitted to customer!');
                    await loadDashboard();
                  }}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-3"
                >
                  <input type="number" value={labourCharge} onChange={(e) => setLabourCharge(e.target.value)} placeholder="Labour (₹)" className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <input type="number" value={materialCharge} onChange={(e) => setMaterialCharge(e.target.value)} placeholder="Materials (₹)" className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <input type="text" value={completionTime} onChange={(e) => setCompletionTime(e.target.value)} placeholder="Completion time" className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <button type="submit" className="nh-gradient-btn text-white rounded-xl text-xs font-bold py-2 cursor-pointer">Send Estimate</button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'profile' && (
        <form onSubmit={handleSaveProviderProfile} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 space-y-4">
          <h3 className="font-bold text-lg flex items-center gap-2"><Briefcase className="w-5 h-5 text-teal-500" /> Business Profile & Contact Privacy</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Display / Business Name</label>
              <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Experience (Years)</label>
              <input type="number" min="0" step="0.5" value={expYears} onChange={(e) => setExpYears(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Bio & Service Highlights</label>
            <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Skills (comma separated)</label>
            <input type="text" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Phone Privacy Mode</label>
              <select value={phoneMode} onChange={(e) => setPhoneMode(e.target.value as 'public' | 'booking_only' | 'hidden')} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                <option value="booking_only">Booking-Only (Recommended)</option>
                <option value="public">Public (Authenticated Users)</option>
                <option value="hidden">Hidden (In-App Messaging Only)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer pt-5">
              <input type="checkbox" checked={waEnabled} onChange={(e) => setWaEnabled(e.target.checked)} />
              Enable WhatsApp Contact Link
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer pt-5">
              <input type="checkbox" checked={availNow} onChange={(e) => setAvailNow(e.target.checked)} />
              Available Now (Live Status)
            </label>
          </div>
          <button type="submit" className="nh-gradient-btn text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
            <Save className="w-4 h-4" /> Save Provider Settings
          </button>
        </form>
      )}

      {tab === 'verifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.submitVerification({ credential_title: credTitle, document_type: 'trade_certificate', issuer: credIssuer });
              setCredTitle('');
              setCredIssuer('');
              setNotice('Credential submitted for Admin review.');
              await loadDashboard();
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 space-y-3"
          >
            <h3 className="font-bold flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-teal-500" /> Submit Qualification / License</h3>
            <input type="text" required value={credTitle} onChange={(e) => setCredTitle(e.target.value)} placeholder="Certificate / License Title" className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
            <input type="text" required value={credIssuer} onChange={(e) => setCredIssuer(e.target.value)} placeholder="Issuing Authority / Institution" className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
            <button type="submit" className="nh-gradient-btn text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">Submit for Verification</button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 space-y-3">
            <h3 className="font-bold flex items-center gap-2"><Award className="w-5 h-5 text-teal-500" /> Optional Provider Plans</h3>
            <p className="text-xs text-slate-500">Basic provider accounts are 100% free. Customers never pay to search.</p>
            <div className="grid grid-cols-3 gap-2">
              {(['free', 'pro', 'business'] as const).map((tier) => (
                <button
                  key={tier}
                  onClick={async () => {
                    await api.updateSubscription(tier);
                    setNotice(`Switched plan to ${tier.toUpperCase()}.`);
                    await loadDashboard();
                  }}
                  className={`p-3 rounded-xl border text-center cursor-pointer ${
                    provider?.subscription_tier === tier ? 'border-teal-500 bg-teal-500/15 font-bold' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="uppercase text-xs">{tier}</div>
                  <div className="text-sm font-extrabold mt-1">{tier === 'free' ? '₹0' : tier === 'pro' ? '₹299/mo' : '₹799/mo'}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
