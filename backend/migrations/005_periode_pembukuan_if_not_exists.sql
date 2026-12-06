-- Migration: tabel periode buka/tutup buku.
-- Struktur SENGAJA identik dengan migration 009 di project pembukuan-semangka
-- (tabel periode_pembukuan), agar saat Nota Balik digabung ke pembukuan, keduanya
-- memakai satu tabel/buku yang sama. Di database pembukuan, perintah ini tidak
-- melakukan apa pun (IF NOT EXISTS). Non-destruktif.
-- Catatan: seperti tabel "users", RLS tabel ini tidak diatur di sini karena tabel ini
-- milik pembukuan setelah digabung.

CREATE TABLE IF NOT EXISTS periode_pembukuan (
  id SERIAL PRIMARY KEY,
  tanggal_buka DATE NOT NULL,
  tanggal_tutup DATE,
  catatan TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_periode_aktif
  ON periode_pembukuan (tanggal_tutup)
  WHERE tanggal_tutup IS NULL;
