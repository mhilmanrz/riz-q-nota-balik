// Test integrasi API terhadap database TEST lokal (TEST_DATABASE_URL), bukan database utama.
process.env.NODE_ENV = 'test';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcryptjs');

const url = process.env.TEST_DATABASE_URL || '';
if (!/127\.0\.0\.1|localhost/.test(url) || !/_test\b/.test(url)) {
  throw new Error('TEST_DATABASE_URL harus database lokal ber-akhiran _test. Test dibatalkan demi keamanan data.');
}

const { runMigrations } = require('../migrations/run');
const pool = require('../src/config/db');
const app = require('../src/app');

let token;
const auth = () => ({ Authorization: `Bearer ${token}` });

const contoh = {
  tanggal: '2026-12-06',
  nopol: 'BE 8888 AB',
  kode: 'K-01',
  nama_pengirim: 'Mas Andi',
  bb: 4500000,
  // nilai total palsu dari "frontend" — harus diabaikan server
  subtotal: 1,
  total_akhir: 999,
  items: [
    { berat: '10000', satuan: 'kg', nama_barang: 'JUVE A', harga: '5000', subtotal: 1 },
    { berat: '', nama_barang: '', harga: '' },
    { berat: '500', satuan: 'kg', nama_barang: 'JUVE B', harga: '6400' },
  ],
};

before(async () => {
  await runMigrations({ connectionString: url, quiet: true });
  // Bersihkan HANYA tabel nota di database test
  await pool.query('DELETE FROM nota_balik');
  await pool.query('DELETE FROM nota_balik_login_attempts');
  await pool.query('DELETE FROM periode_pembukuan');
  await pool.query(
    `INSERT INTO users (username, password_hash, nama, role) VALUES ('tester', $1, 'Tester', 'admin')
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [await bcrypt.hash('tester123', 4)]
  );
});

after(async () => {
  await pool.end();
});

test('tanpa login ditolak (401)', async () => {
  const res = await request(app).get('/api/nota-balik');
  assert.equal(res.status, 401);
});

test('login salah ditolak, login benar dapat token', async () => {
  const bad = await request(app).post('/api/auth/login').send({ username: 'tester', password: 'salah' });
  assert.equal(bad.status, 401);
  const ok = await request(app).post('/api/auth/login').send({ username: 'TESTER', password: 'tester123' });
  assert.equal(ok.status, 200);
  token = ok.body.token;
  assert.ok(token);
  const me = await request(app).get('/api/auth/me').set(auth());
  assert.equal(me.body.username, 'tester');
});

let notaId;

test('WAJIB: simpan nota contoh bagian 5 — total dihitung ulang server', async () => {
  const res = await request(app).post('/api/nota-balik').set(auth()).send(contoh);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  notaId = res.body.id;
  assert.equal(res.body.subtotal, 53200000);
  assert.equal(res.body.bb, 4500000);
  assert.equal(res.body.total_akhir, 48700000);
  assert.equal(res.body.total_berat, 10500);
  assert.equal(res.body.items.length, 2, 'baris kosong tidak disimpan');
  assert.deepEqual(res.body.items.map((i) => [i.nomor_urut, i.nama_barang, i.subtotal]), [
    [1, 'JUVE A', 50000000],
    [2, 'JUVE B', 3200000],
  ]);
  assert.equal(res.body.tanggal, '2026-12-06');
});

test('validasi server: data tidak valid ditolak 422 dan tidak ada yang tersimpan', async () => {
  const before = await pool.query('SELECT COUNT(*)::int c FROM nota_balik');
  const res = await request(app).post('/api/nota-balik').set(auth()).send({
    tanggal: 'xx', nama_pengirim: '', bb: -1, items: [{ berat: '-5', nama_barang: 'A', harga: '1000' }],
  });
  assert.equal(res.status, 422);
  assert.ok(res.body.errors.tanggal && res.body.errors.nama_pengirim && res.body.errors.bb);
  const after = await pool.query('SELECT COUNT(*)::int c FROM nota_balik');
  assert.equal(after.rows[0].c, before.rows[0].c);
});

test('transaction: jika insert detail gagal, header nota ikut batal', async () => {
  const before = await pool.query('SELECT COUNT(*)::int c FROM nota_balik');
  // Paksa gagal di level DB: satuan > 10 karakter lolos? tidak — validasi menolak. Pakai trigger sementara.
  await pool.query(`CREATE OR REPLACE FUNCTION nb_test_fail() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'gagal simulasi'; END; $$ LANGUAGE plpgsql`);
  await pool.query(`CREATE TRIGGER nb_test_fail_trg BEFORE INSERT ON nota_balik_items
    FOR EACH ROW EXECUTE FUNCTION nb_test_fail()`);
  try {
    const res = await request(app).post('/api/nota-balik').set(auth()).send(contoh);
    assert.equal(res.status, 500);
  } finally {
    await pool.query('DROP TRIGGER IF EXISTS nb_test_fail_trg ON nota_balik_items');
    await pool.query('DROP FUNCTION IF EXISTS nb_test_fail()');
  }
  const after = await pool.query('SELECT COUNT(*)::int c FROM nota_balik');
  assert.equal(after.rows[0].c, before.rows[0].c, 'tidak boleh ada nota tersimpan sebagian');
});

test('nota dengan banyak baris (60 barang)', async () => {
  const items = Array.from({ length: 60 }, (_, i) => ({ berat: String(100 + i), nama_barang: `B${i + 1}`, harga: '2500' }));
  const res = await request(app).post('/api/nota-balik').set(auth()).send({ ...contoh, bb: 0, items });
  assert.equal(res.status, 201);
  assert.equal(res.body.items.length, 60);
  const totalBerat = items.reduce((s, x) => s + Number(x.berat), 0);
  assert.equal(res.body.total_berat, totalBerat);
  assert.equal(res.body.total_akhir, totalBerat * 2500);
});

test('daftar nota: urut terbaru, pencarian & filter tanggal', async () => {
  await request(app).post('/api/nota-balik').set(auth()).send({
    ...contoh, tanggal: '2026-11-01', nopol: 'B 1 ZZ', nama_pengirim: 'Bu Sari',
  });
  const all = await request(app).get('/api/nota-balik').set(auth());
  assert.equal(all.status, 200);
  assert.ok(all.body.total >= 3);
  assert.equal(all.body.data[0].tanggal >= all.body.data[all.body.data.length - 1].tanggal, true);

  const q = await request(app).get('/api/nota-balik?q=sari').set(auth());
  assert.equal(q.body.data.length, 1);
  assert.equal(q.body.data[0].nama_pengirim, 'Bu Sari');

  const byNopol = await request(app).get('/api/nota-balik?q=b 1 zz').set(auth());
  assert.equal(byNopol.body.data.length, 1);

  const range = await request(app).get('/api/nota-balik?from=2026-11-01&to=2026-11-30').set(auth());
  assert.ok(range.body.data.every((n) => n.tanggal >= '2026-11-01' && n.tanggal <= '2026-11-30'));
  assert.equal(range.body.data.length, 1);
});

test('detail nota', async () => {
  const res = await request(app).get(`/api/nota-balik/${notaId}`).set(auth());
  assert.equal(res.status, 200);
  assert.equal(res.body.items.length, 2);
  const nf = await request(app).get('/api/nota-balik/999999').set(auth());
  assert.equal(nf.status, 404);
});

test('edit nota: ubah berat/harga, hapus barang, ubah BB', async () => {
  const res = await request(app).put(`/api/nota-balik/${notaId}`).set(auth()).send({
    ...contoh,
    nama_pengirim: 'Mas Andi (revisi)',
    bb: 1000000,
    items: [{ berat: '2000', nama_barang: 'JUVE A', harga: '5500' }], // barang kedua dihapus
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.nama_pengirim, 'Mas Andi (revisi)');
  assert.equal(res.body.items.length, 1);
  assert.equal(res.body.subtotal, 11000000);
  assert.equal(res.body.total_akhir, 10000000);
  const items = await pool.query('SELECT COUNT(*)::int c FROM nota_balik_items WHERE nota_balik_id = $1', [notaId]);
  assert.equal(items.rows[0].c, 1);
});

test('hapus nota: detail ikut terhapus, nota lain aman', async () => {
  const totalBefore = await pool.query('SELECT COUNT(*)::int c FROM nota_balik');
  const res = await request(app).delete(`/api/nota-balik/${notaId}`).set(auth());
  assert.equal(res.status, 200);
  const items = await pool.query('SELECT COUNT(*)::int c FROM nota_balik_items WHERE nota_balik_id = $1', [notaId]);
  assert.equal(items.rows[0].c, 0);
  const totalAfter = await pool.query('SELECT COUNT(*)::int c FROM nota_balik');
  assert.equal(totalAfter.rows[0].c, totalBefore.rows[0].c - 1);
  const again = await request(app).delete(`/api/nota-balik/${notaId}`).set(auth());
  assert.equal(again.status, 404);
});

test('health DB (keep-alive) mengecek database tanpa login', async () => {
  const res = await request(app).get('/api/health/db');
  assert.equal(res.status, 200);
  assert.equal(res.body.db, 'ok');
});

test('pembatasan login: setelah 10x gagal, login (bahkan yang benar) ditolak 429', async () => {
  await pool.query('DELETE FROM nota_balik_login_attempts');
  for (let i = 0; i < 10; i++) {
    const r = await request(app).post('/api/auth/login').send({ username: 'tester', password: `salah${i}` });
    assert.equal(r.status, 401);
  }
  const blocked = await request(app).post('/api/auth/login').send({ username: 'tester', password: 'tester123' });
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.error, /Terlalu banyak percobaan login/);

  // IP lain tidak ikut terblokir
  const other = await request(app).post('/api/auth/login').set('x-real-ip', '10.9.8.7')
    .send({ username: 'tester', password: 'tester123' });
  assert.equal(other.status, 200);

  // Setelah jendela waktu lewat, boleh login lagi (simulasi: geser catatan 16 menit ke belakang)
  await pool.query("UPDATE nota_balik_login_attempts SET attempted_at = attempted_at - INTERVAL '16 minutes'");
  const ok = await request(app).post('/api/auth/login').send({ username: 'tester', password: 'tester123' });
  assert.equal(ok.status, 200);
  const left = await pool.query('SELECT COUNT(*)::int c FROM nota_balik_login_attempts WHERE ip <> $1', ['10.9.8.7']);
  assert.equal(left.rows[0].c, 0, 'login berhasil menghapus catatan gagal IP tersebut');
});

test('CORS: origin asing ditolak 403, origin resmi diizinkan', async () => {
  const bad = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
  assert.equal(bad.status, 403);
  const good = await request(app).get('/api/health').set('Origin', 'http://localhost:5174');
  assert.equal(good.status, 200);
  assert.equal(good.headers['access-control-allow-origin'], 'http://localhost:5174');
});

test('ringkasan daftar: total sesuai filter (semua halaman, bukan hanya halaman ini)', async () => {
  const mk = (tanggal, berat, harga, bb) => request(app).post('/api/nota-balik').set(auth()).send({
    tanggal, nama_pengirim: 'Ringkasan', bb, items: [{ berat, nama_barang: 'X', harga }],
  });
  assert.equal((await mk('2031-01-05', '1000', '6000', 500000)).status, 201);
  assert.equal((await mk('2031-01-20', '800.5', '8800', 0)).status, 201);
  assert.equal((await mk('2031-02-01', '999', '1000', 0)).status, 201); // di luar filter

  const res = await request(app).get('/api/nota-balik')
    .query({ from: '2031-01-01', to: '2031-01-31', limit: 1 }).set(auth());
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.deepEqual(res.body.summary, {
    jumlah_nota: 2,
    total_berat: 1800.5,
    subtotal: 6000000 + 7044400,
    bb: 500000,
    total_akhir: 6000000 - 500000 + 7044400,
  });
  const kosong = await request(app).get('/api/nota-balik').query({ from: '2040-01-01', to: '2040-01-31' }).set(auth());
  assert.deepEqual(kosong.body.summary, { jumlah_nota: 0, total_berat: 0, subtotal: 0, bb: 0, total_akhir: 0 });
});

test('filter pengirim: nama sama persis, gabung tanggal, ringkasan ikut, daftar pengirim unik', async () => {
  const mk = (tanggal, nama, berat, harga, bb = 0) => request(app).post('/api/nota-balik').set(auth()).send({
    tanggal, nama_pengirim: nama, bb, items: [{ berat, nama_barang: 'X', harga }],
  });
  assert.equal((await mk('2032-03-01', 'Pak Budi', '100', '1000', 10000)).status, 201);
  assert.equal((await mk('2032-03-10', 'pak budi ', '200', '1000')).status, 201); // beda huruf/spasi → sama
  assert.equal((await mk('2032-04-01', 'Pak Budi', '50', '1000')).status, 201); // di luar rentang
  assert.equal((await mk('2032-03-05', 'Pak Budiman', '999', '1000')).status, 201); // TIDAK boleh ikut

  const res = await request(app).get('/api/nota-balik')
    .query({ pengirim: 'Pak Budi', from: '2032-03-01', to: '2032-03-31' }).set(auth());
  assert.equal(res.status, 200);
  assert.equal(res.body.total, 2);
  assert.ok(res.body.data.every((n) => n.nama_pengirim.trim().toLowerCase() === 'pak budi'));
  assert.deepEqual(res.body.summary, { jumlah_nota: 2, total_berat: 300, subtotal: 300000, bb: 10000, total_akhir: 290000 });

  const semua = await request(app).get('/api/nota-balik').query({ pengirim: 'PAK BUDI' }).set(auth());
  assert.equal(semua.body.total, 3);

  const tidakAda = await request(app).get('/api/nota-balik').query({ pengirim: 'Pak Bud' }).set(auth());
  assert.equal(tidakAda.body.total, 0);

  const list = await request(app).get('/api/nota-balik/pengirim').set(auth());
  assert.equal(list.status, 200);
  const budi = list.body.data.filter((p) => p.nama.toLowerCase() === 'pak budi');
  assert.equal(budi.length, 1, 'variasi huruf/spasi digabung jadi satu');
  assert.equal(budi[0].jumlah_nota, 3);
  assert.equal(budi[0].nama, 'Pak Budi'); // penulisan dari nota terbaru (2032-04-01)
  assert.ok(list.body.data.some((p) => p.nama === 'Pak Budiman'));

  assert.equal((await request(app).get('/api/nota-balik/pengirim')).status, 401);
});

test('periode: buka, tolak buka ganda, tutup, buka kembali, edit, hapus', async () => {
  const api = (m, u) => request(app)[m](u).set(auth());
  assert.equal((await request(app).get('/api/periode')).status, 401);
  assert.equal((await api('get', '/api/periode/aktif')).body, null);

  assert.equal((await api('post', '/api/periode/buka').send({})).status, 400);
  assert.equal((await api('post', '/api/periode/buka').send({ tanggal_buka: '2026-02-30' })).status, 400);
  const b1 = await api('post', '/api/periode/buka').send({ tanggal_buka: '2026-11-01', catatan: '  November  ' });
  assert.equal(b1.status, 201);
  assert.equal(b1.body.tanggal_buka, '2026-11-01');
  assert.equal(b1.body.catatan, 'November');
  assert.equal(b1.body.tanggal_tutup, null);

  const dobel = await api('post', '/api/periode/buka').send({ tanggal_buka: '2026-11-10' });
  assert.equal(dobel.status, 400);
  assert.match(dobel.body.error, /Masih ada periode aktif/);
  assert.equal((await api('get', '/api/periode/aktif')).body.id, b1.body.id);

  const mundur = await api('put', '/api/periode/tutup').send({ tanggal_tutup: '2026-10-31' });
  assert.equal(mundur.status, 400);
  const t1 = await api('put', '/api/periode/tutup').send({ tanggal_tutup: '2026-11-30' });
  assert.equal(t1.status, 200);
  assert.equal(t1.body.tanggal_tutup, '2026-11-30');
  assert.equal(t1.body.catatan, 'November'); // catatan tidak dikirim → tidak berubah
  assert.equal((await api('get', '/api/periode/aktif')).body, null);
  assert.equal((await api('put', '/api/periode/tutup').send({})).status, 400);

  const b2 = await api('post', '/api/periode/buka').send({ tanggal_buka: '2026-12-01' });
  assert.equal(b2.status, 201);
  // buka kembali periode lama saat ada periode aktif lain → ditolak
  const reopen = await api('put', `/api/periode/${b1.body.id}`).send({ tanggal_tutup: null });
  assert.equal(reopen.status, 400);
  assert.match(reopen.body.error, /periode aktif lain/);

  // edit: tanggal tutup sebelum buka ditolak, edit catatan & tanggal berhasil
  assert.equal((await api('put', `/api/periode/${b1.body.id}`).send({ tanggal_tutup: '2026-10-01' })).status, 400);
  const ed = await api('put', `/api/periode/${b1.body.id}`).send({ tanggal_buka: '2026-11-02', catatan: '' });
  assert.equal(ed.status, 200);
  assert.equal(ed.body.tanggal_buka, '2026-11-02');
  assert.equal(ed.body.catatan, null);
  assert.equal((await api('put', `/api/periode/${b1.body.id}`).send({})).status, 400);
  assert.equal((await api('put', '/api/periode/999999').send({ catatan: 'x' })).status, 404);

  const list = await api('get', '/api/periode');
  assert.deepEqual(list.body.map((p) => p.id), [b2.body.id, b1.body.id]);

  // tutup b2, lalu buka kembali b1 → boleh
  assert.equal((await api('put', '/api/periode/tutup').send({ tanggal_tutup: '2026-12-31' })).status, 200);
  const reopen2 = await api('put', `/api/periode/${b1.body.id}`).send({ tanggal_tutup: null });
  assert.equal(reopen2.status, 200);
  assert.equal(reopen2.body.tanggal_tutup, null);

  // hapus periode tidak menghapus nota
  const notaSebelum = (await api('get', '/api/nota-balik')).body.total;
  assert.equal((await api('delete', `/api/periode/${b2.body.id}`)).status, 200);
  assert.equal((await api('delete', `/api/periode/${b2.body.id}`)).status, 404);
  assert.equal((await api('get', '/api/nota-balik')).body.total, notaSebelum);
  await api('delete', `/api/periode/${b1.body.id}`);
});

test('periode: dua permintaan buka buku bersamaan → hanya satu yang berhasil', async () => {
  const send = (d) => request(app).post('/api/periode/buka').set(auth()).send({ tanggal_buka: d });
  const results = await Promise.all([send('2027-01-01'), send('2027-01-02'), send('2027-01-03')]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400, 400]);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM periode_pembukuan WHERE tanggal_tutup IS NULL');
  assert.equal(rows[0].n, 1);
  await pool.query('DELETE FROM periode_pembukuan');
});
