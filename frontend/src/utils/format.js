const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** 5000 → "5.000" ; 10500.5 → "10.500,5" (maks 2 desimal) */
export function formatAngka(num) {
  if (num === null || num === undefined || num === '' || Number.isNaN(Number(num))) return '';
  return Number(num).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** 5000 → "Rp5.000" ; -2000 → "-Rp2.000" */
export function formatRupiah(num) {
  const n = Number(num) || 0;
  const s = `Rp${Math.abs(n).toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
  return n < 0 ? `-${s}` : s;
}

/** 10500 → "10.500 kg" */
export function formatKg(num) {
  return `${formatAngka(Number(num) || 0)} kg`;
}

/** '2026-12-06' → '6 Desember 2026' */
export function formatTanggalPanjang(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return '';
  const [y, m, d] = str.split('-').map(Number);
  return `${d} ${BULAN[m - 1]} ${y}`;
}

/** '2026-12-06' → '6 Des 2026' */
export function formatTanggalPendek(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return '-';
  const [y, m, d] = str.split('-').map(Number);
  return `${d} ${BULAN_PENDEK[m - 1]} ${y}`;
}

/** Tanggal hari ini (zona waktu perangkat) dalam format YYYY-MM-DD */
export function todayStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Nama file export: Nota-Balik-BE1234XY-2026-12-06.jpg */
export function namaFileNota(nota) {
  const clean = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
  const ident = clean(nota.nopol) || clean(nota.nama_pengirim).slice(0, 20) || `ID${nota.id || ''}`;
  return `Nota-Balik-${ident}-${nota.tanggal || todayStr()}.jpg`;
}
