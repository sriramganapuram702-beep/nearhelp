import React from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Clock,
  Heart,
  MapPin,
  ShieldCheck,
  Star,
  UserCheck,
} from 'lucide-react';
import { ProviderCard as ProviderCardType } from '../types';
import { formatCurrencyINR } from '../lib/dateUtils';

interface ProviderCardProps {
  provider: ProviderCardType;
  isSaved?: boolean;
  onToggleSave?: (providerId: number) => void;
  onViewProfile: (providerId: number) => void;
  onBookNow: (provider: ProviderCardType) => void;
}

export const ProviderCard: React.FC<ProviderCardProps> = ({
  provider,
  isSaved,
  onToggleSave,
  onViewProfile,
  onBookNow,
}) => {
  return (
    <div className="nh-option-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-5 flex flex-col justify-between gap-4 shadow-sm">
      <div>
        {/* Top badges */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {provider.verification_status === 'verified' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300">
                <BadgeCheck className="w-3.5 h-3.5" /> Verified
              </span>
            )}
            {provider.is_available_now ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Available Now
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <Clock className="w-3 h-3" /> {provider.availability_status.replace(/_/g, ' ')}
              </span>
            )}
            {provider.is_featured_sponsored && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                Sponsored
              </span>
            )}
            {provider.is_demo && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                Demo Showcase
              </span>
            )}
          </div>

          {onToggleSave && (
            <button
              onClick={() => onToggleSave(provider.id)}
              aria-label="Save provider"
              className={`p-1.5 rounded-xl border transition cursor-pointer ${
                isSaved
                  ? 'border-rose-300 bg-rose-500/15 text-rose-500'
                  : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500'
              }`}
            >
              <Heart className={`w-4 h-4 ${isSaved ? 'fill-rose-500' : ''}`} />
            </button>
          )}
        </div>

        {/* Name & Type */}
        <div className="mt-3">
          <button
            onClick={() => onViewProfile(provider.id)}
            className="text-left group cursor-pointer"
          >
            <h3 className="text-lg font-bold text-[#0A192F] dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-300 transition">
              {provider.display_name}
            </h3>
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-300">
              {provider.provider_type === 'business' ? (
                <Building2 className="w-3.5 h-3.5" />
              ) : (
                <UserCheck className="w-3.5 h-3.5" />
              )}
              {provider.provider_type === 'business' ? 'Registered Business' : 'Individual Professional'}
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Briefcase className="w-3.5 h-3.5" /> {provider.experience_years} yrs exp
            </span>
          </div>
        </div>

        {/* Professions */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {provider.professions.map((pr) => (
            <span
              key={pr.id}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#0A192F]/8 dark:bg-slate-800 text-[#0A192F] dark:text-teal-200"
            >
              {pr.display_name}
            </span>
          ))}
        </div>

        <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">{provider.bio}</p>

        {/* Skills */}
        {provider.skills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {provider.skills.slice(0, 4).map((sk) => (
              <span
                key={sk}
                className="px-2 py-0.5 rounded-md text-[11px] bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300"
              >
                {sk}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Footer stats & CTAs */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {provider.avg_rating > 0 ? provider.avg_rating.toFixed(1) : 'New'}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              ({provider.total_reviews} reviews • {provider.completed_bookings_count} works)
            </span>
          </div>
          <div className="font-bold text-slate-900 dark:text-white">
            {provider.starting_price != null ? `From ${formatCurrencyINR(provider.starting_price)}` : 'Quote based'}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="w-3.5 h-3.5 text-teal-500 shrink-0" />
            {provider.location.public_area_label || provider.location.city}
            {provider.distance_km != null && ` • ${provider.distance_km} km away`}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
            {provider.experience_verification_level.replace(/_/g, ' ')}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onViewProfile(provider.id)}
            className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500 hover:text-teal-600 dark:hover:text-teal-300 transition cursor-pointer"
          >
            View Profile
          </button>
          <button
            onClick={() => onBookNow(provider)}
            className="nh-gradient-btn text-white px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Book / Get Quote
          </button>
        </div>
      </div>
    </div>
  );
};
