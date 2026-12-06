import { useEffect } from 'react';

/**
 * Netlify paket gratis menyisipkan badge "Powered by Netlify" (iframe #nl-badge-frame)
 * di pojok kanan bawah yang tidak bisa disembunyikan. Hook ini mengukur tinggi badge dan
 * menyimpannya di CSS variable --badge-space, sehingga tombol-tombol di bawah layar
 * bisa diberi ruang dan tidak tertutup. Tanpa badge (lokal / paket berbayar) nilainya 0px.
 */
export default function useBadgeSpace() {
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;

    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = document.getElementById('nl-badge-frame');
        let space = 0;
        if (el) {
          const r = el.getBoundingClientRect();
          const visible = r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none';
          if (visible) space = Math.max(0, Math.round(window.innerHeight - r.top)) + 8;
        }
        root.style.setProperty('--badge-space', `${space}px`);
      });
    };

    measure();
    const mo = new MutationObserver(measure);
    mo.observe(document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['style', 'class'] });
    window.addEventListener('resize', measure);
    // Badge dimuat asinkron oleh Netlify; ukur ulang beberapa kali di awal
    const timers = [500, 1500, 3000].map((t) => setTimeout(measure, t));

    return () => {
      mo.disconnect();
      window.removeEventListener('resize', measure);
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
    };
  }, []);
}
