// Centralized API Client configured for ASP.NET Core Web API integration.
// Supports JWT access tokens, refresh token rotation on 401, and clean error parsing.

const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};

export const API_CONFIG = {
  baseUrl: env.VITE_API_BASE_URL || '/api',
  useMockApi: env.MODE === 'production' ? false : env.VITE_USE_MOCK_API !== 'false',
  timeoutMs: 15000,
};

export const TOKEN_KEYS = {
  access: 'fintrack_token',
  refresh: 'fintrack_refresh_token',
  session: 'fintrack_demo_session',
};

export const simulateLatency = (ms = 180): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

let refreshInFlight: Promise<boolean> | null = null;

function getStoredToken(key: string): string | null {
  return sessionStorage.getItem(key) || localStorage.getItem(key);
}

async function tryRefreshToken(): Promise<boolean> {
  const refreshToken = getStoredToken(TOKEN_KEYS.refresh);
  if (!refreshToken) return false;

  try {
    const res = await fetch(`${API_CONFIG.baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;

    const data = await res.json();
    if (!data?.token) return false;

    const storage = localStorage.getItem(TOKEN_KEYS.session) ? localStorage : sessionStorage;
    storage.setItem(TOKEN_KEYS.access, data.token);
    sessionStorage.setItem(TOKEN_KEYS.access, data.token);
    if (data.refreshToken) {
      storage.setItem(TOKEN_KEYS.refresh, data.refreshToken);
    }
    return true;
  } catch {
    return false;
  }
}

function clearAuthAndRedirect() {
  localStorage.removeItem(TOKEN_KEYS.session);
  localStorage.removeItem(TOKEN_KEYS.access);
  localStorage.removeItem(TOKEN_KEYS.refresh);
  sessionStorage.removeItem(TOKEN_KEYS.session);
  sessionStorage.removeItem(TOKEN_KEYS.access);
  sessionStorage.removeItem(TOKEN_KEYS.refresh);
  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  allowRetry = true
): Promise<T> {
  const token = getStoredToken(TOKEN_KEYS.access);
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);

  try {
    const response = await fetch(`${API_CONFIG.baseUrl}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    if (response.status === 401 && allowRetry && !endpoint.startsWith('/auth/')) {
      if (!refreshInFlight) {
        refreshInFlight = tryRefreshToken().finally(() => {
          refreshInFlight = null;
        });
      }
      const refreshed = await refreshInFlight;
      if (refreshed) {
        return apiRequest<T>(endpoint, options, false);
      }
      clearAuthAndRedirect();
      throw new ApiError('Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED');
    }

    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      let code: string | undefined;
      try {
        const errBody = await response.json();
        message = errBody?.message || errBody?.title || message;
        code = errBody?.code;
      } catch {
        // ignore JSON parse error
      }
      throw new ApiError(message, response.status, code);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiDownload(endpoint: string, fallbackFileName: string): Promise<void> {
  const token = getStoredToken(TOKEN_KEYS.access);
  const response = await fetch(`${API_CONFIG.baseUrl}${endpoint}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new ApiError(`Download failed (${response.status})`, response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackFileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
