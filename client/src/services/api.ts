import {
  AiInsight,
  AnalyticsResponse,
  Business,
  FollowUp,
  Interaction,
  Lead,
  LeadDetailResponse,
  OverviewResponse,
  RadarResponse,
  User,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'leadpulse_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let onUnauthorizedCallback: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorizedCallback = fn;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      if (res.ok) {
        throw new ApiError(
          502,
          'INVALID_API_RESPONSE',
          'API returned an unexpected non-JSON response. Verify VITE_API_URL configuration.'
        );
      }
      data = {};
    }
  }

  if (!res.ok) {
    if (res.status === 401 && onUnauthorizedCallback && !path.includes('/auth/login')) {
      onUnauthorizedCallback();
    }
    const errObj = (data.error || {}) as { code?: string; message?: string; details?: unknown };
    throw new ApiError(
      res.status,
      errObj.code || 'REQUEST_FAILED',
      errObj.message || `Request failed with status ${res.status}`,
      errObj.details
    );
  }

  return data as T;
}

export const api = {
  auth: {
    register: (payload: {
      full_name: string;
      email: string;
      password: string;
      business_name?: string;
      industry?: string;
      timezone?: string;
      currency?: string;
    }) => request<{ token: string; user: User; business: Business }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
    login: (payload: { email: string; password: string }) =>
      request<{ token: string; user: User; business: Business }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    me: () => request<{ user: User; business: Business }>('/api/auth/me'),
  },

  business: {
    get: () => request<{ business: Business }>('/api/business'),
    update: (payload: Partial<Business>) =>
      request<{ business: Business }>('/api/business', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    deleteDemoData: () =>
      request<{ deleted_leads_count: number }>('/api/business/demo-data', {
        method: 'DELETE',
      }),
  },

  overview: {
    get: () => request<OverviewResponse>('/api/overview'),
  },

  analytics: {
    get: (scope: 'all' | 'real' | 'demo' = 'all') =>
      request<AnalyticsResponse>(`/api/analytics?scope=${scope}`),
  },

  radar: {
    get: (params: Record<string, string> = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request<RadarResponse>(`/api/radar${qs ? `?${qs}` : ''}`);
    },
  },

  leads: {
    list: (params: Record<string, string | number> = {}) => {
      const qs = new URLSearchParams(
        Object.entries(params).map(([k, v]) => [k, String(v)])
      ).toString();
      return request<{ leads: Lead[]; pagination: { page: number; limit: number; total: number; total_pages: number } }>(
        `/api/leads${qs ? `?${qs}` : ''}`
      );
    },
    create: (payload: Record<string, unknown>) =>
      request<{ lead: Lead }>('/api/leads', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    detail: (id: string) => request<LeadDetailResponse>(`/api/leads/${id}`),
    update: (id: string, payload: Record<string, unknown>) =>
      request<{ lead: Lead }>(`/api/leads/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    archive: (id: string) =>
      request<{ lead: Lead }>(`/api/leads/${id}/archive`, { method: 'POST' }),
    restore: (id: string) =>
      request<{ lead: Lead }>(`/api/leads/${id}/restore`, { method: 'POST' }),
  },

  interactions: {
    create: (leadId: string, payload: {
      interaction_type: string;
      direction: string;
      summary: string;
      occurred_at?: string;
    }) =>
      request<{ interaction: Interaction }>(`/api/leads/${leadId}/interactions`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },

  followUps: {
    list: (params: Record<string, string> = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request<{ follow_ups: FollowUp[] }>(`/api/follow-ups${qs ? `?${qs}` : ''}`);
    },
    create: (payload: {
      lead_id: string;
      title: string;
      notes?: string;
      channel: string;
      scheduled_at: string;
    }) =>
      request<{ follow_up: FollowUp }>('/api/follow-ups', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: Record<string, unknown>) =>
      request<{ follow_up: FollowUp }>(`/api/follow-ups/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    complete: (id: string, payload: { outcome: string; log_interaction?: boolean }) =>
      request<{ follow_up: FollowUp; interaction: Interaction | null }>(
        `/api/follow-ups/${id}/complete`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    cancel: (id: string, payload: { outcome?: string }) =>
      request<{ follow_up: FollowUp }>(`/api/follow-ups/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },

  ai: {
    status: () => request<{ configured: boolean; model: string; mode: 'gemini' | 'fallback' }>('/api/ai/status'),
    insights: (params: Record<string, string> = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request<{ insights: AiInsight[] }>(`/api/ai/insights${qs ? `?${qs}` : ''}`);
    },
    analyzeLead: (leadId: string) =>
      request<{ insight: AiInsight }>(`/api/ai/leads/${leadId}/analyze`, { method: 'POST' }),
    generateDraft: (leadId: string, payload: {
      tone?: string;
      channel?: string;
      recommended_action?: string;
      custom_instruction?: string;
    }) =>
      request<{ insight: AiInsight }>(`/api/ai/leads/${leadId}/draft`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    recordSent: (leadId: string, payload: { channel: string; message: string }) =>
      request<{ interaction: Interaction }>(`/api/ai/leads/${leadId}/record-sent`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
};
