import { forwardRef } from 'react';
import logoUrl from '../assets/logo-rizq.jpg';
import { formatAngka, formatTanggalPanjang } from '../utils/format';
import './nota.css';

export const NOTA_WIDTH = 800;
export const PENANDATANGAN = 'M Yusron';
export const KOTA = 'Jakarta';

function Acc({ value, bold }) {
  const n = Number(value);
  const isEmpty = value === null || value === undefined || value === '';
  return (
    <span className="acc" style={bold ? { fontWeight: 800 } : undefined}>
      <span>{isEmpty ? '' : 'Rp'}</span>
      <span>{isEmpty ? '' : n === 0 ? '-' : formatAngka(n)}</span>
    </span>
  );
}

/**
 * Template nota final — dipakai untuk Live Preview, halaman Detail, DAN export JPG.
 * Props `data`: { tanggal, nopol, kode, nama_pengirim, items[], total_berat, subtotal, bb, total_akhir }
 */
const NotaTemplate = forwardRef(function NotaTemplate({ data, logoSrc, onLogoLoad }, ref) {
  const d = data || {};
  const items = d.items || [];

  return (
    <div ref={ref} className="nota" data-nota-template="">
      <div className="nota-head">
        <div className="nota-head-left">
          <img
            className="nota-logo"
            src={logoSrc || logoUrl}
            alt="RIZ-Q Semangka"
            onLoad={onLogoLoad}
            draggable={false}
          />
          <table className="nota-meta">
            <tbody>
              <tr>
                <td className="k">NOPOL</td>
                <td className="s">:</td>
                <td className="v">{d.nopol}</td>
              </tr>
              <tr>
                <td className="k">Kode</td>
                <td className="s">:</td>
                <td className="v">{d.kode}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="nota-head-right">
          <div className="nota-date">
            {KOTA}, {formatTanggalPanjang(d.tanggal)}
          </div>
          <div className="nota-kepada-label">Kepada</div>
          <div className="nota-line">{d.nama_pengirim}</div>
          <div className="nota-line" />
          <div className="nota-line" />
        </div>
      </div>

      <div className="nota-title">NOTA BALIK</div>

      <table className="nota-table">
        <colgroup>
          <col style={{ width: '9.15%' }} />
          <col style={{ width: '9.46%' }} />
          <col style={{ width: '4.27%' }} />
          <col style={{ width: '38.76%' }} />
          <col style={{ width: '16.01%' }} />
          <col style={{ width: '22.35%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>No</th>
            <th colSpan={2}>Banyaknya</th>
            <th>Nama Barang</th>
            <th>Harga @</th>
            <th>Jumlah Harga</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td className="no" />
              <td className="berat" />
              <td className="satuan" />
              <td className="nama" />
              <td />
              <td />
            </tr>
          ) : (
            items.map((it, i) => (
              <tr key={it.id ?? it.key ?? i}>
                <td className="no">{it.nomor_urut ?? i + 1}</td>
                <td className="berat">{formatAngka(it.berat)}</td>
                <td className="satuan">{it.satuan || 'kg'}</td>
                <td className="nama">{it.nama_barang}</td>
                <td><Acc value={it.harga} /></td>
                <td><Acc value={it.berat ? it.subtotal : null} /></td>
              </tr>
            ))
          )}
          <tr className="total">
            <td className="tot-label">TOTAL</td>
            <td className="berat">{formatAngka(d.total_berat || 0)}</td>
            <td className="satuan">kg</td>
            <td />
            <td />
            <td />
          </tr>
        </tbody>
      </table>

      <table className="nota-foot">
        <colgroup>
          <col style={{ width: '22.88%' }} />
          <col style={{ width: '38.76%' }} />
          <col style={{ width: '16.01%' }} />
          <col style={{ width: '22.35%' }} />
        </colgroup>
        <tbody>
          <tr>
            <td>Penerima</td>
            <td className="hormat">Hormat Kami</td>
            <td className="lbl">Jumlah</td>
            <td className="val"><Acc value={d.subtotal || 0} /></td>
          </tr>
          <tr>
            <td />
            <td />
            <td className="lbl">BB</td>
            <td className="val"><Acc value={d.bb || 0} /></td>
          </tr>
          <tr>
            <td className="ttd-penerima">{d.nama_pengirim}</td>
            <td className="ttd">{PENANDATANGAN}</td>
            <td className="lbl">Jumlah Akhir</td>
            <td className="val akhir"><Acc value={d.total_akhir || 0} bold /></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
});

export default NotaTemplate;
