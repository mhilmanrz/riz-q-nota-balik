import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppHeader, ConfirmDialog, FullPageLoader, Spinner } from '../components/ui';
import ScaledNota from '../components/ScaledNota';
import { useToast } from '../context/ToastContext';
import useNotaExporter from '../hooks/useNotaExporter';
import { deleteNota, errorMessage, getNota } from '../services/api';
import { formatAngka, formatKg, formatRupiah, formatTanggalPanjang } from '../utils/format';

function Info({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 font-semibold text-slate-900">{children || '-'}</dd>
    </div>
  );
}

export default function NotaDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { exportNota, exporting, stage } = useNotaExporter();
  const [nota, setNota] = useState(null);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let alive = true;
    getNota(id)
      .then(({ data }) => alive && setNota(data))
      .catch((err) => alive && setError(errorMessage(err, 'Gagal memuat nota')));
    return () => { alive = false; };
  }, [id]);

  const handleExport = async () => {
    try {
      await exportNota(nota);
      toast.success('Gambar JPG nota berhasil diunduh');
    } catch (err) {
      toast.error(`Export JPG gagal: ${errorMessage(err)}`);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteNota(nota.id);
      toast.success('Nota berhasil dihapus');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal menghapus nota'));
      setDeleting(false);
    }
  };

  if (error) {
    return (
      <>
        <AppHeader />
        <div className="mx-auto max-w-md p-6 text-center">
          <p className="font-medium text-brand-red">{error}</p>
          <Link to="/" className="btn-outline mt-4">Kembali ke daftar</Link>
        </div>
      </>
    );
  }
  if (!nota) return (<><AppHeader /><FullPageLoader text="Memuat nota..." /></>);

  return (
    <div className="min-h-dvh pb-[calc(2.5rem_+_var(--badge-space,0px))]">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-4 pt-4">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Link to="/" className="btn-ghost -ml-2 px-2" aria-label="Kembali"><span className="text-lg">←</span></Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold text-slate-900 sm:text-2xl">Nota untuk {nota.nama_pengirim}</h1>
            <p className="text-sm text-slate-500">{formatTanggalPanjang(nota.tanggal)}</p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <button type="button" className="btn-primary flex-1 sm:flex-none" onClick={handleExport} disabled={exporting}>
              {exporting && <Spinner />} Export JPG
            </button>
            <Link to={`/nota/${nota.id}/edit`} className="btn-outline flex-1 sm:flex-none">Edit</Link>
            <button type="button" className="btn-outline flex-1 text-brand-red sm:flex-none" onClick={() => setConfirmDelete(true)}>Hapus</button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
          <div className="min-w-0 space-y-4">
            <section className="card p-4">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <Info label="Tanggal">{formatTanggalPanjang(nota.tanggal)}</Info>
                <Info label="Kepada (Pengirim)">{nota.nama_pengirim}</Info>
                <Info label="NOPOL"><span className="font-mono">{nota.nopol}</span></Info>
                <Info label="Kode">{nota.kode}</Info>
              </dl>
            </section>

            <section className="card overflow-hidden">
              <div className="border-b border-slate-100 px-4 py-3 text-sm font-bold uppercase tracking-wide text-brand-blue">
                Barang ({nota.items.length})
              </div>
              <ul className="divide-y divide-slate-100">
                {nota.items.map((it) => (
                  <li key={it.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-brand-blue">{it.nomor_urut}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900">{it.nama_barang}</div>
                      <div className="text-xs tabular-nums text-slate-500">{formatAngka(it.berat)} {it.satuan} × {formatRupiah(it.harga)}</div>
                    </div>
                    <div className="font-semibold tabular-nums">{formatRupiah(it.subtotal)}</div>
                  </li>
                ))}
              </ul>
              <dl className="space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                <div className="flex justify-between"><dt className="text-slate-600">Total berat</dt><dd className="font-semibold tabular-nums">{formatKg(nota.total_berat)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">Jumlah</dt><dd className="font-semibold tabular-nums">{formatRupiah(nota.subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-600">BB</dt><dd className="font-semibold tabular-nums">{formatRupiah(nota.bb)}</dd></div>
                <div className="flex justify-between text-base"><dt className="font-bold text-brand-blue">Jumlah Akhir</dt><dd className="font-extrabold tabular-nums text-brand-blue">{formatRupiah(nota.total_akhir)}</dd></div>
              </dl>
            </section>
          </div>

          <section aria-label="Tampilan nota" className="min-w-0">
            <div className="rounded-xl border border-slate-200 bg-slate-200/60 p-2 sm:p-3">
              <div className="overflow-hidden rounded-md bg-white shadow-md">
                <ScaledNota data={nota} />
              </div>
            </div>
          </section>
        </div>
      </main>

      <ConfirmDialog
        open={confirmDelete}
        danger
        loading={deleting}
        title="Hapus nota ini?"
        message={<>Nota untuk <b>{nota.nama_pengirim}</b> beserta seluruh barangnya akan dihapus permanen.</>}
        confirmText="Hapus"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
      {stage}
    </div>
  );
}
