const pool = require('../config/db');
const { validateAndCalculate, isValidDateStr } = require('../utils/notaCalc');

// BIGINT/NUMERIC dari pg berupa string → ubah ke Number (aman: dibatasi < 2^53 oleh validasi)
function mapNota(row) {
  return {
    id: row.id,
    tanggal: row.tanggal,
    nopol: row.nopol || '',
    kode: row.kode || '',
    nama_pengirim: row.nama_pengirim,
    total_berat: Number(row.total_berat),
    subtotal: Number(row.subtotal),
    bb: Number(row.bb),
    total_akhir: Number(row.total_akhir),
    jumlah_barang: row.jumlah_barang !== undefined ? Number(row.jumlah_barang) : undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapItem(row) {
  return {
    id: row.id,
    nomor_urut: row.nomor_urut,
    berat: Number(row.berat),
    satuan: row.satuan,
    nama_barang: row.nama_barang,
    harga: Number(row.harga),
    subtotal: Number(row.subtotal),
  };
}

function parseId(req) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function fetchNota(client, id) {
  const { rows } = await client.query('SELECT * FROM nota_balik WHERE id = $1', [id]);
  if (!rows[0]) return null;
  const items = await client.query(
    'SELECT * FROM nota_balik_items WHERE nota_balik_id = $1 ORDER BY nomor_urut, id', [id]
  );
  return { ...mapNota(rows[0]), items: items.rows.map(mapItem) };
}

async function insertItems(client, notaId, items) {
  if (items.length === 0) return;
  const values = [];
  const params = [];
  items.forEach((it, i) => {
    const o = i * 7;
    values.push(`($${o + 1}, $${o + 2}, $${o + 3}, $${o + 4}, $${o + 5}, $${o + 6}, $${o + 7})`);
    params.push(notaId, it.nomor_urut, it.berat, it.satuan, it.nama_barang, it.harga, it.subtotal);
  });
  await client.query(
    `INSERT INTO nota_balik_items (nota_balik_id, nomor_urut, berat, satuan, nama_barang, harga, subtotal)
     VALUES ${values.join(', ')}`,
    params
  );
}

/**
 * GET /api/nota-balik/pengirim — daftar nama pengirim unik (untuk filter).
 * Nama dianggap sama jika hanya beda huruf besar/kecil atau spasi di awal/akhir;
 * yang ditampilkan adalah penulisan dari nota terbaru.
 */
exports.listPengirim = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT nama, jumlah_nota FROM (
         SELECT DISTINCT ON (LOWER(BTRIM(nama_pengirim)))
                BTRIM(nama_pengirim) AS nama,
                COUNT(*) OVER (PARTITION BY LOWER(BTRIM(nama_pengirim)))::int AS jumlah_nota
         FROM nota_balik
         ORDER BY LOWER(BTRIM(nama_pengirim)), tanggal DESC, id DESC
       ) x
       ORDER BY LOWER(nama)`
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
};

/** GET /api/nota-balik?q=&pengirim=&from=&to=&page=&limit= */
exports.list = async (req, res, next) => {
  try {
    const { q, from, to } = req.query;
    const pengirim = typeof req.query.pengirim === 'string' ? req.query.pengirim.trim() : '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const where = [];
    const params = [];

    if (q && String(q).trim()) {
      params.push(`%${String(q).trim()}%`);
      where.push(`(n.nama_pengirim ILIKE $${params.length} OR n.nopol ILIKE $${params.length} OR n.kode ILIKE $${params.length})`);
    }
    if (pengirim) {
      // Nama harus sama persis (abaikan huruf besar/kecil & spasi di awal/akhir): "Budi" ≠ "Budiman"
      params.push(pengirim);
      where.push(`LOWER(BTRIM(n.nama_pengirim)) = LOWER($${params.length})`);
    }
    if (from) {
      if (!isValidDateStr(from)) return res.status(400).json({ error: 'Filter tanggal awal tidak valid' });
      params.push(from);
      where.push(`n.tanggal >= $${params.length}`);
    }
    if (to) {
      if (!isValidDateStr(to)) return res.status(400).json({ error: 'Filter tanggal akhir tidak valid' });
      params.push(to);
      where.push(`n.tanggal <= $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    // Total & ringkasan untuk SEMUA nota yang cocok dengan filter (bukan hanya halaman ini)
    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total,
              COALESCE(SUM(n.total_berat), 0) AS total_berat,
              COALESCE(SUM(n.subtotal), 0) AS subtotal,
              COALESCE(SUM(n.bb), 0) AS bb,
              COALESCE(SUM(n.total_akhir), 0) AS total_akhir
       FROM nota_balik n ${whereSql}`,
      params
    );
    const agg = countRes.rows[0];
    params.push(limit, (page - 1) * limit);
    const { rows } = await pool.query(
      `SELECT n.*, (SELECT COUNT(*) FROM nota_balik_items i WHERE i.nota_balik_id = n.id) AS jumlah_barang
       FROM nota_balik n ${whereSql}
       ORDER BY n.tanggal DESC, n.id DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.json({
      data: rows.map(mapNota),
      page,
      limit,
      total: agg.total,
      summary: {
        jumlah_nota: agg.total,
        total_berat: Number(agg.total_berat),
        subtotal: Number(agg.subtotal),
        bb: Number(agg.bb),
        total_akhir: Number(agg.total_akhir),
      },
    });
  } catch (err) {
    next(err);
  }
};

/** GET /api/nota-balik/:id */
exports.getById = async (req, res, next) => {
  try {
    const id = parseId(req);
    if (!id) return res.status(400).json({ error: 'ID tidak valid' });
    const nota = await fetchNota(pool, id);
    if (!nota) return res.status(404).json({ error: 'Nota tidak ditemukan' });
    res.json(nota);
  } catch (err) {
    next(err);
  }
};

/** POST /api/nota-balik — semua total DIHITUNG ULANG di server */
exports.create = async (req, res, next) => {
  const result = validateAndCalculate(req.body);
  if (!result.ok) return res.status(422).json({ error: 'Data nota belum valid', errors: result.errors });
  const d = result.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO nota_balik (tanggal, nopol, kode, nama_pengirim, total_berat, subtotal, bb, total_akhir, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [d.tanggal, d.nopol || null, d.kode || null, d.nama_pengirim, d.total_berat, d.subtotal, d.bb, d.total_akhir, req.user?.id || null]
    );
    await insertItems(client, rows[0].id, d.items);
    await client.query('COMMIT');
    const nota = await fetchNota(client, rows[0].id);
    res.status(201).json(nota);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
};

/** PUT /api/nota-balik/:id — ganti header + seluruh detail barang dalam satu transaction */
exports.update = async (req, res, next) => {
  const id = parseId(req);
  if (!id) return res.status(400).json({ error: 'ID tidak valid' });
  const result = validateAndCalculate(req.body);
  if (!result.ok) return res.status(422).json({ error: 'Data nota belum valid', errors: result.errors });
  const d = result.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const upd = await client.query(
      `UPDATE nota_balik SET tanggal = $1, nopol = $2, kode = $3, nama_pengirim = $4,
         total_berat = $5, subtotal = $6, bb = $7, total_akhir = $8, updated_at = NOW()
       WHERE id = $9`,
      [d.tanggal, d.nopol || null, d.kode || null, d.nama_pengirim, d.total_berat, d.subtotal, d.bb, d.total_akhir, id]
    );
    if (upd.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Nota tidak ditemukan' });
    }
    // Hanya detail milik nota ini yang diganti
    await client.query('DELETE FROM nota_balik_items WHERE nota_balik_id = $1', [id]);
    await insertItems(client, id, d.items);
    await client.query('COMMIT');
    res.json(await fetchNota(client, id));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
};

/** DELETE /api/nota-balik/:id — detail barang ikut terhapus via ON DELETE CASCADE */
exports.remove = async (req, res, next) => {
  try {
    const id = parseId(req);
    if (!id) return res.status(400).json({ error: 'ID tidak valid' });
    const { rowCount } = await pool.query('DELETE FROM nota_balik WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Nota tidak ditemukan' });
    res.json({ message: 'Nota berhasil dihapus' });
  } catch (err) {
    next(err);
  }
};
