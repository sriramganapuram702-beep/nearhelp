import React from 'react';
import { Calendar, CheckCircle2, IndianRupee, Percent, Receipt, Wrench } from 'lucide-react';
import { WorksSummary } from '../types';
import { formatCurrencyINR } from '../lib/dateUtils';
import { useAuth } from '../context/AuthContext';
import { UI_TEXT } from '../i18n/translations';

interface WorksLedgerCardProps {
  worksSummary: WorksSummary | null;
  loading?: boolean;
}

/**
 * Displays No. of Works Done (Service Provider) or No. of Ordered Works (Service Seeker)
 * along with every work's Date, Gross Price, 2% App Charge Deducted, and Net Amount.
 */
export const WorksLedgerCard: React.FC<WorksLedgerCardProps> = ({ worksSummary, loading }) => {
  const { language } = useAuth();
  const t = UI_TEXT[language];

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 animate-pulse">
        <div className="h-5 w-64 bg-slate-200 dark:bg-slate-700 rounded mb-4" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-slate-100 dark:bg-slate-800 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!worksSummary) return null;

  const isProvider = worksSummary.mode === 'provider';
  const works = worksSummary.works || [];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#0A192F] to-[#0F3A5C] text-white">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-teal-500/20 text-teal-300">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold">
              {isProvider ? t.worksDoneTitle : t.orderedWorksTitle}
            </h3>
            <p className="text-xs text-slate-300">
              Transparent billing ledger: 2% NearHelp platform charge is automatically calculated and deducted per work.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-teal-400/20 text-teal-200 border border-teal-400/30">
          <Percent className="w-3.5 h-3.5" /> 2% App Charge Policy
        </span>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 p-5 border-b border-slate-100 dark:border-slate-800/80">
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isProvider ? 'No. of Works Done (Completed)' : 'No. of Ordered Works'}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-[#0A192F] dark:text-white flex items-center gap-2">
            {isProvider ? worksSummary.completed_works_count : worksSummary.total_works_count}
            <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
              ({worksSummary.completed_works_count} completed / {worksSummary.total_works_count} total)
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.grossPrice}</div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {formatCurrencyINR(worksSummary.total_gross_amount)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-700/40">
          <div className="text-xs font-medium text-amber-800 dark:text-amber-300">{t.appCharge2Pct}</div>
          <div className="mt-1 text-xl font-bold text-amber-700 dark:text-amber-300">
            -{formatCurrencyINR(worksSummary.total_app_charges_deducted)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-teal-50/80 dark:bg-teal-900/25 border border-teal-200/80 dark:border-teal-700/50 col-span-2 lg:col-span-2">
          <div className="text-xs font-medium text-teal-800 dark:text-teal-300">
            {isProvider ? 'Net Provider Earnings (After 2% Deduction)' : 'Net Service Value (After 2% App Fee)'}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
            <IndianRupee className="w-5 h-5" />
            {formatCurrencyINR(worksSummary.total_net_amount)}
          </div>
        </div>
      </div>

      {/* Detailed Works List */}
      <div className="p-5">
        {works.length === 0 ? (
          <div className="text-center py-8 text-slate-500 dark:text-slate-400 text-sm">
            {isProvider
              ? 'No works recorded yet. Once customers book your services, every work date, price, and 2% app charge breakdown will appear here.'
              : 'You have not ordered any works yet. Search nearby services and book a provider to see your complete work & 2% fee ledger.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Work / Service Details</th>
                  <th className="py-2.5 pr-4">{isProvider ? 'Customer' : 'Provider'}</th>
                  <th className="py-2.5 pr-4">{t.dateLabel}</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4 text-right">Price</th>
                  <th className="py-2.5 pr-4 text-right">2% App Charge</th>
                  <th className="py-2.5 text-right">Net Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {works.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                        {w.service_title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {w.booking_code} • {w.location}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">{w.counterparty_name}</td>
                    <td className="py-3 pr-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {w.completed_date || w.date}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          w.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : w.status === 'cancelled' || w.status === 'rejected'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {w.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                        {w.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatCurrencyINR(w.gross_price)}
                    </td>
                    <td className="py-3 pr-4 text-right font-semibold text-amber-600 dark:text-amber-300 whitespace-nowrap">
                      -{formatCurrencyINR(w.app_fee_deducted)}
                    </td>
                    <td className="py-3 text-right font-bold text-teal-600 dark:text-teal-300 whitespace-nowrap">
                      {formatCurrencyINR(w.net_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
