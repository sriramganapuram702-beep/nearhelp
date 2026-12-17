import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Heart,
  MessageSquare,
  RefreshCw,
  Save,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { BookingItem, NotificationItem, ProviderCard as ProviderCardType, QuotationItem, WorksSummary } from '../types';
import { WorksLedgerCard } from '../components/WorksLedgerCard';
import { formatCurrencyINR } from '../lib/dateUtils';

interface CustomerDashboardPageProps {
  onViewProvider: (id: number) => void;
  onBookProvider: (provider: ProviderCardType) => void;
}

export const CustomerDashboardPage: React.FC<CustomerDashboardPageProps> = ({
  onViewProvider,
  onBookProvider,
}) => {
  const { user, syncProfilePartial, logout } = useAuth();
  const [tab, setTab] = useState<'profile' | 'bookings' | 'quotations' | 'saved' | 'messages' | 'support'>('profile');
  const [worksSummary, setWorksSummary] = useState<WorksSummary | null>(null);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [savedProviders, setSavedProviders] = useState<ProviderCardType[]>([]);
  const [quotations, setQuotations] = useState<QuotationItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [messages, setMessages] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);

  // Permanent Profile Edit fields
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.customer_profile?.city || '');
  const [locality, setLocality] = useState(user?.customer_profile?.locality || '');
  const [pinCode, setPinCode] = useState(user?.customer_profile?.pin_code || '');
  const [radiusKm, setRadiusKm] = useState(String(user?.customer_profile?.search_radius_km || 10));
  const [familyText, setFamilyText] = useState((user?.customer_profile?.family_members || []).join(', '));
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Review state
  const [reviewBookingId, setReviewBookingId] = useState<number | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Complaint state
  const [compSubject, setCompSubject] = useState('');
  const [compDesc, setCompDesc] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, works, msgs] = await Promise.all([
        api.getCustomerDashboard(),
        api.getProfileWorks(),
        api.getMessages(),
      ]);
      setBookings(dash.bookings);
      setSavedProviders(dash.saved_providers);
      setQuotations(dash.quotations);
      setNotifications(dash.notifications);
      setWorksSummary(works);
      setMessages(msgs.messages);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setPhone(user.phone || '');
      setCity(user.customer_profile?.city || '');
      setLocality(user.customer_profile?.locality || '');
      setPinCode(user.customer_profile?.pin_code || '');
      setRadiusKm(String(user.customer_profile?.search_radius_km || 10));
      setFamilyText((user.customer_profile?.family_members || []).join(', '));
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveNotice(null);
    await syncProfilePartial({
      full_name: fullName.trim(),
      phone: phone.trim(),
      location: {
        city: city.trim(),
        locality: locality.trim(),
        pin_code: pinCode.trim(),
        search_radius_km: Number(radiusKm) || 10,
      },
      family_members: familyText
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    });
    setSaveNotice('Profile edits permanently saved to server database & synced local storage.');
  };

  const handleBookingAction = async (bookingId: number, status: string) => {
    await api.updateBookingStatus(bookingId, { status });
    await loadAll();
  };

  const handleQuoteRespond = async (quoteId: number, action: 'accept' | 'decline') => {
    await api.respondQuotation(quoteId, action);
    await loadAll();
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId) return;
    await api.createReview({
      booking_id: reviewBookingId,
      rating: reviewRating,
      comment: reviewComment.trim(),
    });
    setReviewBookingId(null);
    setReviewComment('');
    setSaveNotice('Verified-booking review published!');
    await loadAll();
  };

  const handleExportData = async () => {
    const data = await api.exportPersonalData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nearhelp-data-${user?.id || 'user'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A192F] dark:text-white">
            Customer Dashboard & Profile
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Signed in as <strong>{user?.email}</strong> • Referral Code: <span className="font-mono">{user?.referral_code}</span>
          </p>
        </div>
        <button onClick={loadAll} className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['profile', 'Profile & Ordered Works Ledger'],
            ['bookings', `Bookings (${bookings.length})`],
            ['quotations', `Quotations (${quotations.length})`],
            ['saved', `Saved (${savedProviders.length})`],
            ['messages', `Messages (${messages.length})`],
            ['support', 'Notifications & Support'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === key
                ? 'nh-gradient-btn text-white shadow-sm'
                : 'bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {saveNotice && (
        <div className="p-3.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-800 dark:text-teal-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-500" /> {saveNotice}
        </div>
      )}

      {tab === 'profile' && (
        <div className="space-y-6">
          {/* Mandatory Works Ordered & 2% App Charge Ledger */}
          <WorksLedgerCard worksSummary={worksSummary} loading={loading} />

          {/* Permanent Profile Settings */}
          <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 space-y-4">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <User className="w-5 h-5 text-teal-500" /> Profile & Privacy Settings (Persisted Permanently)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Verified Phone</label>
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Preferred Search Radius (km)</label>
                <input type="number" min="1" value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)} className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
              </div>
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
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Family Accounts / Household Members (comma separated)</label>
              <input type="text" value={familyText} onChange={(e) => setFamilyText(e.target.value)} placeholder="e.g. Mom, Dad, Sister" className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button type="submit" className="nh-gradient-btn text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Save className="w-4 h-4" /> Save Profile Changes
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={handleExportData} className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                  <Download className="w-3.5 h-3.5" /> Export My Data
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (window.confirm('Deactivate your account and scrub personal identifiers?')) {
                      await api.deleteAccount();
                      await logout();
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl border border-rose-300 text-rose-600 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Account
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-4">
          {bookings.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              No bookings yet.
            </div>
          ) : (
            bookings.map((b) => (
              <div key={b.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-teal-600 dark:text-teal-300">{b.booking_code} • {b.status.replace(/_/g, ' ').toUpperCase()}</div>
                  <h3 className="text-base font-bold">{b.service_title}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Provider: <strong>{b.provider_name}</strong> • Date: {b.preferred_date} {b.preferred_time} • {b.service_location_text}
                  </div>
                  <div className="text-xs mt-1 font-medium">
                    Price: {formatCurrencyINR(b.effective_price)} | 2% App Charge: {formatCurrencyINR(b.app_fee_amount)} | Net: {formatCurrencyINR(b.net_provider_amount)}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {b.status === 'awaiting_customer_confirmation' && (
                    <button onClick={() => handleBookingAction(b.id, 'confirmed')} className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer">
                      Confirm Quote
                    </button>
                  )}
                  {b.status === 'work_started' && (
                    <button onClick={() => handleBookingAction(b.id, 'completed')} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                      Confirm Completion
                    </button>
                  )}
                  {b.status === 'completed' && (
                    <button onClick={() => setReviewBookingId(b.id)} className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer">
                      <Star className="w-3.5 h-3.5" /> Write Verified Review
                    </button>
                  )}
                  {!['completed', 'cancelled'].includes(b.status) && (
                    <button onClick={() => handleBookingAction(b.id, 'cancelled')} className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-600 text-xs font-semibold cursor-pointer">
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))
          )}

          {reviewBookingId && (
            <form onSubmit={handleSubmitReview} className="rounded-2xl border border-amber-300 bg-amber-50/50 dark:bg-amber-900/15 p-5 space-y-3">
              <h4 className="font-bold text-sm">Publish Verified-Booking Review (Booking #{reviewBookingId})</h4>
              <div className="flex items-center gap-2 text-xs">
                <span>Rating:</span>
                {[1, 2, 3, 4, 5].map((s) => (
                  <button key={s} type="button" onClick={() => setReviewRating(s)} className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${reviewRating >= s ? 'bg-amber-400 text-slate-900' : 'bg-slate-200 dark:bg-slate-800'}`}>
                    {s} ★
                  </button>
                ))}
              </div>
              <textarea required rows={3} value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="Share your genuine experience..." className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <div className="flex gap-2">
                <button type="submit" className="nh-gradient-btn text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">Publish Review</button>
                <button type="button" onClick={() => setReviewBookingId(null)} className="px-4 py-2 rounded-xl text-xs border border-slate-300 cursor-pointer">Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === 'quotations' && (
        <div className="space-y-3">
          {quotations.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              No quotations received yet. Use &ldquo;Request Quotes&rdquo; on the Explore page to compare multiple providers!
            </div>
          ) : (
            quotations.map((q) => (
              <div key={q.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base">{q.provider_name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      {q.is_estimate ? 'Estimate (until final confirmation)' : 'Confirmed'}
                    </span>
                    <span className="text-xs text-slate-500">★ {q.provider_rating.toFixed(1)}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Estimated Total: <strong>{formatCurrencyINR(q.estimated_price)}</strong> (Labour {formatCurrencyINR(q.labour_charges)} + Material {formatCurrencyINR(q.material_charges)} | 2% App Fee: {formatCurrencyINR(q.app_fee_amount)})
                  </div>
                  <div className="text-xs text-slate-500">Completion: {q.expected_completion_time} • {q.availability_note}</div>
                </div>
                {q.status === 'submitted' ? (
                  <div className="flex gap-2">
                    <button onClick={() => handleQuoteRespond(q.id, 'accept')} className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer">
                      Accept Estimate
                    </button>
                    <button onClick={() => handleQuoteRespond(q.id, 'decline')} className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold cursor-pointer">
                      Decline
                    </button>
                  </div>
                ) : (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800">{q.status.toUpperCase()}</span>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'saved' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {savedProviders.length === 0 ? (
            <div className="col-span-full p-8 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              No saved favourite professionals yet.
            </div>
          ) : (
            savedProviders.map((p) => (
              <div key={p.id} className="p-5 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold">{p.display_name}</div>
                  <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                </div>
                <div className="text-xs text-slate-500">{p.location.public_area_label}</div>
                <div className="flex gap-2">
                  <button onClick={() => onViewProvider(p.id)} className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">View</button>
                  <button onClick={() => onBookProvider(p)} className="flex-1 py-2 rounded-xl nh-gradient-btn text-white text-xs font-bold cursor-pointer">Repeat Book</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'messages' && (
        <div className="space-y-3">
          {messages.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              No messages yet.
            </div>
          ) : (
            messages.map((m) => (
              <div key={String(m.id)} className="p-4 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 flex items-start gap-3">
                <MessageSquare className="w-4 h-4 text-teal-500 mt-1 shrink-0" />
                <div className="text-xs space-y-1">
                  <div className="font-bold">{String(m.sender_name)} → {String(m.recipient_name)}</div>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{String(m.content)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Notifications</h3>
              <button onClick={() => api.markNotificationsRead().then(loadAll)} className="text-xs text-teal-600 font-semibold cursor-pointer">Mark all read</button>
            </div>
            {notifications.map((n) => (
              <div key={n.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 text-xs">
                <div className="font-bold">{n.title}</div>
                <div className="text-slate-500 mt-0.5">{n.body}</div>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.submitComplaint({ subject: compSubject, description: compDesc });
              setCompSubject('');
              setCompDesc('');
              setSaveNotice('Support ticket / complaint submitted to NearHelp Admin.');
            }}
            className="rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <h3 className="font-bold">Customer Support & Complaints</h3>
            <input type="text" required value={compSubject} onChange={(e) => setCompSubject(e.target.value)} placeholder="Subject" className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
            <textarea required rows={3} value={compDesc} onChange={(e) => setCompDesc(e.target.value)} placeholder="Describe your issue..." className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
            <button type="submit" className="nh-gradient-btn text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">Submit Ticket</button>
          </form>
        </div>
      )}
    </div>
  );
};
