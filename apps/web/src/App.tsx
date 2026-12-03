import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { HomePage } from './pages/HomePage';

const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminIndexRedirect = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminIndexRedirect }))
);
const AdminRoomsPage = lazy(() =>
  import('./pages/admin/AdminRoomsPage').then((m) => ({ default: m.AdminRoomsPage }))
);
const CreateGameSelectPage = lazy(() =>
  import('./pages/admin/CreateGameSelectPage').then((m) => ({ default: m.CreateGameSelectPage }))
);
const CreateRoomConfigPage = lazy(() =>
  import('./pages/admin/CreateRoomConfigPage').then((m) => ({ default: m.CreateRoomConfigPage }))
);
const JoinPage = lazy(() => import('./pages/JoinPage').then((m) => ({ default: m.JoinPage })));
const RoomPage = lazy(() => import('./pages/RoomPage').then((m) => ({ default: m.RoomPage })));

export function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div
            className="flex min-h-dvh items-center justify-center safe-x text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            正在加载页面...
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminIndexRedirect />} />
            <Route path="rooms" element={<AdminRoomsPage />} />
            <Route path="create" element={<CreateGameSelectPage />} />
            <Route path="create/:gameId" element={<CreateRoomConfigPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
          <Route path="/j/:code" element={<JoinPage />} />
          <Route path="/room/:roomId" element={<RoomPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
