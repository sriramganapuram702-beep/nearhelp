import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { UI_TEXT } from '../i18n/translations';

interface RequestMissingModalProps {
  open: boolean;
  prefillProfession?: string;
  onClose: () => void;
  onRequireAuth: () => void;
}

export const RequestMissingModal: React.FC<RequestMissingModalProps> = ({
  open,
  prefillProfession = '',
  onClose,
  onRequireAuth,
}) => {
  const { user, language, location } = useAuth();
  const t = UI_TEXT[language];
  const [profession, setProfession] = useState(prefillProfession);
  const [workDesc, setWorkDesc] = useState('');
  const [city, setCity] = useState(location.city || 'Hyderabad');
  const [locality, setLocality] = useState(location.locality || '');
  const [urgency, setUrgency] = useState<'low' | 'normal' | 'high' | 'emergency'>('normal');
  const [availability, setAvailability] = useState('Weekdays 10 AM - 6 PM');
  const [isGroup, setIsGroup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefillProfession) setProfession(prefillProfession);
  }, [prefillProfession]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.createServiceRequest({
        requested_profession: profession.trim(),
        work_description: workDesc.trim(),
        city: city.trim(),
        locality: locality.trim(),
        pin_code: location.pin_code,
        urgency,
        preferred_availability: availability.trim(),
        is_group_request: isGroup,
      });
      setDoneMsg(`${res.message} (Demand count for this request: ${res.demand_count})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit service request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B33] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-[#0A192F] to-[#0D9488] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-teal-200" />
            <div>
              <h2 className="text-lg font-bold">{t.requestMissingTitle}</h2>
              <p className="text-xs text-teal-100">{t.requestMissingDesc}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {doneMsg ? (
            <div className="space-y-4 text-center py-4">
              <CheckCircle2 className="w-12 h-12 text-teal-500 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{doneMsg}</p>
              <button
                onClick={() => {
                  setDoneMsg(null);
                  setWorkDesc('');
                  onClose();
                }}
                className="nh-gradient-btn text-white px-6 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {error && (
                <div className="p-3 rounded-xl text-xs bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/30">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Requested Profession / Service Name
                </label>
                <input
                  type="text"
                  required
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  placeholder="e.g. Borewell Motor Mechanic, Elderly Caregiver, Piano Tuner"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Describe the Work Required
                </label>
                <textarea
                  required
                  rows={3}
                  value={workDesc}
                  onChange={(e) => setWorkDesc(e.target.value)}
                  placeholder="Share details so qualified providers can respond accurately..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">City</label>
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
                    placeholder="e.g. Madhapur"
                    className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Urgency</label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as 'low' | 'normal' | 'high' | 'emergency')}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  >
                    <option value="low">Flexible</option>
                    <option value="normal">Normal (This Week)</option>
                    <option value="high">High (Within 24h)</option>
                    <option value="emergency">Emergency</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Preferred Availability
                  </label>
                  <input
                    type="text"
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input type="checkbox" checked={isGroup} onChange={(e) => setIsGroup(e.target.checked)} className="rounded" />
                <span>Group service request (allow neighbors/apartment community to join)</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full nh-gradient-btn text-white py-2.5 rounded-xl text-sm font-bold cursor-pointer"
              >
                {busy ? 'Submitting...' : 'Submit Missing Service Request'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
