import React, { useState } from 'react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { UI_TEXT } from '../i18n/translations';
import { ProfessionItem, ProviderCard } from '../types';

interface FloatingAiAssistantProps {
  onSelectProvider: (providerId: number) => void;
  onOpenMissingRequest: (prefillProfession?: string) => void;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  professions?: ProfessionItem[];
  providers?: ProviderCard[];
  tips?: string[];
  suggestCustom?: boolean;
}

/**
 * Auth-gated NearHelp AI Assistant Chatbot.
 * Strictly rendered and enabled ONLY after the user logs in (never on login/signup screens).
 */
export const FloatingAiAssistant: React.FC<FloatingAiAssistantProps> = ({
  onSelectProvider,
  onOpenMissingRequest,
}) => {
  const { user, language, location } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text: 'Hi! Describe what you need (e.g., "My bathroom tap is leaking", "Need a Class 10 maths tutor", or "Clean my house") and I will find real registered providers near your location.',
    },
  ]);

  // Auth-gated: do not show or enable for unauthenticated visitors
  if (!user) return null;

  const t = UI_TEXT[language];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = input.trim();
    if (!msg || sending) return;

    setTurns((prev) => [...prev, { role: 'user', text: msg }]);
    setInput('');
    setSending(true);
    try {
      const res = await api.askAiAssistant({
        message: msg,
        lat: location.lat,
        lng: location.lng,
        city: location.city,
        lang: language,
      });
      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          professions: res.suggested_professions,
          providers: res.providers,
          tips: res.prep_tips,
          suggestCustom: res.suggest_custom_request,
        },
      ]);
    } catch (err) {
      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach AI assistant. Try searching directly.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="nh-gradient-btn text-white px-4 py-3 rounded-full shadow-xl flex items-center gap-2 text-sm font-semibold cursor-pointer"
          aria-label="Open NearHelp AI Assistant"
        >
          <Sparkles className="w-4 h-4 text-teal-300" />
          <span className="hidden sm:inline">{t.aiAssistantTitle}</span>
        </button>
      ) : (
        <div className="w-[340px] sm:w-[400px] h-[520px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1A30] shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-[#0A192F] to-[#0D9488] text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-teal-200" />
              <div>
                <div className="text-sm font-bold">{t.aiAssistantTitle}</div>
                <div className="text-[11px] text-teal-100">Grounded in live NearHelp database</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="p-1 rounded-lg hover:bg-white/15 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-sm">
            {turns.map((turn, idx) => (
              <div key={idx} className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                    turn.role === 'user'
                      ? 'bg-[#0A192F] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <p className="whitespace-pre-line">{turn.text}</p>
                  {turn.tips && turn.tips.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {turn.tips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {turn.providers && turn.providers.length > 0 && (
                  <div className="mt-2 w-full space-y-1.5">
                    {turn.providers.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          onSelectProvider(p.id);
                          setOpen(false);
                        }}
                        className="w-full text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 transition flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div>
                          <div className="font-semibold text-xs text-slate-900 dark:text-white">{p.display_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {p.location.public_area_label} {p.distance_km != null ? `• ${p.distance_km} km` : ''}
                          </div>
                        </div>
                        <span className="text-xs font-bold text-teal-600 dark:text-teal-300">
                          ★ {p.avg_rating > 0 ? p.avg_rating.toFixed(1) : 'New'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {turn.suggestCustom && (
                  <button
                    onClick={() => {
                      onOpenMissingRequest(turn.professions?.[0]?.canonical_name || '');
                      setOpen(false);
                    }}
                    className="mt-2 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                  >
                    + Request a Service Not Listed
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleSend} className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Describe your service need..."
              className="flex-1 px-3 py-2 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="submit"
              disabled={sending}
              className="p-2.5 rounded-xl nh-gradient-btn text-white disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
