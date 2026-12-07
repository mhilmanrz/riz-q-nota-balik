import { useMemo, useState } from 'react';
import { Modal, Spinner } from './ui';

/**
 * Filter nama pengirim. value = '' berarti semua pengirim.
 * pengirimList: [{ nama, jumlah_nota }] — semua pengirim yang pernah ada (dari server).
 */
export default function PengirimFilter({ value, onChange, pengirimList, loading }) {
  const [open, setOpen] = useState(false);
  const [cari, setCari] = useState('');

  const hasil = useMemo(() => {
    const k = cari.trim().toLowerCase();
    return k ? pengirimList.filter((p) => p.nama.toLowerCase().includes(k)) : pengirimList;
  }, [cari, pengirimList]);

  const pilih = (nama) => { onChange(nama); setOpen(false); setCari(''); };
  const tutup = () => { setOpen(false); setCari(''); };
  const sama = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-semibold transition sm:flex-none ${
          value ? 'border-brand-blue bg-blue-50 text-brand-blue' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
        }`}
        aria-haspopup="dialog"
      >
        <span aria-hidden="true">👤</span>
        <span className="truncate">{value || 'Semua pengirim'}</span>
        <span className="ml-auto pl-1 text-xs text-slate-400" aria-hidden="true">▼</span>
      </button>
      {value && (
        <button type="button" className="btn-ghost shrink-0 px-2.5 py-2 text-xs text-slate-500" onClick={() => onChange('')}>
          × Semua
        </button>
      )}

      <Modal open={open} onClose={tutup} title="👤 Filter Pengirim" subtitle="Tampilkan nota satu pengirim saja">
        <input
          className="input mb-3"
          placeholder="Cari nama pengirim..."
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          aria-label="Cari nama pengirim"
        />
        <ul className="-mx-2 space-y-1">
          {!cari && (
            <li>
              <button type="button" className={`w-full rounded-lg px-3 py-2 text-left font-semibold hover:bg-slate-50 ${!value ? 'bg-blue-50 text-brand-blue' : 'text-slate-800'}`} onClick={() => pilih('')}>
                Semua pengirim
              </button>
            </li>
          )}
          {loading && pengirimList.length === 0 ? (
            <li className="flex justify-center py-4 text-slate-400"><Spinner /></li>
          ) : hasil.length === 0 ? (
            <li className="px-3 py-4 text-center text-sm text-slate-500">
              {cari ? `Tidak ada pengirim "${cari.trim()}"` : 'Belum ada pengirim'}
            </li>
          ) : hasil.map((p) => {
            const on = !!value && sama(value, p.nama);
            return (
              <li key={p.nama.toLowerCase()}>
                <button
                  type="button"
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-50 ${on ? 'bg-blue-50' : ''}`}
                  onClick={() => pilih(p.nama)}
                >
                  <span className={`min-w-0 flex-1 truncate font-semibold ${on ? 'text-brand-blue' : 'text-slate-800'}`}>{p.nama}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-400">{p.jumlah_nota} nota</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </div>
  );
}
