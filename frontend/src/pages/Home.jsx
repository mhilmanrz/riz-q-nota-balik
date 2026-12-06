import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppHeader, ConfirmDialog, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import useNotaExporter from '../hooks/useNotaExporter';
import { deleteNota, errorMessage, getNota, listNota } from '../services/api';
import { formatKg, formatRupiah, formatTanggalPendek } from '../utils/format';

const PAGE_SIZE = 20;

function IconBtn({ children, className = '', ...props }) {
  return (
    <button type="button" className={`btn px-2.5 py-1.5 text-xs ${className}`} {...props}>
      {children}
    </button>
  );
}

export default function Home() {
  const toast = useToast();
  const navigate = useNavigate();
  const { exportNota, stage } = useNotaExporter();

  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exportingId, setExportingId] = useState(null);
  const reqId = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async (pageToLoad = 1) => {
    const id = ++reqId.current;
    if (pageToLoad === 1) setLoading(true); else setLoadingMore(true);
    setError('');
    try {
      const { data } = await listNota({
        q: debouncedQ || undefined, from: from || undefined, to: to || undefined, page: pageToLoad, limit: PAGE_SIZE,
      });
      if (id !== reqId.current) return;
      setRows((prev) => (pageToLoad === 1 ? data.data : [...prev, ...data.data]));
      setTotal(data.total);
      setPage(pageToLoad);
    } catch (err) {
      if (id === reqId.current) setError(errorMessage(err, 'Gagal memuat daftar nota'));
    } finally {
      if (id === reqId.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [debouncedQ, from, to]);

  useEffect(() => { load(1); }, [load]);

  const handleExport = async (row) => {
    setExportingId(row.id);
    try {
      const { data } = await getNota(row.id);
      await exportNota(data);
      toast.success('Gambar JPG nota berhasil diunduh');
    } catch (err) {
      toast.error(`Export JPG gagal: ${errorMessage(err)}`);
    } finally {
      setExportingId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteNota(toDelete.id);
      toast.success('Nota berhasil dihapus');
      setToDelete(null);
      load(1);
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal menghapus nota'));
    } finally {
      setDeleting(false);
    }
  };

  const hasFilter = !!(debouncedQ || from || to);
  const resetFilter = () => { setQ(''); setFrom(''); setTo(''); };

  const actions = (row) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <IconBtn className="border border-slate-200 bg-white text-slate-700 hover:bg-slate-50" onClick={() => navigate(`/nota/${row.id}`)}>Detail</IconBtn>
      <IconBtn className="border border-slate-200 bg-white text-brand-blue hover:bg-blue-50" onClick={() => navigate(`/nota/${row.id}/edit`)}>Edit</IconBtn>
      <IconBtn className="bg-brand-blue text-white hover:bg-brand-blue-dark" onClick={() => handleExport(row)} disabled={exportingId !== null}>
        {exportingId === row.id ? <Spinner className="h-3.5 w-3.5" /> : null} JPG
      </IconBtn>
      <IconBtn className="text-brand-red hover:bg-red-50" onClick={() => setToDelete(row)} aria-label="Hapus nota">Hapus</IconBtn>
    </div>
  );

  return (
    <div className="min-h-dvh pb-[calc(6rem_+_var(--badge-space,0px))] sm:pb-[calc(2.5rem_+_var(--badge-space,0px))]">
      <AppHeader
        right={(
          <Link to="/nota/baru" className="btn-red hidden sm:inline-flex">
            <span className="text-lg leading-none">+</span> Buat Nota
          </Link>
        )}
      />

      <main className="mx-auto max-w-7xl px-4 pt-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Daftar Nota Balik</h1>
            <p className="text-sm text-slate-500">
              {loading ? 'Memuat...' : `${total} nota${hasFilter ? ' sesuai filter' : ''}`}
            </p>
          </div>
        </div>

        {/* Pencarian & filter */}
        <div className="card mt-4 grid grid-cols-2 gap-3 p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
          <div className="col-span-2 sm:col-span-1">
            <label className="label text-xs" htmlFor="q">Cari</label>
            <input id="q" className="input" placeholder="Nama pengirim, NOPOL, atau kode..." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="min-w-0">
            <label className="label text-xs" htmlFor="from">Dari tanggal</label>
            <input id="from" type="date" className="input" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="min-w-0">
            <label className="label text-xs" htmlFor="to">Sampai tanggal</label>
            <input id="to" type="date" className="input" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </div>
          <button type="button" className="btn-ghost col-span-2 sm:col-span-1" onClick={resetFilter} disabled={!hasFilter && !q}>
            Reset
          </button>
        </div>

        {/* Isi */}
        <div className="mt-4">
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-200/70" />)}
            </div>
          ) : error ? (
            <div className="card flex flex-col items-center gap-3 p-8 text-center">
              <p className="font-medium text-brand-red">{error}</p>
              <button type="button" className="btn-outline" onClick={() => load(1)}>Coba lagi</button>
            </div>
          ) : rows.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-2xl">🧾</div>
              <p className="text-lg font-bold text-slate-800">{hasFilter ? 'Tidak ada nota yang cocok' : 'Belum ada nota'}</p>
              <p className="max-w-sm text-sm text-slate-500">
                {hasFilter ? 'Coba ubah kata kunci atau rentang tanggal.' : 'Mulai buat nota balik pertama Anda.'}
              </p>
              {hasFilter
                ? <button type="button" className="btn-outline" onClick={resetFilter}>Reset filter</button>
                : <Link to="/nota/baru" className="btn-red">+ Buat Nota</Link>}
            </div>
          ) : (
            <>
              {/* Desktop: tabel */}
              <div className="card hidden overflow-hidden lg:block">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Kepada (Pengirim)</th>
                      <th className="px-4 py-3">NOPOL</th>
                      <th className="px-4 py-3">Kode</th>
                      <th className="px-4 py-3 text-right">Total Berat</th>
                      <th className="px-4 py-3 text-right">Jumlah Akhir</th>
                      <th className="px-4 py-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/60">
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTanggalPendek(r.tanggal)}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          <Link to={`/nota/${r.id}`} className="hover:text-brand-blue">{r.nama_pengirim}</Link>
                          <div className="text-xs font-normal text-slate-400">{r.jumlah_barang} barang</div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">{r.nopol || '-'}</td>
                        <td className="px-4 py-3 text-slate-600">{r.kode || '-'}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatKg(r.total_berat)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-brand-blue">{formatRupiah(r.total_akhir)}</td>
                        <td className="px-4 py-3">{actions(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile/tablet: card */}
              <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
                {rows.map((r) => (
                  <div key={r.id} className="card p-4">
                    <Link to={`/nota/${r.id}`} className="block">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-base font-bold text-slate-900">{r.nama_pengirim}</div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {formatTanggalPendek(r.tanggal)}
                            {r.nopol && <> · <span className="font-mono">{r.nopol}</span></>}
                            {r.kode && <> · {r.kode}</>}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold tabular-nums text-brand-blue">{formatRupiah(r.total_akhir)}</div>
                          <div className="text-xs tabular-nums text-slate-500">{formatKg(r.total_berat)}</div>
                        </div>
                      </div>
                    </Link>
                    <div className="mt-3 border-t border-slate-100 pt-3">{actions(r)}</div>
                  </div>
                ))}
              </div>

              {rows.length < total && (
                <div className="mt-4 flex justify-center">
                  <button type="button" className="btn-outline" onClick={() => load(page + 1)} disabled={loadingMore}>
                    {loadingMore && <Spinner />} Muat lebih banyak ({total - rows.length} lagi)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Tombol buat nota mengambang di HP */}
      <Link
        to="/nota/baru"
        className="btn-red fixed bottom-5 left-4 z-20 rounded-full px-5 py-3.5 text-base shadow-lg shadow-red-500/30 sm:hidden"
      >
        <span className="text-xl leading-none">+</span> Buat Nota
      </Link>

      <ConfirmDialog
        open={!!toDelete}
        danger
        loading={deleting}
        title="Hapus nota ini?"
        message={toDelete && (
          <>Nota untuk <b>{toDelete.nama_pengirim}</b> tanggal {formatTanggalPendek(toDelete.tanggal)} beserta seluruh barangnya akan dihapus permanen.</>
        )}
        confirmText="Hapus"
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
      {stage}
    </div>
  );
}
