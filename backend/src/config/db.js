const path = require('path');
const { Pool, types } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

// Kembalikan kolom DATE sebagai string 'YYYY-MM-DD' apa adanya (hindari geser zona waktu)
types.setTypeParser(1082, (val) => val);

function poolConfig(connectionString) {
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString || '');
  return {
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    // Serverless (Vercel): koneksi per instance dibuat sedikit; pakai pooler Supabase (port 6543)
    max: Number(process.env.PG_POOL_MAX || (isLocal ? 10 : 3)),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  };
}

const connectionString = process.env.NODE_ENV === 'test'
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL;

const pool = new Pool(poolConfig(connectionString));

pool.on('error', (err) => {
  console.error('❌ PostgreSQL pool error:', err.message);
});

module.exports = pool;
module.exports.poolConfig = poolConfig;
