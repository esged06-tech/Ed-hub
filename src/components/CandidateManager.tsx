import React, { useState } from 'react';
import { Check, Copy, KeyRound, Plus, RefreshCw, Trash2, UserX, UserCheck } from 'lucide-react';
import { createCandidate, deleteCandidate, updateCandidate } from '../lib/api';
import type { CandidateSummary } from '../shared/types';

interface CandidateManagerProps {
  token: string;
  candidates: CandidateSummary[];
  loading: boolean;
  onRefresh: () => void;
}

function generateRandomPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default function CandidateManager({
  token,
  candidates,
  loading,
  onRefresh,
}: CandidateManagerProps) {
  const [loginId, setLoginId] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Outreach & Counseling');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [issuedCredentials, setIssuedCredentials] = useState<{
    loginId: string;
    password: string;
    fullName: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const [resetTarget, setResetTarget] = useState<CandidateSummary | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setCreating(true);
    try {
      const normalizedId = loginId.trim().toUpperCase();
      await createCandidate(token, {
        loginId: normalizedId,
        fullName: fullName.trim(),
        department: department.trim(),
        phone: phone.trim(),
        password,
      });
      setIssuedCredentials({
        loginId: normalizedId,
        password,
        fullName: fullName.trim(),
      });
      setCopiedCreds(false);
      setLoginId('');
      setFullName('');
      setPhone('');
      setPassword('');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create candidate.');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(candidate: CandidateSummary) {
    setErrorMsg('');
    try {
      await updateCandidate(token, candidate.id, { isActive: !candidate.isActive });
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update candidate status.');
    }
  }

  async function handleDelete(candidate: CandidateSummary) {
    setErrorMsg('');
    try {
      await deleteCandidate(token, candidate.id);
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete candidate.');
    }
  }

  async function handleResetPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setErrorMsg('');
    setResetSaving(true);
    try {
      await updateCandidate(token, resetTarget.id, { password: resetPassword });
      setIssuedCredentials({
        loginId: resetTarget.loginId,
        password: resetPassword,
        fullName: resetTarget.fullName,
      });
      setCopiedCreds(false);
      setResetTarget(null);
      setResetPassword('');
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setResetSaving(false);
    }
  }

  async function handleCopyCredentials() {
    if (!issuedCredentials) return;
    const text = `EduSetGo & ESG EdTech Lead Portal\nCandidate Name: ${issuedCredentials.fullName}\nLogin ID: ${issuedCredentials.loginId}\nPassword: ${issuedCredentials.password}\nPortal URL: ${window.location.origin}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
    } catch {
      // ignore clipboard failures
    }
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {issuedCredentials && (
        <div className="px-5 py-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm text-emerald-950">
            <div className="font-semibold">
              Credentials ready for {issuedCredentials.fullName}
            </div>
            <div className="mt-1 font-mono text-xs text-emerald-800">
              Login ID: {issuedCredentials.loginId} &middot; Password: {issuedCredentials.password}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCredentials}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
            >
              {copiedCreds ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCreds ? 'Copied' : 'Copy Login Details'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIssuedCredentials(null)}
              className="px-3 py-2 text-xs font-medium text-emerald-800 hover:text-emerald-950 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Create Candidate Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Provision Candidate Login ID</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Create a unique Login ID and password so a team member can sign in and punch leads.
          </p>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
          <div>
            <label
              htmlFor="cand-login-id"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Login ID *
            </label>
            <input
              id="cand-login-id"
              type="text"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value.toUpperCase())}
              placeholder="ESG-101"
              className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="cand-full-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Full Name *
            </label>
            <input
              id="cand-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Riya Verma"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="cand-dept"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Team / Region
            </label>
            <input
              id="cand-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="North Outreach"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
            />
          </div>

          <div>
            <label
              htmlFor="cand-phone"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Contact Phone
            </label>
            <input
              id="cand-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98..."
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="cand-pwd" className="block text-xs font-medium text-slate-700">
                Password *
              </label>
              <button
                type="button"
                onClick={() => setPassword(generateRandomPassword())}
                className="text-xs text-[#8A6720] hover:underline cursor-pointer"
              >
                Generate
              </button>
            </div>
            <input
              id="cand-pwd"
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 chars"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              required
            />
          </div>

          <div>
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#F4E1B2] bg-[#141418] hover:bg-[#24242B] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{creating ? 'Adding...' : 'Create ID'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Reset Password Inline Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleResetPasswordSubmit}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-lg"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Reset Password for {resetTarget.fullName}
              </h3>
              <p className="text-xs font-mono text-slate-500 mt-0.5">
                Login ID: {resetTarget.loginId}
              </p>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="reset-pwd-input" className="text-sm font-medium text-slate-700">
                  New Password
                </label>
                <button
                  type="button"
                  onClick={() => setResetPassword(generateRandomPassword())}
                  className="text-xs text-[#8A6720] hover:underline cursor-pointer"
                >
                  Generate Strong Password
                </button>
              </div>
              <input
                id="reset-pwd-input"
                type="text"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  setResetPassword('');
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetSaving}
                className="px-4 py-2 text-sm font-semibold text-[#F4E1B2] bg-[#141418] hover:bg-[#24242B] rounded-lg cursor-pointer"
              >
                {resetSaving ? 'Updating...' : 'Save Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Candidate Directory Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Candidate Accounts Directory</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {candidates.length} registered {candidates.length === 1 ? 'account' : 'accounts'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Login ID</th>
                <th className="py-3 px-4">Candidate</th>
                <th className="py-3 px-4">Team / Phone</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Assigned</th>
                <th className="py-3 px-4 text-right">EduSetGo</th>
                <th className="py-3 px-4 text-right">ESG EdTech</th>
                <th className="py-3 px-4 text-right">Enrolled</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading && candidates.length === 0 ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx} className="h-11">
                    <td colSpan={10} className="px-4 py-3">
                      <div className="h-4 bg-slate-100 rounded w-full animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : candidates.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-12 text-center text-sm text-slate-500">
                    No candidate accounts created yet. Use the form above to provision your first
                    Candidate Login ID.
                  </td>
                </tr>
              ) : (
                candidates.map((cand) => (
                  <tr key={cand.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {cand.loginId}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {cand.fullName}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      <span>{cand.department}</span>
                      {cand.phone && (
                        <>
                          <span aria-hidden="true"> &middot; </span>
                          <span className="font-mono">{cand.phone}</span>
                        </>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {cand.totalLeads}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#8A6720]">
                      {cand.assignedLeads ?? 0}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {cand.edusetgoLeads}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {cand.esgEdtechLeads}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {cand.enrolledLeads}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span className={cand.isActive ? 'text-emerald-700' : 'text-red-700'}>
                        {cand.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(cand);
                            setResetPassword('');
                          }}
                          title="Reset Password"
                          className="p-1.5 text-slate-500 hover:text-[#8A6720] hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(cand)}
                          title={cand.isActive ? 'Deactivate Account' : 'Activate Account'}
                          className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                        >
                          {cand.isActive ? (
                            <UserX className="w-4 h-4" />
                          ) : (
                            <UserCheck className="w-4 h-4" />
                          )}
                        </button>
                        {cand.totalLeads === 0 && (
                          <button
                            type="button"
                            onClick={() => handleDelete(cand)}
                            title="Delete Account"
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
