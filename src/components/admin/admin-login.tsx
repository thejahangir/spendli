"use client";

import dynamic from "next/dynamic";

// The login screen reads the address bar, so it can only be made in the browser
const AuthScreen = dynamic(
  () => import("@/components/auth/auth-screen").then((m) => m.AuthScreen),
  { ssr: false }
);

/** The same login screen as everyone has. The server decides what comes next. */
export function AdminLogin() {
  return <AuthScreen onAuthSuccess={() => window.location.reload()} />;
}
