import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
}

/**
 * Renders a crisp offline QR code as a data-URL PNG via `qrcode` (zero network requests).
 */
export function QrCodeSvg({ value, size = 148 }: QrCodeSvgProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      return;
    }
    void QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#1c1917', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-2xl border border-[#e7e0d9] bg-white"
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt="QR"
      width={size}
      height={size}
      className="rounded-2xl border border-[#e7e0d9] bg-white p-1.5 copilot-card-shadow"
    />
  );
}
