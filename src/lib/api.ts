import {
  BookingItem,
  LanguageCode,
  LocationEntry,
  NotificationItem,
  ProfessionItem,
  ProviderCard,
  ProviderDetail,
  QuotationItem,
  UserSessionData,
  WorksSummary,
} from '../types';

const API_BASE = '/api';

export function getTokenStorageKey(email?: string | null): string {
  return email ? `nearhelp_state_${email.toLowerCase()}` : 'nearhelp_guest_state';
}

export function saveUserScopedState(userId: number | string, moduleKey: string, value: unknown) {
  try {
    const key = `nearhelp_u${userId}_data`;
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    // Cross-module isolation: merge only the specified moduleKey
    parsed[moduleKey] = value;
    parsed._updatedAt = Date.now();
    localStorage.setItem(key, JSON.stringify(parsed));
  } catch {
    // Ignore quota errors
  }
}

export function loadUserScopedState<T = unknown>(userId: number | string, moduleKey: string, fallback: T): T {
  try {
    const key = `nearhelp_u${userId}_data`;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed[moduleKey] !== undefined ? (parsed[moduleKey] as T) : fallback;
  } catch {
    return fallback;
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('nearhelp_session_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  requestOtp: (email: string, purpose = 'login') =>
    apiRequest<{ message: string; delivery_mode: string; existing_user: boolean; dev_otp_preview?: string }>('/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email, purpose }),
    }),

  verifyOtp: (payload: { email: string; otp: string; purpose?: string; full_name?: string; role?: string }) =>
    apiRequest<{ is_new_user: boolean; user: UserSessionData; session_token: string }>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registerPassword: (payload: { email: string; password: string; full_name: string; phone?: string; role: string }) =>
    apiRequest<{ is_new_user: boolean; user: UserSessionData; session_token: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginPassword: (email: string, password: string) =>
    apiRequest<{ user: UserSessionData; session_token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () => apiRequest<{ message: string }>('/auth/logout', { method: 'POST' }),

  me: () => apiRequest<{ authenticated: boolean; user: UserSessionData | null }>('/auth/me'),

  completeOnboarding: (payload: Record<string, unknown>) =>
    apiRequest<{ user: UserSessionData }>('/auth/onboarding', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Profile & Dual-tier sync + Works with 2% app charge
  getProfileWorks: () => apiRequest<WorksSummary>('/profile/works'),

  syncProfileGet: () =>
    apiRequest<{ user: UserSessionData; saved_provider_ids: number[]; works: WorksSummary; synced_at: string }>('/profile/sync'),

  syncProfilePost: (payload: Record<string, unknown>) =>
    apiRequest<{ user: UserSessionData; synced_at: string }>('/profile/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exportPersonalData: () => apiRequest<Record<string, unknown>>('/profile/export-data', { method: 'POST' }),
  deleteAccount: () => apiRequest<{ message: string }>('/profile/delete-account', { method: 'POST' }),

  // Discovery & Search
  getProfessions: (lang: LanguageCode = 'en', q = '', category = '') => {
    const params = new URLSearchParams({ lang });
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    return apiRequest<{ professions: ProfessionItem[] }>(`/professions?${params.toString()}`);
  },

  suggestLocations: (q = '') =>
    apiRequest<{ locations: LocationEntry[] }>(`/locations/suggest?q=${encodeURIComponent(q)}`),

  resolveLocation: (q = '', pin = '') =>
    apiRequest<{ found: boolean; location: LocationEntry | null }>(
      `/locations/resolve?q=${encodeURIComponent(q)}&pin_code=${encodeURIComponent(pin)}`
    ),

  searchProviders: (params: Record<string, string | number | boolean | undefined | null>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
    });
    return apiRequest<{ query: string; total: number; matched_professions: ProfessionItem[]; providers: ProviderCard[] }>(
      `/search?${sp.toString()}`
    );
  },

  getProviderDetail: (id: number, lat?: number | null, lng?: number | null, lang: LanguageCode = 'en') => {
    const sp = new URLSearchParams({ lang });
    if (lat != null && lng != null) {
      sp.set('lat', String(lat));
      sp.set('lng', String(lng));
    }
    return apiRequest<{ provider: ProviderDetail }>(`/providers/${id}?${sp.toString()}`);
  },

  createServiceRequest: (payload: Record<string, unknown>) =>
    apiRequest<{ request: Record<string, unknown>; demand_count: number; message: string }>('/service-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getServiceRequests: () => apiRequest<{ requests: Record<string, unknown>[] }>('/service-requests'),

  askAiAssistant: (payload: { message: string; lat?: number | null; lng?: number | null; city?: string; lang?: LanguageCode }) =>
    apiRequest<{
      reply: string;
      suggested_professions: ProfessionItem[];
      providers: ProviderCard[];
      prep_tips: string[];
      suggest_custom_request: boolean;
      mode: string;
    }>('/ai/assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Provider
  getProviderDashboard: () =>
    apiRequest<{
      provider: ProviderDetail;
      works_summary: WorksSummary;
      bookings: BookingItem[];
      custom_profession_submissions: Record<string, unknown>[];
    }>('/provider/dashboard'),

  updateProviderProfile: (payload: Record<string, unknown>) =>
    apiRequest<{ provider: ProviderDetail }>('/provider/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  addProviderService: (payload: Record<string, unknown>) =>
    apiRequest<{ profession: ProfessionItem; custom_submission: Record<string, unknown> | null; provider: ProviderDetail }>(
      '/provider/services',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  deleteProviderService: (listingId: number) =>
    apiRequest<{ message: string }>(`/provider/services/${listingId}`, { method: 'DELETE' }),

  addProviderLocation: (payload: Record<string, unknown>) =>
    apiRequest<{ provider: ProviderDetail }>('/provider/locations', { method: 'POST', body: JSON.stringify(payload) }),

  addPortfolioItem: (payload: { title: string; description: string; image_url: string }) =>
    apiRequest<{ provider: ProviderDetail }>('/provider/portfolio', { method: 'POST', body: JSON.stringify(payload) }),

  submitVerification: (payload: { credential_title: string; document_type: string; issuer: string }) =>
    apiRequest<{ provider: ProviderDetail }>('/provider/verifications', { method: 'POST', body: JSON.stringify(payload) }),

  updateSubscription: (plan_name: 'free' | 'pro' | 'business') =>
    apiRequest<{ provider: ProviderDetail }>('/provider/subscription', {
      method: 'PUT',
      body: JSON.stringify({ plan_name }),
    }),

  // Bookings, Quotations, Reviews, Messages, Customer Dashboard
  getCustomerDashboard: () =>
    apiRequest<{
      bookings: BookingItem[];
      saved_providers: ProviderCard[];
      quotations: QuotationItem[];
      notifications: NotificationItem[];
      complaints: Record<string, unknown>[];
    }>('/customer/dashboard'),

  createBooking: (payload: Record<string, unknown>) =>
    apiRequest<{ booking: BookingItem }>('/bookings', { method: 'POST', body: JSON.stringify(payload) }),

  updateBookingStatus: (bookingId: number, payload: Record<string, unknown>) =>
    apiRequest<{ booking: BookingItem }>(`/bookings/${bookingId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createQuotationRequest: (payload: Record<string, unknown>) =>
    apiRequest<{ quotation_request: Record<string, unknown> }>('/quotations/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getQuotationRequests: () => apiRequest<{ requests: Record<string, unknown>[] }>('/quotations/requests'),

  submitQuotation: (payload: Record<string, unknown>) =>
    apiRequest<{ quotation: QuotationItem }>('/quotations', { method: 'POST', body: JSON.stringify(payload) }),

  respondQuotation: (quoteId: number, action: 'accept' | 'decline') =>
    apiRequest<{ quotation: QuotationItem; booking: BookingItem | null }>(`/quotations/${quoteId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),

  getMessages: (peerUserId?: number) =>
    apiRequest<{ messages: Record<string, unknown>[] }>(peerUserId ? `/messages?peer_user_id=${peerUserId}` : '/messages'),

  sendMessage: (payload: Record<string, unknown>) =>
    apiRequest<{ message: Record<string, unknown> }>('/messages', { method: 'POST', body: JSON.stringify(payload) }),

  createReview: (payload: { booking_id: number; rating: number; title?: string; comment: string }) =>
    apiRequest<{ review: Record<string, unknown> }>('/reviews', { method: 'POST', body: JSON.stringify(payload) }),

  respondReview: (reviewId: number, response: string) =>
    apiRequest<{ review: Record<string, unknown> }>(`/reviews/${reviewId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ response }),
    }),

  flagReview: (reviewId: number, reason: string) =>
    apiRequest<{ review: Record<string, unknown> }>(`/reviews/${reviewId}/flag`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  toggleSavedProvider: (providerId: number) =>
    apiRequest<{ saved: boolean; provider_id: number }>('/saved-providers/toggle', {
      method: 'POST',
      body: JSON.stringify({ provider_id: providerId }),
    }),

  submitComplaint: (payload: Record<string, unknown>) =>
    apiRequest<{ complaint_id: number; status: string }>('/complaints', { method: 'POST', body: JSON.stringify(payload) }),

  getNotifications: () => apiRequest<{ notifications: NotificationItem[] }>('/notifications'),
  markNotificationsRead: () => apiRequest<{ ok: boolean }>('/notifications/read', { method: 'POST' }),

  // Admin
  adminOverview: () => apiRequest<{ metrics: Record<string, number>; service_demand: Record<string, unknown>[]; customer_requests: Record<string, unknown>[] }>('/admin/overview'),
  adminSubmissions: () => apiRequest<{ submissions: Record<string, unknown>[] }>('/admin/categories/submissions'),
  adminReviewSubmission: (subId: number, payload: Record<string, unknown>) =>
    apiRequest<{ submission: Record<string, unknown> }>(`/admin/categories/submissions/${subId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminCreateCategory: (payload: Record<string, unknown>) =>
    apiRequest<{ profession: ProfessionItem }>('/admin/categories', { method: 'POST', body: JSON.stringify(payload) }),
  adminUsers: (q = '') => apiRequest<{ users: Record<string, unknown>[] }>(`/admin/users?q=${encodeURIComponent(q)}`),
  adminManageUser: (userId: number, payload: Record<string, unknown>) =>
    apiRequest<{ ok: boolean }>(`/admin/users/${userId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminBookings: () => apiRequest<{ bookings: BookingItem[] }>('/admin/bookings'),
  adminReviews: () => apiRequest<{ reviews: Record<string, unknown>[] }>('/admin/reviews'),
  adminModerateReview: (revId: number, payload: Record<string, unknown>) =>
    apiRequest<{ review: Record<string, unknown> }>(`/admin/reviews/${revId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminComplaints: () => apiRequest<{ complaints: Record<string, unknown>[] }>('/admin/complaints'),
  adminUpdateComplaint: (compId: number, payload: Record<string, unknown>) =>
    apiRequest<{ ok: boolean }>(`/admin/complaints/${compId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminAuditLogs: () => apiRequest<{ logs: Record<string, unknown>[] }>('/admin/audit-logs'),
};
