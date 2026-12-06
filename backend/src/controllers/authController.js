const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { getSecret } = require('../middleware/auth');

const TOKEN_EXPIRY = '7d';

// Pembatasan percobaan login: maks. MAX_FAILED gagal per IP dalam WINDOW_MINUTES menit
const MAX_FAILED = 10;
const WINDOW_MINUTES = 15;

/** IP asli pengguna. Di Vercel, header x-real-ip diisi oleh platform (tidak bisa dipalsukan klien). */
function clientIp(req) {
  const ip = req.headers['x-real-ip'] || req.ip || req.socket?.remoteAddress || 'unknown';
  return String(ip).slice(0, 64);
}

/** POST /api/auth/login  { username, password } */
exports.login = async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi' });
    }
    const ip = clientIp(req);
    const uname = String(username).toLowerCase().trim().slice(0, 50);

    const limit = await pool.query(
      `SELECT COUNT(*)::int AS gagal,
              CEIL(EXTRACT(EPOCH FROM (MIN(attempted_at) + INTERVAL '${WINDOW_MINUTES} minutes' - NOW())) / 60)::int AS sisa_menit
       FROM nota_balik_login_attempts
       WHERE ip = $1 AND attempted_at > NOW() - INTERVAL '${WINDOW_MINUTES} minutes'`,
      [ip]
    );
    if (limit.rows[0].gagal >= MAX_FAILED) {
      const menit = Math.max(1, limit.rows[0].sisa_menit || WINDOW_MINUTES);
      return res.status(429).json({ error: `Terlalu banyak percobaan login. Coba lagi dalam ${menit} menit.` });
    }

    const { rows } = await pool.query(
      'SELECT id, username, password_hash, nama, role FROM users WHERE username = $1',
      [uname]
    );
    const user = rows[0];
    const valid = user && (await bcrypt.compare(String(password), user.password_hash));
    if (!valid) {
      await pool.query('INSERT INTO nota_balik_login_attempts (ip, username) VALUES ($1, $2)', [ip, uname]);
      // Bersihkan catatan lama (> 1 hari) agar tabel tetap kecil
      await pool.query("DELETE FROM nota_balik_login_attempts WHERE attempted_at < NOW() - INTERVAL '1 day'");
      return res.status(401).json({ error: 'Username atau password salah' });
    }
    // Login berhasil → hapus catatan gagal dari IP ini
    await pool.query('DELETE FROM nota_balik_login_attempts WHERE ip = $1', [ip]);

    const payload = { id: user.id, username: user.username, nama: user.nama, role: user.role };
    const token = jwt.sign(payload, getSecret(), { expiresIn: TOKEN_EXPIRY });
    res.json({ token, user: payload });
  } catch (err) {
    next(err);
  }
};

/** GET /api/auth/me */
exports.me = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, username, nama, role FROM users WHERE id = $1', [req.user.id]
    );
    if (!rows[0]) return res.status(401).json({ error: 'User tidak ditemukan' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
};
