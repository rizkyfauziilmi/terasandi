"use client";

import { createContext, useContext, type ReactNode } from "react";

import { authClient } from "@/lib/auth/client";

export type AppSession = typeof authClient.$Infer.Session;

const InitialSessionContext = createContext<AppSession | null>(null);

export function SessionProvider({
  initialSession,
  children,
}: {
  initialSession: AppSession | null;
  children: ReactNode;
}) {
  authClient.hydrateSession(initialSession);

  return (
    <InitialSessionContext.Provider value={initialSession}>
      {children}
    </InitialSessionContext.Provider>
  );
}

export function useSession() {
  const initialSession = useContext(InitialSessionContext);
  const session = authClient.useSession();

  return {
    ...session,
    data:
      session.isPending && !session.isRefetching
        ? initialSession
        : session.data,
  };
}
