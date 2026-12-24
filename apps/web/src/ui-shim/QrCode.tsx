// TEMP umbra-ui shim — target: @sabationok/umbra-ui QrCode
'use client';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import qrcode from 'qrcode-generator';
import { Button } from '@sabationok/umbra-ui';
import { Modal } from './Modal';

/**
 * QR-код рядка: картинка з сервісу QR (`imageUrl`), а без неї або коли картинка не вантажиться — запасне малювання на
 * місці в стилі MaControl (заокруглені кути-маркери і крапки-модулі на білому, рівень корекції M). Натиск збільшує.
 * TODO(cleanup): прибрати запасне малювання і `qrcode-generator`, коли сервіс QR покаже себе надійним.
 */
export function QrCode({ value, imageUrl, hint = 'Натисни, щоб збільшити' }: { value: string; imageUrl?: string | null; hint?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const image = imageUrl && imageUrl !== failedUrl ? imageUrl : null;
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    const quiet = 3;
    const total = n + quiet * 2;
    const finder = (r: number, c: number) => (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7);
    let dots = '';
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (qr.isDark(r, c) && !finder(r, c)) dots += `M${c + quiet + 0.06} ${r + quiet + 0.5}a.44 .44 0 1 0 .88 0a.44 .44 0 1 0 -.88 0`;
    const eyes = [[0, 0], [0, n - 7], [n - 7, 0]].map(([r, c]) => ({ x: (c ?? 0) + quiet, y: (r ?? 0) + quiet }));
    return { total, dots, eyes };
  }, [value]);
  const [zoomed, setZoomed] = useState(false);
  const code = image ? (
    <img src={image} alt="QR-код" width={480} height={480} onError={() => setFailedUrl(image)} />
  ) : (
    <svg viewBox={`0 0 ${svg.total} ${svg.total}`} role="img" aria-label="QR-код">
      <rect width={svg.total} height={svg.total} fill="#fff" />
      {svg.eyes.map(({ x, y }) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={7} height={7} rx={2.2} fill="#000" />
          <rect x={x + 1} y={y + 1} width={5} height={5} rx={1.2} fill="#fff" />
          <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} fill="#000" />
        </g>
      ))}
      <path d={svg.dots} fill="#000" />
    </svg>
  );
  return (
    <div className="u-qr">
      <button type="button" className="u-qr-thumb" aria-label="Збільшити QR-код" onClick={() => setZoomed(true)}>
        {code}
      </button>
      <small>{hint}</small>
      {zoomed ? createPortal(
        <Modal title="QR-код" onClose={() => setZoomed(false)} actions={<Button onClick={() => setZoomed(false)}>Закрити</Button>}>
          <div className="u-qr-zoom">{code}</div>
        </Modal>,
        document.body,
      ) : null}
    </div>
  );
}
