// Filter tanggal daftar nota (mengikuti pembukuan-semangka):
//   'periode-ini'   → periode (buku) yang sedang aktif
//   'minggu-ini'    → Senin s.d. Minggu minggu ini
//   'bulan-ini'     → tanggal 1 s.d. akhir bulan ini
//   'custom'        → rentang bebas (dari/sampai)
//   'periode-<id>'  → periode tertentu dari riwayat
// Semua tanggal memakai zona waktu perangkat (bukan UTC).
import { formatTanggalPendek, todayStr } from './format';

const pad = (n) => String(n).padStart(2, '0');
const toStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function rangeMingguIni(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = (d.getDay() + 6) % 7; // Senin = 0 … Minggu = 6
  const senin = new Date(d); senin.setDate(d.getDate() - offset);
  const minggu = new Date(senin); minggu.setDate(senin.getDate() + 6);
  return { dari: toStr(senin), sampai: toStr(minggu) };
}

export function rangeBulanIni(now = new Date()) {
  return {
    dari: toStr(new Date(now.getFullYear(), now.getMonth(), 1)),
    sampai: toStr(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

/** Rentang sebuah periode. Periode yang masih berjalan tidak dibatasi tanggal akhirnya. */
export function rangePeriode(p) {
  return p ? { dari: p.tanggal_buka, sampai: p.tanggal_tutup || '' } : { dari: '', sampai: '' };
}

/**
 * @returns {{ dari: string, sampai: string }} string kosong = tanpa batas
 */
export function getRange(filter, { aktif, periodes = [], custom = {} } = {}) {
  if (filter === 'periode-ini') return aktif ? rangePeriode(aktif) : rangeBulanIni();
  if (filter === 'minggu-ini') return rangeMingguIni();
  if (filter === 'bulan-ini') return rangeBulanIni();
  if (filter === 'custom') return { dari: custom.dari || '', sampai: custom.sampai || '' };
  if (filter?.startsWith('periode-')) {
    const id = Number(filter.slice(8));
    const p = periodes.find((x) => x.id === id);
    if (p) return rangePeriode(p);
  }
  return rangeBulanIni();
}

/** "1 Des 2026 – 31 Des 2026", "1 Des 2026 – Sekarang", "Semua tanggal" */
export function labelRange({ dari, sampai }, { berjalan = false } = {}) {
  if (!dari && !sampai) return 'Semua tanggal';
  const a = dari ? formatTanggalPendek(dari) : '…';
  const b = sampai ? formatTanggalPendek(sampai) : (berjalan ? 'Sekarang' : '…');
  return dari && sampai && dari === sampai ? a : `${a} – ${b}`;
}

export function labelPeriode(p) {
  return `${formatTanggalPendek(p.tanggal_buka)} – ${p.tanggal_tutup ? formatTanggalPendek(p.tanggal_tutup) : 'Sekarang'}`;
}

/** Lama periode dalam hari (inklusif), sampai hari ini jika masih berjalan */
export function lamaHari(p) {
  const end = p.tanggal_tutup || todayStr();
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${p.tanggal_buka}T00:00:00Z`);
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

// Filter disimpan per sesi tab, agar tetap sama saat kembali dari detail/edit nota
const KEY = 'notabalik_filter';
export function loadFilter() {
  try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; }
}
export function saveFilter(v) {
  try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* abaikan */ }
}
