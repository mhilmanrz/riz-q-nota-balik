import { toJpeg } from 'html-to-image';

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
  await toJpeg(node, { ...options, pixelRatio: 0.2 });
  const dataUrl = await toJpeg(node, options);
  if (!dataUrl || dataUrl.length < 1000) throw new Error('Gagal membuat gambar nota');

  const blob = await (await fetch(dataUrl)).blob();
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
