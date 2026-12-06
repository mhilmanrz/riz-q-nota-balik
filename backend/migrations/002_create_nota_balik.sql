-- Migration: tabel khusus Nota Balik (terpisah dari tabel dashboard)
-- Nilai Rupiah disimpan sebagai BIGINT (rupiah utuh) agar bebas error floating point.
-- Berat disimpan NUMERIC(14,2) (maks. 2 angka desimal).

CREATE TABLE IF NOT EXISTS nota_balik (
  id SERIAL PRIMARY KEY,
  tanggal DATE NOT NULL,
  nopol VARCHAR(20),
  kode VARCHAR(50),
  nama_pengirim VARCHAR(150) NOT NULL,
  total_berat NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_berat >= 0),
  subtotal BIGINT NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  bb BIGINT NOT NULL DEFAULT 0 CHECK (bb >= 0),
  total_akhir BIGINT NOT NULL DEFAULT 0 CHECK (total_akhir >= 0),
  created_by INTEGER,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nota_balik_items (
  id SERIAL PRIMARY KEY,
  nota_balik_id INTEGER NOT NULL REFERENCES nota_balik(id) ON DELETE CASCADE,
  nomor_urut INTEGER NOT NULL CHECK (nomor_urut > 0),
  berat NUMERIC(14,2) NOT NULL CHECK (berat > 0),
  satuan VARCHAR(10) NOT NULL DEFAULT 'kg',
  nama_barang VARCHAR(150) NOT NULL,
  harga BIGINT NOT NULL CHECK (harga >= 0),
  subtotal BIGINT NOT NULL CHECK (subtotal >= 0),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nota_balik_tanggal ON nota_balik (tanggal DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_nota_balik_items_nota ON nota_balik_items (nota_balik_id, nomor_urut);
