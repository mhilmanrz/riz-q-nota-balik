// Buka/tutup buku (periode pembukuan).
// Endpoint, perilaku & pesan mengikuti periodeController di project pembukuan-semangka,
// dengan tambahan validasi tanggal dan penguncian agar periode aktif pasti hanya satu.
// Sesuai keputusan: menutup buku TIDAK mengunci nota (nota tetap bisa dibuat/diedit/dihapus).
const pool = require('../config/db');
const { isValidDateStr } = require('../utils/notaCalc');

const MAX_CATATAN = 500;
const LOCK_KEY = 74120601; // advisory lock: serialisasi buka/tutup/buka-kembali periode

/** Tanggal hari ini (YYYY-MM-DD) zona Asia/Jakarta */
function todayJakarta() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

function parseId(req) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** catatan: undefined = tidak diubah, '' / null = dikosongkan */
function cleanCatatan(v) {
  if (v === undefined) return { ok: true, value: undefined };
  if (v === null) return { ok: true, value: null };
  const s = String(v).trim();
  if (s.length > MAX_CATATAN) return { ok: false };
  return { ok: true, value: s || null };
}

async function inLockedTx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function handle(res, next, err) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  return next(err);
}

/** GET /api/periode — semua periode, terbaru dulu */
exports.getAll = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM periode_pembukuan ORDER BY tanggal_buka DESC, id DESC');
    res.json(rows);
  } catch (err) { next(err); }
};

/** GET /api/periode/aktif — periode yang sedang berjalan, atau null */
exports.getAktif = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM periode_pembukuan WHERE tanggal_tutup IS NULL ORDER BY tanggal_buka DESC LIMIT 1'
    );
    res.json(rows[0] || null);
  } catch (err) { next(err); }
};

/** POST /api/periode/buka  { tanggal_buka, catatan } */
exports.bukaBuku = async (req, res, next) => {
  try {
    const { tanggal_buka } = req.body || {};
    if (!tanggal_buka) return res.status(400).json({ error: 'Tanggal buka wajib diisi' });
    if (!isValidDateStr(tanggal_buka)) return res.status(400).json({ error: 'Tanggal buka tidak valid' });
    const cat = cleanCatatan(req.body.catatan);
    if (!cat.ok) return res.status(400).json({ error: `Catatan maksimal ${MAX_CATATAN} karakter` });

    const row = await inLockedTx(async (client) => {
      const existing = await client.query('SELECT id FROM periode_pembukuan WHERE tanggal_tutup IS NULL');
      if (existing.rows.length > 0) {
        throw new HttpError(400, 'Masih ada periode aktif. Tutup buku dulu sebelum membuka periode baru.');
      }
      const { rows } = await client.query(
        'INSERT INTO periode_pembukuan (tanggal_buka, catatan) VALUES ($1, $2) RETURNING *',
        [tanggal_buka, cat.value ?? null]
      );
      return rows[0];
    });
    res.status(201).json(row);
  } catch (err) { handle(res, next, err); }
};

/** PUT /api/periode/tutup  { tanggal_tutup, catatan } — menutup periode aktif */
exports.tutupBuku = async (req, res, next) => {
  try {
    const tanggal_tutup = (req.body && req.body.tanggal_tutup) || todayJakarta();
    if (!isValidDateStr(tanggal_tutup)) return res.status(400).json({ error: 'Tanggal tutup tidak valid' });
    const cat = cleanCatatan(req.body && req.body.catatan);
    if (!cat.ok) return res.status(400).json({ error: `Catatan maksimal ${MAX_CATATAN} karakter` });

    const row = await inLockedTx(async (client) => {
      const active = await client.query(
        'SELECT * FROM periode_pembukuan WHERE tanggal_tutup IS NULL ORDER BY tanggal_buka DESC LIMIT 1'
      );
      if (active.rows.length === 0) throw new HttpError(400, 'Tidak ada periode aktif untuk ditutup');
      const periode = active.rows[0];
      if (tanggal_tutup < periode.tanggal_buka) {
        throw new HttpError(400, 'Tanggal tutup tidak boleh sebelum tanggal buka');
      }
      const sets = ['tanggal_tutup = $1'];
      const params = [tanggal_tutup];
      if (cat.value !== undefined) { params.push(cat.value); sets.push(`catatan = $${params.length}`); }
      params.push(periode.id);
      const { rows } = await client.query(
        `UPDATE periode_pembukuan SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params
      );
      return rows[0];
    });
    res.json(row);
  } catch (err) { handle(res, next, err); }
};

/** PUT /api/periode/:id  { tanggal_buka?, tanggal_tutup? (null = buka kembali), catatan? } */
exports.update = async (req, res, next) => {
  try {
    const id = parseId(req);
    if (!id) return res.status(400).json({ error: 'ID tidak valid' });
    const body = req.body || {};
    const { tanggal_buka, tanggal_tutup } = body;

    if (tanggal_buka !== undefined && !isValidDateStr(tanggal_buka)) {
      return res.status(400).json({ error: 'Tanggal buka tidak valid' });
    }
    if (tanggal_tutup !== undefined && tanggal_tutup !== null && !isValidDateStr(tanggal_tutup)) {
      return res.status(400).json({ error: 'Tanggal tutup tidak valid' });
    }
    const cat = cleanCatatan(body.catatan);
    if (!cat.ok) return res.status(400).json({ error: `Catatan maksimal ${MAX_CATATAN} karakter` });

    const sets = [];
    const params = [];
    if (tanggal_buka !== undefined) { params.push(tanggal_buka); sets.push(`tanggal_buka = $${params.length}`); }
    if (tanggal_tutup !== undefined) { params.push(tanggal_tutup); sets.push(`tanggal_tutup = $${params.length}`); }
    if (cat.value !== undefined) { params.push(cat.value); sets.push(`catatan = $${params.length}`); }
    if (sets.length === 0) return res.status(400).json({ error: 'Tidak ada data yang diubah' });

    const row = await inLockedTx(async (client) => {
      const current = await client.query('SELECT * FROM periode_pembukuan WHERE id = $1', [id]);
      if (current.rows.length === 0) throw new HttpError(404, 'Periode tidak ditemukan');
      const cur = current.rows[0];

      const newBuka = tanggal_buka !== undefined ? tanggal_buka : cur.tanggal_buka;
      const newTutup = tanggal_tutup !== undefined ? tanggal_tutup : cur.tanggal_tutup;
      if (newBuka && newTutup && newTutup < newBuka) {
        throw new HttpError(400, 'Tanggal tutup tidak boleh sebelum tanggal buka');
      }
      // Membuka kembali: pastikan tidak ada periode aktif lain
      if (newTutup === null) {
        const other = await client.query(
          'SELECT id FROM periode_pembukuan WHERE tanggal_tutup IS NULL AND id <> $1', [id]
        );
        if (other.rows.length > 0) {
          throw new HttpError(400, 'Sudah ada periode aktif lain. Tutup dulu periode tersebut.');
        }
      }
      params.push(id);
      const { rows } = await client.query(
        `UPDATE periode_pembukuan SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params
      );
      return rows[0];
    });
    res.json(row);
  } catch (err) { handle(res, next, err); }
};

/** DELETE /api/periode/:id — hanya menghapus catatan periode; nota tidak ikut terhapus */
exports.remove = async (req, res, next) => {
  try {
    const id = parseId(req);
    if (!id) return res.status(400).json({ error: 'ID tidak valid' });
    const { rowCount } = await pool.query('DELETE FROM periode_pembukuan WHERE id = $1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Periode tidak ditemukan' });
    res.json({ message: 'Periode berhasil dihapus' });
  } catch (err) { next(err); }
};
