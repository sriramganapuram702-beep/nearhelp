import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar, PageRoute } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { OnboardingModal } from './components/OnboardingModal';
import { BookingModal } from './components/BookingModal';
import { RequestMissingModal } from './components/RequestMissingModal';
import { FloatingAiAssistant } from './components/FloatingAiAssistant';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { ProfessionsPage } from './pages/ProfessionsPage';
import { ProviderRegisterPage } from './pages/ProviderRegisterPage';
import { ProviderDetailPage } from './pages/ProviderDetailPage';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { ProviderDashboardPage } from './pages/ProviderDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { InfoPages } from './pages/InfoPages';
import { ProviderCard } from './types';

const AppShell: React.FC = () => {
  const { user } = useAuth();
  const [page, setPage] = useState<PageRoute>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState('');
  const [selectedProviderId, setSelectedProviderId] = useState<number | null>(null);
  const [bookingProvider, setBookingProvider] = useState<ProviderCard | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [missingModalOpen, setMissingModalOpen] = useState(false);
  const [missingPrefill, setMissingPrefill] = useState('');

  // Support deep link ?provider=ID
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const pid = sp.get('provider');
    if (pid && Number(pid) > 0) {
      setSelectedProviderId(Number(pid));
      setPage('provider-detail');
    }
  }, []);

  const handleSearchNavigate = (q: string, cat = '') => {
    setSearchQuery(q);
    setSearchCategory(cat);
    setPage('explore');
  };

  const handleViewProvider = (id: number) => {
    setSelectedProviderId(id);
    setPage('provider-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMissing = (prefill = '') => {
    setMissingPrefill(prefill);
    setMissingModalOpen(true);
  };

  const handleNavigate = (nextPage: PageRoute) => {
    if (nextPage === 'bookings') {
      if (!user) {
        setAuthModalOpen(true);
        return;
      }
      setPage(user.role === 'provider' ? 'provider-dashboard' : 'customer-dashboard');
    } else {
      setPage(nextPage);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-[#07101F] text-slate-900 dark:text-slate-100">
      <Navbar
        currentPage={page}
        onNavigate={handleNavigate}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenMissingRequest={() => handleOpenMissing('')}
      />

      <main className="flex-1">
        {page === 'home' && (
          <HomePage
            onSearchNavigate={handleSearchNavigate}
            onNavigate={handleNavigate}
            onViewProvider={handleViewProvider}
            onBookProvider={(p) => {
              if (!user) setAuthModalOpen(true);
              else setBookingProvider(p);
            }}
            onOpenMissingRequest={handleOpenMissing}
          />
        )}

        {page === 'explore' && (
          <ExplorePage
            initialQuery={searchQuery}
            initialCategory={searchCategory}
            onViewProvider={handleViewProvider}
            onBookProvider={(p) => {
              if (!user) setAuthModalOpen(true);
              else setBookingProvider(p);
            }}
            onOpenMissingRequest={handleOpenMissing}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}

        {page === 'professions' && (
          <ProfessionsPage
            onSearchProfession={(name) => handleSearchNavigate(name)}
            onNavigate={handleNavigate}
            onOpenMissingRequest={handleOpenMissing}
          />
        )}

        {page === 'provider-register' && (
          <ProviderRegisterPage
            onRequireAuth={() => setAuthModalOpen(true)}
            onNavigate={handleNavigate}
          />
        )}

        {page === 'provider-detail' && selectedProviderId && (
          <ProviderDetailPage
            providerId={selectedProviderId}
            onBack={() => setPage('explore')}
            onBookProvider={(p) => {
              if (!user) setAuthModalOpen(true);
              else setBookingProvider(p);
            }}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}

        {page === 'customer-dashboard' && (
          <CustomerDashboardPage
            onViewProvider={handleViewProvider}
            onBookProvider={(p) => setBookingProvider(p)}
          />
        )}

        {page === 'provider-dashboard' && (
          <ProviderDashboardPage onNavigate={handleNavigate} />
        )}

        {page === 'admin-dashboard' && <AdminDashboardPage />}

        {(page === 'about' || page === 'pricing' || page === 'how-it-works' || page === 'help' || page === 'legal') && (
          <InfoPages page={page} onNavigate={handleNavigate} />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A192F] py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            <strong className="text-[#0A192F] dark:text-white">NEARHELP</strong> — Every Service. Every Skill. Near You.
            <span className="ml-2 text-teal-600 dark:text-teal-400 font-semibold">2% Transparent Platform Charge</span>
          </div>
          <div className="flex flex-wrap gap-4">
            <button onClick={() => handleNavigate('about')} className="hover:text-teal-500 cursor-pointer">About</button>
            <button onClick={() => handleNavigate('how-it-works')} className="hover:text-teal-500 cursor-pointer">How It Works</button>
            <button onClick={() => handleNavigate('pricing')} className="hover:text-teal-500 cursor-pointer">Pricing</button>
            <button onClick={() => handleNavigate('help')} className="hover:text-teal-500 cursor-pointer">Help & Contact</button>
            <button onClick={() => handleNavigate('legal')} className="hover:text-teal-500 cursor-pointer">Terms & Privacy</button>
          </div>
        </div>
      </footer>

      {/* Modals & Auth-Gated AI Assistant */}
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      <OnboardingModal />
      <BookingModal
        provider={bookingProvider}
        onClose={() => setBookingProvider(null)}
        onBooked={() => handleNavigate(user?.role === 'provider' ? 'provider-dashboard' : 'customer-dashboard')}
        onRequireAuth={() => setAuthModalOpen(true)}
      />
      <RequestMissingModal
        open={missingModalOpen}
        prefillProfession={missingPrefill}
        onClose={() => setMissingModalOpen(false)}
        onRequireAuth={() => setAuthModalOpen(true)}
      />
      <FloatingAiAssistant
        onSelectProvider={handleViewProvider}
        onOpenMissingRequest={handleOpenMissing}
      />
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

export default App;
