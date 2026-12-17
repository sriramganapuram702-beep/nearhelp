import React, { useState } from 'react';
import { KeyRound, Mail, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const { setSessionUser } = useAuth();
  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [otpStep, setOtpStep] = useState<'email' | 'verify'>('email');
  const [isRegister, setIsRegister] = useState(false);

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'customer' | 'provider'>('customer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!open) return null;

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await api.requestOtp(email.trim(), 'login');
      setOtpStep('verify');
      setInfo(res.message);
      setDevOtpHint(res.dev_otp_preview || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.verifyOtp({
        email: email.trim(),
        otp: otp.trim(),
        purpose: 'login',
        full_name: fullName.trim() || undefined,
        role,
      });
      setSessionUser(res.user, res.session_token);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (isRegister) {
        const res = await api.registerPassword({
          email: email.trim(),
          password,
          full_name: fullName.trim(),
          phone: phone.trim(),
          role,
        });
        setSessionUser(res.user, res.session_token);
      } else {
        const res = await api.loginPassword(email.trim(), password);
        setSessionUser(res.user, res.session_token);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickDemo = async (demoEmail: string, demoPass: string) => {
    setError(null);
    setBusy(true);
    try {
      const res = await api.loginPassword(demoEmail, demoPass);
      setSessionUser(res.user, res.session_token);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B33] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-[#0A192F] to-[#0D9488] text-white flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Sign In or Join NearHelp</h2>
            <p className="text-xs text-teal-100">Stay signed in securely • Multi-user isolated accounts</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Auth Method Switch */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('otp');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                mode === 'otp'
                  ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Mail className="w-3.5 h-3.5" /> Email 6-Digit OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                mode === 'password'
                  ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" /> Password Sign-In
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl text-xs font-medium bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}
          {info && (
            <div className="p-3 rounded-xl text-xs font-medium bg-teal-500/10 border border-teal-500/30 text-teal-700 dark:text-teal-300">
              {info}
            </div>
          )}

          {mode === 'otp' ? (
            otpStep === 'email' ? (
              <form onSubmit={handleRequestOtp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    If new account, join as:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['customer', 'provider'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          role === r
                            ? 'border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {r === 'customer' ? 'Service Seeker' : 'Service Provider'}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full nh-gradient-btn text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Sending 6-Digit OTP...' : 'Send 6-Digit Email OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                {devOtpHint && (
                  <div className="p-2.5 rounded-xl text-xs bg-amber-500/15 border border-amber-400/40 text-amber-800 dark:text-amber-200">
                    Dev Mode (SMTP not configured in .env): Your OTP is <strong className="font-mono text-sm">{devOtpHint}</strong>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    6-Digit OTP sent to {email}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 rounded-xl text-center font-mono text-lg tracking-widest border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpStep('email')}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 nh-gradient-btn text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Verify & Sign In'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              {isRegister && (
                <>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name / Business Name"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {(['customer', 'provider'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                          role === r
                            ? 'border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {r === 'customer' ? 'Service Seeker' : 'Service Provider'}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              {isRegister && (
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile Number (optional, consent-protected)"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
              )}
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 characters)"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full nh-gradient-btn text-white py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                {busy ? 'Please wait...' : isRegister ? 'Create Isolated Account' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => setIsRegister(!isRegister)}
                className="w-full text-xs font-semibold text-teal-600 dark:text-teal-300 hover:underline flex items-center justify-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {isRegister ? 'Already have an account? Sign In' : 'Need a password account? Register'}
              </button>
            </form>
          )}

          {/* Demo Showcase Quick Access */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-500" /> Demo & Admin Showcase Quick Sign-In
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickDemo('customer.demo@nearhelp.in', 'DemoCustomer@2026')}
                className="px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/15 transition cursor-pointer"
              >
                Demo Seeker
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('ramesh.plumber.demo@nearhelp.in', 'DemoProvider@2026')}
                className="px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/15 transition cursor-pointer"
              >
                Demo Provider
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('admin@nearhelp.in', 'NearHelpAdmin@2026')}
                className="px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25 transition cursor-pointer"
              >
                Admin Panel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
