# CLAUDE.md — RIZ-Q NOTA BALIK

## Project Overview
RIZ-Q Nota Balik adalah aplikasi web untuk membuat, menyimpan, mengelola, dan mengekspor nota balik dalam format JPG.

Aplikasi ini merupakan aplikasi terpisah dari dashboard RIZ-Q yang sudah ada, tetapi menggunakan database MySQL yang sama.

## Core Principles
1. Jangan merusak atau mengubah fitur dashboard RIZ-Q yang sudah berjalan.
2. Gunakan tabel database terpisah untuk fitur Nota Balik.
3. Periksa arsitektur dan konfigurasi project sebelum melakukan perubahan.
4. Jangan mengarang konfigurasi database.
5. Jangan menjalankan destructive migration.
6. Pertahankan struktur dan desain nota berdasarkan file Excel referensi.
7. Gunakan logo asli RIZ-Q dari folder references.
8. Judul nota wajib menggunakan NOTA BALIK.
9. Fokus pada fitur pembuatan nota, bukan sistem akuntansi atau inventaris.

## Reference Files
- references/Nota Jual 2026.xlsx
- references/logo rizqs.jpg

Pelajari kedua file sebelum mengimplementasikan desain.

## Application Requirements
- Responsive web application.
- Home menampilkan daftar nota.
- Form pembuatan nota.
- Dynamic item rows tanpa batas maksimum yang ditentukan.
- Real-time calculation.
- Live Preview.
- Database persistence.
- Detail, edit, dan hapus nota.
- Export JPG berkualitas tinggi.

## Responsive Layout
Desktop / Landscape:
- Form input di sebelah kiri.
- Live Preview di sebelah kanan.

Mobile / Portrait:
- Form input di bagian atas.
- Live Preview di bagian bawah.

## Calculation Rules
- Subtotal = Berat × Harga.
- Total Berat = SUM seluruh berat.
- Jumlah = SUM seluruh subtotal.
- Jumlah Akhir = Jumlah - BB.

Perhitungan harus konsisten antara frontend dan backend.

## Export Rules
- Format JPG/JPEG.
- Resolusi tinggi.
- Menggunakan template nota khusus.
- Tidak menyertakan elemen UI aplikasi.
- Pastikan seluruh elemen nota selesai dirender sebelum export.

## Development Rules
- Gunakan teknologi yang kompatibel dengan project existing.
- Pisahkan frontend, backend, dan komponen nota secara terstruktur.
- Gunakan reusable components.
- Validasi input di frontend dan backend.
- Gunakan database transaction ketika menyimpan nota dan detail barang.
- Jangan menyimpan credential dalam source code.
- Berikan penjelasan sebelum perubahan database yang berisiko.

## Working Method
1. Analisis project.
2. Buat implementation plan.
3. Implementasikan secara bertahap.
4. Test setiap fitur.
5. Laporkan perubahan dan hasil testing.

Jangan berhenti pada mockup. Targetnya aplikasi benar-benar berfungsi.