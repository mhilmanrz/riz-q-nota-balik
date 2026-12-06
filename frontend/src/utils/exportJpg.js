import { toCanvas } from 'html-to-image';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

/** Tunggu semua <img> di dalam node selesai dimuat & di-decode. */
async function waitForImages(node) {
  const imgs = Array.from(node.querySelectorAll('img'));
  await Promise.all(imgs.map(async (img) => {
    if (!img.complete || img.naturalWidth === 0) {
      await new Promise((resolve, reject) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', () => reject(new Error('Logo gagal dimuat')), { once: true });
      });
    }
    if (img.decode) await img.decode().catch(() => {});
  }));
}

let logoDataUrlCache = null;
/** Ubah URL logo menjadi data URL agar pasti ikut ter-embed di gambar. */
export async function getLogoDataUrl(url) {
  if (logoDataUrlCache) return logoDataUrlCache;
  const blob = await fetch(url).then((r) => {
    if (!r.ok) throw new Error('Logo gagal dimuat');
    return r.blob();
  });
  logoDataUrlCache = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('Logo gagal dibaca'));
    fr.readAsDataURL(blob);
  });
  return logoDataUrlCache;
}

/**
 * Render elemen template nota menjadi JPG (bukan screenshot layar) lalu unduh.
 * @param {HTMLElement} node  elemen .nota (lebar asli 800px, tanpa transform)
 * @param {string} filename
 */
export async function exportNodeToJpg(node, filename) {
  if (!node) throw new Error('Template nota belum siap');
  await waitForImages(node);
  if (document.fonts?.ready) await document.fonts.ready;
  await nextFrame();
  await nextFrame();

  const width = node.offsetWidth;
  const height = node.offsetHeight;
  // Batasi ukuran kanvas agar aman di HP (iOS membatasi ±16 juta piksel)
  const maxPixels = 16000000;
  const pixelRatio = Math.max(1.5, Math.min(3, Math.sqrt(maxPixels / (width * height))));

  const options = {
    pixelRatio,
    quality: 0.95,
    backgroundColor: '#ffffff',
    width,
    height,
    style: { transform: 'none', margin: '0' },
    cacheBust: false,
  };
  // Render pertama "memanaskan" resource (mengatasi gambar kosong di Safari)
  await toCanvas(node, { ...options, pixelRatio: 0.2 });
  const canvas = await toCanvas(node, options);

  // Safari/iOS sering tidak menggambar <img> di dalam SVG foreignObject (logo jadi kosong).
  // Gambar ulang setiap <img> langsung ke kanvas di posisi yang sama, agar pasti tampil.
  const ctx = canvas.getContext('2d');
  const sx = canvas.width / width;
  const sy = canvas.height / height;
  const base = node.getBoundingClientRect();
  for (const img of node.querySelectorAll('img')) {
    if (!img.naturalWidth) continue;
    const r = img.getBoundingClientRect();
    ctx.drawImage(img, (r.left - base.left) * sx, (r.top - base.top) * sy, r.width * sx, r.height * sy);
  }

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b && b.size > 1000 ? resolve(b) : reject(new Error('Gagal membuat gambar nota'))), 'image/jpeg', 0.95);
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { width: Math.round(width * pixelRatio), height: Math.round(height * pixelRatio) };
}
