"use client";

import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import type { User } from "@/types/medislot";
import { api } from "@/lib/api";

type SessionState = {
  user: User | null;
  token: string | null;
  loading: boolean;
};

type Session = SessionState & {
  signIn: (email: string, password: string) => Promise<User>;
  signOut: () => void;
};

const Context = createContext<Session | null>(null);
const TOKEN = "medislot_token";
const USER = "medislot_user";

export function isJwtExpired(
  token: string,
  nowSeconds = Date.now() / 1000
): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp !== "number") return false;
    return payload.exp <= nowSeconds;
  } catch {
    return true;
  }
}

const SERVER_SNAPSHOT: SessionState = {
  user: null,
  token: null,
  loading: true,
};

let clientSnapshot: SessionState = SERVER_SNAPSHOT;
let hydrated = false;
const listeners = new Set<() => void>();

function readStorageSnapshot(): SessionState {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  try {
    const t = sessionStorage.getItem(TOKEN);
    const u = sessionStorage.getItem(USER);
    if (t && u && !isJwtExpired(t)) {
      return { user: JSON.parse(u) as User, token: t, loading: false };
    }
    sessionStorage.removeItem(TOKEN);
    sessionStorage.removeItem(USER);
  } catch {
    sessionStorage.removeItem(TOKEN);
    sessionStorage.removeItem(USER);
  }
  return { user: null, token: null, loading: false };
}

function getClientSnapshot(): SessionState {
  if (!hydrated && typeof window !== "undefined") {
    hydrated = true;
    clientSnapshot = readStorageSnapshot();
  }
  return clientSnapshot;
}

function getServerSnapshot(): SessionState {
  return SERVER_SNAPSHOT;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitSession(next: SessionState) {
  hydrated = true;
  clientSnapshot = next;
  listeners.forEach((listener) => listener());
}

export function MediSlotProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  const value = useMemo<Session>(
    () => ({
      ...snapshot,
      signIn: async (email, password) => {
        const result = await api.login(email, password);
        sessionStorage.setItem(TOKEN, result.token);
        sessionStorage.setItem(USER, JSON.stringify(result.user));
        emitSession({
          user: result.user,
          token: result.token,
          loading: false,
        });
        return result.user;
      },
      signOut: () => {
        sessionStorage.removeItem(TOKEN);
        sessionStorage.removeItem(USER);
        emitSession({ user: null, token: null, loading: false });
      },
    }),
    [snapshot]
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useMediSlot() {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useMediSlot must be used inside MediSlotProvider");
  }
  return context;
}
