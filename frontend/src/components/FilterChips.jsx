import { useState } from 'react';
import { Modal } from './ui';
import { labelPeriode } from '../utils/periodeFilter';

/** Tombol filter tanggal: Periode Ini · Minggu Ini · Bulan Ini · Custom · Riwayat */
export default function FilterChips({ filter, onChange, aktif, periodes, custom, onCustomChange }) {
  const [riwayatOpen, setRiwayatOpen] = useState(false);
  const selectedPeriode = filter.startsWith('periode-') && filter !== 'periode-ini'
    ? periodes.find((p) => `periode-${p.id}` === filter)
    : null;

  const chips = [
    aktif && { id: 'periode-ini', label: '📖 Periode Ini' },
    { id: 'minggu-ini', label: 'Minggu Ini' },
    { id: 'bulan-ini', label: 'Bulan Ini' },
    { id: 'custom', label: 'Custom' },
  ].filter(Boolean);

  const chipCls = (on) => `rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
    on ? 'border-brand-blue bg-brand-blue text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
  }`;

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter tanggal">
        {chips.map((c) => (
          <button key={c.id} type="button" className={chipCls(filter === c.id)} aria-pressed={filter === c.id} onClick={() => onChange(c.id)}>
            {c.label}
          </button>
        ))}
        {periodes.length > 0 && (
          <button type="button" className={chipCls(!!selectedPeriode)} aria-pressed={!!selectedPeriode} onClick={() => setRiwayatOpen(true)}>
            📚 {selectedPeriode ? labelPeriode(selectedPeriode) : 'Riwayat'}
          </button>
        )}
      </div>

      {filter === 'custom' && (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="label text-xs" htmlFor="from">Dari</label>
            <input id="from" type="date" className="input" value={custom.dari || ''} max={custom.sampai || undefined}
              onChange={(e) => onCustomChange({ ...custom, dari: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="label text-xs" htmlFor="to">Sampai</label>
            <input id="to" type="date" className="input" value={custom.sampai || ''} min={custom.dari || undefined}
              onChange={(e) => onCustomChange({ ...custom, sampai: e.target.value })} />
          </div>
        </div>
      )}

      <Modal open={riwayatOpen} onClose={() => setRiwayatOpen(false)} title="📚 Riwayat Periode" subtitle="Pilih periode untuk difilter">
        <ul className="-mx-2 space-y-1">
          {periodes.map((p) => {
            const isAktif = aktif && aktif.id === p.id;
            const on = filter === `periode-${p.id}` || (isAktif && filter === 'periode-ini');
            return (
              <li key={p.id}>
                <button
                  type="button"
                  className={`w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50 ${on ? 'bg-blue-50' : ''}`}
                  onClick={() => { onChange(isAktif ? 'periode-ini' : `periode-${p.id}`); setRiwayatOpen(false); }}
                >
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold ${on ? 'text-brand-blue' : 'text-slate-800'}`}>{labelPeriode(p)}</span>
                    {isAktif && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">Aktif</span>}
                  </div>
                  {p.catatan && <div className="truncate text-xs text-slate-500">{p.catatan}</div>}
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </div>
  );
}
