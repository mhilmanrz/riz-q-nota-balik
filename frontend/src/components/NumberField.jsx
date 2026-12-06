import { forwardRef, useLayoutEffect, useRef } from 'react';

/** "10500.5" → "10.500,5" ; "10500." → "10.500," */
function toDisplay(canon) {
  if (canon === null || canon === undefined || canon === '') return '';
  const [int, frac] = String(canon).split('.');
  const intFmt = (int || '0').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return frac !== undefined ? `${intFmt},${frac}` : intFmt;
}

/** Hitung jumlah karakter "bermakna" (angka & koma) sebelum posisi kursor */
function countSignificant(str, pos) {
  let n = 0;
  for (let i = 0; i < pos && i < str.length; i += 1) if (/[\d,]/.test(str[i])) n += 1;
  return n;
}
function posFromSignificant(str, n) {
  if (n <= 0) return 0;
  let c = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (/[\d,]/.test(str[i])) c += 1;
    if (c === n) return i + 1;
  }
  return str.length;
}

/**
 * Input angka format Indonesia: titik = ribuan (otomatis), koma = desimal.
 * `value` & `onChange(value)` memakai string kanonik: "10500" atau "10500.5".
 */
const NumberField = forwardRef(function NumberField(
  { value, onChange, decimals = 0, prefix, suffix, invalid, className = '', ...props },
  forwardedRef
) {
  const innerRef = useRef(null);
  const caretRef = useRef(null);
  const setRefs = (el) => {
    innerRef.current = el;
    if (typeof forwardedRef === 'function') forwardedRef(el);
    else if (forwardedRef) forwardedRef.current = el;
  };

  const display = toDisplay(value);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (el && caretRef.current !== null && document.activeElement === el) {
      const p = posFromSignificant(display, caretRef.current);
      el.setSelectionRange(p, p);
      caretRef.current = null;
    }
  }, [display]);

  const handleChange = (e) => {
    const raw = e.target.value;
    const caret = e.target.selectionStart ?? raw.length;
    // titik diabaikan (pemisah ribuan); koma = desimal
    let cleaned = raw.replace(/[^\d,]/g, '');
    if (decimals === 0) cleaned = cleaned.replace(/,/g, '');
    const firstComma = cleaned.indexOf(',');
    if (firstComma !== -1) {
      cleaned = cleaned.slice(0, firstComma + 1) + cleaned.slice(firstComma + 1).replace(/,/g, '');
    }
    let [int, frac] = cleaned.split(',');
    int = (int || '').replace(/^0+(?=\d)/, '');
    if (frac !== undefined) {
      frac = frac.slice(0, decimals);
      if (int === '') int = '0';
    }
    if (int.length > 15) return;
    const canon = frac !== undefined ? `${int}.${frac}` : int;
    caretRef.current = countSignificant(decimals === 0 ? raw.replace(/,/g, '') : raw, decimals === 0 ? caret - (raw.slice(0, caret).match(/,/g) || []).length : caret);
    onChange(canon);
  };

  return (
    <div className="relative">
      {prefix && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
          {prefix}
        </span>
      )}
      <input
        ref={setRefs}
        type="text"
        inputMode={decimals > 0 ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={display}
        onChange={handleChange}
        aria-invalid={invalid || undefined}
        className={`input px-2.5 text-right tabular-nums sm:px-3 ${prefix ? 'pl-10' : ''} ${suffix ? 'pr-10' : ''} ${invalid ? 'input-error' : ''} ${className}`}
        {...props}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
          {suffix}
        </span>
      )}
    </div>
  );
});

export default NumberField;
