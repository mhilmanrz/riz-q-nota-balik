-- Migration: catatan percobaan login GAGAL, untuk pembatasan percobaan login.
-- Disimpan di database (bukan memori) karena backend di Vercel berjalan serverless.
-- Diberi awalan nota_balik_ agar tidak bentrok dengan tabel dashboard saat digabung nanti.

CREATE TABLE IF NOT EXISTS nota_balik_login_attempts (
  id SERIAL PRIMARY KEY,
  ip VARCHAR(64) NOT NULL,
  username VARCHAR(50),
  attempted_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nb_login_attempts_ip_time
  ON nota_balik_login_attempts (ip, attempted_at);
