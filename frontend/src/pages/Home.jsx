import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppHeader, ConfirmDialog, Spinner } from '../components/ui';
import FilterChips from '../components/FilterChips';
import PengirimFilter from '../components/PengirimFilter';
import PeriodeBanner from '../components/PeriodeBanner';
import RingkasanCards from '../components/RingkasanCards';
import { useToast } from '../context/ToastContext';
import useNotaExporter from '../hooks/useNotaExporter';
import { deleteNota, errorMessage, getNota, listNota, listPengirim, listPeriode } from '../services/api';
import { getRange, labelRange, loadFilter, saveFilter } from '../utils/periodeFilter';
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
  const stored = useRef(loadFilter()).current;
  const [filter, setFilter] = useState(stored?.filter || null); // null = tentukan setelah periode dimuat
  const [custom, setCustom] = useState(stored?.custom || { dari: '', sampai: '' });
  const [pengirim, setPengirim] = useState(stored?.pengirim || ''); // '' = semua pengirim
  const [pengirimList, setPengirimList] = useState([]);
  const [pengirimLoading, setPengirimLoading] = useState(true);
  const [periodes, setPeriodes] = useState([]);
  const [periodesLoaded, setPeriodesLoaded] = useState(false);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null);
  const [dataKey, setDataKey] = useState(null); // filter milik data yang sedang tampil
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

  const aktif = periodes.find((p) => !p.tanggal_tutup) || null;

  const loadPeriodes = useCallback(async () => {
    try {
      const { data } = await listPeriode();
      setPeriodes(data);
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal memuat periode'));
    } finally {
      setPeriodesLoaded(true);
    }
  }, [toast]);

  useEffect(() => { loadPeriodes(); }, [loadPeriodes]);

  const loadPengirim = useCallback(async () => {
    setPengirimLoading(true);
    try {
      const { data } = await listPengirim();
      setPengirimList(data.data);
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal memuat daftar pengirim'));
    } finally {
      setPengirimLoading(false);
    }
  }, [toast]);

  useEffect(() => { loadPengirim(); }, [loadPengirim]);

  // Filter awal & penyesuaian (sama dengan pembukuan): ada buku aktif → "Periode Ini", jika tidak → "Bulan Ini"
  useEffect(() => {
    if (!periodesLoaded) return;
    if (!filter) setFilter(aktif ? 'periode-ini' : 'bulan-ini');
    else if (filter === 'periode-ini' && !aktif) setFilter('bulan-ini');
    else if (filter.startsWith('periode-') && filter !== 'periode-ini'
      && !periodes.some((p) => `periode-${p.id}` === filter)) setFilter('bulan-ini');
  }, [periodesLoaded, filter, aktif, periodes]);

  useEffect(() => { if (filter) saveFilter({ filter, custom, pengirim }); }, [filter, custom, pengirim]);

  const range = getRange(filter, { aktif, periodes, custom });
  const { dari, sampai } = range;
  const ready = periodesLoaded && !!filter;

  const load = useCallback(async (pageToLoad = 1) => {
    const id = ++reqId.current;
    if (pageToLoad === 1) setLoading(true); else setLoadingMore(true);
    setError('');
    try {
      const { data } = await listNota({
        q: debouncedQ || undefined, pengirim: pengirim || undefined, from: dari || undefined, to: sampai || undefined, page: pageToLoad, limit: PAGE_SIZE,
      });
      if (id !== reqId.current) return;
      setRows((prev) => (pageToLoad === 1 ? data.data : [...prev, ...data.data]));
      setTotal(data.total);
      if (pageToLoad === 1) { setSummary(data.summary); setDataKey(`${debouncedQ}|${pengirim}|${dari}|${sampai}`); }
      setPage(pageToLoad);
    } catch (err) {
      if (id === reqId.current) {
        setError(errorMessage(err, 'Gagal memuat daftar nota'));
        if (pageToLoad === 1) setDataKey(`${debouncedQ}|${pengirim}|${dari}|${sampai}`);
      }
    } finally {
      if (id === reqId.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [debouncedQ, pengirim, dari, sampai]);

  useEffect(() => { if (ready) load(1); }, [ready, load]);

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
      loadPengirim();
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal menghapus nota'));
    } finally {
      setDeleting(false);
    }
  };

  // Data lama (filter sebelumnya) jangan sempat tampil dengan label filter baru
  const busy = loading || !ready || dataKey !== `${debouncedQ}|${pengirim}|${dari}|${sampai}`;
  const rangeText = labelRange(range, { berjalan: filter === 'periode-ini' || (!!filter && filter.startsWith('periode-') && !sampai) });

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
              {busy ? 'Memuat...' : `${total} nota${pengirim ? ` dari ${pengirim}` : ''}${debouncedQ ? ' sesuai pencarian' : ''} · ${rangeText}`}
            </p>
          </div>
        </div>

        {/* Buka/tutup buku */}
        <div className="mt-4">
          {periodesLoaded
            ? <PeriodeBanner periodes={periodes} aktif={aktif} filter={filter} onSelect={setFilter} onChanged={loadPeriodes} />
            : <div className="h-[74px] animate-pulse rounded-xl bg-slate-200/70" />}
        </div>

        {/* Filter tanggal & pencarian */}
        <div className="card mt-3 space-y-3 p-3">
          {filter && (
            <FilterChips filter={filter} onChange={setFilter} aktif={aktif} periodes={periodes} custom={custom} onCustomChange={setCustom} />
          )}
          <PengirimFilter value={pengirim} onChange={setPengirim} pengirimList={pengirimList} loading={pengirimLoading} />
          <div className="relative">
            <label className="sr-only" htmlFor="q">Cari</label>
            <input id="q" className="input pr-9" placeholder="Cari nama pengirim, NOPOL, atau kode..." value={q} onChange={(e) => setQ(e.target.value)} />
            {q && (
              <button type="button" className="absolute inset-y-0 right-0 px-3 text-lg text-slate-400 hover:text-slate-600" onClick={() => setQ('')} aria-label="Hapus pencarian">×</button>
            )}
          </div>
        </div>

        {/* Ringkasan sesuai filter */}
        <div className="mt-3">
          <RingkasanCards summary={summary} loading={busy} />
        </div>

        {/* Isi */}
        <div className="mt-4">
          {busy ? (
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
              <p className="text-lg font-bold text-slate-800">{debouncedQ ? 'Tidak ada nota yang cocok' : pengirim ? `Belum ada nota dari ${pengirim} di rentang ini` : 'Belum ada nota di rentang ini'}</p>
              <p className="max-w-sm text-sm text-slate-500">
                {debouncedQ ? `Tidak ditemukan "${debouncedQ}" pada ${rangeText}.` : `${rangeText}. Pilih filter lain atau buat nota baru.`}
              </p>
              {debouncedQ
                ? <button type="button" className="btn-outline" onClick={() => setQ('')}>Hapus pencarian</button>
                : pengirim
                ? <button type="button" className="btn-outline" onClick={() => setPengirim('')}>Tampilkan semua pengirim</button>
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
