import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AmbientSceneBackdrop } from './components/AmbientSceneBackdrop';
import { CelebrationBurst } from './components/CelebrationBurst';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StealthLoginView } from './components/StealthLoginView';
import { api } from './lib/api';
import { registerServiceWorker, unregisterServiceWorker } from './lib/pwa';
import { HomePage } from './pages/HomePage';
import { useSiteStore } from './stores/siteStore';

const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminIndexRedirect = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminIndexRedirect }))
);
const AdminRoomsPage = lazy(() =>
  import('./pages/admin/AdminRoomsPage').then((m) => ({ default: m.AdminRoomsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage }))
);
const GameRecordsPage = lazy(() =>
  import('./pages/admin/GameRecordsPage').then((m) => ({ default: m.GameRecordsPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/admin/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const CreateGameSelectPage = lazy(() =>
  import('./pages/admin/CreateGameSelectPage').then((m) => ({ default: m.CreateGameSelectPage }))
);
const CreateRoomConfigPage = lazy(() =>
  import('./pages/admin/CreateRoomConfigPage').then((m) => ({ default: m.CreateRoomConfigPage }))
);
const JoinPage = lazy(() => import('./pages/JoinPage').then((m) => ({ default: m.JoinPage })));
const RoomPage = lazy(() => import('./pages/RoomPage').then((m) => ({ default: m.RoomPage })));
const PublicScreenPage = lazy(() =>
  import('./pages/PublicScreenPage').then((m) => ({ default: m.PublicScreenPage }))
);
const ShareLandingPage = lazy(() =>
  import('./pages/ShareLandingPage').then((m) => ({ default: m.ShareLandingPage }))
);

const DEFAULT_DOCUMENT_TITLE = '嘻游宝盒 · XiGames';

function SiteHeadSync() {
  const initialized = useSiteStore((s) => s.initialized);
  const hideSite = useSiteStore((s) => s.hideSite);
  const authenticated = useSiteStore((s) => s.authenticated);

  useEffect(() => {
    if (!initialized) return;
    const stealth = hideSite && !authenticated;
    if (stealth) {
      document.title = '';
      document
        .querySelectorAll(
          'link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"], link[rel="manifest"], meta[name="apple-mobile-web-app-title"], meta[name="apple-mobile-web-app-capable"], meta[name="mobile-web-app-capable"], meta[name="apple-mobile-web-app-status-bar-style"]'
        )
        .forEach((el) => el.remove());
      unregisterServiceWorker();
      return;
    }

    document.title = DEFAULT_DOCUMENT_TITLE;
    if (!document.querySelector('link[rel="icon"]')) {
      const iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      iconLink.type = 'image/svg+xml';
      iconLink.href = '/favicon.svg';
      document.head.appendChild(iconLink);
    }
    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
      const appleIconLink = document.createElement('link');
      appleIconLink.rel = 'apple-touch-icon';
      appleIconLink.sizes = '180x180';
      appleIconLink.href = '/apple-touch-icon.png';
      document.head.appendChild(appleIconLink);
    }
    let cancelled = false;
    const ensureManifestLink = (href: string) => {
      let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      if (!manifestLink) {
        manifestLink = document.createElement('link');
        manifestLink.rel = 'manifest';
        document.head.appendChild(manifestLink);
      }
      if (manifestLink.getAttribute('href') !== href) {
        manifestLink.href = href;
      }
    };

    if (hideSite && authenticated) {
      ensureManifestLink('/manifest.webmanifest');
      void api
        .getPwaInstallToken()
        .then((res) => {
          if (!cancelled && res.token) {
            ensureManifestLink(
              `/manifest.webmanifest?install_token=${encodeURIComponent(res.token)}`
            );
          }
        })
        .catch(() => {
          // 令牌获取失败时保留基础清单路径，不影响桌面端或同源会话使用
        });
    } else {
      ensureManifestLink('/manifest.webmanifest');
    }
    if (!document.querySelector('meta[name="apple-mobile-web-app-title"]')) {
      const appTitleMeta = document.createElement('meta');
      appTitleMeta.name = 'apple-mobile-web-app-title';
      appTitleMeta.content = '嘻游宝盒';
      document.head.appendChild(appTitleMeta);
    }
    registerServiceWorker();

    return () => {
      cancelled = true;
    };
  }, [authenticated, hideSite, initialized]);

  return null;
}

function RootEntry() {
  const initialized = useSiteStore((s) => s.initialized);
  const hideSite = useSiteStore((s) => s.hideSite);
  const authenticated = useSiteStore((s) => s.authenticated);

  if (!initialized) {
    return <div className="min-h-dvh" />;
  }

  if (hideSite && !authenticated) {
    return <StealthLoginView />;
  }

  return <HomePage />;
}

export function App() {
  useEffect(() => {
    void useSiteStore.getState().refreshSession();
  }, []);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <SiteHeadSync />
        <AmbientSceneBackdrop />
        <CelebrationBurst />
        <Suspense
          fallback={
            <div
              className="flex min-h-dvh items-center justify-center safe-x text-sm"
              style={{ color: 'var(--text-muted)' }}
            >
              页面加载中...
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<RootEntry />} />
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminIndexRedirect />} />
              <Route path="rooms" element={<AdminRoomsPage />} />
              <Route path="create" element={<CreateGameSelectPage />} />
              <Route path="create/:gameId" element={<CreateRoomConfigPage />} />
              <Route path="records" element={<GameRecordsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>
            <Route path="/j/:code" element={<JoinPage />} />
            <Route path="/s/:code" element={<ShareLandingPage />} />
            <Route path="/screen/:code" element={<PublicScreenPage />} />
            <Route path="/room/:roomId/screen" element={<PublicScreenPage />} />
            <Route path="/room/:roomId" element={<RoomPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
