-- Migration: aktifkan Row Level Security (RLS) pada tabel-tabel Nota Balik.
-- Supabase otomatis membuka REST API publik untuk tabel di schema "public".
-- RLS tanpa policy = akses lewat REST API (role anon/authenticated) ditolak.
-- Backend tetap bisa baca/tulis karena terhubung sebagai role "postgres" (melewati RLS).
-- Non-destruktif: tidak mengubah/menghapus data. Di PostgreSQL lokal tidak berpengaruh.
-- Catatan: tabel "users" sengaja TIDAK disentuh di sini (milik dashboard saat digabung nanti).

ALTER TABLE nota_balik ENABLE ROW LEVEL SECURITY;
ALTER TABLE nota_balik_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE nota_balik_login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE nota_balik_migrations ENABLE ROW LEVEL SECURITY;
