import { formatKg, formatRupiah } from '../utils/format';

function Item({ label, children }) {
  return (
    <div className="min-w-0 bg-white px-3.5 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-0.5 truncate text-base font-bold tabular-nums text-slate-900 sm:text-lg">{children}</div>
    </div>
  );
}

/** Kartu ringkasan total nota sesuai filter yang sedang dipilih */
export default function RingkasanCards({ summary, loading }) {
  const s = summary || { jumlah_nota: 0, total_berat: 0, subtotal: 0, bb: 0, total_akhir: 0 };
  const val = (v) => (loading ? <span className="inline-block h-5 w-20 animate-pulse rounded bg-slate-200" /> : v);

  return (
    <section aria-label="Ringkasan" className="card overflow-hidden">
      <div className="grid grid-cols-2 gap-px bg-slate-200 lg:grid-cols-5">
      <Item label="Jumlah Nota">{val(`${s.jumlah_nota} nota`)}</Item>
      <Item label="Total Berat">{val(formatKg(s.total_berat))}</Item>
      <Item label="Total Jumlah">{val(formatRupiah(s.subtotal))}</Item>
      <Item label="Total BB">{val(formatRupiah(s.bb))}</Item>
      <div className="col-span-2 min-w-0 bg-blue-50 px-3.5 py-3 lg:col-span-1">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-brand-blue">Total Jumlah Akhir</div>
        <div className="mt-0.5 truncate text-lg font-extrabold tabular-nums text-brand-blue">{val(formatRupiah(s.total_akhir))}</div>
      </div>
      </div>
    </section>
  );
}
