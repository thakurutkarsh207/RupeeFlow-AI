import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import axios from "axios";
import { http } from "../api/http";
import { getErrorMessage } from "../api/http";

export interface User {
  id: string;
  name: string;
  email: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionError: string;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const { data } = await http.get<{ user: User }>("/auth/me");
      setUser(data.user);
      setSessionError("");
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        setUser(null);
        setSessionError("");
        return;
      }
      setUser(null);
      setSessionError(getErrorMessage(error));
      throw error;
    }
  }, []);

  useEffect(() => {
    refresh()
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data } = await http.post<{ user: User }>("/auth/login", { email, password });
    setUser(data.user);
    setSessionError("");
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const { data } = await http.post<{ user: User }>("/auth/register", { name, email, password });
    setUser(data.user);
    setSessionError("");
  }, []);

  const signOut = useCallback(async () => {
    await http.post("/auth/logout");
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, sessionError, signIn, signUp, signOut, refresh }),
    [user, loading, sessionError, signIn, signUp, signOut, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
