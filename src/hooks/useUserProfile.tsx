"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { UserProfile } from '@/types';
import { isDemoVisitor } from '@/lib/demo';
import { claimStorage, reloadIfNotOurs } from '@/lib/storage-owner';

interface UserProfileContextType {
  /** The signed-in person's name, used to label the work they do. */
  currentProfile: UserProfile;
}

const UserProfileContext = createContext<UserProfileContextType | undefined>(undefined);

export const UserProfileProvider = ({ children }: { children: ReactNode }) => {
  const [currentProfile, setCurrentProfile] = useState<UserProfile>('You');

  // Another tab signed a different person in: stop showing this one's data.
  useEffect(() => {
    const onStorage = () => { reloadIfNotOurs(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (isDemoVisitor()) {
      setCurrentProfile('Demo visitor');
      return;
    }
    let active = true;
    void fetch('/api/auth', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: { id: string; name: string } | null } | null) => {
        if (!active || !data?.user) return;
        // This browser was holding someone else's data: start again on this
        // person's own before anything is saved.
        if (claimStorage(window.localStorage, data.user.id)) {
          window.location.reload();
          return;
        }
        setCurrentProfile(data.user.name);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  return <UserProfileContext.Provider value={{ currentProfile }}>{children}</UserProfileContext.Provider>;
};

export const useUserProfile = (): UserProfileContextType => {
  const context = useContext(UserProfileContext);
  if (context === undefined) {
    throw new Error('useUserProfile must be used within a UserProfileProvider');
  }
  return context;
};
