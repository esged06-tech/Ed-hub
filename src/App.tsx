import { useEffect, useState } from 'react';
import LoginView from './components/LoginView';
import LeadsWorkspace from './components/LeadsWorkspace';
import { getAuthStatus } from './lib/api';
import type { AuthStatusResponse, AuthUser } from './shared/types';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [statusError, setStatusError] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    getAuthStatus()
      .then((res) => {
        if (active) setAuthStatus(res);
      })
      .catch((err) => {
        if (active) {
          setStatusError(
            err instanceof Error ? err.message : 'Unable to connect to the server.'
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (statusError) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#16161A] border border-zinc-800 shadow-[0_20px_50px_rgba(0,0,0,0.45)] rounded-xl p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-stone-100">Connection Error</h1>
          <p className="text-sm text-zinc-400">{statusError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-sm font-semibold text-[#0B0B0D] bg-[#C9A456] hover:bg-[#D7B468] rounded-lg transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] flex items-center justify-center p-6">
        <div className="text-sm text-zinc-400">Loading EduSetGo &amp; ESG EdTech Lead Hub...</div>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <LoginView
        authStatus={authStatus}
        onAuthSuccess={(newToken, authUser) => {
          setToken(newToken);
          setUser(authUser);
        }}
        onAdminConfigured={() => {
          setAuthStatus((prev) => (prev ? { ...prev, adminConfigured: true } : prev));
        }}
      />
    );
  }

  return (
    <LeadsWorkspace
      token={token}
      user={user}
      onSignOut={() => {
        setToken(null);
        setUser(null);
      }}
      onUnauthorized={() => {
        setToken(null);
        setUser(null);
      }}
    />
  );
}
