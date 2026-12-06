import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import logoUrl from '../assets/logo-rizq.jpg';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../services/api';
import { Spinner } from '../components/ui';

export default function Login() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Username dan password wajib diisi');
      return;
    }
    setLoading(true);
    try {
      await login(username, password);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Login gagal'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-white to-slate-100 px-4 py-10">
      <div className="w-full max-w-sm">
        <img src={logoUrl} alt="RIZ-Q Semangka" className="mx-auto w-full max-w-[300px]" />
        <div className="card mt-6 p-6">
          <h1 className="text-center text-xl font-extrabold text-brand-blue">Nota Balik</h1>
          <p className="mt-1 text-center text-sm text-slate-500">Masuk dengan akun RIZ-Q Anda</p>
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div>
              <label className="label" htmlFor="username">Username</label>
              <input id="username" className="input" autoComplete="username" autoCapitalize="none"
                value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" type="password" className="input" autoComplete="current-password"
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-brand-red">{error}</div>}
            <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
              {loading && <Spinner />} Masuk
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
