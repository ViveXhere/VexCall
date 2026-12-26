import { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { Translations } from '../lib/i18n';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  roomTitle: string;
  roomUrl: string;
  t: Translations;
}

export function ShareModal({ open, onClose, roomTitle, roomUrl, t }: ShareModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const input = document.createElement('input');
      input.value = roomUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownloadQr = () => {
    const svg = document.getElementById('directline-qr-svg');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const pad = 48;
      canvas.width = 640;
      canvas.height = 740;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, pad, pad, canvas.width - pad * 2, canvas.width - pad * 2);
        ctx.fillStyle = '#0F172A';
        ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(roomTitle, canvas.width / 2, 650);
        ctx.fillStyle = '#64748B';
        ctx.font = '400 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Scan to chat or voice call · No SIM required', canvas.width / 2, 690);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${t.downloadName}.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="share-modal-title" className="text-lg font-semibold text-slate-900">
              {t.shareModalTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{t.shareModalDesc}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center rounded-xl border border-slate-200 bg-[#F7F8FA] p-6">
          <div className="rounded-xl bg-white p-4 shadow-sm">
            <QRCodeSVG
              id="directline-qr-svg"
              value={roomUrl}
              size={188}
              level="M"
              fgColor="#0F172A"
              bgColor="#FFFFFF"
            />
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-900">{roomTitle}</p>
          <p className="mt-1 max-w-full truncate font-mono text-xs text-slate-500">{roomUrl}</p>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0D625B]"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span className="whitespace-nowrap">{copied ? t.copied : t.copyLink}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadQr}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            <span className="whitespace-nowrap">{t.downloadQr}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
