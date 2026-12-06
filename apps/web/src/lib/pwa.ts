/// <reference types="vite/client" />

const CACHE_PREFIX = 'xigames-';

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
    // ignore registration failure (e.g. stealth mode 404 or unsupported context)
  });
}

export function unregisterServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  void navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      void registration.unregister();
    }
  });

  if ('caches' in window) {
    void caches.keys().then((keys) => {
      for (const key of keys) {
        if (key.startsWith(CACHE_PREFIX)) {
          void caches.delete(key);
        }
      }
    });
  }
}
