import axios from 'axios';

export const TOKEN_KEY = 'notabalik_token';
export const USER_KEY = 'notabalik_user';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const isLogin = error.config?.url?.includes('/auth/login');
    if (error.response?.status === 401 && !isLogin) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

/** Pesan error yang ramah untuk pengguna */
export function errorMessage(err, fallback = 'Terjadi kesalahan') {
  if (err?.response?.data?.error) return err.response.data.error;
  if (err?.code === 'ERR_NETWORK') return 'Tidak dapat terhubung ke server. Periksa koneksi internet.';
  if (err?.code === 'ECONNABORTED') return 'Server terlalu lama merespons. Coba lagi.';
  return err?.message || fallback;
}

export const login = (username, password) => api.post('/auth/login', { username, password });
export const getMe = () => api.get('/auth/me');

export const listNota = (params) => api.get('/nota-balik', { params });
export const listPengirim = () => api.get('/nota-balik/pengirim');
export const getNota = (id) => api.get(`/nota-balik/${id}`);
export const createNota = (data) => api.post('/nota-balik', data);
export const updateNota = (id, data) => api.put(`/nota-balik/${id}`, data);
export const deleteNota = (id) => api.delete(`/nota-balik/${id}`);

// Buka/tutup buku (periode)
export const listPeriode = () => api.get('/periode');
export const bukaBuku = (data) => api.post('/periode/buka', data);
export const tutupBuku = (data) => api.put('/periode/tutup', data);
export const updatePeriode = (id, data) => api.put(`/periode/${id}`, data);
export const deletePeriode = (id) => api.delete(`/periode/${id}`);

export default api;
