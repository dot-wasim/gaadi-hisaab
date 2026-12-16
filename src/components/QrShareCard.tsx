import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Globe, QrCode, Smartphone } from 'lucide-react';
import { downloadFile } from '../services/backupService';

const DEFAULT_GITHUB_PAGES_URL = 'https://mr-wasim-max.github.io/gaadi-hisaab/';
const DEFAULT_GITHUB_RELEASE_URL = 'https://github.com/mr-wasim-max/gaadi-hisaab/releases/latest';
const DEFAULT_WIFI_URL = 'http://192.168.1.38:3130/';

export const QrShareCard: React.FC = () => {
  const initialOrigin =
    typeof window !== 'undefined' && window.location.hostname !== 'localhost'
      ? window.location.href.split('#')[0]
      : DEFAULT_WIFI_URL;

  const [mode, setMode] = useState<'pages' | 'wifi' | 'apk' | 'custom'>('pages');
  const [customUrl, setCustomUrl] = useState(initialOrigin);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const activeUrl =
    mode === 'pages'
      ? DEFAULT_GITHUB_PAGES_URL
      : mode === 'wifi'
        ? initialOrigin
        : mode === 'apk'
          ? DEFAULT_GITHUB_RELEASE_URL
          : customUrl.trim() || initialOrigin;

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(activeUrl, {
      width: 480,
      margin: 2,
      color: {
        dark: '#17211f',
        light: '#ffffff'
      }
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [activeUrl]);

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `gaadi-hisaab-${mode}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadQrSvg = async () => {
    const svg = await QRCode.toString(activeUrl, { type: 'svg', margin: 2 });
    downloadFile(`gaadi-hisaab-${mode}-qr.svg`, svg, 'image/svg+xml');
  };

  return (
    <div className="card-box space-y-3">
      <div className="font-display font-bold text-base flex items-center gap-2">
        <QrCode size={18} /> Scan QR to Open or Download App
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={`gh-btn text-xs py-1 px-3 ${mode === 'pages' ? 'gh-btn-main' : ''}`}
          onClick={() => setMode('pages')}
        >
          <Globe size={13} /> Brother&apos;s Phone (HTTPS)
        </button>
        <button
          type="button"
          className={`gh-btn text-xs py-1 px-3 ${mode === 'wifi' ? 'gh-btn-main' : ''}`}
          onClick={() => setMode('wifi')}
        >
          <Smartphone size={13} /> Local Wi-Fi
        </button>
        <button
          type="button"
          className={`gh-btn text-xs py-1 px-3 ${mode === 'apk' ? 'gh-btn-main' : ''}`}
          onClick={() => setMode('apk')}
        >
          Android APK
        </button>
        <button
          type="button"
          className={`gh-btn text-xs py-1 px-3 ${mode === 'custom' ? 'gh-btn-main' : ''}`}
          onClick={() => setMode('custom')}
        >
          Custom Link
        </button>
      </div>

      {mode === 'custom' && (
        <input
          type="url"
          className="gh-input text-sm"
          placeholder="https://..."
          value={customUrl}
          onChange={(e) => setCustomUrl(e.target.value)}
        />
      )}

      <div
        className="flex flex-col items-center text-center bg-white rounded-xl p-4 border"
        style={{ borderColor: 'var(--line)' }}
      >
        {qrDataUrl ? (
          <img src={qrDataUrl} alt={`QR code for ${activeUrl}`} className="w-52 h-52 rounded-lg" />
        ) : (
          <div className="w-52 h-52 flex items-center justify-center text-sm text-gray-500">
            Generating QR...
          </div>
        )}
        <div className="text-xs font-mono break-all mt-2 text-gray-700">{activeUrl}</div>
        <div className="text-xs text-gray-500 mt-1">
          {mode === 'pages'
            ? 'Best for your brother’s phone (works with Google Sign-In & Install App after pushing to GitHub).'
            : mode === 'wifi'
              ? 'Local Wi-Fi preview on this network (Google Sign-In requires localhost or HTTPS).'
              : mode === 'apk'
                ? 'Downloads GaadiHisaab-debug.apk from GitHub Releases.'
                : 'Scan to open your custom deployment URL.'}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="gh-btn gh-btn-main text-xs" onClick={handleDownloadQrPng}>
          <Download size={14} /> Download QR PNG
        </button>
        <button type="button" className="gh-btn text-xs" onClick={() => void handleDownloadQrSvg()}>
          <Download size={14} /> Download QR SVG
        </button>
      </div>
    </div>
  );
};
