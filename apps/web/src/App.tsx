import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { HomePage } from './pages/HomePage';
import { AdminIndexRedirect, AdminLayout } from './pages/admin/AdminLayout';
import { AdminRoomsPage } from './pages/admin/AdminRoomsPage';
import { CreateGameSelectPage } from './pages/admin/CreateGameSelectPage';
import { CreateRoomConfigPage } from './pages/admin/CreateRoomConfigPage';
import { JoinPage } from './pages/JoinPage';
import { RoomPage } from './pages/RoomPage';

export function App() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}
