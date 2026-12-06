/**
 * Membuat backend/.env untuk development lokal (jika belum ada),
 * dengan JWT_SECRET dan password PostgreSQL lokal yang di-generate acak.
 * Credential TIDAK dicetak ke layar.
 *
 * Pemakaian:  npm run setup
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  console.log('ℹ️  backend/.env sudah ada — tidak diubah.');
  process.exit(0);
}

const pgPassword = crypto.randomBytes(18).toString('hex');
const jwtSecret = crypto.randomBytes(48).toString('hex');
const port = 5434;

const content = `# Dibuat otomatis oleh "npm run setup" untuk development LOKAL.
# Jangan commit file ini.

# --- PostgreSQL lokal (embedded-postgres, dijalankan via "npm run db") ---
LOCAL_PG_PORT=${port}
LOCAL_PG_USER=postgres
LOCAL_PG_PASSWORD=${pgPassword}
LOCAL_PG_DATABASES=nota_balik,nota_balik_test

# --- Koneksi yang dipakai aplikasi ---
# Nanti saat production, ganti dengan connection string Supabase.
DATABASE_URL=postgresql://postgres:${pgPassword}@127.0.0.1:${port}/nota_balik
TEST_DATABASE_URL=postgresql://postgres:${pgPassword}@127.0.0.1:${port}/nota_balik_test

PORT=5050
FRONTEND_URL=http://localhost:5174
JWT_SECRET=${jwtSecret}
`;

fs.writeFileSync(envPath, content);
console.log('✅ backend/.env dibuat (credential di-generate acak, tidak ditampilkan).');
