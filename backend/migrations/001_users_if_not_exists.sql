-- Migration: tabel users (login)
-- Struktur IDENTIK dengan dashboard RIZ-Q (pembukuan-semangka/backend/migrations/005_add_users.sql).
-- Di database lokal tabel ini dibuat baru. Di Supabase tabel ini SUDAH ADA,
-- sehingga perintah ini otomatis dilewati dan data akun dashboard tidak disentuh.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  nama VARCHAR(100) NOT NULL,
  role VARCHAR(20) DEFAULT 'karyawan' CHECK (role IN ('admin', 'karyawan')),
  created_at TIMESTAMP DEFAULT NOW()
);
