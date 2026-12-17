import React from 'react';
import { CheckCircle2, HelpCircle, Percent, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { PageRoute } from '../components/Navbar';

interface InfoPageProps {
  page: 'about' | 'pricing' | 'how-it-works' | 'help' | 'legal';
  onNavigate: (page: PageRoute) => void;
}

export const InfoPages: React.FC<InfoPageProps> = ({ page, onNavigate }) => {
  if (page === 'pricing') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-extrabold text-[#0A192F] dark:text-white">Transparent Marketplace Pricing</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Customers always search and compare quotes for free. Providers keep 98% of every completed work with a flat 2% NearHelp app fee.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              name: 'Basic Provider',
              price: '₹0 / month',
              desc: '2% flat app charge deducted only on completed/priced works. Zero charge for fake enquiries.',
              points: ['List unlimited skills & custom professions', 'Receive direct bookings & quote requests', 'Full Works Done & 2% Charge Ledger'],
            },
            {
              name: 'Pro Professional',
              price: '₹299 / month',
              desc: 'For active independent professionals seeking multi-locality visibility & analytics.',
              points: ['Priority verified badge review', 'QR Business Card & Portfolio gallery', 'Earnings & demand analytics'],
            },
            {
              name: 'Business Suite',
              price: '₹799 / month',
              desc: 'For registered local service agencies, workshops & multi-technician teams.',
              points: ['Business verification & multi-area coverage', 'Clearly labeled sponsored spotlight option', 'Dedicated quotation & team ledger'],
            },
          ].map((plan) => (
            <div key={plan.name} className="nh-option-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 space-y-4">
              <div className="text-sm font-bold text-teal-600 dark:text-teal-300">{plan.name}</div>
              <div className="text-2xl font-extrabold">{plan.price}</div>
              <p className="text-xs text-slate-500">{plan.desc}</p>
              <ul className="space-y-2 text-xs">
                {plan.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-500 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'how-it-works') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <h1 className="text-3xl font-extrabold text-[#0A192F] dark:text-white text-center">How NearHelp Works</h1>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { step: '1. Search Any Skill', desc: 'Search by profession, problem description, local Telugu/Hindi terms, or PIN code within your custom radius.' },
            { step: '2. Compare Genuine Profiles & Quotes', desc: 'Compare real providers using verified-booking reviews, experience basis, and itemized estimates.' },
            { step: '3. Book with Transparent 2% Fee Ledger', desc: 'Track status from Pending to Completed. Both Seeker and Provider profiles record Date, Price, and 2% App Charge.' },
          ].map((s) => (
            <div key={s.step} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] p-6 space-y-2">
              <Sparkles className="w-6 h-6 text-teal-500" />
              <h3 className="font-bold text-lg">{s.step}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'about') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-5">
        <h1 className="text-3xl font-extrabold text-[#0A192F] dark:text-white">About NearHelp</h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          NearHelp — <strong>Every Service. Every Skill. Near You.</strong> — is built so no legitimate worker, artisan, tutor, technician, or business is ever excluded by a rigid category dropdown. Our open-ended, multilingual profession engine empowers anyone to offer their skills while helping seekers discover trustworthy local help with full privacy protection.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800">
            <Users className="w-5 h-5 text-teal-500 mb-2" />
            <div className="font-bold">Open-Category Freedom</div>
            <div className="text-xs text-slate-500 mt-1">Custom professions are deduplicated and reviewed by Admins, then immediately searchable for everyone.</div>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800">
            <Percent className="w-5 h-5 text-teal-500 mb-2" />
            <div className="font-bold">2% Transparent Platform Charge</div>
            <div className="text-xs text-slate-500 mt-1">Every booking clearly displays gross price, 2% app charge deduction, and net amount.</div>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'help') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <h1 className="text-3xl font-extrabold text-[#0A192F] dark:text-white flex items-center gap-2">
          <HelpCircle className="w-7 h-7 text-teal-500" /> Help & Support Center
        </h1>
        <div className="space-y-3 text-sm">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800">
            <div className="font-bold">What if my profession is not listed?</div>
            <p className="text-slate-600 dark:text-slate-300 mt-1">Go to &ldquo;Offer a Service&rdquo; and select &ldquo;Add Custom Profession Not Listed&rdquo;. Your listing attaches right away while our Admin team approves and merges aliases.</p>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800">
            <div className="font-bold">How does the 2% App Charge work?</div>
            <p className="text-slate-600 dark:text-slate-300 mt-1">Both Service Seeker and Service Provider profiles show the full list of ordered/completed works with Date, Gross Price, 2% App Charge deducted, and Net Amount.</p>
          </div>
        </div>
        <button onClick={() => onNavigate('explore')} className="nh-gradient-btn text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer">
          Explore Local Services
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-4">
      <h1 className="text-3xl font-extrabold text-[#0A192F] dark:text-white flex items-center gap-2">
        <ShieldCheck className="w-7 h-7 text-teal-500" /> Privacy Policy & Terms (DPDP & Consumer Protection Aligned)
      </h1>
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        NearHelp collects only minimal personal information required for discovery, bookings, and verification. Private residential addresses and phone numbers are never exposed in public APIs or HTML source; phone numbers are shared strictly under explicit consent or booking-only relay rules. Users may export their personal data or delete their account at any time from their Profile Dashboard.
      </p>
    </div>
  );
};
