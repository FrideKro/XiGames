import type { AuthUserPublic, UserRole } from '@xigames/shared';
import { create } from 'zustand';
import { api } from '../lib/api';

interface SiteStore {
  initialized: boolean;
  authenticated: boolean;
  username: string | null;
  role: UserRole | null;
  user: AuthUserPublic | null;
  hideSite: boolean;
  lockPlayerProfile: boolean;
  refreshSession: () => Promise<void>;
  setAuthState: (
    authenticated: boolean,
    username: string | null,
    role?: UserRole | null,
    user?: AuthUserPublic | null
  ) => void;
  setUser: (user: AuthUserPublic | null) => void;
  setHideSite: (hideSite: boolean) => void;
  setLockPlayerProfile: (lockPlayerProfile: boolean) => void;
}

let inflightRefresh: Promise<void> | null = null;

export const useSiteStore = create<SiteStore>((set) => ({
  initialized: false,
  authenticated: false,
  username: null,
  role: null,
  user: null,
  hideSite: false,
  lockPlayerProfile: true,

  refreshSession() {
    if (inflightRefresh) {
      return inflightRefresh;
    }
    inflightRefresh = api
      .getAdminMe()
      .then((me) => {
        set({
          initialized: true,
          authenticated: me.authenticated,
          username: me.username,
          role: me.role,
          user: me.user,
          hideSite: me.hideSite,
          lockPlayerProfile: me.lockPlayerProfile
        });
      })
      .catch(() => {
        set({
          initialized: true,
          authenticated: false,
          username: null,
          role: null,
          user: null
        });
      })
      .finally(() => {
        inflightRefresh = null;
      });
    return inflightRefresh;
  },

  setAuthState(authenticated, username, role = null, user = null) {
    set({
      initialized: true,
      authenticated,
      username,
      role: authenticated ? role : null,
      user: authenticated ? user : null
    });
  },

  setUser(user) {
    set((prev) => ({
      ...prev,
      user,
      username: user ? user.username : prev.username,
      role: user ? user.role : prev.role
    }));
  },

  setHideSite(hideSite) {
    set({ hideSite });
  },

  setLockPlayerProfile(lockPlayerProfile) {
    set({ lockPlayerProfile });
  }
}));
