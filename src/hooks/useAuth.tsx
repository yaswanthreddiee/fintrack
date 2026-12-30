import { createContext, useContext, useState, type ReactNode } from 'react';
import { authService, type LoginCredentials } from '../services/authService';
import type { AuthSession, StaffMember } from '../types';

interface AuthContextValue {
  session: AuthSession | null;
  staff: StaffMember | null;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => authService.getCurrentSession());

  const login = async (credentials: LoginCredentials) => {
    const next = await authService.login(credentials);
    setSession(next);
  };

  const logout = async () => {
    await authService.logout();
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        staff: session?.staff ?? null,
        isAuthenticated: Boolean(session),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
