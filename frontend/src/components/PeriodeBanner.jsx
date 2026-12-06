import { useState } from 'react';
import { ConfirmDialog, Modal, Spinner } from './ui';
import { useToast } from '../context/ToastContext';
import { bukaBuku, deletePeriode, errorMessage, tutupBuku, updatePeriode } from '../services/api';
import { formatTanggalPendek, todayStr } from '../utils/format';
import { labelPeriode, lamaHari } from '../utils/periodeFilter';

/**
 * Kartu buka/tutup buku (mengikuti PeriodeBanner di pembukuan-semangka).
 * Menutup buku tidak mengunci nota; periode dipakai untuk filter & ringkasan.
 */
export default function PeriodeBanner({ periodes, aktif, filter, onSelect, onChanged }) {
  const toast = useToast();
  const [dialog, setDialog] = useState(null); // 'buka' | 'tutup' | 'edit'
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [showRiwayat, setShowRiwayat] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const riwayat = periodes.filter((p) => !aktif || p.id !== aktif.id);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const close = () => !busy && setDialog(null);

  const openBuka = () => { setForm({ tanggal_buka: todayStr(), catatan: '' }); setDialog('buka'); };
  const openTutup = () => { setForm({ tanggal_tutup: todayStr(), catatan: aktif?.catatan || '' }); setDialog('tutup'); };
  const openEdit = (p) => {
    setForm({ id: p.id, tanggal_buka: p.tanggal_buka, tanggal_tutup: p.tanggal_tutup || '', catatan: p.catatan || '' });
    setDialog('edit');
  };

  const run = async (fn, okMsg, nextFilter) => {
    setBusy(true);
    try {
      await fn();
      toast.success(okMsg);
      setDialog(null);
      await onChanged?.();
      if (nextFilter) onSelect(nextFilter);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (dialog === 'buka') {
      if (!form.tanggal_buka) return toast.error('Tanggal mulai wajib diisi');
      return run(() => bukaBuku({ tanggal_buka: form.tanggal_buka, catatan: form.catatan }), 'Buku baru dibuka', 'periode-ini');
    }
    if (dialog === 'tutup') {
      if (!form.tanggal_tutup) return toast.error('Tanggal tutup wajib diisi');
      return run(() => tutupBuku({ tanggal_tutup: form.tanggal_tutup, catatan: form.catatan }), 'Buku ditutup', 'bulan-ini');
    }
    if (!form.tanggal_buka) return toast.error('Tanggal buka wajib diisi');
    return run(() => updatePeriode(form.id, {
      tanggal_buka: form.tanggal_buka,
      tanggal_tutup: form.tanggal_tutup || null,
      catatan: form.catatan,
    }), 'Periode diperbarui');
  };

  const handleDelete = async () => {
    const p = toDelete;
    setBusy(true);
    try {
      await deletePeriode(p.id);
      toast.success('Periode dihapus');
      setToDelete(null);
      if (filter === `periode-${p.id}` || (aktif && aktif.id === p.id && filter === 'periode-ini')) onSelect('bulan-ini');
      await onChanged?.();
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal menghapus periode'));
    } finally {
      setBusy(false);
    }
  };

  const iconBtn = 'btn-ghost h-8 w-8 shrink-0 p-0 text-base';

  return (
    <section aria-label="Periode pembukuan">
      {aktif ? (
        <div className="card border-emerald-200 bg-emerald-50/70 p-3.5">
          <div className="flex items-start gap-3">
            <span className="relative mt-1.5 flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold uppercase tracking-wide text-emerald-700">Periode Aktif</div>
              <div className="font-bold text-slate-900">📗 {formatTanggalPendek(aktif.tanggal_buka)} – Sekarang</div>
              <div className="text-xs text-slate-600">
                Berjalan {lamaHari(aktif)} hari{aktif.catatan ? ` · ${aktif.catatan}` : ''}
              </div>
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {riwayat.length > 0
              ? <RiwayatToggle n={riwayat.length} open={showRiwayat} onToggle={() => setShowRiwayat((v) => !v)} />
              : <span />}
            <div className="ml-auto flex gap-2">
              <button type="button" className="btn border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50" title="Edit Periode" aria-label="Edit periode aktif" onClick={() => openEdit(aktif)}>
                ✏️ Edit
              </button>
              <button type="button" className="btn border border-red-200 bg-white px-3 py-1.5 text-sm text-brand-red hover:bg-red-50" onClick={openTutup}>
                📕 Tutup Buku
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="card border-dashed border-slate-300 p-3.5">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="font-bold text-slate-800">Belum ada periode aktif</div>
              <div className="text-xs text-slate-500">Buka buku untuk mulai pembukuan baru</div>
            </div>
            <button type="button" className="btn shrink-0 bg-emerald-600 px-3 py-1.5 text-sm text-white hover:bg-emerald-700" onClick={openBuka}>
              📗 Buka Buku
            </button>
          </div>
          {riwayat.length > 0 && (
            <div className="mt-2"><RiwayatToggle n={riwayat.length} open={showRiwayat} onToggle={() => setShowRiwayat((v) => !v)} /></div>
          )}
        </div>
      )}

      {showRiwayat && riwayat.length > 0 && (
        <ul className="card mt-2 divide-y divide-slate-100 overflow-hidden">
          {riwayat.map((p) => {
            const selected = filter === `periode-${p.id}`;
            return (
              <li key={p.id} className={`flex items-center gap-1 px-3 py-2 ${selected ? 'bg-blue-50' : ''}`}>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onSelect(`periode-${p.id}`)}>
                  <div className={`text-sm font-semibold ${selected ? 'text-brand-blue' : 'text-slate-800'}`}>📚 {labelPeriode(p)}</div>
                  {p.catatan && <div className="truncate text-xs text-slate-500">{p.catatan}</div>}
                </button>
                <button type="button" className={iconBtn} title="Edit Periode" aria-label={`Edit periode ${labelPeriode(p)}`} onClick={() => openEdit(p)}>✏️</button>
                <button type="button" className={iconBtn} title="Hapus Periode" aria-label={`Hapus periode ${labelPeriode(p)}`} onClick={() => setToDelete(p)}>🗑️</button>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={!!dialog}
        busy={busy}
        onClose={close}
        title={dialog === 'buka' ? '📗 Buka Buku Baru' : dialog === 'tutup' ? '📕 Tutup Buku' : '✏️ Edit Periode'}
        subtitle={dialog === 'buka' ? 'Mulai periode pembukuan baru' : dialog === 'tutup' ? 'Akhiri periode aktif saat ini' : 'Koreksi tanggal atau catatan periode'}
        footer={(
          <>
            <button type="button" className="btn-outline flex-1" onClick={close} disabled={busy}>Batal</button>
            <button type="submit" form="periode-form" className={`${dialog === 'tutup' ? 'btn-red' : 'btn-primary'} flex-1`} disabled={busy}>
              {busy && <Spinner />} {busy ? 'Memproses...' : dialog === 'buka' ? '📗 Buka Buku' : dialog === 'tutup' ? '📕 Tutup Buku' : 'Simpan'}
            </button>
          </>
        )}
      >
        <form id="periode-form" className="space-y-3" onSubmit={submit}>
          {dialog === 'tutup' && aktif && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <div className="text-xs text-slate-500">Periode saat ini</div>
              <div className="font-semibold text-slate-800">{formatTanggalPendek(aktif.tanggal_buka)} – Sekarang ({lamaHari(aktif)} hari)</div>
            </div>
          )}
          {(dialog === 'buka' || dialog === 'edit') && (
            <div>
              <label className="label" htmlFor="p-buka">{dialog === 'buka' ? 'Tanggal Mulai' : 'Tanggal Buka'}</label>
              <input id="p-buka" type="date" className="input" required value={form.tanggal_buka || ''} onChange={set('tanggal_buka')} />
            </div>
          )}
          {(dialog === 'tutup' || dialog === 'edit') && (
            <div>
              <label className="label" htmlFor="p-tutup">Tanggal Tutup</label>
              <input
                id="p-tutup" type="date" className="input" required={dialog === 'tutup'}
                min={dialog === 'tutup' ? aktif?.tanggal_buka : form.tanggal_buka || undefined}
                value={form.tanggal_tutup || ''} onChange={set('tanggal_tutup')}
              />
              {dialog === 'edit' && <p className="mt-1 text-xs text-slate-500">Kosongkan jika periode masih aktif</p>}
            </div>
          )}
          <div>
            <label className="label" htmlFor="p-catatan">Catatan <span className="font-normal text-slate-400">(opsional)</span></label>
            <input
              id="p-catatan" className="input" maxLength={500} value={form.catatan || ''} onChange={set('catatan')}
              placeholder={dialog === 'tutup' ? 'Misal: Tutup buku akhir periode' : 'Misal: Periode Juli-Agustus'}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        danger
        loading={busy}
        title="Hapus periode ini?"
        message={toDelete && <>Periode <b>{labelPeriode(toDelete)}</b> akan dihapus. Nota di dalamnya <b>tidak</b> ikut terhapus.</>}
        confirmText="Hapus"
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </section>
  );
}

function RiwayatToggle({ n, open, onToggle }) {
  return (
    <button type="button" className="text-xs font-semibold text-slate-600 hover:text-brand-blue" onClick={onToggle} aria-expanded={open}>
      📚 Riwayat Periode ({n}) {open ? '▲' : '▼'}
    </button>
  );
}
