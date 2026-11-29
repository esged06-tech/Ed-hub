import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import { fetchNotifications, sendTestNotificationEmail } from '../lib/api';
import type {
  NotificationDeliveryStatus,
  NotificationsOverviewResponse,
} from '../shared/types';

interface EmailAlertsPanelProps {
  token: string;
  onUnauthorized: () => void;
}

function DeliveryStatusBadge({ status }: { status: NotificationDeliveryStatus }) {
  if (status === 'Sent') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border bg-emerald-50 text-emerald-800 border-emerald-200 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Sent</span>
      </span>
    );
  }
  if (status === 'Failed') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border bg-red-50 text-red-800 border-red-200 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Failed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border bg-amber-50 text-amber-800 border-amber-200 whitespace-nowrap">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>SMTP Not Configured</span>
    </span>
  );
}

export default function EmailAlertsPanel({
  token,
  onUnauthorized,
}: EmailAlertsPanelProps) {
  const [data, setData] = useState<NotificationsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingTest, setSendingTest] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchNotifications(token);
      setData(res);
    } catch (err) {
      if (err instanceof Error && 'status' in err && (err as { status: number }).status === 401) {
        onUnauthorized();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load email alert logs.');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function handleSendTest() {
    setSendingTest(true);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const res = await sendTestNotificationEmail(token);
      if (res.log.status === 'Sent') {
        setFeedbackMsg(`Test email delivered to ${res.log.recipientEmail}.`);
      } else if (res.log.status === 'SMTP Not Configured') {
        setFeedbackMsg(
          'Alert logged. Add SMTP_USER and SMTP_PASS in Settings -> Secrets to deliver real emails.'
        );
      } else {
        setErrorMsg(`Delivery failed: ${res.log.detail}`);
      }
      await loadNotifications();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send test email.');
    } finally {
      setSendingTest(false);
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

      {feedbackMsg && (
        <div
          role="status"
          className="px-4 py-3 rounded-lg bg-slate-900 text-white text-sm flex items-center justify-between"
        >
          <span>{feedbackMsg}</span>
          <button
            type="button"
            onClick={() => setFeedbackMsg('')}
            className="text-xs text-slate-300 hover:text-white ml-4 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Email Alert Overview Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#9A7428]" />
              <h2 className="text-base font-bold text-slate-900">
                Automated New Lead Email Alerts
              </h2>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Every time a candidate punches a new EduSetGo or ESG EdTech lead, an email
              containing the student&apos;s full contact details is sent automatically.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={sendingTest || loading}
              onClick={() => void handleSendTest()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-[#F4E1B2] bg-[#141418] hover:bg-[#24242B] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingTest ? 'Sending...' : 'Send Test Email'}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadNotifications()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Alert Recipient Email</dt>
            <dd className="font-mono font-semibold text-slate-900 mt-1">
              {data?.recipientEmail || 'edusetgo06@gmail.com'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">SMTP Mail Server</dt>
            <dd className="font-mono text-slate-800 mt-1">
              {data ? `${data.smtpHost}:${data.smtpPort}` : 'smtp.gmail.com:465'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Delivery Configuration</dt>
            <dd className="mt-1">
              {data?.smtpConfigured ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>SMTP Ready</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                  <span>SMTP Secrets Required</span>
                </span>
              )}
            </dd>
          </div>
        </dl>

        {data && !data.smtpConfigured && (
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1.5">
            <div className="font-semibold">
              Connect Gmail SMTP to deliver live emails to {data.recipientEmail}
            </div>
            <p className="text-amber-900 leading-relaxed">
              In AI Studio, open <strong>Settings &rarr; Secrets</strong> and add{' '}
              <code className="font-mono bg-white px-1 py-0.5 rounded border border-amber-200">
                SMTP_USER
              </code>{' '}
              (your Gmail address, e.g.{' '}
              <span className="font-mono">edusetgo06@gmail.com</span>) and{' '}
              <code className="font-mono bg-white px-1 py-0.5 rounded border border-amber-200">
                SMTP_PASS
              </code>{' '}
              (a 16-character Google App Password from Google Account &rarr; Security &rarr; App
              passwords). Once saved, click <strong>Send Test Email</strong> above to verify.
            </p>
          </div>
        )}
      </section>

      {/* Delivery Logs Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Email Alert Delivery Log</h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {data ? data.logs.length : 0} recent alert{' '}
              {data?.logs.length === 1 ? 'record' : 'records'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Timestamp</th>
                <th className="py-3 px-4 whitespace-nowrap">Lead ID</th>
                <th className="py-3 px-4 whitespace-nowrap">Brand</th>
                <th className="py-3 px-4 whitespace-nowrap">Student</th>
                <th className="py-3 px-4 whitespace-nowrap">Punched By</th>
                <th className="py-3 px-4 whitespace-nowrap">Recipient</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 whitespace-nowrap">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {loading && !data ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx} className="h-11">
                    <td colSpan={8} className="px-4 py-2.5">
                      <div className="h-4 bg-slate-100 rounded w-full animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : !data || data.logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-sm text-slate-500">
                    No email alerts have been triggered yet. Alerts appear here automatically
                    whenever a candidate punches a new lead.
                  </td>
                </tr>
              ) : (
                data.logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-800 whitespace-nowrap">
                      {log.leadCode}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {log.brand}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 whitespace-nowrap">
                      {log.studentName}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {log.punchedByLoginId}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {log.recipientEmail}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <DeliveryStatusBadge status={log.status} />
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-[260px] truncate" title={log.detail}>
                      {log.detail}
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
