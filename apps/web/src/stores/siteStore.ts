import { create } from 'zustand';
import { api } from '../lib/api';

interface SiteStore {
  initialized: boolean;
  authenticated: boolean;
  username: string | null;
  hideSite: boolean;
  refreshSession: () => Promise<void>;
  setAuthState: (authenticated: boolean, username: string | null) => void;
  setHideSite: (hideSite: boolean) => void;
}

let inflightRefresh: Promise<void> | null = null;

export const useSiteStore = create<SiteStore>((set) => ({
  initialized: false,
  authenticated: false,
  username: null,
  hideSite: false,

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
          hideSite: me.hideSite
        });
      })
      .catch(() => {
        set({
          initialized: true,
          authenticated: false,
          username: null
        });
      })
      .finally(() => {
        inflightRefresh = null;
      });
    return inflightRefresh;
  },

  setAuthState(authenticated, username) {
    set({
      initialized: true,
      authenticated,
      username
    });
  },

  setHideSite(hideSite) {
    set({ hideSite });
  }
}));
