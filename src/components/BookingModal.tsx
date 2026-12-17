import React, { useState } from 'react';
import { Calendar, CheckCircle2, MapPin, Percent, X } from 'lucide-react';
import { ProviderCard } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { calculateTwoPercentCharge, formatCurrencyINR, getLocalDateString } from '../lib/dateUtils';

interface BookingModalProps {
  provider: ProviderCard | null;
  onClose: () => void;
  onBooked: () => void;
  onRequireAuth: () => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  provider,
  onClose,
  onBooked,
  onRequireAuth,
}) => {
  const { user, location, refreshUser } = useAuth();
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [workDesc, setWorkDesc] = useState('');
  const [preferredDate, setPreferredDate] = useState(getLocalDateString());
  const [preferredTime, setPreferredTime] = useState('10:30');
  const [locText, setLocText] = useState(
    [location.locality, location.city].filter(Boolean).join(', ') || 'Madhapur, Hyderabad'
  );
  const [offeredPrice, setOfferedPrice] = useState<string>('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState('weekly');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!provider) return null;

  const selectedService =
    provider.services.find((s) => String(s.id) === selectedServiceId) || provider.services[0];
  const numericPrice = offeredPrice
    ? Number(offeredPrice)
    : selectedService?.starting_price ?? 0;
  const charges = calculateTwoPercentCharge(numericPrice || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createBooking({
        provider_id: provider.id,
        service_listing_id: selectedService?.id,
        service_title: selectedService?.title || 'Custom Service Request',
        work_description: workDesc.trim(),
        preferred_date: preferredDate,
        preferred_time: preferredTime,
        service_location_text: locText.trim(),
        service_latitude: location.lat,
        service_longitude: location.lng,
        quoted_price: numericPrice > 0 ? numericPrice : null,
        is_recurring: isRecurring,
        recurrence_rule: isRecurring ? recurrenceRule : null,
      });
      await refreshUser();
      onBooked();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B33] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 bg-gradient-to-r from-[#0A192F] to-[#0D9488] text-white flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Book / Request Quote</h2>
            <p className="text-xs text-teal-100">Provider: {provider.display_name}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl text-xs bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/30">
              {error}
            </div>
          )}

          {provider.services.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Select Service
              </label>
              <select
                value={selectedServiceId || String(provider.services[0]?.id || '')}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                {provider.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.starting_price != null ? formatCurrencyINR(s.starting_price) : 'Quote'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Describe the Work Required
            </label>
            <textarea
              required
              rows={3}
              value={workDesc}
              onChange={(e) => setWorkDesc(e.target.value)}
              placeholder="Explain the issue, scope, or requirements..."
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <Calendar className="w-3.5 h-3.5 inline mr-1 text-teal-500" /> Preferred Date
              </label>
              <input
                type="date"
                required
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Preferred Time
              </label>
              <input
                type="time"
                required
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <MapPin className="w-3.5 h-3.5 inline mr-1 text-teal-500" /> Service Location
              </label>
              <input
                type="text"
                required
                value={locText}
                onChange={(e) => setLocText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Estimated Budget / Price (₹)
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={offeredPrice}
                onChange={(e) => setOfferedPrice(e.target.value)}
                placeholder={String(selectedService?.starting_price ?? 500)}
                className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
            </div>
          </div>

          {/* Transparent 2% App Charge Breakdown */}
          {numericPrice > 0 && (
            <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/25 text-xs space-y-1">
              <div className="font-bold text-teal-800 dark:text-teal-200 flex items-center gap-1">
                <Percent className="w-3.5 h-3.5" /> Transparent NearHelp Billing Preview
              </div>
              <div className="flex justify-between text-slate-700 dark:text-slate-300">
                <span>Estimated Work Price:</span>
                <span className="font-semibold">{formatCurrencyINR(charges.gross)}</span>
              </div>
              <div className="flex justify-between text-amber-700 dark:text-amber-300">
                <span>2% App Charge Deducted:</span>
                <span className="font-semibold">-{formatCurrencyINR(charges.fee)}</span>
              </div>
              <div className="flex justify-between font-bold text-teal-700 dark:text-teal-300 pt-1 border-t border-teal-500/20">
                <span>Net Provider Payout:</span>
                <span>{formatCurrencyINR(charges.net)}</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="rounded text-teal-600"
              />
              <span>Recurring appointment</span>
            </label>
            {isRecurring && (
              <select
                value={recurrenceRule}
                onChange={(e) => setRecurrenceRule(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              >
                <option value="weekly">Weekly</option>
                <option value="biweekly">Bi-weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full nh-gradient-btn text-white py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {busy ? 'Submitting Booking...' : 'Confirm Booking / Request Quotation'}
          </button>
        </form>
      </div>
    </div>
  );
};
