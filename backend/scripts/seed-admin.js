/**
 * Membuat akun login di database LOKAL.
 * (Di Supabase nanti cukup pakai akun dashboard yang sudah ada — jangan jalankan ini di sana.)
 *
 * Pemakaian:  npm run seed:admin -- <username> <password> [nama]
 * Contoh   :  npm run seed:admin -- admin rahasia123 "Admin RIZ-Q"
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');

async function main() {
  const [username, password, nama = 'Admin'] = process.argv.slice(2);
  if (!username || !password) {
    console.error('Pemakaian: npm run seed:admin -- <username> <password> [nama]');
    process.exit(1);
  }
  if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || '') && !process.argv.includes('--force')) {
    console.error('❌ DATABASE_URL bukan database lokal. Dibatalkan demi keamanan (pakai --force jika yakin).');
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 10);
  const uname = username.toLowerCase().trim();
  const { rows } = await pool.query(
    `INSERT INTO users (username, password_hash, nama, role) VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, nama = EXCLUDED.nama
     RETURNING id`,
    [uname, hash, nama]
  );
  console.log(`✅ Akun "${uname}" siap dipakai (id ${rows[0].id}).`);
  await pool.end();
}

main().catch(async (err) => {
  console.error('❌ Gagal:', err.message);
  await pool.end();
  process.exit(1);
});
