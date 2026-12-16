"use client";

import { useCallback, useState } from "react";
import { SpendliApp } from "@/components/spendli-app";
import { SplashScreen } from "@/components/splash/splash-screen";

export function AppWithSplash() {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  return (
    <>
      <SplashScreen ready={ready} />
      <SpendliApp onReady={onReady} />
    </>
  );
}
