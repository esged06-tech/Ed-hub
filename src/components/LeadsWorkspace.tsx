import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  LogOut,
  Mail,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  bulkAssignLeads,
  bulkUpdateLeadStatus,
  downloadLeadsSpreadsheet,
  fetchCandidates,
  fetchLeads,
  updateLead,
} from '../lib/api';
import type { LeadFilters } from '../lib/api';
import { BRAND_OPTIONS, STATUS_OPTIONS } from '../shared/types';
import type {
  AuthUser,
  Brand,
  CandidateSummary,
  LeadRecord,
  LeadStats,
  LeadStatus,
} from '../shared/types';
import CandidateAnalyticsPanel from './CandidateAnalyticsPanel';
import CandidateManager from './CandidateManager';
import EmailAlertsPanel from './EmailAlertsPanel';
import LeadDetailDrawer from './LeadDetailDrawer';
import LeadStatusBadge from './LeadStatusBadge';
import PunchLeadModal from './PunchLeadModal';

interface LeadsWorkspaceProps {
  token: string;
  user: AuthUser;
  onSignOut: () => void;
  onUnauthorized: () => void;
}

type NavSection = 'all' | 'mine' | 'edusetgo' | 'esg-edtech' | 'candidates' | 'alerts';

const INITIAL_STATS: LeadStats = {
  total: 0,
  edusetgo: 0,
  esgEdtech: 0,
  enrolled: 0,
  newToday: 0,
  mine: 0,
};

function priorityTextClass(priority: string): string {
  switch (priority) {
    case 'Hot':
      return 'text-red-700 font-semibold';
    case 'Warm':
      return 'text-amber-700 font-medium';
    default:
      return 'text-slate-600';
  }
}

export default function LeadsWorkspace({
  token,
  user,
  onSignOut,
  onUnauthorized,
}: LeadsWorkspaceProps) {
  const isAdmin = user.role === 'admin';

  const [navSection, setNavSection] = useState<NavSection>(isAdmin ? 'all' : 'mine');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState<Brand | ''>('');
  const [statusFilter, setStatusFilter] = useState<LeadStatus | ''>('');
  const [candidateFilter, setCandidateFilter] = useState('');
  const [assignedFilter, setAssignedFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Data
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [stats, setStats] = useState<LeadStats>(INITIAL_STATS);
  const [loadingLeads, setLoadingLeads] = useState(true);
  const [leadsError, setLeadsError] = useState('');

  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);

  // Interactions
  const [punchModalOpen, setPunchModalOpen] = useState(false);
  const [punchDefaultBrand, setPunchDefaultBrand] = useState<Brand>('EduSetGo');
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkStatus, setBulkStatus] = useState<LeadStatus>('Contacted');
  const [bulkAssignId, setBulkAssignId] = useState<string>('');
  const [exporting, setExporting] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const serverFilters: LeadFilters = useMemo(() => {
    const scope = !isAdmin || navSection === 'mine' ? 'mine' : 'all';
    const effectiveBrand =
      navSection === 'edusetgo'
        ? 'EduSetGo'
        : navSection === 'esg-edtech'
          ? 'ESG EdTech'
          : brandFilter;

    return {
      brand: effectiveBrand,
      status: statusFilter,
      candidateId: isAdmin ? candidateFilter : '',
      assignedToId: isAdmin ? assignedFilter : '',
      scope,
      from: fromDate,
      to: toDate,
    };
  }, [
    navSection,
    brandFilter,
    statusFilter,
    candidateFilter,
    assignedFilter,
    fromDate,
    toDate,
    isAdmin,
  ]);

  const filteredLeads = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return leads;

    const terms = query.split(/\s+/).filter(Boolean);
    return leads.filter((lead) => {
      const searchable = [
        lead.punchedByName,
        lead.punchedByLoginId,
        lead.assignedToName,
        lead.assignedToLoginId,
        lead.status,
        lead.studentName,
        lead.phone,
        lead.email,
        lead.city,
        lead.leadCode,
        lead.course,
      ]
        .join(' ')
        .toLowerCase();

      return terms.every((term) => searchable.includes(term));
    });
  }, [leads, search]);

  const loadLeads = useCallback(async () => {
    setLoadingLeads(true);
    setLeadsError('');
    try {
      const res = await fetchLeads(token, serverFilters);
      setLeads(res.leads);
      setStats(res.stats);
      setSelectedIds([]);
    } catch (err) {
      if (err instanceof Error && 'status' in err && (err as { status: number }).status === 401) {
        onUnauthorized();
        return;
      }
      setLeadsError(err instanceof Error ? err.message : 'Unable to load leads.');
    } finally {
      setLoadingLeads(false);
    }
  }, [token, serverFilters, onUnauthorized]);

  const loadCandidates = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingCandidates(true);
    try {
      const res = await fetchCandidates(token);
      setCandidates(res.candidates);
    } catch (err) {
      if (err instanceof Error && 'status' in err && (err as { status: number }).status === 401) {
        onUnauthorized();
      }
    } finally {
      setLoadingCandidates(false);
    }
  }, [token, isAdmin, onUnauthorized]);

  useEffect(() => {
    if (navSection !== 'candidates' && navSection !== 'alerts') {
      void loadLeads();
    }
  }, [navSection, loadLeads]);

  useEffect(() => {
    if (isAdmin) {
      void loadCandidates();
    }
  }, [isAdmin, loadCandidates]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(''), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [exportMenuOpen]);

  function handleSelectNav(section: NavSection) {
    setNavSection(section);
    setMobileNavOpen(false);
    if (section === 'edusetgo') setBrandFilter('EduSetGo');
    else if (section === 'esg-edtech') setBrandFilter('ESG EdTech');
    else if (section === 'all' || section === 'mine') setBrandFilter('');
  }

  function resetAllFilters() {
    setSearch('');
    setBrandFilter(
      navSection === 'edusetgo'
        ? 'EduSetGo'
        : navSection === 'esg-edtech'
          ? 'ESG EdTech'
          : ''
    );
    setStatusFilter('');
    setCandidateFilter('');
    setAssignedFilter('');
    setFromDate('');
    setToDate('');
  }

  async function handleExport(format: 'xlsx' | 'csv') {
    setExportMenuOpen(false);
    setExporting(true);
    setLeadsError('');
    try {
      await downloadLeadsSpreadsheet(
        token,
        { ...serverFilters, search: search.trim() },
        format
      );
      setToastMsg(
        `Downloaded ${filteredLeads.length} filtered ${
          filteredLeads.length === 1 ? 'lead' : 'leads'
        } as ${format.toUpperCase()}.`
      );
    } catch (err) {
      setLeadsError(err instanceof Error ? err.message : 'Spreadsheet export failed.');
    } finally {
      setExporting(false);
    }
  }

  async function handleInlineStatusChange(leadId: number, newStatus: LeadStatus) {
    try {
      const res = await updateLead(token, leadId, { status: newStatus });
      setLeads((prev) => prev.map((item) => (item.id === leadId ? res.lead : item)));
      void loadLeads();
    } catch (err) {
      setLeadsError(err instanceof Error ? err.message : 'Unable to update status.');
    }
  }

  async function handleInlineAssignChange(leadId: number, targetCounsellorId: string) {
    setLeadsError('');
    try {
      const assignedToId = targetCounsellorId ? Number(targetCounsellorId) : null;
      const res = await updateLead(token, leadId, { assignedToId });
      setLeads((prev) => prev.map((item) => (item.id === leadId ? res.lead : item)));
      setToastMsg(
        res.lead.assignedToId > 0
          ? `Assigned ${res.lead.leadCode} to ${res.lead.assignedToName} (${res.lead.assignedToLoginId}).`
          : `Removed counsellor assignment from ${res.lead.leadCode}.`
      );
      void loadLeads();
      void loadCandidates();
    } catch (err) {
      setLeadsError(err instanceof Error ? err.message : 'Unable to assign lead.');
    }
  }

  async function handleBulkStatusApply() {
    if (selectedIds.length === 0) return;
    try {
      await bulkUpdateLeadStatus(token, selectedIds, bulkStatus);
      setToastMsg(`Updated ${selectedIds.length} leads to ${bulkStatus}.`);
      await loadLeads();
    } catch (err) {
      setLeadsError(err instanceof Error ? err.message : 'Bulk update failed.');
    }
  }

  async function handleBulkAssignApply() {
    if (selectedIds.length === 0) return;
    setLeadsError('');
    try {
      const assignedToId = bulkAssignId ? Number(bulkAssignId) : null;
      const res = await bulkAssignLeads(token, selectedIds, assignedToId);
      setToastMsg(
        res.assignedToId > 0
          ? `Assigned ${res.updatedCount} ${res.updatedCount === 1 ? 'lead' : 'leads'} to ${res.assignedToName} (${res.assignedToLoginId}).`
          : `Cleared assignment on ${res.updatedCount} ${res.updatedCount === 1 ? 'lead' : 'leads'}.`
      );
      await loadLeads();
      void loadCandidates();
    } catch (err) {
      setLeadsError(err instanceof Error ? err.message : 'Bulk assignment failed.');
    }
  }

  function toggleRowSelection(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAll() {
    if (selectedIds.length === filteredLeads.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredLeads.map((l) => l.id));
    }
  }

  const breadcrumbLabel =
    navSection === 'candidates'
      ? 'Candidate Accounts'
      : navSection === 'alerts'
        ? 'Email Alerts'
        : navSection === 'mine'
          ? 'My Punched Leads'
          : navSection === 'edusetgo'
            ? 'EduSetGo Leads'
            : navSection === 'esg-edtech'
              ? 'ESG EdTech Leads'
              : 'All Shared Leads';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#0B0B0D] via-[#121215] to-[#09090B] text-zinc-100">
      {/* Brand Wordmark */}
      <div className="h-16 px-6 flex items-center justify-between border-b border-zinc-800/80 shrink-0">
        <span className="text-base font-bold tracking-tight text-stone-100 whitespace-nowrap">
          EduSetGo <span className="text-[#DFBE74]">&middot;</span> ESG
        </span>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-zinc-400 hover:text-white cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Sidebar Actions & Nav */}
      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div className="px-2">
          <button
            type="button"
            onClick={() => {
              setPunchDefaultBrand(
                navSection === 'esg-edtech' ? 'ESG EdTech' : 'EduSetGo'
              );
              setPunchModalOpen(true);
              setMobileNavOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0B0B0D] bg-[#C9A456] hover:bg-[#D7B468] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Punch New Lead</span>
          </button>
        </div>

        <nav className="space-y-1" aria-label="Workspace views">
          {isAdmin ? (
            <button
              type="button"
              onClick={() => handleSelectNav('all')}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer border ${
                navSection === 'all'
                  ? 'bg-[#1D1D22] text-[#EAD196] border-[#C9A456]/25'
                  : 'text-zinc-300 hover:text-white hover:bg-zinc-800/60 border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <LayoutGrid className="w-4 h-4 text-zinc-400" />
                <span>All Shared Leads</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-zinc-400">
                {stats.total}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSelectNav('mine')}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer border ${
                navSection === 'mine'
                  ? 'bg-[#1D1D22] text-[#EAD196] border-[#C9A456]/25'
                  : 'text-zinc-300 hover:text-white hover:bg-zinc-800/60 border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <LayoutGrid className="w-4 h-4 text-zinc-400" />
                <span>My Punched Leads</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-zinc-400">
                {stats.mine}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSelectNav('edusetgo')}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer border ${
              navSection === 'edusetgo'
                ? 'bg-[#1D1D22] text-[#EAD196] border-[#C9A456]/25'
                : 'text-zinc-300 hover:text-white hover:bg-zinc-800/60 border-transparent'
            }`}
          >
            <span>EduSetGo Vertical</span>
            <span className="font-mono text-xs tabular-nums text-zinc-400">
              {stats.edusetgo}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectNav('esg-edtech')}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer border ${
              navSection === 'esg-edtech'
                ? 'bg-[#1D1D22] text-[#EAD196] border-[#C9A456]/25'
                : 'text-zinc-300 hover:text-white hover:bg-zinc-800/60 border-transparent'
            }`}
          >
            <span>ESG EdTech Vertical</span>
            <span className="font-mono text-xs tabular-nums text-zinc-400">
              {stats.esgEdtech}
            </span>
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => handleSelectNav('candidates')}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer border ${
                  navSection === 'candidates'
                    ? 'bg-[#1D1D22] text-[#EAD196] border-[#C9A456]/25'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-800/60 border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-zinc-400" />
                  <span>Candidate Accounts</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-zinc-400">
                  {candidates.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectNav('alerts')}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer border ${
                  navSection === 'alerts'
                    ? 'bg-[#1D1D22] text-[#EAD196] border-[#C9A456]/25'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-800/60 border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-zinc-400" />
                  <span>Email Alerts</span>
                </span>
              </button>
            </>
          )}
        </nav>
      </div>

      {/* Signed-in User Footer */}
      <div className="p-4 border-t border-zinc-800/80 space-y-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-stone-100 truncate">{user.fullName}</div>
          <div className="text-xs text-zinc-400 font-mono truncate mt-0.5">
            {user.loginId} &middot; {isAdmin ? 'Admin' : 'Candidate'}
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200/80 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left — 1-2 Primary Actions Right */}
        <header className="h-16 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 whitespace-nowrap">Lead Hub</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{breadcrumbLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isAdmin && navSection !== 'candidates' && navSection !== 'alerts' && (
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport('xlsx')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{exporting ? 'Exporting...' : 'Download Excel (.xlsx)'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPunchDefaultBrand(
                  navSection === 'esg-edtech' ? 'ESG EdTech' : 'EduSetGo'
                );
                setPunchModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-[#F4E1B2] bg-[#141418] hover:bg-[#24242B] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Punch Lead</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {toastMsg && (
            <div
              role="status"
              className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm flex items-center justify-between"
            >
              <span>{toastMsg}</span>
              <button
                type="button"
                onClick={() => setToastMsg('')}
                className="text-xs text-slate-300 hover:text-white ml-4 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {navSection === 'candidates' && isAdmin ? (
            <CandidateManager
              token={token}
              candidates={candidates}
              loading={loadingCandidates}
              onRefresh={() => void loadCandidates()}
            />
          ) : navSection === 'alerts' && isAdmin ? (
            <EmailAlertsPanel token={token} onUnauthorized={onUnauthorized} />
          ) : (
            <>
              {/* 4-Column KPI Strip */}
              <section
                aria-label="Lead summary metrics"
                className="grid grid-cols-2 lg:grid-cols-4 gap-4"
              >
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {isAdmin ? 'Total Shared Leads' : 'My Punched Leads'}
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {stats.total}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    {stats.newToday} punched today
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">EduSetGo Leads</div>
                  <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {stats.edusetgo}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Admissions &amp; Career Advisory
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">ESG EdTech Leads</div>
                  <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {stats.esgEdtech}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Tech Programs &amp; Cohorts
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {isAdmin ? 'Enrolled Conversions' : 'My Enrolled Leads'}
                  </div>
                  <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                    {stats.enrolled}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    {`${stats.total > 0 ? Math.round((stats.enrolled / stats.total) * 100) : 0}% conversion rate`}
                  </div>
                </div>
              </section>

              {/* Filter & Spreadsheet Controls */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* Real-time Search */}
                  <div className="relative flex-1 max-w-lg">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      aria-label="Search leads by candidate name, lead status, or contact details"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setSelectedIds([]);
                      }}
                      placeholder="Search by candidate name, lead status, phone, email, or student..."
                      className="w-full pl-9 pr-9 py-2 text-sm bg-stone-50 border border-stone-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428]"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setSelectedIds([]);
                        }}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Brand Filter Segmented Buttons */}
                  {navSection !== 'edusetgo' && navSection !== 'esg-edtech' && (
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                      <button
                        type="button"
                        onClick={() => setBrandFilter('')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          brandFilter === ''
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        All Brands
                      </button>
                      {BRAND_OPTIONS.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setBrandFilter(b)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            brandFilter === b
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Secondary Row: Status, Candidate, Dates, CSV/Refresh */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as LeadStatus | '')}
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#9A7428]"
                  >
                    <option value="">All Statuses</option>
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  {isAdmin && (
                    <>
                      <select
                        aria-label="Filter by punched counsellor"
                        value={candidateFilter}
                        onChange={(e) => setCandidateFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#9A7428]"
                      >
                        <option value="">Punched By: All</option>
                        {candidates.map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            {c.loginId} - {c.fullName}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Filter by assigned counsellor"
                        value={assignedFilter}
                        onChange={(e) => setAssignedFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#9A7428]"
                      >
                        <option value="">Assigned To: All</option>
                        <option value="unassigned">Unassigned Only</option>
                        {candidates.map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            {c.loginId} - {c.fullName}
                          </option>
                        ))}
                      </select>
                    </>
                  )}

                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <label htmlFor="filter-from">From</label>
                    <input
                      id="filter-from"
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 font-mono"
                    />
                    <label htmlFor="filter-to" className="ml-1">
                      To
                    </label>
                    <input
                      id="filter-to"
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 font-mono"
                    />
                  </div>

                  {(search ||
                    statusFilter ||
                    candidateFilter ||
                    assignedFilter ||
                    fromDate ||
                    toDate ||
                    (brandFilter && navSection === 'all')) && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => void handleExport('csv')}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        Export CSV
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void loadLeads()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${loadingLeads ? 'animate-spin' : ''}`}
                      />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>
              </section>

              <CandidateAnalyticsPanel
                leads={filteredLeads}
                loading={loadingLeads}
                workspaceBrand={serverFilters.brand || ''}
                onResetFilters={resetAllFilters}
              />

              {leadsError && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
                >
                  {leadsError}
                </div>
              )}

              {/* Bulk Selection Bar (Admin) */}
              {isAdmin && selectedIds.length > 0 && (
                <div className="px-4 py-2.5 bg-[#141418] text-stone-100 rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium tabular-nums">
                    {selectedIds.length} {selectedIds.length === 1 ? 'lead' : 'leads'} selected
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Bulk assign counsellor"
                      value={bulkAssignId}
                      onChange={(e) => setBulkAssignId(e.target.value)}
                      className="px-2.5 py-1 text-xs bg-zinc-800 border border-zinc-700 rounded-md text-white"
                    >
                      <option value="">Unassign Counsellor</option>
                      {candidates
                        .filter((c) => c.isActive)
                        .map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            {c.loginId} - {c.fullName}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleBulkAssignApply()}
                      className="px-3 py-1 text-xs font-semibold text-[#EAD196] bg-zinc-800 hover:bg-zinc-700 border border-[#C9A456]/40 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      Assign Selected
                    </button>

                    <span aria-hidden="true" className="text-zinc-600 px-1">
                      |
                    </span>

                    <select
                      aria-label="Bulk status target"
                      value={bulkStatus}
                      onChange={(e) => setBulkStatus(e.target.value as LeadStatus)}
                      className="px-2.5 py-1 text-xs bg-zinc-800 border border-zinc-700 rounded-md text-white"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleBulkStatusApply()}
                      className="px-3 py-1 text-xs font-semibold text-[#0B0B0D] bg-[#C9A456] hover:bg-[#D7B468] rounded-md cursor-pointer whitespace-nowrap"
                    >
                      Apply Status
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="px-2.5 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              {/* High-Density Spreadsheet Table */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs text-slate-600 tabular-nums">
                    Showing <span className="font-semibold text-slate-900">{filteredLeads.length}</span>{' '}
                    {filteredLeads.length === 1 ? 'lead' : 'leads'}
                    {search.trim() && (
                      <span>
                        {' '}
                        matching <span className="font-medium text-slate-900">&ldquo;{search.trim()}&rdquo;</span>
                      </span>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="relative" ref={exportMenuRef}>
                      <button
                        type="button"
                        disabled={exporting || filteredLeads.length === 0}
                        onClick={() => setExportMenuOpen((open) => !open)}
                        aria-expanded={exportMenuOpen}
                        aria-haspopup="menu"
                        className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          {exporting
                            ? 'Preparing File...'
                            : `Export Filtered (${filteredLeads.length})`}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                      </button>

                      {exportMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-20"
                        >
                          <div className="px-3 py-1.5 text-[11px] text-slate-500 border-b border-slate-100 tabular-nums">
                            Export {filteredLeads.length} filtered{' '}
                            {filteredLeads.length === 1 ? 'lead' : 'leads'}
                          </div>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleExport('xlsx')}
                            className="w-full text-left px-3 py-2 text-xs text-slate-800 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-medium">Excel Workbook</span>
                            <span className="font-mono text-[11px] text-emerald-700">.xlsx</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => void handleExport('csv')}
                            className="w-full text-left px-3 py-2 text-xs text-slate-800 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-medium">CSV Spreadsheet</span>
                            <span className="font-mono text-[11px] text-slate-500">.csv</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        {isAdmin && (
                          <th className="py-3 pl-4 pr-2 w-8">
                            <input
                              type="checkbox"
                              aria-label="Select all visible leads"
                              checked={
                                filteredLeads.length > 0 &&
                                selectedIds.length === filteredLeads.length
                              }
                              onChange={toggleSelectAll}
                              className="rounded border-slate-300 accent-[#141418] cursor-pointer"
                            />
                          </th>
                        )}
                        <th className="py-3 px-3 whitespace-nowrap">Lead ID</th>
                        <th className="py-3 px-3 whitespace-nowrap">Date</th>
                        <th className="py-3 px-3 whitespace-nowrap">Brand</th>
                        <th className="py-3 px-3 whitespace-nowrap">Student / Lead</th>
                        <th className="py-3 px-3 whitespace-nowrap">Phone</th>
                        <th className="py-3 px-3 whitespace-nowrap">Course / Program</th>
                        <th className="py-3 px-3 whitespace-nowrap">City</th>
                        <th className="py-3 px-3 whitespace-nowrap">Priority</th>
                        <th className="py-3 px-3 whitespace-nowrap">Punched By</th>
                        <th className="py-3 px-3 whitespace-nowrap">Assigned To</th>
                        <th className="py-3 px-3 whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {loadingLeads && leads.length === 0 ? (
                        Array.from({ length: 5 }).map((_, idx) => (
                          <tr key={idx} className="h-11">
                            <td colSpan={isAdmin ? 12 : 11} className="px-4 py-2.5">
                              <div className="h-4 bg-slate-100 rounded w-full animate-pulse" />
                            </td>
                          </tr>
                        ))
                      ) : filteredLeads.length === 0 ? (
                        <tr>
                          <td colSpan={isAdmin ? 12 : 11} className="px-6 py-14 text-center">
                            <div className="text-sm font-semibold text-slate-900">
                              No leads found
                            </div>
                            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                              {search ||
                              statusFilter ||
                              brandFilter ||
                              candidateFilter ||
                              assignedFilter ||
                              fromDate ||
                              toDate
                                ? 'Adjust or reset your active filters to view matching leads.'
                                : 'No leads have been punched yet. Submit your first EduSetGo or ESG EdTech lead to see it here.'}
                            </p>
                            {search ||
                            statusFilter ||
                            brandFilter ||
                            candidateFilter ||
                            assignedFilter ||
                            fromDate ||
                            toDate ? (
                              <button
                                type="button"
                                onClick={resetAllFilters}
                                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#8A6720] bg-amber-50 hover:bg-amber-100/80 border border-amber-200/70 rounded-lg cursor-pointer"
                              >
                                <span>Reset Filters</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPunchModalOpen(true)}
                                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F4E1B2] bg-[#141418] hover:bg-[#24242B] rounded-lg cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Punch First Lead</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredLeads.map((lead) => (
                          <tr
                            key={lead.id}
                            onClick={() => setSelectedLead(lead)}
                            className="h-11 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            {isAdmin && (
                              <td
                                className="py-2 pl-4 pr-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${lead.studentName}`}
                                  checked={selectedIds.includes(lead.id)}
                                  onChange={() => toggleRowSelection(lead.id)}
                                  className="rounded border-slate-300 accent-[#141418] cursor-pointer"
                                />
                              </td>
                            )}
                            <td className="py-2 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              {lead.leadCode}
                            </td>
                            <td className="py-2 px-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                              {lead.createdAt.slice(0, 10)}
                            </td>
                            <td className="py-2 px-3 text-xs font-semibold text-slate-900 whitespace-nowrap">
                              {lead.brand}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap max-w-[180px] truncate">
                              {lead.studentName}
                            </td>
                            <td className="py-2 px-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                              {lead.phone}
                            </td>
                            <td className="py-2 px-3 text-xs text-slate-700 max-w-[210px] truncate">
                              {lead.course}
                            </td>
                            <td className="py-2 px-3 text-xs text-slate-600 whitespace-nowrap">
                              {lead.city || '—'}
                            </td>
                            <td
                              className={`py-2 px-3 text-xs whitespace-nowrap ${priorityTextClass(
                                lead.priority
                              )}`}
                            >
                              {lead.priority}
                            </td>
                            <td className="py-2 px-3 text-xs text-slate-600 whitespace-nowrap">
                              <span className="font-mono text-slate-800">
                                {lead.punchedByLoginId}
                              </span>
                            </td>
                            <td
                              className="py-2 px-3 text-xs whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isAdmin ? (
                                <select
                                  aria-label={`Assign counsellor for ${lead.studentName}`}
                                  value={lead.assignedToId > 0 ? String(lead.assignedToId) : ''}
                                  onChange={(e) =>
                                    void handleInlineAssignChange(lead.id, e.target.value)
                                  }
                                  className={`max-w-[165px] px-2 py-1 text-xs rounded-md border transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#B08938]/20 focus:border-[#9A7428] ${
                                    lead.assignedToId > 0
                                      ? 'bg-amber-50/70 border-amber-300/80 text-stone-900 font-medium'
                                      : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                                  }`}
                                >
                                  <option value="">Unassigned</option>
                                  {candidates
                                    .filter((c) => c.isActive || c.id === lead.assignedToId)
                                    .map((c) => (
                                      <option key={c.id} value={String(c.id)}>
                                        {c.loginId} · {c.fullName}
                                        {!c.isActive ? ' (Inactive)' : ''}
                                      </option>
                                    ))}
                                </select>
                              ) : lead.assignedToId > 0 ? (
                                <span className="font-mono text-stone-800">
                                  {lead.assignedToLoginId}
                                </span>
                              ) : (
                                <span className="text-slate-400">Unassigned</span>
                              )}
                            </td>
                            <td
                              className="py-2 px-3 text-xs whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isAdmin ? (
                                <div className="relative inline-flex items-center">
                                  <LeadStatusBadge status={lead.status} interactive />
                                  <select
                                    aria-label={`Status for ${lead.studentName}`}
                                    value={lead.status}
                                    onChange={(e) =>
                                      void handleInlineStatusChange(
                                        lead.id,
                                        e.target.value as LeadStatus
                                      )
                                    }
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                  >
                                    {STATUS_OPTIONS.map((s) => (
                                      <option key={s} value={s} className="text-slate-900">
                                        {s}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              ) : (
                                <LeadStatusBadge status={lead.status} />
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </main>
      </div>

      {punchModalOpen && (
        <PunchLeadModal
          token={token}
          defaultBrand={punchDefaultBrand}
          onClose={() => setPunchModalOpen(false)}
          onCreated={(created) => {
            setPunchModalOpen(false);
            setToastMsg(`Lead ${created.leadCode} submitted for ${created.brand}.`);
            void loadLeads();
          }}
        />
      )}

      {selectedLead && (
        <LeadDetailDrawer
          token={token}
          lead={selectedLead}
          role={user.role}
          candidates={candidates}
          onClose={() => setSelectedLead(null)}
          onUpdated={(updated) => {
            setSelectedLead(updated);
            setToastMsg(`Updated ${updated.leadCode}.`);
            void loadLeads();
            void loadCandidates();
          }}
          onDeleted={(leadId) => {
            setSelectedLead(null);
            setLeads((prev) => prev.filter((item) => item.id !== leadId));
            setToastMsg('Lead deleted.');
            void loadLeads();
            void loadCandidates();
          }}
        />
      )}
    </div>
  );
}
