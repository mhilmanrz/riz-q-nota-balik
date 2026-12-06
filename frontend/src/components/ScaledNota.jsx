import { useLayoutEffect, useRef, useState } from 'react';
import NotaTemplate, { NOTA_WIDTH } from './NotaTemplate';

/**
 * Menampilkan NotaTemplate (lebar asli 800px) diperkecil agar pas di kolom/layar.
 * Tinggi wadah mengikuti tinggi nota sehingga tidak ada area terpotong.
 */
export default function ScaledNota({ data, maxScale = 1 }) {
  const wrapRef = useRef(null);
  const notaRef = useRef(null);
  const [scale, setScale] = useState(0.5);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const nota = notaRef.current;
    if (!wrap || !nota) return undefined;
    const update = () => {
      const s = Math.min(maxScale, wrap.clientWidth / NOTA_WIDTH);
      setScale(s);
      setHeight(nota.offsetHeight * s);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    ro.observe(nota);
    return () => ro.disconnect();
  }, [maxScale]);

  return (
    // Nota diposisikan absolute agar lebar 800px-nya tidak ikut melebarkan layout (penting di HP)
    <div ref={wrapRef} className="relative w-full min-w-0 overflow-hidden" style={{ height: height || 200 }}>
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: scale < maxScale ? 0 : `calc((100% - ${NOTA_WIDTH * scale}px) / 2)`,
          width: NOTA_WIDTH,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        <NotaTemplate ref={notaRef} data={data} />
      </div>
    </div>
  );
}
