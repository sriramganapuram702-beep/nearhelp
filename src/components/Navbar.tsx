import React, { useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  Compass,
  Download,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UI_TEXT } from '../i18n/translations';
import { LanguageCode } from '../types';

export type PageRoute =
  | 'home'
  | 'explore'
  | 'professions'
  | 'provider-register'
  | 'provider-detail'
  | 'customer-dashboard'
  | 'provider-dashboard'
  | 'admin-dashboard'
  | 'bookings'
  | 'about'
  | 'pricing'
  | 'how-it-works'
  | 'help'
  | 'legal';

interface NavbarProps {
  currentPage: PageRoute;
  onNavigate: (page: PageRoute) => void;
  onOpenAuth: () => void;
  onOpenMissingRequest: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const Navbar: React.FC<NavbarProps> = ({ currentPage, onNavigate, onOpenAuth, onOpenMissingRequest }) => {
  const { user, language, setLanguage, theme, toggleTheme, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const t = UI_TEXT[language];

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const navItemClass = (page: PageRoute) =>
    `px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
      currentPage === page
        ? 'bg-teal-500/15 text-teal-600 dark:text-teal-300 font-semibold'
        : 'text-slate-600 dark:text-slate-300 hover:bg-teal-500/10 hover:text-teal-700 dark:hover:text-teal-300'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0A192F]/92 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl nh-gradient-btn flex items-center justify-center text-white shadow-md">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight text-[#0A192F] dark:text-white leading-none">
              NEAR<span className="text-teal-500">HELP</span>
            </div>
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 hidden sm:block">
              Every Service. Every Skill. Near You.
            </div>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1">
          <button onClick={() => onNavigate('explore')} className={navItemClass('explore')}>
            {t.exploreServices}
          </button>
          <button onClick={() => onNavigate('professions')} className={navItemClass('professions')}>
            {t.professions}
          </button>
          <button onClick={() => onNavigate('provider-register')} className={navItemClass('provider-register')}>
            {t.registerProvider}
          </button>
          <button onClick={() => onNavigate('how-it-works')} className={navItemClass('how-it-works')}>
            {t.howItWorks}
          </button>
          <button onClick={() => onNavigate('pricing')} className={navItemClass('pricing')}>
            {t.pricing}
          </button>
          <button
            onClick={onOpenMissingRequest}
            className="px-3 py-2 rounded-xl text-sm font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 transition-all cursor-pointer"
          >
            + Request Service
          </button>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {installPrompt && (
            <button
              onClick={handleInstallPwa}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 hover:bg-teal-500/25 transition cursor-pointer"
              title="Install NearHelp App"
            >
              <Download className="w-3.5 h-3.5" />
              Install App
            </button>
          )}

          {/* Language Switcher */}
          <select
            aria-label="Select language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageCode)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="en">EN</option>
            <option value="te">తెలుగు</option>
            <option value="hi">हिन्दी</option>
          </select>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            aria-label="Toggle dark or light theme"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-teal-500/10 hover:text-teal-600 transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              {user.role === 'admin' && (
                <button
                  onClick={() => onNavigate('admin-dashboard')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25 transition cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {t.adminPanel}
                </button>
              )}
              {user.role === 'provider' ? (
                <button
                  onClick={() => onNavigate('provider-dashboard')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 hover:bg-teal-500/25 transition cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Provider Hub
                </button>
              ) : (
                <button
                  onClick={() => onNavigate('customer-dashboard')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 hover:bg-teal-500/25 transition cursor-pointer"
                >
                  <User className="w-3.5 h-3.5" />
                  {t.dashboard}
                </button>
              )}
              <button
                onClick={() => onNavigate('bookings')}
                className="relative p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-teal-500/10 transition cursor-pointer"
                title="Bookings & Notifications"
              >
                <Bell className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                {user.unread_notifications > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {user.unread_notifications}
                  </span>
                )}
              </button>
              <button
                onClick={logout}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300 transition cursor-pointer"
                title={t.logout}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="nh-gradient-btn text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold shadow-sm cursor-pointer"
            >
              {t.signIn}
            </button>
          )}

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            aria-label="Toggle mobile menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A192F] px-4 py-3 space-y-1.5">
          <button onClick={() => { onNavigate('explore'); setMobileOpen(false); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-teal-500/10">
            {t.exploreServices}
          </button>
          <button onClick={() => { onNavigate('professions'); setMobileOpen(false); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-teal-500/10">
            {t.professions}
          </button>
          <button onClick={() => { onNavigate('provider-register'); setMobileOpen(false); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-teal-500/10">
            {t.registerProvider}
          </button>
          <button onClick={() => { onOpenMissingRequest(); setMobileOpen(false); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-medium text-amber-600 dark:text-amber-300 hover:bg-amber-500/10">
            + {t.requestMissingTitle}
          </button>
          <button onClick={() => { onNavigate('how-it-works'); setMobileOpen(false); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-teal-500/10">
            {t.howItWorks}
          </button>
          <button onClick={() => { onNavigate('pricing'); setMobileOpen(false); }} className="block w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-teal-500/10">
            {t.pricing}
          </button>
          {user && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
              {user.role === 'admin' && (
                <button onClick={() => { onNavigate('admin-dashboard'); setMobileOpen(false); }} className="px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                  <ShieldCheck className="w-3.5 h-3.5 inline mr-1" /> Admin
                </button>
              )}
              <button
                onClick={() => {
                  onNavigate(user.role === 'provider' ? 'provider-dashboard' : 'customer-dashboard');
                  setMobileOpen(false);
                }}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300"
              >
                <Briefcase className="w-3.5 h-3.5 inline mr-1" /> My Dashboard & Works
              </button>
              <button onClick={() => { onNavigate('bookings'); setMobileOpen(false); }} className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800">
                Bookings
              </button>
              <button onClick={() => { logout(); setMobileOpen(false); }} className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 bg-rose-500/10">
                {t.logout}
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
