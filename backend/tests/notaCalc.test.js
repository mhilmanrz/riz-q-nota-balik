const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const calc = require('../src/utils/notaCalc');

const base = { tanggal: '2026-12-06', nopol: 'be 1234 xy', kode: 'A1', nama_pengirim: 'Pak Budi' };

test('WAJIB: contoh perhitungan bagian 5 (10.000×5.000 + 500×6.400 − BB 4.500.000)', () => {
  const r = calc.validateAndCalculate({
    ...base,
    bb: 4500000,
    items: [
      { berat: '10000', nama_barang: 'JUVE A', harga: '5000' },
      { berat: '500', nama_barang: 'JUVE B', harga: '6400' },
    ],
  });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.data.items[0].subtotal, 50000000);
  assert.equal(r.data.items[1].subtotal, 3200000);
  assert.equal(r.data.subtotal, 53200000);
  assert.equal(r.data.bb, 4500000);
  assert.equal(r.data.total_akhir, 48700000);
  assert.equal(r.data.total_berat, 10500);
  assert.equal(r.data.nopol, 'BE 1234 XY');
  assert.equal(r.data.items[0].satuan, 'kg');
});

test('satu barang', () => {
  const r = calc.validateAndCalculate({ ...base, items: [{ berat: 100, nama_barang: 'A', harga: 3000 }] });
  assert.equal(r.ok, true);
  assert.equal(r.data.subtotal, 300000);
  assert.equal(r.data.total_akhir, 300000);
});

test('banyak barang (>5, 40 baris) + baris kosong dibuang + nomor urut ulang', () => {
  const items = [];
  for (let i = 1; i <= 40; i++) {
    items.push({ berat: String(i * 10), nama_barang: `Barang ${i}`, harga: '1000' });
    if (i % 7 === 0) items.push({ berat: '', nama_barang: '', harga: '' }); // baris kosong
  }
  const r = calc.validateAndCalculate({ ...base, items });
  assert.equal(r.ok, true);
  assert.equal(r.data.items.length, 40);
  assert.deepEqual(r.data.items.map((x) => x.nomor_urut), Array.from({ length: 40 }, (_, i) => i + 1));
  const totalBerat = (40 * 41 / 2) * 10;
  assert.equal(r.data.total_berat, totalBerat);
  assert.equal(r.data.subtotal, totalBerat * 1000);
});

test('berat desimal dihitung tanpa error floating point', () => {
  // 0.1 + 0.2 klasik; 10.55 kg × Rp3.333 = 35163.15 → 35163
  const r = calc.validateAndCalculate({
    ...base,
    items: [
      { berat: '0.1', nama_barang: 'A', harga: '1000' },
      { berat: '0.2', nama_barang: 'B', harga: '1000' },
      { berat: '10.55', nama_barang: 'C', harga: '3333' },
    ],
  });
  assert.equal(r.ok, true);
  assert.equal(r.data.total_berat, 10.85);
  assert.equal(r.data.items[2].subtotal, 35163);
  assert.equal(r.data.subtotal, 100 + 200 + 35163);
});

test('validasi: negatif, kosong, BB > jumlah, tanggal salah', () => {
  const r = calc.validateAndCalculate({
    tanggal: '2026-02-30',
    nama_pengirim: '  ',
    bb: '-5',
    items: [{ berat: '-1', nama_barang: 'X', harga: '-100' }],
  });
  assert.equal(r.ok, false);
  assert.ok(r.errors.tanggal);
  assert.ok(r.errors.nama_pengirim);
  assert.ok(r.errors.bb);
  assert.ok(r.errors.rows[0].berat);
  assert.ok(r.errors.rows[0].harga);

  const r2 = calc.validateAndCalculate({ ...base, bb: 2000, items: [{ berat: 1, nama_barang: 'A', harga: 1000 }] });
  assert.equal(r2.ok, false);
  assert.match(r2.errors.bb, /melebihi/);

  const r3 = calc.validateAndCalculate({ ...base, items: [{}, { berat: '', nama_barang: '', harga: '' }] });
  assert.equal(r3.ok, false);
  assert.ok(r3.errors.items);

  const r4 = calc.validateAndCalculate({ ...base, items: [{ berat: '5', nama_barang: '', harga: '1000' }] });
  assert.equal(r4.ok, false);
  assert.ok(r4.errors.rows[0].nama_barang);
});

test('BB = jumlah menghasilkan total akhir 0 (valid)', () => {
  const r = calc.validateAndCalculate({ ...base, bb: 1000, items: [{ berat: 1, nama_barang: 'A', harga: 1000 }] });
  assert.equal(r.ok, true);
  assert.equal(r.data.total_akhir, 0);
});

test('hitungPreview toleran input setengah jadi', () => {
  const p = calc.hitungPreview({ bb: '100', items: [{ berat: '10', nama_barang: '', harga: '' }, {}, { berat: '2', harga: '500', nama_barang: 'B' }] });
  assert.equal(p.items.length, 2);
  assert.equal(p.total_berat, 12);
  assert.equal(p.subtotal, 1000);
  assert.equal(p.total_akhir, 900);
});

test('notaCalc salinan identik (backend == frontend)', () => {
  const strip = (s) => s.replace(/\r\n/g, '\n').split('// ---- export')[0];
  const be = fs.readFileSync(path.join(__dirname, '..', 'src', 'utils', 'notaCalc.js'), 'utf8');
  const fePath = path.join(__dirname, '..', '..', 'frontend', 'src', 'utils', 'notaCalc.js');
  assert.ok(fs.existsSync(fePath), 'frontend/src/utils/notaCalc.js tidak ditemukan');
  assert.equal(strip(fs.readFileSync(fePath, 'utf8')), strip(be));
});
