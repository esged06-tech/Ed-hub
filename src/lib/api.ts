import type {
  AuthStatusResponse,
  AuthUser,
  Brand,
  CandidateSummary,
  LeadPriority,
  LeadRecord,
  LeadStats,
  LeadStatus,
  NotificationLog,
  NotificationsOverviewResponse,
} from '../shared/types';

export interface LeadFilters {
  brand?: Brand | '';
  status?: LeadStatus | '';
  candidateId?: string;
  assignedToId?: string;
  search?: string;
  scope?: 'all' | 'mine';
  from?: string;
  to?: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(errMsg, res.status);
  }

  return data as T;
}

export function getAuthStatus(): Promise<AuthStatusResponse> {
  return requestJson<AuthStatusResponse>('/api/auth/status');
}

export function setupAdmin(adminId: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/admin/setup', {
    method: 'POST',
    body: JSON.stringify({ adminId, password }),
  });
}

export function loginAdmin(loginId: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify({ loginId, password }),
  });
}

export function loginCandidate(loginId: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/candidate/login', {
    method: 'POST',
    body: JSON.stringify({ loginId, password }),
  });
}

function buildLeadQuery(filters: LeadFilters): string {
  const params = new URLSearchParams();
  if (filters.brand) params.set('brand', filters.brand);
  if (filters.status) params.set('status', filters.status);
  if (filters.candidateId) params.set('candidateId', filters.candidateId);
  if (filters.assignedToId) params.set('assignedToId', filters.assignedToId);
  if (filters.search) params.set('search', filters.search);
  if (filters.scope) params.set('scope', filters.scope);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function fetchLeads(
  token: string,
  filters: LeadFilters = {}
): Promise<{ leads: LeadRecord[]; stats: LeadStats }> {
  return requestJson<{ leads: LeadRecord[]; stats: LeadStats }>(
    `/api/leads${buildLeadQuery(filters)}`,
    {},
    token
  );
}

export interface CreateLeadInput {
  brand: Brand;
  studentName: string;
  phone: string;
  email: string;
  course: string;
  qualification: string;
  city: string;
  source: string;
  priority: LeadPriority;
  candidateRemarks: string;
}

export function createLead(
  token: string,
  payload: CreateLeadInput
): Promise<{ lead: LeadRecord }> {
  return requestJson<{ lead: LeadRecord }>(
    '/api/leads',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function updateLead(
  token: string,
  leadId: number,
  payload: Partial<{
    status: LeadStatus;
    priority: LeadPriority;
    brand: Brand;
    course: string;
    city: string;
    adminRemarks: string;
    candidateRemarks: string;
    assignedToId: number | null;
  }>
): Promise<{ lead: LeadRecord }> {
  return requestJson<{ lead: LeadRecord }>(
    `/api/leads/${leadId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function bulkUpdateLeadStatus(
  token: string,
  ids: number[],
  status: LeadStatus
): Promise<{ updatedCount: number }> {
  return requestJson<{ updatedCount: number }>(
    '/api/leads/bulk-status',
    {
      method: 'POST',
      body: JSON.stringify({ ids, status }),
    },
    token
  );
}

export function bulkAssignLeads(
  token: string,
  ids: number[],
  assignedToId: number | null
): Promise<{
  updatedCount: number;
  assignedToId: number;
  assignedToLoginId: string;
  assignedToName: string;
}> {
  return requestJson<{
    updatedCount: number;
    assignedToId: number;
    assignedToLoginId: string;
    assignedToName: string;
  }>(
    '/api/leads/bulk-assign',
    {
      method: 'POST',
      body: JSON.stringify({ ids, assignedToId }),
    },
    token
  );
}

export function deleteLead(token: string, leadId: number): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(
    `/api/leads/${leadId}`,
    {
      method: 'DELETE',
    },
    token
  );
}

export async function downloadLeadsSpreadsheet(
  token: string,
  filters: LeadFilters = {},
  format: 'xlsx' | 'csv' = 'xlsx'
): Promise<void> {
  const qs = buildLeadQuery(filters);
  const sep = qs ? '&' : '?';
  const url = `/api/leads/export${qs}${sep}format=${format}`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    let msg = `Export failed (${res.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: string };
      if (parsed.error) msg = parsed.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }

  const blob = await res.blob();
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `EduSetGo_ESG_EdTech_Leads_${stamp}.${format}`;
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

export function fetchCandidates(token: string): Promise<{ candidates: CandidateSummary[] }> {
  return requestJson<{ candidates: CandidateSummary[] }>('/api/candidates', {}, token);
}

export function createCandidate(
  token: string,
  payload: {
    loginId: string;
    fullName: string;
    department: string;
    phone: string;
    password: string;
  }
): Promise<{ candidate: CandidateSummary }> {
  return requestJson<{ candidate: CandidateSummary }>(
    '/api/candidates',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function updateCandidate(
  token: string,
  candidateId: number,
  payload: Partial<{
    fullName: string;
    department: string;
    phone: string;
    isActive: boolean;
    password: string;
  }>
): Promise<{ updated: boolean }> {
  return requestJson<{ updated: boolean }>(
    `/api/candidates/${candidateId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function deleteCandidate(
  token: string,
  candidateId: number
): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(
    `/api/candidates/${candidateId}`,
    {
      method: 'DELETE',
    },
    token
  );
}

export function fetchNotifications(
  token: string
): Promise<NotificationsOverviewResponse> {
  return requestJson<NotificationsOverviewResponse>('/api/notifications', {}, token);
}

export function sendTestNotificationEmail(
  token: string
): Promise<{ log: NotificationLog }> {
  return requestJson<{ log: NotificationLog }>(
    '/api/notifications/test',
    { method: 'POST' },
    token
  );
}
