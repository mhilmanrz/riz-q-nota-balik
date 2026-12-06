import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppHeader, ConfirmDialog, FullPageLoader, Spinner } from '../components/ui';
import NumberField from '../components/NumberField';
import ScaledNota from '../components/ScaledNota';
import { useToast } from '../context/ToastContext';
import useNotaExporter from '../hooks/useNotaExporter';
import { createNota, errorMessage, getNota, updateNota } from '../services/api';
import { hitungBaris, hitungPreview, validateAndCalculate } from '../utils/notaCalc';
import { formatAngka, formatKg, formatRupiah, todayStr } from '../utils/format';

let keySeq = 0;
const newItem = (data = {}) => {
  keySeq += 1;
  return { key: `r${Date.now()}${keySeq}`, berat: '', satuan: 'kg', nama_barang: '', harga: '', ...data };
};

const emptyForm = () => ({
  tanggal: todayStr(),
  nopol: '',
  kode: '',
  nama_pengirim: '',
  bb: '',
  items: [newItem()],
});

function notaToForm(n) {
  return {
    tanggal: n.tanggal,
    nopol: n.nopol || '',
    kode: n.kode || '',
    nama_pengirim: n.nama_pengirim || '',
    bb: n.bb ? String(n.bb) : '',
    items: n.items.length
      ? n.items.map((it) => newItem({
        berat: String(it.berat),
        satuan: it.satuan || 'kg',
        nama_barang: it.nama_barang,
        harga: String(it.harga),
      }))
      : [newItem()],
  };
}

const snapshot = (f) => JSON.stringify({ ...f, items: f.items.map(({ key, ...rest }) => rest) });

function FieldError({ msg }) {
  return msg ? <p className="field-error">{msg}</p> : null;
}

export default function NotaForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const toast = useToast();
  const { exportNota, stage } = useNotaExporter();

  const [form, setForm] = useState(emptyForm);
  const [initialSnap, setInitialSnap] = useState(() => snapshot(form));
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState(null);
  const [saving, setSaving] = useState(null); // null | 'save' | 'export'
  const [confirmLeave, setConfirmLeave] = useState(false);
  const previewRef = useRef(null);
  const formRef = useRef(null);

  // ---- muat data lama (mode edit) ----
  useEffect(() => {
    if (!isEdit) return;
    let alive = true;
    getNota(id)
      .then(({ data }) => {
        if (!alive) return;
        const f = notaToForm(data);
        setForm(f);
        setInitialSnap(snapshot(f));
      })
      .catch((err) => alive && setLoadError(errorMessage(err, 'Gagal memuat nota')))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [id, isEdit]);

  // ---- satu sumber kebenaran: form → preview & validasi ----
  const preview = useMemo(() => hitungPreview(form), [form]);
  const validation = useMemo(() => validateAndCalculate(form), [form]);
  const errors = serverErrors || (submitted ? validation.errors : {});
  const rowErrors = errors.rows || {};
  const dirty = snapshot(form) !== initialSnap;

  const previewData = useMemo(() => ({
    tanggal: form.tanggal,
    nopol: form.nopol.trim().toUpperCase(),
    kode: form.kode.trim(),
    nama_pengirim: form.nama_pengirim.trim(),
    ...preview,
  }), [form.tanggal, form.nopol, form.kode, form.nama_pengirim, preview]);

  // Peringatan saat menutup tab dengan perubahan belum disimpan
  useEffect(() => {
    if (!dirty || saving) return undefined;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty, saving]);

  // ---- updater ----
  const setField = (name, value) => {
    setServerErrors(null);
    setForm((f) => ({ ...f, [name]: value }));
  };
  const setItem = (key, name, value) => {
    setServerErrors(null);
    setForm((f) => ({ ...f, items: f.items.map((it) => (it.key === key ? { ...it, [name]: value } : it)) }));
  };
  const focusField = (key, field) => {
    requestAnimationFrame(() => {
      formRef.current?.querySelector(`[data-row="${key}"][data-field="${field}"]`)?.focus();
    });
  };
  const addItem = () => {
    const it = newItem();
    setForm((f) => ({ ...f, items: [...f.items, it] }));
    focusField(it.key, 'nama_barang');
  };
  const removeItem = (key) => {
    setServerErrors(null);
    setForm((f) => {
      const items = f.items.filter((it) => it.key !== key);
      return { ...f, items: items.length ? items : [newItem()] };
    });
  };
  const onHargaKeyDown = (e, index) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (index === form.items.length - 1) addItem();
      else focusField(form.items[index + 1].key, 'nama_barang');
    }
  };

  // ---- simpan ----
  const scrollToFirstError = () => {
    requestAnimationFrame(() => {
      const el = formRef.current?.querySelector('[aria-invalid="true"], .field-error');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el?.focus) el.focus({ preventScroll: true });
    });
  };

  const save = useCallback(async (withExport) => {
    setSubmitted(true);
    setServerErrors(null);
    if (!validation.ok) {
      toast.error('Periksa kembali isian yang ditandai merah');
      scrollToFirstError();
      return;
    }
    setSaving(withExport ? 'export' : 'save');
    const payload = {
      tanggal: form.tanggal,
      nopol: form.nopol,
      kode: form.kode,
      nama_pengirim: form.nama_pengirim,
      bb: form.bb,
      items: form.items.map(({ key, ...rest }) => rest),
    };
    let saved;
    try {
      const { data } = isEdit ? await updateNota(id, payload) : await createNota(payload);
      saved = data;
      setInitialSnap(snapshot(form));
    } catch (err) {
      setSaving(null);
      if (err.response?.status === 422 && err.response.data?.errors) {
        setServerErrors(err.response.data.errors);
        scrollToFirstError();
      }
      toast.error(errorMessage(err, 'Gagal menyimpan nota'));
      return;
    }

    if (withExport) {
      try {
        // Export memakai data hasil hitung ulang server (sama persis dengan yang tersimpan)
        await exportNota(saved);
        toast.success('Nota tersimpan dan JPG berhasil diunduh');
      } catch (err) {
        toast.error(`Nota sudah tersimpan, tetapi export JPG gagal (${errorMessage(err)}). Anda bisa export ulang dari daftar nota.`, 9000);
      }
    } else {
      toast.success(isEdit ? 'Perubahan nota tersimpan' : 'Nota berhasil disimpan');
    }
    setSaving(null);
    navigate('/', { replace: true });
  }, [validation.ok, form, isEdit, id, exportNota, navigate, toast]);

  const goBack = () => {
    if (dirty && !saving) setConfirmLeave(true);
    else navigate(isEdit ? `/nota/${id}` : '/');
  };

  if (loading) return (<><AppHeader /><FullPageLoader text="Memuat nota..." /></>);
  if (loadError) {
    return (
      <>
        <AppHeader />
        <div className="mx-auto max-w-md p-6 text-center">
          <p className="font-medium text-brand-red">{loadError}</p>
          <Link to="/" className="btn-outline mt-4">Kembali ke daftar</Link>
        </div>
      </>
    );
  }

  const busy = saving !== null;

  return (
    <div className="min-h-dvh pb-[calc(7rem_+_var(--badge-space,0px))]">
      <AppHeader />

      <main className="mx-auto max-w-7xl px-4 pt-4">
        <div className="mb-4 flex items-center gap-3">
          <button type="button" onClick={goBack} className="btn-ghost -ml-2 px-2" aria-label="Kembali">
            <span className="text-lg">←</span>
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">{isEdit ? 'Edit Nota Balik' : 'Buat Nota Balik'}</h1>
            <p className="text-xs text-slate-500 sm:text-sm">Preview di {''}
              <span className="hidden lg:inline">sebelah kanan</span>
              <span className="lg:hidden">bawah form</span> berubah otomatis saat Anda mengetik.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
          {/* ================= FORM ================= */}
          <form ref={formRef} onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate className="min-w-0 space-y-4">
            {/* Informasi transaksi */}
            <section className="card p-4">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-brand-blue">Informasi Transaksi</h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  <label className="label" htmlFor="tanggal">Tanggal</label>
                  <input id="tanggal" type="date" className={`input ${errors.tanggal ? 'input-error' : ''}`}
                    aria-invalid={!!errors.tanggal || undefined}
                    value={form.tanggal} onChange={(e) => setField('tanggal', e.target.value)} />
                  <FieldError msg={errors.tanggal} />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="label" htmlFor="nama_pengirim">Kepada (Nama Pengirim) <span className="text-brand-red">*</span></label>
                  <input id="nama_pengirim" className={`input ${errors.nama_pengirim ? 'input-error' : ''}`}
                    aria-invalid={!!errors.nama_pengirim || undefined}
                    placeholder="Nama pengirim barang" autoComplete="off" maxLength={150}
                    value={form.nama_pengirim} onChange={(e) => setField('nama_pengirim', e.target.value)} />
                  <FieldError msg={errors.nama_pengirim} />
                </div>
                <div>
                  <label className="label" htmlFor="nopol">NOPOL</label>
                  <input id="nopol" className={`input uppercase ${errors.nopol ? 'input-error' : ''}`}
                    aria-invalid={!!errors.nopol || undefined}
                    placeholder="BE 1234 XY" autoComplete="off" maxLength={20} autoCapitalize="characters"
                    value={form.nopol} onChange={(e) => setField('nopol', e.target.value)} />
                  <FieldError msg={errors.nopol} />
                </div>
                <div>
                  <label className="label" htmlFor="kode">Kode</label>
                  <input id="kode" className={`input ${errors.kode ? 'input-error' : ''}`}
                    aria-invalid={!!errors.kode || undefined}
                    placeholder="Opsional" autoComplete="off" maxLength={50}
                    value={form.kode} onChange={(e) => setField('kode', e.target.value)} />
                  <FieldError msg={errors.kode} />
                </div>
              </div>
            </section>

            {/* Detail barang */}
            <section className="card @container p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wide text-brand-blue">Detail Barang</h2>
                <span className="text-xs text-slate-500">{preview.items.length} barang terisi</span>
              </div>

              {/* header kolom (layar lebar) */}
              <div className="hidden gap-2 border-b border-slate-200 pb-2 text-xs font-semibold uppercase text-slate-500 @2xl:grid @2xl:grid-cols-[2rem_10rem_minmax(0,1fr)_7.5rem_8.5rem_2.25rem]">
                <span className="text-center">No</span>
                <span>Banyaknya / Satuan</span>
                <span>Nama Barang</span>
                <span className="text-right">Harga @</span>
                <span className="text-right">Jumlah Harga</span>
                <span />
              </div>

              <div className="divide-y divide-slate-100">
                {form.items.map((it, index) => {
                  const re = rowErrors[index] || {};
                  const sub = hitungBaris(it).subtotal;
                  return (
                    <div key={it.key}
                      className="grid grid-cols-[1.5rem_minmax(0,1.3fr)_minmax(0,1fr)_2rem] items-start gap-x-1.5 gap-y-2 py-3 @2xl:grid-cols-[2rem_10rem_minmax(0,1fr)_7.5rem_8.5rem_2.25rem]">
                      {/* No */}
                      <div className="col-start-1 row-start-1 flex h-[42px] items-center justify-center">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-brand-blue">{index + 1}</span>
                      </div>

                      {/* Nama barang */}
                      <div className="col-span-2 col-start-2 row-start-1 @2xl:col-span-1 @2xl:col-start-3">
                        <input
                          className={`input ${re.nama_barang ? 'input-error' : ''}`}
                          aria-invalid={!!re.nama_barang || undefined}
                          aria-label={`Nama barang baris ${index + 1}`}
                          placeholder="Nama barang"
                          maxLength={150}
                          data-row={it.key} data-field="nama_barang"
                          value={it.nama_barang}
                          onChange={(e) => setItem(it.key, 'nama_barang', e.target.value)}
                        />
                        <FieldError msg={re.nama_barang} />
                      </div>

                      {/* Hapus */}
                      <div className="col-start-4 row-start-1 @2xl:col-start-6">
                        <button type="button" onClick={() => removeItem(it.key)}
                          className="flex h-[42px] w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-brand-red"
                          aria-label={`Hapus baris ${index + 1}`} title="Hapus baris">
                          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z" clipRule="evenodd" /></svg>
                        </button>
                      </div>

                      {/* Berat + satuan */}
                      <div className="col-start-2 row-start-2 @2xl:row-start-1">
                        <span className="mb-1 block text-[11px] font-medium text-slate-500 @2xl:hidden">Banyaknya / Satuan</span>
                        <div className="flex gap-1">
                          <div className="min-w-0 flex-1">
                            <NumberField
                              decimals={2}
                              invalid={!!re.berat}
                              placeholder="0"
                              aria-label={`Berat baris ${index + 1}`}
                              data-row={it.key} data-field="berat"
                              value={it.berat}
                              onChange={(v) => setItem(it.key, 'berat', v)}
                            />
                          </div>
                          <input
                            className={`input w-11 px-1 text-center @2xl:w-14 ${re.satuan ? 'input-error' : ''}`}
                            aria-label={`Satuan baris ${index + 1}`}
                            maxLength={10}
                            data-row={it.key} data-field="satuan"
                            value={it.satuan}
                            onChange={(e) => setItem(it.key, 'satuan', e.target.value)}
                          />
                        </div>
                        <FieldError msg={re.berat || re.satuan} />
                      </div>

                      {/* Harga */}
                      <div className="col-start-3 row-start-2 @2xl:col-start-4 @2xl:row-start-1">
                        <span className="mb-1 block text-[11px] font-medium text-slate-500 @2xl:hidden">Harga @ (Rp)</span>
                        <NumberField
                          invalid={!!re.harga}
                          placeholder="0"
                          aria-label={`Harga baris ${index + 1}`}
                          data-row={it.key} data-field="harga"
                          enterKeyHint={index === form.items.length - 1 ? 'enter' : 'next'}
                          value={it.harga}
                          onChange={(v) => setItem(it.key, 'harga', v)}
                          onKeyDown={(e) => onHargaKeyDown(e, index)}
                        />
                        <FieldError msg={re.harga} />
                      </div>

                      {/* Jumlah harga */}
                      <div className="col-span-2 col-start-2 row-start-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm @2xl:col-span-1 @2xl:col-start-5 @2xl:row-start-1 @2xl:h-[42px] @2xl:justify-end @2xl:bg-transparent @2xl:px-0">
                        <span className="text-slate-500 @2xl:hidden">Jumlah harga</span>
                        <span className="font-semibold tabular-nums text-slate-900">{formatRupiah(sub)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {errors.items && <p className="field-error mb-2">{errors.items}</p>}

              <button type="button" onClick={addItem}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-blue-200 py-3 text-sm font-semibold text-brand-blue hover:border-brand-blue hover:bg-blue-50">
                <span className="text-lg leading-none">+</span> Tambah Barang
              </button>
              <p className="mt-2 text-center text-[11px] text-slate-400">
                Tips: tekan Enter di kolom harga untuk pindah/menambah baris. Gunakan koma untuk desimal berat (mis. 10,5).
              </p>
            </section>

            {/* Total */}
            <section className="card p-4">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-brand-blue">Total</h2>
              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Total berat</dt>
                  <dd className="font-semibold tabular-nums">{formatKg(preview.total_berat)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Jumlah keseluruhan</dt>
                  <dd className="font-semibold tabular-nums">{formatRupiah(preview.subtotal)}</dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="pt-2.5 text-slate-600"><label htmlFor="bb">BB (Uang Jalan)</label></dt>
                  <dd className="w-48 max-w-[55%]">
                    <NumberField id="bb" prefix="Rp" placeholder="0" invalid={!!errors.bb}
                      value={form.bb} onChange={(v) => setField('bb', v)} />
                    <FieldError msg={errors.bb} />
                  </dd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-blue-50 px-3 py-3">
                  <dt className="font-bold text-brand-blue">Jumlah Akhir</dt>
                  <dd className={`text-lg font-extrabold tabular-nums ${preview.total_akhir < 0 ? 'text-brand-red' : 'text-brand-blue'}`}>
                    {formatRupiah(preview.total_akhir)}
                  </dd>
                </div>
              </dl>
              {errors.total && <p className="field-error">{errors.total}</p>}
            </section>
          </form>

          {/* ================= LIVE PREVIEW ================= */}
          <section ref={previewRef} className="min-w-0 lg:sticky lg:top-[4.75rem]" aria-label="Live preview nota">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-600">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
                Live Preview
              </h2>
              <span className="text-xs text-slate-400">{formatAngka(preview.items.length)} baris</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-200/60 p-2 sm:p-3 lg:max-h-[calc(100dvh-9.5rem)] lg:overflow-auto">
              <div className="overflow-hidden rounded-md bg-white shadow-md">
                <ScaledNota data={previewData} />
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* ================= ACTION BAR ================= */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), var(--badge-space, 0px))' }}>
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3">
          <button type="button" className="btn-outline hidden sm:inline-flex" onClick={goBack} disabled={busy}>Kembali</button>
          <button type="button" className="btn-ghost px-3 text-xs lg:hidden"
            onClick={() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            Preview ↓
          </button>
          <div className="ml-auto flex flex-1 gap-2 sm:flex-none">
            <button type="button" className="btn-outline flex-1 sm:flex-none" onClick={() => save(false)} disabled={busy}>
              {saving === 'save' && <Spinner />} Simpan Nota
            </button>
            <button type="button" className="btn-primary flex-1 sm:flex-none" onClick={() => save(true)} disabled={busy}>
              {saving === 'export' && <Spinner />} Simpan &amp; Export JPG
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLeave}
        title="Tinggalkan halaman?"
        message="Perubahan yang belum disimpan akan hilang."
        confirmText="Ya, tinggalkan"
        cancelText="Tetap di sini"
        danger
        onConfirm={() => { setConfirmLeave(false); navigate(isEdit ? `/nota/${id}` : '/'); }}
        onCancel={() => setConfirmLeave(false)}
      />
      {stage}
    </div>
  );
}
