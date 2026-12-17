import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Flag,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  PhoneCall,
  Share2,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ProviderCard, ProviderDetail } from '../types';
import { formatCurrencyINR } from '../lib/dateUtils';

interface ProviderDetailPageProps {
  providerId: number;
  onBack: () => void;
  onBookProvider: (provider: ProviderCard) => void;
  onRequireAuth: () => void;
}

export const ProviderDetailPage: React.FC<ProviderDetailPageProps> = ({
  providerId,
  onBack,
  onBookProvider,
  onRequireAuth,
}) => {
  const { user, language, location, syncProfilePartial } = useAuth();
  const [provider, setProvider] = useState<ProviderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [messageText, setMessageText] = useState('');
  const [msgNotice, setMsgNotice] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .getProviderDetail(providerId, location.lat, location.lng, language)
      .then((res) => {
        setProvider(res.provider);
        if (user) {
          const prev = user.customer_profile?.recently_viewed_ids || [];
          const next = [providerId, ...prev.filter((id) => id !== providerId)].slice(0, 12);
          syncProfilePartial({ recently_viewed_ids: next }).catch(() => {});
        }
      })
      .catch(() => setProvider(null))
      .finally(() => setLoading(false));
  }, [providerId, location.lat, location.lng, language]);

  const handleSendMessage = async (msgType: 'text' | 'callback_request') => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!provider) return;
    const content =
      msgType === 'callback_request'
        ? `Callback requested by ${user.full_name}. Please reach out regarding your services.`
        : messageText.trim();
    if (!content) return;
    try {
      await api.sendMessage({
        recipient_user_id: provider.user_id,
        content,
        message_type: msgType,
      });
      setMsgNotice(
        msgType === 'callback_request'
          ? 'Callback request sent privately to provider!'
          : 'Message delivered to provider inbox!'
      );
      if (msgType === 'text') setMessageText('');
    } catch (err) {
      setMsgNotice(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  const handleFlagReview = async (revId: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    await api.flagReview(revId, 'Flagged by user for moderation');
    setMsgNotice('Review flagged for Admin moderation.');
  };

  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-sm text-slate-500">Loading provider profile...</div>;
  }

  if (!provider) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-3">
        <button onClick={onBack} className="text-sm font-semibold text-teal-600 flex items-center gap-1 cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="p-8 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 text-center">
          Provider profile not found.
        </div>
      </div>
    );
  }

  const profileShareUrl = `${window.location.origin}/?provider=${provider.id}`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">
        <ArrowLeft className="w-4 h-4" /> Back to Discovery
      </button>

      {/* Header Card */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 sm:p-8 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {provider.verification_status === 'verified' && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300">
                <BadgeCheck className="w-4 h-4" /> Verified Provider
              </span>
            )}
            {provider.is_demo && (
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                Demo Showcase Record
              </span>
            )}
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {provider.experience_verification_level.replace(/_/g, ' ')}
            </span>
          </div>

          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A192F] dark:text-white">{provider.display_name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Briefcase className="w-4 h-4 text-teal-500" /> {provider.experience_years} years experience
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-4 h-4 text-teal-500" /> {provider.location.public_area_label}
                {provider.distance_km != null && ` (${provider.distance_km} km)`}
              </span>
              <span>• Completed Works: {provider.completed_bookings_count}</span>
            </div>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-300">{provider.bio}</p>
          {provider.experience_details && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
              <strong>Experience Basis:</strong> {provider.experience_details}
            </div>
          )}

          {/* Skills & Languages */}
          <div className="flex flex-wrap gap-1.5">
            {provider.skills.map((sk) => (
              <span key={sk} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-500/10 text-teal-700 dark:text-teal-300">
                {sk}
              </span>
            ))}
            {provider.languages.map((lang) => (
              <span key={lang} className="px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Speaks: {lang}
              </span>
            ))}
          </div>
        </div>

        {/* Contact & QR Business Card */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-500">Overall Rating</div>
              <div className="text-2xl font-extrabold flex items-center gap-1.5 text-[#0A192F] dark:text-white">
                <Star className="w-6 h-6 fill-amber-400 text-amber-400" />
                {provider.avg_rating > 0 ? provider.avg_rating.toFixed(1) : 'New'}
                <span className="text-xs font-normal text-slate-500">({provider.total_reviews} reviews)</span>
              </div>
            </div>
            <div className="p-2 bg-white rounded-xl border border-slate-200">
              <QRCodeSVG value={profileShareUrl} size={58} />
            </div>
          </div>

          <button
            onClick={() => onBookProvider(provider)}
            className="w-full nh-gradient-btn text-white py-3 rounded-xl text-sm font-bold cursor-pointer"
          >
            Book Service / Request Quote
          </button>

          {/* Privacy-protected Contact Controls */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            {provider.contact.contact_unlocked && provider.contact.phone ? (
              <div className="grid grid-cols-2 gap-2">
                {provider.contact.call_url && (
                  <a
                    href={provider.contact.call_url}
                    className="py-2 px-3 rounded-xl text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5" /> Call
                  </a>
                )}
                {provider.contact.whatsapp_url && (
                  <a
                    href={provider.contact.whatsapp_url}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2 px-3 rounded-xl text-xs font-bold bg-green-500/15 text-green-700 dark:text-green-300 flex items-center justify-center gap-1.5"
                  >
                    WhatsApp
                  </a>
                )}
              </div>
            ) : (
              <div className="p-2.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <Lock className="w-4 h-4 text-teal-600 shrink-0" />
                <span>
                  Phone number is privacy-protected ({provider.contact.phone_public_mode.replace('_', ' ')}). Sign in or confirm a booking to unlock direct call/WhatsApp.
                </span>
              </div>
            )}

            <button
              onClick={() => handleSendMessage('callback_request')}
              className="w-full py-2 px-3 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-teal-500 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5 text-teal-500" /> Request Callback
            </button>

            <button
              onClick={() => {
                navigator.clipboard?.writeText(profileShareUrl);
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 2000);
              }}
              className="w-full py-2 px-3 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-teal-500 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-teal-500" /> {shareCopied ? 'Profile Link Copied!' : 'Share QR Business Card'}
            </button>
          </div>
        </div>
      </div>

      {msgNotice && (
        <div className="p-3 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-800 dark:text-teal-200 text-xs font-semibold">
          {msgNotice}
        </div>
      )}

      {/* Services & In-Platform Message */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-xl font-extrabold text-[#0A192F] dark:text-white">Services Offered</h2>
          {provider.services.map((svc) => (
            <div key={svc.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 flex items-start justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold uppercase text-teal-600 dark:text-teal-300">{svc.profession_name}</span>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{svc.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{svc.description}</p>
                {svc.warranty_terms && (
                  <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" /> Warranty: {svc.warranty_terms}
                  </div>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-extrabold text-[#0A192F] dark:text-white">
                  {svc.starting_price != null ? formatCurrencyINR(svc.starting_price) : 'Quote'}
                </div>
                <div className="text-[11px] text-slate-400">{svc.price_unit.replace('_', ' ')}</div>
              </div>
            </div>
          ))}

          {/* Reviews */}
          <div className="pt-4 space-y-4">
            <h2 className="text-xl font-extrabold text-[#0A192F] dark:text-white">Verified Customer Reviews</h2>
            <div className="grid grid-cols-5 gap-2 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] text-xs">
              {['5', '4', '3', '2', '1'].map((star) => {
                const count = provider.rating_distribution?.[star] || 0;
                return (
                  <div key={star} className="text-center">
                    <div className="font-bold">{star} ★</div>
                    <div className="text-slate-500">{count}</div>
                  </div>
                );
              })}
            </div>

            {provider.reviews.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
                No verified reviews yet. Only customers with completed bookings can publish verified reviews.
              </div>
            ) : (
              provider.reviews.map((rev) => (
                <div key={rev.id} className="p-5 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{rev.customer_name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${rev.is_verified_booking ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300' : 'bg-slate-200 text-slate-600'}`}>
                        {rev.is_verified_booking ? 'Verified Booking' : 'Unverified'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-amber-500 text-sm">{'★'.repeat(rev.rating)}</span>
                      <button onClick={() => handleFlagReview(rev.id)} title="Report review" className="text-slate-400 hover:text-rose-500 cursor-pointer">
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {rev.title && <div className="font-semibold text-sm">{rev.title}</div>}
                  <p className="text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                  {rev.provider_response && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300">
                      <strong>Provider Response:</strong> {rev.provider_response}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Direct In-Platform Messaging */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-teal-500" /> In-Platform Message
            </h3>
            <p className="text-xs text-slate-500">
              Discuss work details safely without exposing your phone number until you choose to.
            </p>
            <textarea
              rows={3}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder={`Message ${provider.display_name}...`}
              className="w-full px-3 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            />
            <button
              onClick={() => handleSendMessage('text')}
              className="w-full nh-gradient-btn text-white py-2.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              Send Secure Message
            </button>
          </div>

          {provider.verifications.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 space-y-2">
              <h3 className="font-bold text-sm">Credentials & Qualifications</h3>
              {provider.verifications.map((v) => (
                <div key={v.id} className="text-xs flex items-center justify-between py-1.5 border-b last:border-0 border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="font-semibold">{v.credential_title}</div>
                    <div className="text-slate-400">{v.issuer}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300">
                    {v.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
