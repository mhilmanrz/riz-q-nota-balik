const express = require('express');
const cors = require('cors');
const routes = require('./routes');
const pool = require('./config/db');

const app = express();
app.disable('x-powered-by');

const allowedOrigins = [
  'http://localhost:5174',
  'http://localhost:4174',
  process.env.FRONTEND_URL,
].filter(Boolean).map((u) => u.replace(/\/+$/, ''));

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    // Izinkan akses dari HP di jaringan lokal saat development (mis. http://192.168.x.x:5174)
    const isLan = process.env.NODE_ENV !== 'production'
      && /^http:\/\/(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))[\d.]*:\d+$/.test(origin);
    if (allowedOrigins.includes(origin.replace(/\/+$/, '')) || isLan) return cb(null, true);
    cb(new Error('Not allowed by CORS'));
  },
}));

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'RIZ-Q Nota Balik', timestamp: new Date().toISOString() });
});

// Dipakai keep-alive (GitHub Actions terjadwal) agar Supabase gratis tidak di-pause.
// Hanya membaca ringan dari tabel nota, tidak mengembalikan data apa pun.
app.get('/api/health/db', async (req, res) => {
  try {
    await pool.query('SELECT 1 FROM nota_balik LIMIT 1');
    res.json({ status: 'ok', db: 'ok', timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('Health DB error:', err.message);
    res.status(503).json({ status: 'error', db: 'unreachable' });
  }
});

app.use('/api', routes);

app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ditemukan' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Format data tidak valid' });
  }
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'Akses dari alamat ini tidak diizinkan' });
  }
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Terjadi kesalahan pada server' });
});

module.exports = app;
