import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  CheckCircle2,
  GitMerge,
  Plus,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { BookingItem, ProfessionItem } from '../types';
import { formatCurrencyINR } from '../lib/dateUtils';

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<'overview' | 'categories' | 'users' | 'bookings' | 'reviews' | 'audit'>('overview');
  const [metrics, setMetrics] = useState<Record<string, number>>({});
  const [demand, setDemand] = useState<Record<string, unknown>[]>([]);
  const [submissions, setSubmissions] = useState<Record<string, unknown>[]>([]);
  const [professions, setProfessions] = useState<ProfessionItem[]>([]);
  const [users, setUsers] = useState<Record<string, unknown>[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [reviews, setReviews] = useState<Record<string, unknown>[]>([]);
  const [auditLogs, setAuditLogs] = useState<Record<string, unknown>[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Add new profession form
  const [newProfName, setNewProfName] = useState('');
  const [newProfCat, setNewProfCat] = useState('Home Services');
  const [newProfAliases, setNewProfAliases] = useState('');
  const [newProfTe, setNewProfTe] = useState('');
  const [newProfHi, setNewProfHi] = useState('');
  const [mergeTargetMap, setMergeTargetMap] = useState<Record<number, string>>({});

  const loadAdminData = useCallback(async () => {
    const [ov, subs, profs, usrs, bks, revs, logs] = await Promise.all([
      api.adminOverview(),
      api.adminSubmissions(),
      api.getProfessions('en'),
      api.adminUsers(),
      api.adminBookings(),
      api.adminReviews(),
      api.adminAuditLogs(),
    ]);
    setMetrics(ov.metrics);
    setDemand(ov.service_demand);
    setSubmissions(subs.submissions);
    setProfessions(profs.professions);
    setUsers(usrs.users);
    setBookings(bks.bookings);
    setReviews(revs.reviews);
    setAuditLogs(logs.logs);
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAdminData().catch(() => {});
    }
  }, [user, loadAdminData]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="p-8 rounded-2xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#111C33]">
          <ShieldCheck className="w-10 h-10 text-rose-500 mx-auto mb-2" />
          <h2 className="text-xl font-bold">Administrator Access Required</h2>
          <p className="text-sm text-slate-500 mt-1">Sign in with an administrator account to manage categories, users, and disputes.</p>
        </div>
      </div>
    );
  }

  const handleReviewSubmission = async (subId: number, action: 'approve' | 'reject' | 'merge') => {
    if (action === 'reject') {
      const reason = window.prompt('Enter rejection reason:') || 'Does not meet guidelines';
      await api.adminReviewSubmission(subId, { action: 'reject', rejection_reason: reason });
    } else if (action === 'merge') {
      const targetId = mergeTargetMap[subId];
      if (!targetId) {
        setNotice('Select an existing profession to merge into first.');
        return;
      }
      await api.adminReviewSubmission(subId, { action: 'merge', merge_into_profession_id: Number(targetId) });
    } else {
      const syn = window.prompt('Optional comma-separated search synonyms to add:', '') || '';
      await api.adminReviewSubmission(subId, {
        action: 'approve',
        synonyms: syn.split(',').map((s) => s.trim()).filter(Boolean),
      });
    }
    setNotice(`Custom profession submission #${subId} processed (${action}).`);
    await loadAdminData();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A192F] dark:text-white">
            NearHelp Administrator Control Panel
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Open-category governance, customer demand analytics, user verification, and 2% platform fee monitoring.
          </p>
        </div>
        <button onClick={loadAdminData} className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['overview', 'Overview & Demand'],
            ['categories', `Categories & Submissions (${submissions.filter((s) => s.status === 'pending').length} pending)`],
            ['users', `Users & Verification (${users.length})`],
            ['bookings', `Bookings (${bookings.length})`],
            ['reviews', `Reviews Moderation (${reviews.length})`],
            ['audit', 'Audit Logs'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === k ? 'nh-gradient-btn text-white' : 'bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-800 dark:text-teal-200 text-xs font-semibold">
          {notice}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {[
              ['Customers', metrics.registered_customers],
              ['Providers', metrics.registered_providers],
              ['Approved Categories', metrics.total_categories],
              ['Pending Custom Cat.', metrics.pending_custom_professions],
              ['Total Bookings', metrics.total_bookings],
              ['2% App Fees', formatCurrencyINR(metrics.platform_app_fees_collected)],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33]">
                <div className="text-[11px] font-medium text-slate-500">{label}</div>
                <div className="text-xl font-extrabold mt-1 text-[#0A192F] dark:text-white">{val ?? 0}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5">
              <h3 className="font-bold text-sm mb-3">Missing Service Demand Frequency</h3>
              {demand.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-slate-400">No missing-service requests submitted yet.</div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={demand.slice(0, 8)}>
                      <XAxis dataKey="requested_profession" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="request_count" fill="#0D9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 space-y-2.5">
              <h3 className="font-bold text-sm">Grouped Customer Service Requests</h3>
              {demand.map((d) => (
                <div key={String(d.normalized_profession)} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold">{String(d.requested_profession)}</div>
                    <div className="text-slate-400">Top City: {String(d.top_city || 'Any')} • Status: {String(d.status)}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    {String(d.request_count)} req(s)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div className="space-y-6">
          {/* Pending & Past Custom Profession Submissions */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 space-y-3">
            <h3 className="font-bold text-base">Custom Profession Submissions</h3>
            {submissions.length === 0 ? (
              <div className="text-xs text-slate-500">No custom profession submissions yet.</div>
            ) : (
              submissions.map((s) => (
                <div key={String(s.id)} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">{String(s.proposed_name)}</div>
                    <div className="text-xs text-slate-500">{String(s.parent_category)} • Status: <strong className="uppercase">{String(s.status)}</strong></div>
                    {Boolean(s.description) && <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">{String(s.description)}</div>}
                  </div>
                  {s.status === 'pending' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button onClick={() => handleReviewSubmission(Number(s.id), 'approve')} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Publish
                      </button>
                      <button onClick={() => handleReviewSubmission(Number(s.id), 'reject')} className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      <select
                        value={mergeTargetMap[Number(s.id)] || ''}
                        onChange={(e) => setMergeTargetMap((prev) => ({ ...prev, [Number(s.id)]: e.target.value }))}
                        className="px-2 py-1.5 rounded-xl text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="">Merge into...</option>
                        {professions.map((p) => (
                          <option key={p.id} value={p.id}>{p.canonical_name}</option>
                        ))}
                      </select>
                      <button onClick={() => handleReviewSubmission(Number(s.id), 'merge')} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
                        <GitMerge className="w-3.5 h-3.5" /> Merge
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Create New Multilingual Profession */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.adminCreateCategory({
                canonical_name: newProfName.trim(),
                parent_category: newProfCat,
                aliases: newProfAliases.split(',').map((a) => a.trim()).filter(Boolean),
                te_name: newProfTe.trim() || undefined,
                hi_name: newProfHi.trim() || undefined,
              });
              setNewProfName('');
              setNewProfAliases('');
              setNewProfTe('');
              setNewProfHi('');
              setNotice('New profession published to database!');
              await loadAdminData();
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 space-y-3"
          >
            <h3 className="font-bold text-base flex items-center gap-1.5"><Plus className="w-4 h-4 text-teal-500" /> Add Profession & Translations</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" required value={newProfName} onChange={(e) => setNewProfName(e.target.value)} placeholder="Canonical Name (English)" className="px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
              <input type="text" value={newProfCat} onChange={(e) => setNewProfCat(e.target.value)} placeholder="Parent Category" className="px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
              <input type="text" value={newProfAliases} onChange={(e) => setNewProfAliases(e.target.value)} placeholder="Search Synonyms (comma sep)" className="px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
              <input type="text" value={newProfTe} onChange={(e) => setNewProfTe(e.target.value)} placeholder="Telugu Name (తెలుగు)" className="px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
              <input type="text" value={newProfHi} onChange={(e) => setNewProfHi(e.target.value)} placeholder="Hindi Name (हिन्दी)" className="px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
              <button type="submit" className="nh-gradient-btn text-white rounded-xl text-xs font-bold py-2 cursor-pointer">Publish Profession</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 uppercase">
                <th className="py-2 pr-3">Name / Email</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Verification</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={String(u.id)}>
                  <td className="py-2.5 pr-3">
                    <div className="font-bold">{String(u.full_name)} {Boolean(u.is_demo) && <span className="text-[10px] text-indigo-500">(Demo)</span>}</div>
                    <div className="text-slate-400">{String(u.email)}</div>
                  </td>
                  <td className="py-2.5 pr-3 uppercase font-semibold">{String(u.role)}</td>
                  <td className="py-2.5 pr-3">{String(u.provider_verification_status || '-')}</td>
                  <td className="py-2.5 pr-3">{u.is_suspended ? 'Suspended' : 'Active'}</td>
                  <td className="py-2.5 flex flex-wrap gap-1.5">
                    {Boolean(u.provider_id) && u.provider_verification_status !== 'verified' && (
                      <button
                        onClick={() => api.adminManageUser(Number(u.id), { verification_status: 'verified' }).then(loadAdminData)}
                        className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                      >
                        Verify Provider
                      </button>
                    )}
                    {u.role !== 'admin' && (
                      <button
                        onClick={() =>
                          api.adminManageUser(Number(u.id), { is_suspended: !u.is_suspended, suspension_reason: 'Admin action' }).then(loadAdminData)
                        }
                        className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 font-semibold cursor-pointer"
                      >
                        {u.is_suspended ? 'Unsuspend' : 'Suspend'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-2.5">
          {bookings.map((b) => (
            <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] text-xs flex flex-wrap justify-between gap-3">
              <div>
                <div className="font-bold">{b.booking_code} — {b.service_title}</div>
                <div className="text-slate-500">{b.customer_name} → {b.provider_name} • {b.preferred_date}</div>
              </div>
              <div className="text-right">
                <div className="font-bold">{b.status.toUpperCase()}</div>
                <div>Price: {formatCurrencyINR(b.effective_price)} | 2% Fee: {formatCurrencyINR(b.app_fee_amount)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-2.5">
          {reviews.map((r) => (
            <div key={String(r.id)} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] text-xs flex flex-wrap justify-between gap-3">
              <div>
                <div className="font-bold">
                  {String(r.customer_name)} • {'★'.repeat(Number(r.rating))} {Boolean(r.is_flagged) && <span className="text-rose-500">(FLAGGED)</span>}
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{String(r.comment)}</p>
              </div>
              <div className="flex gap-2 items-center">
                <button onClick={() => api.adminModerateReview(Number(r.id), { moderation_status: 'published', is_flagged: false }).then(loadAdminData)} className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">Keep Published</button>
                <button onClick={() => api.adminModerateReview(Number(r.id), { moderation_status: 'hidden' }).then(loadAdminData)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer">Hide</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 space-y-2 text-xs">
          {auditLogs.map((l) => (
            <div key={String(l.id)} className="py-2 border-b last:border-0 border-slate-100 dark:border-slate-800 flex justify-between">
              <div>
                <span className="font-mono font-bold text-teal-600 dark:text-teal-300">{String(l.action)}</span> on {String(l.entity_type)} #{String(l.entity_id || '-')}
              </div>
              <span className="text-slate-400">{String(l.created_at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
