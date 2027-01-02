import { initialStaff } from '../mock/seedData';
import type { AuthSession, StaffMember } from '../types';
import { API_CONFIG, ApiError, TOKEN_KEYS, apiRequest, simulateLatency } from './apiClient';

export interface LoginCredentials {
  identifier: string; // email or username
  password: string;
  rememberMe?: boolean;
}

interface BackendAuthResponse {
  staff: StaffMember;
  token: string;
  refreshToken: string;
  expiresAt: string;
}

export interface RegisterPayload {
  fullName: string;
  username: string;
  email: string;
  mobileNumber: string;
  password: string;
  confirmPassword: string;
}

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthSession> {
    if (!API_CONFIG.useMockApi) {
      const res = await apiRequest<BackendAuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: credentials.identifier.trim(),
          password: credentials.password,
          rememberMe: Boolean(credentials.rememberMe),
        }),
      });

      const session: AuthSession = {
        staff: res.staff,
        token: res.token,
        isDemoSession: true,
        signedInAt: new Date().toISOString(),
      };

      const storage = credentials.rememberMe ? localStorage : sessionStorage;
      storage.setItem(TOKEN_KEYS.session, JSON.stringify(session));
      storage.setItem(TOKEN_KEYS.access, res.token);
      storage.setItem(TOKEN_KEYS.refresh, res.refreshToken);
      sessionStorage.setItem(TOKEN_KEYS.access, res.token);

      return session;
    }

    // Mock mode (only when VITE_USE_MOCK_API !== 'false')
    await simulateLatency(350);

    const identifier = credentials.identifier.trim().toLowerCase();
    if (!identifier || !credentials.password.trim()) {
      throw new ApiError('Please enter your staff email/username and password.', 400);
    }

    const matched = initialStaff.find(
      (s) => s.email.toLowerCase() === identifier || s.username.toLowerCase() === identifier
    );

    if (!matched) {
      throw new ApiError(
        'Staff account not found. Try arvind.admin, priya.nair, or karthik.rao (demo password: any non-empty value).',
        401
      );
    }

    if (matched.status !== 'Active') {
      throw new ApiError('This staff account is currently deactivated. Contact a Super Admin.', 403);
    }

    const session: AuthSession = {
      staff: { ...matched, lastLoginAt: new Date().toISOString() },
      token: `demo-jwt-${matched.id}-${Date.now()}`,
      isDemoSession: true,
      signedInAt: new Date().toISOString(),
    };

    const storage = credentials.rememberMe ? localStorage : sessionStorage;
    storage.setItem(TOKEN_KEYS.session, JSON.stringify(session));
    sessionStorage.setItem(TOKEN_KEYS.access, session.token);

    return session;
  },

  async logout(): Promise<void> {
    if (!API_CONFIG.useMockApi) {
      const refreshToken = sessionStorage.getItem(TOKEN_KEYS.refresh) || localStorage.getItem(TOKEN_KEYS.refresh);
      try {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: refreshToken || '' }),
        });
      } catch {
        // Proceed with local sign-out even if server unreachable
      }
    } else {
      await simulateLatency(120);
    }

    localStorage.removeItem(TOKEN_KEYS.session);
    localStorage.removeItem(TOKEN_KEYS.access);
    localStorage.removeItem(TOKEN_KEYS.refresh);
    sessionStorage.removeItem(TOKEN_KEYS.session);
    sessionStorage.removeItem(TOKEN_KEYS.access);
    sessionStorage.removeItem(TOKEN_KEYS.refresh);
  },

  getCurrentSession(): AuthSession | null {
    const raw = sessionStorage.getItem(TOKEN_KEYS.session) || localStorage.getItem(TOKEN_KEYS.session);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthSession;
    } catch {
      return null;
    }
  },

  getDemoAccounts(): Pick<StaffMember, 'fullName' | 'username' | 'email' | 'role'>[] {
    if (!API_CONFIG.useMockApi) return [];
    return initialStaff
      .filter((s) => s.status === 'Active')
      .map(({ fullName, username, email, role }) => ({ fullName, username, email, role }));
  },

  async register(payload: RegisterPayload): Promise<{ message: string }> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<{ message: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    await simulateLatency(250);
    return { message: 'Your registration has been submitted successfully. Please wait for Admin approval.' };
  },

  async forgotPassword(identifier: string): Promise<{ message: string }> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
    }
    await simulateLatency(250);
    return { message: 'Your password reset request has been submitted. Please wait for Admin approval.' };
  },

  async validateResetToken(token: string): Promise<{ valid: boolean; username?: string; message?: string }> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<{ valid: boolean; username?: string; message?: string }>(
        `/auth/reset-password/validate?token=${encodeURIComponent(token)}`
      );
    }
    await simulateLatency(150);
    return { valid: false, message: 'Password reset requires live backend API.' };
  },

  async resetPassword(payload: {
    token: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string }> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    await simulateLatency(250);
    throw new ApiError('Password reset requires live backend API.', 400);
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string }> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    await simulateLatency(200);
    throw new ApiError('Changing password requires live backend API.', 400);
  },
};
