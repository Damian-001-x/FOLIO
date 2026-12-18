import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  ArrowRight,
  Sun,
  Moon,
  Sparkles,
  Feather,
  Users,
  BookMarked,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  LogOut,
  Wrench,
  Clock,
  Ban,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAppStore } from '../../store/useAppStore';
import { STUDIO_ASSETS } from '../../data/embeddedAssets';
import { FolioLogo } from '../layout/Sidebar';

type AuthTab = 'signin' | 'signup' | 'forgot';

function passwordScore(pw: string): { label: string; pct: number; color: string } {
  if (!pw) return { label: '', pct: 0, color: 'bg-line' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: 'Weak', pct: 25, color: 'bg-danger' };
  if (score === 2) return { label: 'Fair', pct: 55, color: 'bg-brass' };
  if (score === 3) return { label: 'Good', pct: 80, color: 'bg-sage' };
  return { label: 'Strong', pct: 100, color: 'bg-sage' };
}

export const AuthGate: React.FC = () => {
  const {
    systemConfig,
    hasAnyUser,
    recoveryMode,
    authNotice,
    signIn,
    signUp,
    requestPasswordReset,
    updatePassword,
    resendVerification,
    enterDemoMode,
    clearNotice,
  } = useAuthStore();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [tab, setTab] = useState<AuthTab>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);

  const strength = passwordScore(password);
  const canSignup = systemConfig.allow_signups || hasAnyUser === false;

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setLocalError(null);
    setShowResend(false);
    clearNotice();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setShowResend(false);

    if (recoveryMode) {
      if (password.length < 8) {
        setLocalError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPw) {
        setLocalError('Passwords do not match.');
        return;
      }
      setBusy(true);
      const res = await updatePassword(password);
      setBusy(false);
      if (!res.ok) setLocalError(res.message || 'Could not update password.');
      return;
    }

    if (tab === 'signin') {
      setBusy(true);
      const res = await signIn(email, password);
      setBusy(false);
      if (!res.ok) {
        setLocalError(res.message || 'Sign in failed.');
        if ((res.message || '').toLowerCase().includes('not confirmed')) {
          setShowResend(true);
        }
      }
      return;
    }

    if (tab === 'signup') {
      if (!canSignup) {
        setLocalError('Registration is currently closed by the administrator.');
        return;
      }
      if (password.length < 8) {
        setLocalError('Please choose a password with at least 8 characters.');
        return;
      }
      if (password !== confirmPw) {
        setLocalError('Passwords do not match.');
        return;
      }
      setBusy(true);
      const res = await signUp(fullName, email, password);
      setBusy(false);
      if (!res.ok) {
        setLocalError(res.message || 'Registration failed.');
      } else if (res.needsEmailConfirmation) {
        setShowResend(true);
      }
      return;
    }

    if (tab === 'forgot') {
      setBusy(true);
      const res = await requestPasswordReset(email);
      setBusy(false);
      if (!res.ok) setLocalError(res.message || 'Could not send reset email.');
    }
  };

  const handleResend = async () => {
    setBusy(true);
    await resendVerification(email);
    setBusy(false);
  };

  return (
    <div className="min-h-screen w-screen bg-canvas text-ink flex flex-col lg:flex-row relative overflow-x-hidden">
      {/* Top-right theme switch */}
      <button
        onClick={toggleTheme}
        className="absolute top-4 right-4 z-20 p-2.5 rounded-xl bg-surface/90 border border-line hover:border-line-strong text-ink-secondary hover:text-ink transition-colors shadow-sm"
        title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} mode`}
      >
        {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
      </button>

      {/* Left Editorial Showcase Panel */}
      <div className="hidden lg:flex lg:w-[48%] xl:w-[50%] relative bg-elevated border-r border-line p-10 xl:p-14 flex-col justify-between overflow-hidden paper-grain">
        <div
          className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full opacity-[0.07] pointer-events-none"
          style={{ background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)' }}
        />
        <div className="relative z-10">
          <FolioLogo />
        </div>

        <div className="relative z-10 max-w-lg my-auto py-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-soft border border-accent/20 text-accent text-[11px] font-semibold tracking-wide uppercase mb-5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Protected Publishing Workspace
          </div>
          <h1 className="font-display text-4xl xl:text-5xl font-semibold leading-[1.08] tracking-tight text-ink">
            Every story deserves a quiet room of its own.
          </h1>
          <p className="mt-4 text-sm xl:text-[15px] leading-relaxed text-ink-secondary">
            Draft chapters, sculpt character visual dossiers, direct AI co-authors, review galleys with your editorial team, and manage platform access from one unified publishing suite.
          </p>

          {/* Compact cover visual card */}
          <div className="mt-8 flex items-center gap-4 p-4 rounded-2xl bg-surface/85 border border-line shadow-sm">
            <img
              src={STUDIO_ASSETS.cover}
              alt="The Glass Meridian showcase"
              className="w-16 h-22 rounded-lg object-cover border border-line shrink-0"
            />
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs flex-1">
              <div className="flex items-center gap-2 text-ink-secondary">
                <Feather className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>Manuscript Studio</span>
              </div>
              <div className="flex items-center gap-2 text-ink-secondary">
                <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>Multi-Model AI</span>
              </div>
              <div className="flex items-center gap-2 text-ink-secondary">
                <Users className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>Role-Based Admin</span>
              </div>
              <div className="flex items-center gap-2 text-ink-secondary">
                <BookMarked className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>Print PDF & EPUB3</span>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] text-ink-muted border-t border-line pt-4">
          <span>{systemConfig.site_name}</span>
          <span>Secured by Supabase Auth &amp; Postgres RLS</span>
        </div>
      </div>

      {/* Right Auth Card Column */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-10">
        <div className="lg:hidden mb-7 self-start">
          <FolioLogo />
        </div>

        <div className="w-full max-w-[430px]">
          {/* Maintenance mode notice for visitors */}
          {systemConfig.maintenance_mode && (
            <div className="mb-4 p-3 rounded-xl bg-brass-soft border border-brass/30 flex items-start gap-2.5 text-xs text-ink">
              <Wrench className="w-4 h-4 text-brass shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Maintenance Mode Active</div>
                <div className="text-ink-secondary mt-0.5">{systemConfig.maintenance_message} Administrators can still sign in below.</div>
              </div>
            </div>
          )}

          {/* First-run Super Admin callout (shown ONLY when 0 profiles exist) */}
          {hasAnyUser === false && !recoveryMode && (
            <div className="mb-4 p-3.5 rounded-xl bg-sage-soft border border-sage/30 flex items-start gap-2.5 text-xs">
              <ShieldCheck className="w-4 h-4 text-sage shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-ink">First-Time Studio Setup</div>
                <div className="text-ink-secondary mt-0.5">
                  No accounts exist yet. The first email you register and verify automatically becomes the <strong className="text-ink">Super Admin</strong> with full system control.
                </div>
              </div>
            </div>
          )}

          <div className="bg-surface border border-line rounded-2xl shadow-sheet p-6 sm:p-7">
            {/* Tabs (hidden during password recovery) */}
            {!recoveryMode ? (
              <div className="flex items-center p-1 rounded-xl bg-subtle mb-6">
                {(
                  [
                    { id: 'signin', label: 'Sign In' },
                    { id: 'signup', label: 'Register' },
                  ] as const
                ).map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => switchTab(item.id)}
                      className={`relative flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                        active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="auth-tab-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                          className="absolute inset-0 bg-surface rounded-lg shadow-sm border border-line"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mb-5 flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
                  <KeyRound className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-ink">Set a New Password</h2>
                  <p className="text-xs text-ink-muted">Choose a strong password for your FOLIO account.</p>
                </div>
              </div>
            )}

            {!recoveryMode && (
              <div className="mb-5">
                <h2 className="font-display text-2xl font-semibold text-ink">
                  {tab === 'signin'
                    ? 'Welcome back'
                    : tab === 'signup'
                      ? hasAnyUser === false
                        ? 'Create Super Admin'
                        : 'Create your account'
                      : 'Reset password'}
                </h2>
                <p className="text-xs text-ink-muted mt-1">
                  {tab === 'signin'
                    ? 'Sign in with your verified FOLIO credentials.'
                    : tab === 'signup'
                      ? canSignup
                        ? systemConfig.require_approval && hasAnyUser !== false
                          ? 'New accounts require admin approval after email verification.'
                          : 'Email verification is enabled to protect your workspace.'
                        : 'Public sign-ups are currently paused by the administrator.'
                      : 'We will email you a secure password recovery link.'}
                </p>
              </div>
            )}

            {/* Status Banners */}
            <AnimatePresence mode="wait">
              {(localError || authNotice) && (
                <motion.div
                  key={localError || authNotice?.text}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`mb-4 p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    localError || authNotice?.tone === 'error'
                      ? 'bg-danger-soft border-danger/30 text-danger'
                      : authNotice?.tone === 'success'
                        ? 'bg-sage-soft border-sage/30 text-sage'
                        : 'bg-subtle border-line text-ink-secondary'
                  }`}
                >
                  {localError || authNotice?.tone === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 leading-relaxed">{localError || authNotice?.text}</div>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {tab === 'signup' && !recoveryMode && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted mb-1">Full Name</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Elena Vance"
                      autoComplete="name"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-canvas border border-line text-sm text-ink placeholder:text-ink-muted/60"
                    />
                  </div>
                </div>
              )}

              {!recoveryMode && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted mb-1">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@imprint.com"
                      autoComplete="email"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-canvas border border-line text-sm text-ink placeholder:text-ink-muted/60"
                    />
                  </div>
                </div>
              )}

              {(tab !== 'forgot' || recoveryMode) && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      {recoveryMode ? 'New Password' : 'Password'}
                    </label>
                    {tab === 'signin' && !recoveryMode && (
                      <button
                        type="button"
                        onClick={() => switchTab('forgot')}
                        className="text-[11px] font-medium text-accent hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === 'signin' && !recoveryMode ? 'Enter your password' : 'Minimum 8 characters'}
                      autoComplete={tab === 'signin' && !recoveryMode ? 'current-password' : 'new-password'}
                      className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-canvas border border-line text-sm text-ink placeholder:text-ink-muted/60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink"
                      tabIndex={-1}
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {(tab === 'signup' || recoveryMode) && password.length > 0 && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 h-1 rounded-full bg-subtle overflow-hidden">
                        <div className={`h-full transition-all ${strength.color}`} style={{ width: `${strength.pct}%` }} />
                      </div>
                      <span className="text-[10px] font-medium text-ink-muted">{strength.label}</span>
                    </div>
                  )}
                </div>
              )}

              {(tab === 'signup' || recoveryMode) && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted mb-1">Confirm Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      type={showPw ? 'text' : 'password'}
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-canvas border border-line text-sm text-ink placeholder:text-ink-muted/60"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || (tab === 'signup' && !canSignup && !recoveryMode)}
                className="w-full mt-2 py-2.5 px-4 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed text-accent-ink text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                {busy ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Working…
                  </>
                ) : (
                  <>
                    <span>
                      {recoveryMode
                        ? 'Update Password'
                        : tab === 'signin'
                          ? 'Sign In to FOLIO'
                          : tab === 'signup'
                            ? hasAnyUser === false
                              ? 'Register as Super Admin'
                              : 'Create Account'
                            : 'Send Reset Link'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {showResend && email && (
              <button
                type="button"
                onClick={handleResend}
                disabled={busy}
                className="w-full mt-3 py-2 rounded-xl border border-line hover:bg-subtle text-xs font-medium text-ink-secondary transition-colors"
              >
                Resend confirmation email to {email}
              </button>
            )}

            {tab === 'forgot' && !recoveryMode && (
              <button
                type="button"
                onClick={() => switchTab('signin')}
                className="w-full mt-3 text-xs text-ink-muted hover:text-ink font-medium"
              >
                ← Back to Sign In
              </button>
            )}

            {/* Optional Demo Preview */}
            {!recoveryMode && systemConfig.feature_flags.demo_preview && !systemConfig.maintenance_mode && (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-line" />
                  <span className="text-[10px] uppercase tracking-wider text-ink-muted">or explore locally</span>
                  <div className="h-px flex-1 bg-line" />
                </div>
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="w-full py-2.5 px-4 rounded-xl border border-line-strong bg-elevated hover:bg-subtle text-xs font-semibold text-ink transition-colors flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5 text-brass" />
                  Preview Demo Studio
                </button>
                <p className="text-[10.5px] text-center text-ink-muted mt-2">
                  Explore the sample manuscript locally. Admin Control &amp; cloud governance require a verified sign-in.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AccountStatusScreen: React.FC<{ kind: 'pending' | 'suspended' | 'maintenance' }> = ({ kind }) => {
  const { profile, systemConfig, signOut, refreshProfile } = useAuthStore();
  const [checking, setChecking] = useState(false);

  const recheck = async () => {
    setChecking(true);
    await refreshProfile();
    setChecking(false);
  };

  const config =
    kind === 'suspended'
      ? {
          icon: Ban,
          tone: 'text-danger bg-danger-soft border-danger/30',
          title: 'Account Suspended',
          body: 'Your FOLIO account has been temporarily suspended by an administrator. Contact your workspace owner if you believe this is a mistake.',
        }
      : kind === 'pending'
        ? {
            icon: Clock,
            tone: 'text-brass bg-brass-soft border-brass/30',
            title: 'Awaiting Admin Approval',
            body: `Your email (${profile?.email}) is verified. An administrator must approve your account before full studio access is granted.`,
          }
        : {
            icon: Wrench,
            tone: 'text-brass bg-brass-soft border-brass/30',
            title: 'Scheduled Maintenance',
            body: systemConfig.maintenance_message,
          };

  const Icon = config.icon;

  return (
    <div className="min-h-screen w-screen bg-canvas text-ink flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface border border-line rounded-2xl shadow-sheet p-7 text-center">
        <div className={`w-12 h-12 rounded-2xl border mx-auto flex items-center justify-center mb-4 ${config.tone}`}>
          <Icon className="w-6 h-6" />
        </div>
        <h1 className="font-display text-2xl font-semibold text-ink">{config.title}</h1>
        <p className="text-sm text-ink-secondary mt-2 leading-relaxed">{config.body}</p>
        <div className="mt-6 flex items-center justify-center gap-2.5">
          {kind === 'pending' && (
            <button
              onClick={recheck}
              disabled={checking}
              className="px-4 py-2 rounded-xl border border-line-strong hover:bg-subtle text-xs font-semibold text-ink flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              Check Status
            </button>
          )}
          <button
            onClick={() => signOut()}
            className="px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
