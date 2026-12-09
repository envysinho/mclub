import { createContext, useContext, useState, type ReactNode } from "react";
import {
  getStoredSession,
  login as loginRequest,
  logout as logoutRequest,
  saveSession,
  type LoginCredentials,
  type Session,
} from "@/lib/auth";
import { resetUiMode } from "@/ui-mode";
import type { ImpersonationResponse, LoginResponse, UserResponse } from "@/types/api";

interface AuthContextValue {
  user: UserResponse | null;
  impersonator: UserResponse | null;
  isImpersonating: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<LoginResponse>;
  logout: () => void;
  beginImpersonation: (session: ImpersonationResponse) => void;
  stopImpersonation: () => void;
  updateCurrentUser: (nextUser: UserResponse, nextToken?: string) => void;
  error: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserResponse | null>(() => getStoredSession()?.user ?? null);
  const [impersonator, setImpersonator] = useState<UserResponse | null>(
    () => getStoredSession()?.impersonator ?? null
  );
  const [error, setError] = useState<string | null>(null);

  const login = async (credentials: LoginCredentials) => {
    setError(null);
    try {
      const session = await loginRequest(credentials);
      // Every entry starts on the new interface.
      resetUiMode();
      setUser(session.user);
      setImpersonator(null);
      return session;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al iniciar sesión";
      setError(message);
      throw err;
    }
  };

  const logout = () => {
    logoutRequest();
    resetUiMode();
    setUser(null);
    setImpersonator(null);
    setError(null);
  };

  const updateCurrentUser = (nextUser: UserResponse, nextToken?: string) => {
    const currentSession = getStoredSession();
    const nextSession: Session = {
      ...currentSession,
      user: nextUser,
      token: nextToken ?? currentSession?.token ?? "",
    };
    saveSession(nextSession);
    setUser(nextUser);
    setImpersonator(nextSession.impersonator ?? null);
  };

  const beginImpersonation = (session: ImpersonationResponse) => {
    const currentSession = getStoredSession();
    const rootSession: Session | null = currentSession?.impersonatorToken
      ? {
          user: currentSession.impersonator ?? null,
          token: currentSession.impersonatorToken,
        }
      : currentSession;

    const nextSession: Session = {
      user: session.user,
      token: session.token,
      impersonator: session.impersonator ?? rootSession?.user ?? null,
      impersonatorToken: rootSession?.token,
    };

    saveSession(nextSession);
    setUser(nextSession.user);
    setImpersonator(nextSession.impersonator ?? null);
  };

  const stopImpersonation = () => {
    const currentSession = getStoredSession();
    if (!currentSession?.impersonator || !currentSession?.impersonatorToken) {
      return;
    }

    const nextSession: Session = {
      user: currentSession.impersonator,
      token: currentSession.impersonatorToken,
    };

    saveSession(nextSession);
    setUser(nextSession.user);
    setImpersonator(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        impersonator,
        isImpersonating: Boolean(impersonator),
        isAuthenticated: Boolean(user),
        login,
        logout,
        beginImpersonation,
        stopImpersonation,
        updateCurrentUser,
        error,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }
  return context;
}

export { AuthProvider, useAuth };
