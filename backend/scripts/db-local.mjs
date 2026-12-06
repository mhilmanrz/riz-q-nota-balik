/**
 * PostgreSQL LOKAL untuk development/testing (tanpa install & tanpa Docker).
 * Binary dari paket npm `embedded-postgres`; data di backend/.pgdata (diabaikan git).
 * Production nanti memakai Supabase via DATABASE_URL — script ini tidak dipakai di sana.
 *
 *   npm run db            -> start (server tetap jalan di background)
 *   npm run db -- stop    -> stop
 *   npm run db -- status  -> cek status
 *
 * Start memakai pg_ctl agar tetap jalan walau terminal Windows memiliki hak Administrator.
 */
import EmbeddedPostgres from 'embedded-postgres';
import dotenv from 'dotenv';
import pg from 'pg';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
dotenv.config({ path: path.join(root, '.env') });

const port = Number(process.env.LOCAL_PG_PORT || 5434);
const user = process.env.LOCAL_PG_USER || 'postgres';
const password = process.env.LOCAL_PG_PASSWORD;
const databases = (process.env.LOCAL_PG_DATABASES || 'nota_balik,nota_balik_test')
  .split(',').map((s) => s.trim()).filter((s) => /^[a-z_][a-z0-9_]*$/.test(s));

const dataDir = path.join(root, '.pgdata');
const logFile = path.join(root, '.pgdata.log');
const platformDir = process.platform === 'win32' ? 'windows-x64' : `${process.platform}-${process.arch}`;
const binDir = path.join(root, 'node_modules', '@embedded-postgres', platformDir, 'native', 'bin');
const pgCtl = path.join(binDir, process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');

function ctl(args, quiet = false) {
  // quiet: tanpa pipe — proses postgres mewarisi handle, spawnSync bisa menggantung jika di-pipe.
  const r = spawnSync(pgCtl, args, quiet ? { stdio: 'ignore' } : { encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
}

const cmd = process.argv[2];
if (cmd === 'stop' || cmd === 'status') {
  const r = cmd === 'stop'
    ? ctl(['stop', '-D', dataDir, '-m', 'fast', '-w'])
    : ctl(['status', '-D', dataDir]);
  console.log(r.out);
  process.exit(cmd === 'stop' ? r.code || 0 : 0);
}

if (!password) {
  console.error('❌ LOCAL_PG_PASSWORD belum diisi di backend/.env (jalankan: npm run setup)');
  process.exit(1);
}

if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
  console.log('🆕 Inisialisasi cluster PostgreSQL lokal di', dataDir);
  const ep = new EmbeddedPostgres({
    databaseDir: dataDir, user, password, port, persistent: true,
    onLog: () => {}, onError: () => {},
  });
  await ep.initialise();
}

if (ctl(['status', '-D', dataDir]).code !== 0) {
  const r = ctl(['start', '-D', dataDir, '-o', `-p ${port} -c listen_addresses=127.0.0.1`, '-l', logFile, '-w', '-t', '60'], true);
  if (r.code !== 0) {
    console.error(`❌ Gagal start PostgreSQL lokal. Lihat log: ${logFile}`);
    process.exit(1);
  }
}

const client = new pg.Client({ host: '127.0.0.1', port, user, password, database: 'postgres' });
await client.connect();
for (const db of databases) {
  const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [db]);
  if (rowCount === 0) {
    await client.query(`CREATE DATABASE "${db}"`);
    console.log(`  ➜ Database "${db}" dibuat`);
  }
}
await client.end();
console.log(`✅ PostgreSQL lokal berjalan di 127.0.0.1:${port} (database: ${databases.join(', ')})`);
console.log('   Stop: npm run db -- stop');
