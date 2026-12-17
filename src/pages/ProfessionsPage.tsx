import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, PlusCircle, Search, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ProfessionItem } from '../types';
import { PageRoute } from '../components/Navbar';

interface ProfessionsPageProps {
  onSearchProfession: (professionName: string) => void;
  onNavigate: (page: PageRoute) => void;
  onOpenMissingRequest: (prefill?: string) => void;
}

export const ProfessionsPage: React.FC<ProfessionsPageProps> = ({
  onSearchProfession,
  onNavigate,
  onOpenMissingRequest,
}) => {
  const { language } = useAuth();
  const [professions, setProfessions] = useState<ProfessionItem[]>([]);
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getProfessions(language)
      .then((res) => setProfessions(res.professions))
      .finally(() => setLoading(false));
  }, [language]);

  const grouped = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const map: Record<string, ProfessionItem[]> = {};
    professions.forEach((p) => {
      const hay = `${p.canonical_name} ${p.display_name} ${p.parent_category} ${p.aliases.map((a) => a.alias).join(' ')}`.toLowerCase();
      if (q && !hay.includes(q)) return;
      if (!map[p.parent_category]) map[p.parent_category] = [];
      map[p.parent_category].push(p);
    });
    return Object.entries(map);
  }, [professions, filterText]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-[#0A192F] to-[#0D9488] text-white p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">Every Profession. Open-Ended Catalog.</h1>
          <p className="text-sm text-teal-100 mt-1">
            Database-driven, multilingual professions. Missing a skill? Providers can add any custom profession and customers can request it anytime.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('provider-register')}
            className="px-4 py-2.5 rounded-xl bg-white text-[#0A192F] text-xs font-bold hover:bg-teal-50 transition cursor-pointer"
          >
            + Register Custom Profession
          </button>
          <button
            onClick={() => onOpenMissingRequest(filterText)}
            className="px-4 py-2.5 rounded-xl bg-white/15 text-white text-xs font-bold hover:bg-white/25 transition cursor-pointer"
          >
            Request Missing Service
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white dark:bg-[#111C33] border border-slate-200 dark:border-slate-800 shadow-sm">
        <Search className="w-4 h-4 text-teal-600" />
        <input
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Filter professions across English, Telugu, Hindi & aliases..."
          className="w-full bg-transparent text-sm focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading database professions...</div>
      ) : grouped.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3 bg-white dark:bg-[#111C33]">
          <Sparkles className="w-8 h-8 text-teal-500 mx-auto" />
          <div className="font-bold text-lg">No matching category found for &ldquo;{filterText}&rdquo;</div>
          <p className="text-xs text-slate-500">
            NearHelp supports unlimited admin-approved professions! Submit it as a provider or request it as a customer.
          </p>
          <div className="flex justify-center gap-2">
            <button onClick={() => onNavigate('provider-register')} className="nh-gradient-btn text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
              Add as Provider
            </button>
            <button onClick={() => onOpenMissingRequest(filterText)} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 cursor-pointer">
              Request as Customer
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {grouped.map(([parentCat, items]) => (
            <div key={parentCat} className="space-y-3">
              <h2 className="text-lg font-extrabold text-[#0A192F] dark:text-white flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-teal-500" />
                {parentCat}
                <span className="text-xs font-medium text-slate-400">({items.length})</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {items.map((prof) => (
                  <button
                    key={prof.id}
                    onClick={() => onSearchProfession(prof.canonical_name)}
                    className="nh-option-card text-left p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C33] cursor-pointer"
                  >
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{prof.display_name}</div>
                    {prof.display_name !== prof.canonical_name && (
                      <div className="text-[11px] text-teal-600 dark:text-teal-300">{prof.canonical_name}</div>
                    )}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {prof.subcategories.slice(0, 2).map((sub) => (
                        <span key={sub.id} className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300">
                          {sub.name}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
