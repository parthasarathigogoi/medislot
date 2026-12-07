"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@/types/medislot";
import { api } from "@/lib/api";

type Session = { user: User | null; token: string | null; loading: boolean; signIn: (email: string, password: string) => Promise<User>; signOut: () => void };
const Context = createContext<Session | null>(null);
const TOKEN = "medislot_token"; const USER = "medislot_user";
export function MediSlotProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null); const [token, setToken] = useState<string | null>(null); const [loading, setLoading] = useState(true);
  useEffect(() => { try { const t = sessionStorage.getItem(TOKEN), u = sessionStorage.getItem(USER); if (t && u) { setToken(t); setUser(JSON.parse(u)); } } finally { setLoading(false); } }, []);
  const value = useMemo<Session>(() => ({ user, token, loading, signIn: async (email, password) => { const result = await api.login(email, password); sessionStorage.setItem(TOKEN, result.token); sessionStorage.setItem(USER, JSON.stringify(result.user)); setToken(result.token); setUser(result.user); return result.user; }, signOut: () => { sessionStorage.removeItem(TOKEN); sessionStorage.removeItem(USER); setToken(null); setUser(null); } }), [user, token, loading]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useMediSlot() { const context = useContext(Context); if (!context) throw new Error("useMediSlot must be used inside MediSlotProvider"); return context; }
