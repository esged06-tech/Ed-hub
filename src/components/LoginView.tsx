import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { loginAdmin, loginCandidate, setupAdmin } from '../lib/api';
import type { AuthStatusResponse, AuthUser } from '../shared/types';

interface LoginViewProps {
  authStatus: AuthStatusResponse;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onAdminConfigured: () => void;
}

type AuthTab = 'candidate' | 'admin';

export default function LoginView({
  authStatus,
  onAuthSuccess,
  onAdminConfigured,
}: LoginViewProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>(
    authStatus.adminConfigured ? 'candidate' : 'admin'
  );

  // Candidate login state
  const [candidateId, setCandidateId] = useState('');
  const [candidatePassword, setCandidatePassword] = useState('');
  const [showCandidatePwd, setShowCandidatePwd] = useState(false);

  // Admin login / setup state
  const [adminId, setAdminId] = useState('ADMIN');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPwd, setShowAdminPwd] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleCandidateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (!candidateId.trim() || !candidatePassword) {
      setErrorMsg('Enter both your Candidate Login ID and Password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginCandidate(candidateId.trim().toUpperCase(), candidatePassword);
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!authStatus.adminConfigured) {
      if (adminPassword.length < 8) {
        setErrorMsg('Choose an admin password of at least 8 characters.');
        return;
      }
      if (adminPassword !== adminConfirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await setupAdmin(adminId.trim().toUpperCase() || 'ADMIN', adminPassword);
        onAdminConfigured();
        onAuthSuccess(res.token, res.user);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Admin setup failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!adminPassword) {
      setErrorMsg('Enter your Admin password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginAdmin(adminId.trim().toUpperCase() || 'ADMIN', adminPassword);
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid admin credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#0B0B0D] text-zinc-100">
      {/* Left Brand & Workflow Overview */}
      <aside className="lg:w-[46%] bg-[#0B0B0D] bg-[radial-gradient(ellipse_75%_55%_at_15%_10%,rgba(201,164,86,0.09),transparent)] text-zinc-100 px-8 py-12 lg:px-14 lg:py-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-zinc-800/80">
        <div>
          <div className="text-sm font-semibold tracking-wide text-[#DFBE74]">
            EduSetGo &middot; ESG EdTech
          </div>

          <h1 className="mt-8 text-3xl lg:text-4xl font-bold tracking-tight text-stone-50 leading-tight [text-wrap:balance]">
            Counsellors Lead Punching &amp; Master Spreadsheet Portal
          </h1>

          <p className="mt-4 text-base text-zinc-300 leading-relaxed max-w-lg">
            A dedicated workspace for counsellors, business development associates, and campus
            partners to submit verified student inquiries across EduSetGo and ESG EdTech.
          </p>

          <div className="mt-12 space-y-6 border-t border-zinc-800/80 pt-8 max-w-lg">
            <div>
              <h2 className="text-sm font-semibold text-stone-100">
                <span className="font-mono text-[#DFBE74] mr-1.5">01.</span>
                Candidate Login ID Access
              </h2>
              <p className="mt-1 text-sm text-zinc-400 leading-relaxed">
                Every team member signs in with a dedicated Login ID and password provisioned by
                the platform administrator.
              </p>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-stone-100">
                <span className="font-mono text-[#DFBE74] mr-1.5">02.</span>
                Dual-Brand Lead Submission &amp; Shared Feed
              </h2>
              <p className="mt-1 text-sm text-zinc-400 leading-relaxed">
                Punch inquiries under EduSetGo or ESG EdTech with automatic duplicate phone
                detection and live visibility across shared leads.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-zinc-800/80 text-xs text-zinc-400 flex flex-wrap items-center gap-3">
          <span>EduSetGo Admissions</span>
          <span aria-hidden="true" className="text-[#C9A456]/60">&middot;</span>
          <span>ESG EdTech Programs</span>
          <span aria-hidden="true" className="text-[#C9A456]/60">&middot;</span>
          <span>Excel Workbook Export</span>
        </div>
      </aside>

      {/* Right Authentication Form */}
      <main className="flex-1 flex items-center justify-center px-6 py-12 lg:px-14 bg-[#101013] bg-[radial-gradient(ellipse_65%_50%_at_90%_95%,rgba(201,164,86,0.06),transparent)]">
        <div className="w-full max-w-md bg-[#16161A] border border-zinc-800/90 shadow-[0_24px_60px_rgba(0,0,0,0.5)] rounded-xl p-8">
          {/* Role Switcher */}
          <div
            className="grid grid-cols-2 gap-1 p-1 bg-[#0D0D10] border border-zinc-800/80 rounded-lg"
            role="tablist"
            aria-label="Sign in role"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'candidate'}
              onClick={() => {
                setActiveTab('candidate');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                activeTab === 'candidate'
                  ? 'bg-[#212127] text-[#E6C77E] border-[#C9A456]/30 shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200 border-transparent'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Candidate Login</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'admin'}
              onClick={() => {
                setActiveTab('admin');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                activeTab === 'admin'
                  ? 'bg-[#212127] text-[#E6C77E] border-[#C9A456]/30 shadow-xs'
                  : 'text-zinc-400 hover:text-zinc-200 border-transparent'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Console</span>
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-5 px-3.5 py-2.5 rounded-lg bg-red-950/50 border border-red-800/70 text-sm text-red-200"
            >
              {errorMsg}
            </div>
          )}

          {activeTab === 'candidate' ? (
            <form onSubmit={handleCandidateSubmit} className="mt-6 space-y-5">
              <div>
                <h2 className="text-xl font-bold text-stone-100">Candidate Sign In</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Use your assigned Login ID and password to punch leads for EduSetGo or ESG
                  EdTech.
                </p>
              </div>

              <div>
                <label
                  htmlFor="candidate-login-id"
                  className="block text-sm font-medium text-zinc-200 mb-1.5"
                >
                  Candidate Login ID
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="candidate-login-id"
                    type="text"
                    autoComplete="username"
                    value={candidateId}
                    onChange={(e) => setCandidateId(e.target.value.toUpperCase())}
                    placeholder="e.g. ESG-101"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono uppercase bg-[#0D0D10] border border-zinc-800 rounded-lg text-stone-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#C9A456]/25 focus:border-[#C9A456]"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="candidate-password"
                  className="block text-sm font-medium text-zinc-200 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="candidate-password"
                    type={showCandidatePwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={candidatePassword}
                    onChange={(e) => setCandidatePassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#0D0D10] border border-zinc-800 rounded-lg text-stone-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#C9A456]/25 focus:border-[#C9A456]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCandidatePwd((v) => !v)}
                    aria-label={showCandidatePwd ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 p-1 cursor-pointer"
                  >
                    {showCandidatePwd ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-semibold text-[#0B0B0D] bg-[#C9A456] hover:bg-[#D7B468] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {submitting ? 'Signing in...' : 'Sign In to Lead Portal'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminSubmit} className="mt-6 space-y-5">
              <div>
                <h2 className="text-xl font-bold text-stone-100">
                  {authStatus.adminConfigured ? 'Admin Console Sign In' : 'Claim Admin Access'}
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  {authStatus.adminConfigured
                    ? 'Sign in to manage candidate accounts, review all shared leads, and export Excel spreadsheets.'
                    : 'Set your administrator password once to unlock the Master Lead Console and start creating candidate IDs.'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="admin-login-id"
                  className="block text-sm font-medium text-zinc-200 mb-1.5"
                >
                  Admin ID
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-login-id"
                    type="text"
                    autoComplete="username"
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value.toUpperCase())}
                    placeholder="ADMIN"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono uppercase bg-[#0D0D10] border border-zinc-800 rounded-lg text-stone-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#C9A456]/25 focus:border-[#C9A456]"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-sm font-medium text-zinc-200 mb-1.5"
                >
                  {authStatus.adminConfigured ? 'Admin Password' : 'Create Admin Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-password"
                    type={showAdminPwd ? 'text' : 'password'}
                    autoComplete={authStatus.adminConfigured ? 'current-password' : 'new-password'}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder={
                      authStatus.adminConfigured ? 'Enter admin password' : 'Minimum 8 characters'
                    }
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#0D0D10] border border-zinc-800 rounded-lg text-stone-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#C9A456]/25 focus:border-[#C9A456]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPwd((v) => !v)}
                    aria-label={showAdminPwd ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 p-1 cursor-pointer"
                  >
                    {showAdminPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {!authStatus.adminConfigured && (
                <div>
                  <label
                    htmlFor="admin-confirm-password"
                    className="block text-sm font-medium text-zinc-200 mb-1.5"
                  >
                    Confirm Admin Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-confirm-password"
                      type={showAdminPwd ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={adminConfirmPassword}
                      onChange={(e) => setAdminConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#0D0D10] border border-zinc-800 rounded-lg text-stone-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#C9A456]/25 focus:border-[#C9A456]"
                      required
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-semibold text-[#EAD196] bg-[#222228] hover:bg-[#2C2C34] border border-[#C9A456]/40 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {submitting
                  ? 'Verifying...'
                  : authStatus.adminConfigured
                    ? 'Sign In as Admin'
                    : 'Set Password & Open Admin Console'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
