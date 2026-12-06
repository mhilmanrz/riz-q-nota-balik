import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { FullPageLoader } from './components/ui';
import Login from './pages/Login';
import Home from './pages/Home';
import NotaForm from './pages/NotaForm';
import NotaDetail from './pages/NotaDetail';
import useBadgeSpace from './hooks/useBadgeSpace';

function Protected({ children }) {
  const { isAuthenticated, checking } = useAuth();
  const location = useLocation();
  if (checking && !isAuthenticated) return <FullPageLoader text="Memeriksa sesi login..." />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

export default function App() {
  useBadgeSpace();
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Protected><Home /></Protected>} />
      <Route path="/nota/baru" element={<Protected><NotaForm /></Protected>} />
      <Route path="/nota/:id" element={<Protected><NotaDetail /></Protected>} />
      <Route path="/nota/:id/edit" element={<Protected><NotaForm /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
