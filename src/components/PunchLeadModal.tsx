import React, { useState } from 'react';
import { X } from 'lucide-react';
import { createLead } from '../lib/api';
import {
  BRAND_OPTIONS,
  COURSE_SUGGESTIONS,
  PRIORITY_OPTIONS,
  QUALIFICATION_OPTIONS,
  SOURCE_OPTIONS,
} from '../shared/types';
import type { Brand, LeadPriority, LeadRecord } from '../shared/types';

interface PunchLeadModalProps {
  token: string;
  defaultBrand?: Brand;
  onClose: () => void;
  onCreated: (lead: LeadRecord) => void;
}

export default function PunchLeadModal({
  token,
  defaultBrand = 'EduSetGo',
  onClose,
  onCreated,
}: PunchLeadModalProps) {
  const [brand, setBrand] = useState<Brand>(defaultBrand);
  const [studentName, setStudentName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [course, setCourse] = useState('');
  const [qualification, setQualification] = useState(QUALIFICATION_OPTIONS[1]);
  const [city, setCity] = useState('');
  const [source, setSource] = useState(SOURCE_OPTIONS[0]);
  const [priority, setPriority] = useState<LeadPriority>('Warm');
  const [candidateRemarks, setCandidateRemarks] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);

    try {
      const res = await createLead(token, {
        brand,
        studentName,
        phone,
        email,
        course,
        qualification,
        city,
        source,
        priority,
        candidateRemarks,
      });
      onCreated(res.lead);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit lead.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="punch-lead-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-lg max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="punch-lead-title" className="text-lg font-bold text-slate-900">
              Punch New Lead
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Submit a verified inquiry for EduSetGo or ESG EdTech.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
            >
              {errorMsg}
            </div>
          )}

          {/* Brand Segmented Selector */}
          <div>
            <span className="block text-sm font-medium text-slate-700 mb-1.5">
              Target Brand Vertical *
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
              {BRAND_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setBrand(option)}
                  className={`py-2 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    brand === option
                      ? 'bg-white text-[#8A6720] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="lead-student-name"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Student / Prospect Full Name *
              </label>
              <input
                id="lead-student-name"
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="lead-phone"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Mobile Number *
              </label>
              <input
                id="lead-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +91 9876543210"
                className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="lead-email"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Email Address
              </label>
              <input
                id="lead-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              />
            </div>

            <div>
              <label
                htmlFor="lead-city"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                City / State
              </label>
              <input
                id="lead-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bengaluru, KA"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              />
            </div>
          </div>

          {/* Course / Program */}
          <div>
            <label
              htmlFor="lead-course"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Course / Program Interested In *
            </label>
            <input
              id="lead-course"
              type="text"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder={`Enter ${brand} program or pick a common option below`}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              required
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {COURSE_SUGGESTIONS[brand].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setCourse(suggestion)}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                    course === suggestion
                      ? 'bg-amber-50 border-amber-300 text-amber-900 font-medium'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="lead-qualification"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Qualification
              </label>
              <select
                id="lead-qualification"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              >
                {QUALIFICATION_OPTIONS.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lead-source"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Lead Source
              </label>
              <select
                id="lead-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
              >
                {SOURCE_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-700 mb-1">
                Priority Level
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {PRIORITY_OPTIONS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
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
          </div>

          <div>
            <label
              htmlFor="lead-remarks"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Counsellor Notes / Remarks
            </label>
            <textarea
              id="lead-remarks"
              rows={3}
              value={candidateRemarks}
              onChange={(e) => setCandidateRemarks(e.target.value)}
              placeholder="Preferred callback time, budget context, or specific questions from the prospect..."
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428] resize-none"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-[#F4E1B2] bg-[#141418] hover:bg-[#24242B] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting ? 'Submitting Lead...' : `Submit ${brand} Lead`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
