import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import logoUrl from '../assets/logo-rizq.jpg';
import { useAuth } from '../context/AuthContext';

export function Spinner({ className = 'h-4 w-4' }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function AppHeader({ right }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="h-1 bg-gradient-to-r from-brand-red via-brand-red to-brand-blue" />
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <img src={logoUrl} alt="RIZ-Q Semangka" className="h-9 w-auto sm:h-10" />
          <span className="hidden border-l border-slate-200 pl-3 sm:block">
            <span className="block text-base font-extrabold leading-tight text-brand-blue">Nota Balik</span>
            <span className="block text-xs text-slate-500">RIZ-Q Semangka</span>
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {right}
          {user && (
            <button
              type="button"
              className="btn-ghost px-2.5 text-xs sm:text-sm"
              title={`Keluar (${user.nama})`}
              onClick={() => { logout(); navigate('/login'); }}
            >
              <span className="hidden max-w-[10rem] truncate md:inline">{user.nama}</span>
              <span className="text-slate-400">Keluar</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export function ConfirmDialog({ open, title, message, confirmText = 'Ya', cancelText = 'Batal', danger, loading, onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !loading) onCancel?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-900/50 p-3 sm:items-center"
      style={{ paddingBottom: 'max(0.75rem, var(--badge-space, 0px))' }}
      onClick={() => !loading && onCancel?.()}
    >
      <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-slate-900">{title}</h3>
        <div className="mt-2 text-sm text-slate-600">{message}</div>
        <div className="mt-5 flex gap-2">
          <button type="button" className="btn-outline flex-1" onClick={onCancel} disabled={loading}>{cancelText}</button>
          <button type="button" className={`${danger ? 'btn-red' : 'btn-primary'} flex-1`} onClick={onConfirm} disabled={loading} autoFocus>
            {loading && <Spinner />} {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Dialog umum (bottom sheet di HP, tengah di layar lebar) */
export function Modal({ open, title, subtitle, onClose, busy, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-900/50 p-3 sm:items-center"
      style={{ paddingBottom: 'max(0.75rem, var(--badge-space, 0px))' }}
      onClick={() => !busy && onClose?.()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 pb-3 pt-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" className="btn-ghost -mr-2 px-2 text-lg leading-none" onClick={onClose} disabled={busy} aria-label="Tutup">×</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function FullPageLoader({ text = 'Memuat...' }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-500">
      <Spinner className="h-7 w-7 text-brand-blue" />
      <span className="text-sm">{text}</span>
    </div>
  );
}
