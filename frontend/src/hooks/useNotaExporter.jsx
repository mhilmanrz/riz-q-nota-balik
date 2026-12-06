import { useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import NotaTemplate from '../components/NotaTemplate';
import logoUrl from '../assets/logo-rizq.jpg';
import { exportNodeToJpg, getLogoDataUrl } from '../utils/exportJpg';
import { namaFileNota } from '../utils/format';

/**
 * Menyediakan "panggung" tersembunyi berisi template nota final untuk di-export,
 * terpisah dari UI aplikasi (tanpa tombol, scroll bar, atau skala preview).
 *
 * const { exportNota, exporting, stage } = useNotaExporter();
 * ...render {stage} di halaman, lalu: await exportNota(notaDariServer)
 */
export default function useNotaExporter() {
  const [nota, setNota] = useState(null);
  const [logoSrc, setLogoSrc] = useState(null);
  const [exporting, setExporting] = useState(false);
  const ref = useRef(null);

  const exportNota = useCallback(async (data) => {
    setExporting(true);
    try {
      const logo = await getLogoDataUrl(logoUrl);
      flushSync(() => {
        setLogoSrc(logo);
        setNota(data);
      });
      return await exportNodeToJpg(ref.current, namaFileNota(data));
    } finally {
      setNota(null);
      setExporting(false);
    }
  }, []);

  const stage = nota ? (
    <div
      aria-hidden="true"
      style={{ position: 'fixed', left: '-10000px', top: 0, zIndex: -1, pointerEvents: 'none' }}
    >
      <NotaTemplate ref={ref} data={nota} logoSrc={logoSrc} />
    </div>
  ) : null;

  return { exportNota, exporting, stage };
}
