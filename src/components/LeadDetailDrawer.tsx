import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { deleteLead, updateLead } from '../lib/api';
import { BRAND_OPTIONS, PRIORITY_OPTIONS, STATUS_OPTIONS } from '../shared/types';
import type {
  Brand,
  CandidateSummary,
  LeadPriority,
  LeadRecord,
  LeadStatus,
  UserRole,
} from '../shared/types';
import LeadStatusBadge from './LeadStatusBadge';

interface LeadDetailDrawerProps {
  token: string;
  lead: LeadRecord;
  role: UserRole;
  candidates?: CandidateSummary[];
  onClose: () => void;
  onUpdated: (lead: LeadRecord) => void;
  onDeleted: (leadId: number) => void;
}

export default function LeadDetailDrawer({
  token,
  lead,
  role,
  candidates = [],
  onClose,
  onUpdated,
  onDeleted,
}: LeadDetailDrawerProps) {
  const isAdmin = role === 'admin';
  const canCandidateEdit = !isAdmin && lead.isMine && lead.status === 'New';

  const [brand, setBrand] = useState<Brand>(lead.brand);
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [priority, setPriority] = useState<LeadPriority>(lead.priority);
  const [course, setCourse] = useState(lead.course);
  const [city, setCity] = useState(lead.city);
  const [assignedToId, setAssignedToId] = useState<string>(
    lead.assignedToId > 0 ? String(lead.assignedToId) : ''
  );
  const [adminRemarks, setAdminRemarks] = useState(lead.adminRemarks);
  const [candidateRemarks, setCandidateRemarks] = useState(lead.candidateRemarks);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    try {
      const payload = isAdmin
        ? {
            brand,
            status,
            priority,
            course,
            city,
            adminRemarks,
            assignedToId: assignedToId ? Number(assignedToId) : null,
          }
        : { priority, course, city, candidateRemarks };
      const res = await updateLead(token, lead.id, payload);
      onUpdated(res.lead);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update lead.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setErrorMsg('');
    setDeleting(true);
    try {
      await deleteLead(token, lead.id);
      onDeleted(lead.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete lead.');
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-lead-title"
    >
      <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <div className="text-xs font-mono text-slate-500">
              {lead.leadCode} &middot; {lead.brand}
            </div>
            <h2 id="drawer-lead-title" className="text-lg font-bold text-slate-900 mt-0.5">
              {lead.studentName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lead details"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
            >
              {errorMsg}
            </div>
          )}

          {/* Static Contact & Attribution Metadata */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 py-4 border-b border-slate-200 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Mobile Number</dt>
              <dd className="font-mono text-slate-900 mt-0.5 tabular-nums">{lead.phone}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Email</dt>
              <dd className="text-slate-900 mt-0.5 truncate">{lead.email || 'Not provided'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Qualification</dt>
              <dd className="text-slate-900 mt-0.5">{lead.qualification || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Lead Source</dt>
              <dd className="text-slate-900 mt-0.5">{lead.source}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Punched By</dt>
              <dd className="text-slate-900 mt-0.5">
                {lead.punchedByName}{' '}
                <span className="font-mono text-xs text-slate-500">
                  ({lead.punchedByLoginId})
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Submitted On</dt>
              <dd className="font-mono text-xs text-slate-700 mt-1 tabular-nums">
                {new Date(lead.createdAt).toLocaleString()}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-slate-500">Assigned Counsellor</dt>
              <dd className="text-slate-900 mt-0.5">
                {lead.assignedToId > 0 ? (
                  <>
                    {lead.assignedToName}{' '}
                    <span className="font-mono text-xs text-slate-500">
                      ({lead.assignedToLoginId})
                    </span>
                  </>
                ) : (
                  <span className="text-slate-500">Unassigned</span>
                )}
              </dd>
            </div>
          </dl>

          {/* Editable Status / Brand / Assignment / Priority */}
          {isAdmin ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="drawer-status"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Lead Status
                  </label>
                  <select
                    id="drawer-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as LeadStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="drawer-brand"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Brand Vertical
                  </label>
                  <select
                    id="drawer-brand"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value as Brand)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
                  >
                    {BRAND_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="drawer-assigned-counsellor"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Assign to Counsellor
                </label>
                <select
                  id="drawer-assigned-counsellor"
                  value={assignedToId}
                  onChange={(e) => setAssignedToId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
                >
                  <option value="">Unassigned</option>
                  {candidates
                    .filter((c) => c.isActive || c.id === lead.assignedToId)
                    .map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.loginId} - {c.fullName}
                        {!c.isActive ? ' (Deactivated)' : ''}
                      </option>
                    ))}
                </select>
              </div>
            </>
          ) : (
            <div className="text-sm">
              <span className="text-xs text-slate-500 block mb-1.5">Current Status</span>
              <LeadStatusBadge status={lead.status} />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="drawer-course"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Course / Program
              </label>
              <input
                id="drawer-course"
                type="text"
                disabled={!isAdmin && !canCandidateEdit}
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              />
            </div>

            <div>
              <label
                htmlFor="drawer-city"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                City / State
              </label>
              <input
                id="drawer-city"
                type="text"
                disabled={!isAdmin && !canCandidateEdit}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="drawer-priority"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Priority
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {PRIORITY_OPTIONS.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={!isAdmin && !canCandidateEdit}
                  onClick={() => setPriority(p)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer disabled:cursor-default ${
                    priority === p
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="drawer-candidate-remarks"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Candidate Remarks
            </label>
            <textarea
              id="drawer-candidate-remarks"
              rows={3}
              disabled={!canCandidateEdit}
              value={candidateRemarks}
              onChange={(e) => setCandidateRemarks(e.target.value)}
              placeholder="No remarks added"
              className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
            />
          </div>

          <div>
            <label
              htmlFor="drawer-admin-remarks"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Admin Counselling Feedback
            </label>
            <textarea
              id="drawer-admin-remarks"
              rows={3}
              disabled={!isAdmin}
              value={adminRemarks}
              onChange={(e) => setAdminRemarks(e.target.value)}
              placeholder={isAdmin ? 'Add follow-up notes or disposition...' : 'No feedback yet'}
              className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
            />
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            {isAdmin ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Lead</span>
                </button>
              )
            ) : (
              <span className="text-xs text-slate-500">
                {canCandidateEdit
                  ? 'Editable while status is New'
                  : lead.isMine
                    ? 'Locked while under Admin review'
                    : 'Read-only shared lead'}
              </span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Close
              </button>
              {(isAdmin || canCandidateEdit) && (
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-[#F4E1B2] bg-[#141418] hover:bg-[#24242B] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
