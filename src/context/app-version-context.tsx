"use client";

import { createContext, useContext } from 'react';
import { useEffect } from 'react';

export type AppVersion = 'current' | 'open-source';

export const APP_VERSION_STORAGE_KEY = 'aiTeleSuiteAppVersion';

interface AppVersionContextValue {
  appVersion: AppVersion;
  setAppVersion: (version: AppVersion) => void;
}

const AppVersionContext = createContext<AppVersionContextValue | undefined>(undefined);

export const versionOptions: Array<{
  value: AppVersion;
  label: string;
  description: string;
}> = [
  {
    value: 'current',
    label: 'Completely Working Version',
    description: 'Full experience with all AI integrations and managed services.',
  },
];

export function AppVersionProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => { try { window.localStorage.setItem(APP_VERSION_STORAGE_KEY, 'current'); } catch { /* storage may be unavailable */ } }, []);
  const value: AppVersionContextValue = {
    appVersion: 'current',
    setAppVersion: () => undefined,
  };
  return <AppVersionContext.Provider value={value}>{children}</AppVersionContext.Provider>;
}

export const useAppVersion = (): AppVersionContextValue => {
  const ctx = useContext(AppVersionContext);
  if (!ctx) {
    throw new Error('useAppVersion must be used within an AppVersionProvider');
  }
  return ctx;
};
