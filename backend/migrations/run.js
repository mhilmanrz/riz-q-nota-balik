/**
 * Menjalankan migration SQL secara berurutan (non-destruktif).
 * Pencatatan memakai tabel "nota_balik_migrations" sendiri, terpisah dari
 * tabel "_migrations" milik dashboard RIZ-Q, sehingga tidak saling bentrok.
 *
 * Pemakaian:  npm run migrate            (database dari DATABASE_URL)
 *             node migrations/run.js --test  (database dari TEST_DATABASE_URL)
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { poolConfig } = require('../src/config/db');

const FORBIDDEN = /\b(DROP\s+TABLE|DROP\s+COLUMN|TRUNCATE|DELETE\s+FROM)\b/i;

async function runMigrations({ connectionString, quiet = false } = {}) {
  const log = quiet ? () => {} : console.log;
  const pool = new Pool(poolConfig(connectionString));
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS nota_balik_migrations (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) UNIQUE NOT NULL,
        executed_at TIMESTAMP DEFAULT NOW()
      );
    `);

    const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.sql')).sort();
    log('🚀 Menjalankan migration Nota Balik...');
    for (const file of files) {
      const { rowCount } = await client.query(
        'SELECT 1 FROM nota_balik_migrations WHERE filename = $1', [file]
      );
      if (rowCount > 0) continue;

      const sql = fs.readFileSync(path.join(__dirname, file), 'utf8');
      if (FORBIDDEN.test(sql.replace(/--.*$/gm, ''))) {
        throw new Error(`Migration ${file} berisi perintah destruktif — dibatalkan.`);
      }
      log(`  ➜ ${file}`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO nota_balik_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
    log('✅ Migration selesai.');
  } finally {
    client.release();
    await pool.end();
  }
}

module.exports = { runMigrations };

if (require.main === module) {
  const useTest = process.argv.includes('--test');
  const connectionString = useTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  if (!connectionString) {
    console.error(`❌ ${useTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL'} belum diisi di backend/.env`);
    process.exit(1);
  }
  runMigrations({ connectionString }).catch((err) => {
    console.error('❌ Migration gagal:', err.message);
    process.exit(1);
  });
}
