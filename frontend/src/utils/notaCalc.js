/* ==========================================================================
 * notaCalc — logika validasi & perhitungan Nota Balik.
 *
 * FILE INI ADA DUA SALINAN YANG HARUS IDENTIK (kecuali baris export di bawah):
 *   - backend/src/utils/notaCalc.js   (CommonJS)
 *   - frontend/src/utils/notaCalc.js  (ES module)
 * Test "notaCalc salinan identik" akan gagal jika keduanya berbeda.
 *
 * Aturan (sama dengan Excel "Nota Jual 2026"):
 *   Subtotal barang = Berat × Harga
 *   Total berat     = SUM(berat)
 *   Jumlah          = SUM(subtotal)
 *   Jumlah Akhir    = Jumlah − BB
 *
 * Keamanan angka: berat disimpan sebagai bilangan bulat per 1/100 kg ("centi"),
 * Rupiah sebagai bilangan bulat, perkalian memakai BigInt → bebas floating point.
 * ========================================================================== */

const MAX_BERAT_CENTI = 1000000000; // 10.000.000 kg
const MAX_HARGA = 100000000; // Rp100.000.000 per kg
const MAX_BB = 1000000000000000; // Rp1.000 triliun (batas aman)
const MAX_LEN = { nopol: 20, kode: 50, nama_pengirim: 150, nama_barang: 150, satuan: 10 };

function isBlank(v) {
  return v === null || v === undefined || String(v).trim() === '';
}

/** "10500" | "10.5" | 10.5 → 1050050 (centi-kg). '' → null. Tidak valid → NaN. */
function beratToCenti(v) {
  if (isBlank(v)) return null;
  const s = typeof v === 'number' ? String(v) : String(v).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  const parts = s.split('.');
  const frac = ((parts[1] || '') + '00').slice(0, 2);
  return Number(parts[0]) * 100 + Number(frac);
}

/** Rupiah bulat non-negatif. '' → null. Tidak valid → NaN. */
function toRupiah(v) {
  if (isBlank(v)) return null;
  const s = typeof v === 'number' ? String(v) : String(v).trim();
  if (!/^\d+$/.test(s)) return NaN;
  return Number(s);
}

/** centi-kg → angka kg (mis. 1050050 → 10500.5) */
function centiToKg(c) {
  return Math.round(c) / 100;
}

/** Subtotal = berat × harga, dibulatkan ke rupiah terdekat (half-up). */
function hitungSubtotal(beratCenti, harga) {
  return Number((BigInt(beratCenti) * BigInt(harga) + BigInt(50)) / BigInt(100));
}

function isRowEmpty(item) {
  return !item || (isBlank(item.nama_barang) && isBlank(item.berat) && isBlank(item.harga));
}

function isValidDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
    && y >= 2000 && y <= 2100;
}

/**
 * Hitung nilai per baris untuk tampilan real-time (toleran terhadap input belum lengkap).
 * Baris yang belum valid dihitung subtotal 0.
 */
function hitungBaris(item) {
  const c = beratToCenti(item && item.berat);
  const h = toRupiah(item && item.harga);
  const beratOk = Number.isFinite(c) && c !== null && c <= MAX_BERAT_CENTI;
  const hargaOk = Number.isFinite(h) && h !== null && h <= MAX_HARGA;
  return {
    beratCenti: beratOk ? c : 0,
    harga: hargaOk ? h : 0,
    subtotal: beratOk && hargaOk ? hitungSubtotal(c, h) : 0,
  };
}

/**
 * Validasi + hitung seluruh nota.
 * @param {object} input { tanggal, nopol, kode, nama_pengirim, bb, items: [{berat, satuan, nama_barang, harga}] }
 * @returns {{ ok: boolean, errors: object, data: object }}
 *   errors: { tanggal?, nama_pengirim?, nopol?, kode?, bb?, items?, total?, rows: { [indexAsli]: { berat?, harga?, nama_barang?, satuan? } } }
 *   data  : nilai bersih siap simpan/tampil. Baris kosong dibuang, nomor_urut dihitung ulang.
 */
function validateAndCalculate(input) {
  const src = input || {};
  const errors = { rows: {} };
  const setRowErr = (i, field, msg) => {
    errors.rows[i] = errors.rows[i] || {};
    errors.rows[i][field] = msg;
  };

  const tanggal = typeof src.tanggal === 'string' ? src.tanggal.trim() : '';
  if (!isValidDateStr(tanggal)) errors.tanggal = 'Tanggal tidak valid';

  const nama_pengirim = isBlank(src.nama_pengirim) ? '' : String(src.nama_pengirim).trim();
  if (!nama_pengirim) errors.nama_pengirim = 'Nama pengirim (Kepada) wajib diisi';
  else if (nama_pengirim.length > MAX_LEN.nama_pengirim) errors.nama_pengirim = `Maksimal ${MAX_LEN.nama_pengirim} karakter`;

  const nopol = isBlank(src.nopol) ? '' : String(src.nopol).trim().toUpperCase();
  if (nopol.length > MAX_LEN.nopol) errors.nopol = `Maksimal ${MAX_LEN.nopol} karakter`;

  const kode = isBlank(src.kode) ? '' : String(src.kode).trim();
  if (kode.length > MAX_LEN.kode) errors.kode = `Maksimal ${MAX_LEN.kode} karakter`;

  let bb = toRupiah(src.bb);
  if (bb === null) bb = 0;
  if (Number.isNaN(bb)) {
    errors.bb = 'BB harus berupa angka bulat dan tidak boleh negatif';
    bb = 0;
  } else if (bb > MAX_BB) {
    errors.bb = 'BB terlalu besar';
    bb = 0;
  }

  const rawItems = Array.isArray(src.items) ? src.items : [];
  const items = [];
  let totalBeratCenti = 0;
  let subtotal = 0;

  rawItems.forEach((item, i) => {
    if (isRowEmpty(item)) return;
    const nama_barang = isBlank(item.nama_barang) ? '' : String(item.nama_barang).trim();
    const satuan = isBlank(item.satuan) ? 'kg' : String(item.satuan).trim();
    const c = beratToCenti(item.berat);
    const h = toRupiah(item.harga);
    let rowOk = true;

    if (!nama_barang) { setRowErr(i, 'nama_barang', 'Nama barang wajib diisi'); rowOk = false; }
    else if (nama_barang.length > MAX_LEN.nama_barang) { setRowErr(i, 'nama_barang', `Maksimal ${MAX_LEN.nama_barang} karakter`); rowOk = false; }

    if (satuan.length > MAX_LEN.satuan) { setRowErr(i, 'satuan', `Maksimal ${MAX_LEN.satuan} karakter`); rowOk = false; }

    if (c === null) { setRowErr(i, 'berat', 'Berat wajib diisi'); rowOk = false; }
    else if (Number.isNaN(c)) { setRowErr(i, 'berat', 'Berat harus angka ≥ 0 (maks. 2 desimal)'); rowOk = false; }
    else if (c <= 0) { setRowErr(i, 'berat', 'Berat harus lebih dari 0'); rowOk = false; }
    else if (c > MAX_BERAT_CENTI) { setRowErr(i, 'berat', 'Berat terlalu besar'); rowOk = false; }

    if (h === null) { setRowErr(i, 'harga', 'Harga wajib diisi'); rowOk = false; }
    else if (Number.isNaN(h)) { setRowErr(i, 'harga', 'Harga harus angka bulat ≥ 0'); rowOk = false; }
    else if (h > MAX_HARGA) { setRowErr(i, 'harga', 'Harga terlalu besar'); rowOk = false; }

    if (!rowOk) return;
    const sub = hitungSubtotal(c, h);
    totalBeratCenti += c;
    subtotal += sub;
    items.push({
      nomor_urut: items.length + 1,
      berat: centiToKg(c),
      satuan,
      nama_barang,
      harga: h,
      subtotal: sub,
    });
  });

  if (items.length === 0 && Object.keys(errors.rows).length === 0) {
    errors.items = 'Minimal harus ada satu barang yang valid';
  }

  const total_akhir = subtotal - bb;
  if (!errors.bb && total_akhir < 0) {
    errors.bb = 'BB tidak boleh melebihi Jumlah';
  }
  if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(total_akhir)) {
    errors.total = 'Total di luar batas yang diizinkan';
  }

  const hasRowErrors = Object.keys(errors.rows).length > 0;
  if (!hasRowErrors) delete errors.rows;
  const ok = Object.keys(errors).length === 0;

  return {
    ok,
    errors,
    data: {
      tanggal,
      nopol,
      kode,
      nama_pengirim,
      items,
      total_berat: centiToKg(totalBeratCenti),
      subtotal,
      bb,
      total_akhir,
    },
  };
}

/**
 * Perhitungan ringan untuk live preview: tidak membuang data walau ada error,
 * hanya baris kosong yang disembunyikan.
 */
function hitungPreview(input) {
  const src = input || {};
  const rawItems = Array.isArray(src.items) ? src.items : [];
  let totalBeratCenti = 0;
  let subtotal = 0;
  const rows = [];
  rawItems.forEach((item) => {
    if (isRowEmpty(item)) return;
    const r = hitungBaris(item);
    totalBeratCenti += r.beratCenti;
    subtotal += r.subtotal;
    rows.push({
      nomor_urut: rows.length + 1,
      berat: r.beratCenti ? centiToKg(r.beratCenti) : null,
      satuan: isBlank(item.satuan) ? 'kg' : String(item.satuan).trim(),
      nama_barang: isBlank(item.nama_barang) ? '' : String(item.nama_barang).trim(),
      harga: isBlank(item.harga) ? null : r.harga,
      subtotal: r.subtotal,
    });
  });
  const bbRaw = toRupiah(src.bb);
  const bb = Number.isFinite(bbRaw) && bbRaw !== null ? bbRaw : 0;
  return {
    items: rows,
    total_berat: centiToKg(totalBeratCenti),
    subtotal,
    bb,
    total_akhir: subtotal - bb,
  };
}

const notaCalc = {
  MAX_LEN,
  beratToCenti,
  toRupiah,
  centiToKg,
  hitungSubtotal,
  hitungBaris,
  isRowEmpty,
  isValidDateStr,
  validateAndCalculate,
  hitungPreview,
};

// ---- export (satu-satunya bagian yang berbeda antar salinan) ----
export default notaCalc;
export { MAX_LEN, beratToCenti, toRupiah, centiToKg, hitungSubtotal, hitungBaris, isRowEmpty, isValidDateStr, validateAndCalculate, hitungPreview };
