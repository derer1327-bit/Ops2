import jsQR from 'jsqr';
import {Camera, Download, QrCode, Upload, X} from 'lucide-react';
import QRCode from 'qrcode';
import {useEffect, useRef, useState} from 'react';
import type {AssetItem} from '../types/opsly';

interface AssetQrModalProps {
  open: boolean;
  mode: 'view' | 'scan';
  asset: AssetItem | null;
  assets: AssetItem[];
  onClose: () => void;
  onLocateAsset: (assetId: string) => void;
}

export function AssetQrModal({
  open,
  mode,
  asset,
  assets,
  onClose,
  onLocateAsset,
}: AssetQrModalProps) {
  const [activeTab, setActiveTab] = useState<'view' | 'scan'>(mode);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [scanResult, setScanResult] = useState<string>('');
  const [scanError, setScanError] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveTab(mode);
    setScanError('');
    setScanResult('');
  }, [mode, open]);

  useEffect(() => {
    if (!open || !asset) return;
    const payload = JSON.stringify({
      assetId: asset.id,
      assetCode: asset.assetCode || asset.id,
      serial: asset.serialOrTag,
    });
    QRCode.toDataURL(payload, {width: 240, margin: 2})
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [open, asset]);

  function stopCamera() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    if (!open || activeTab !== 'scan') {
      stopCamera();
    }
    return () => stopCamera();
  }, [open, activeTab]);

  function handleDecodedQr(raw: string) {
    setScanResult(raw);
    let targetId = raw.trim();
    let targetSerial = '';
    try {
      const parsed = JSON.parse(raw) as {assetId?: string; assetCode?: string; serial?: string};
      targetId = parsed.assetId || parsed.assetCode || targetId;
      targetSerial = parsed.serial || '';
    } catch {
      // plain text tag or ID
    }
    const matched = assets.find(
      (a) =>
        a.id.toLowerCase() === targetId.toLowerCase() ||
        (a.assetCode && a.assetCode.toLowerCase() === targetId.toLowerCase()) ||
        (targetSerial && a.serialOrTag.toLowerCase() === targetSerial.toLowerCase()) ||
        a.serialOrTag.toLowerCase() === targetId.toLowerCase(),
    );
    if (matched) {
      stopCamera();
      onLocateAsset(matched.id);
      onClose();
    } else {
      setScanError(`Scanned code "${targetId}" did not match any asset in this workspace.`);
    }
  }

  async function startCamera() {
    setScanError('');
    setScanResult('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError('Camera access is not available in this browser. Upload a QR image instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: 'environment'},
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code?.data) {
              handleDecodedQr(code.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setScanError('Camera permission denied or unavailable. You can upload a QR image below.');
      stopCamera();
    }
  }

  function handleUploadQrImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(data.data, data.width, data.height);
        if (decoded?.data) {
          handleDecodedQr(decoded.data);
        } else {
          setScanError('No readable QR code found in the uploaded image.');
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="surface-elevated rounded-xl w-full max-w-md bg-white overflow-hidden shadow-2xl page-enter">
        <div className="ops-panel-header">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-sm font-bold text-[#0B1120]">
              Asset QR Tag &amp; Scanner
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1 text-slate-400 hover:text-[#0B1120] hover:bg-slate-200/70 rounded-md cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-2 border-b border-slate-100">
          {asset && (
            <button
              type="button"
              onClick={() => setActiveTab('view')}
              className={`pb-2.5 text-xs font-semibold border-b-2 cursor-pointer ${
                activeTab === 'view'
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-slate-500'
              }`}
            >
              Asset QR Label
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`pb-2.5 text-xs font-semibold border-b-2 cursor-pointer ${
              activeTab === 'scan'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-500'
            }`}
          >
            Scan QR Code
          </button>
        </div>

        <div className="p-5 space-y-4">
          {activeTab === 'view' && asset && (
            <div className="text-center space-y-3">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code for ${asset.name}`}
                  className="w-48 h-48 mx-auto border border-slate-200 rounded-lg p-2 bg-white"
                />
              ) : (
                <div className="w-48 h-48 mx-auto bg-slate-100 rounded-lg flex items-center justify-center text-xs text-slate-500">
                  Generating QR...
                </div>
              )}
              <div>
                <div className="font-mono text-xs font-bold text-blue-700">
                  {asset.assetCode || asset.id}
                </div>
                <div className="font-display text-sm font-bold text-[#0B1120] mt-0.5">
                  {asset.name}
                </div>
                <div className="font-mono text-xs text-slate-500">
                  S/N: {asset.serialOrTag} · {asset.location}
                </div>
              </div>
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`${asset.assetCode || asset.id}-qr.png`}
                  className="ops-btn-dark inline-flex"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download QR Label</span>
                </a>
              )}
            </div>
          )}

          {activeTab === 'scan' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-950 aspect-video overflow-hidden relative flex items-center justify-center">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                {!cameraActive && (
                  <div className="text-center p-4 space-y-2">
                    <Camera className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-xs text-slate-300">
                      Start device camera or upload an asset QR label image to locate hardware instantly.
                    </p>
                  </div>
                )}
              </div>
              <canvas ref={canvasRef} className="hidden" />

              {scanError && (
                <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                  {scanError}
                </div>
              )}
              {scanResult && !scanError && (
                <div className="px-3 py-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md font-mono">
                  Decoded: {scanResult}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                {cameraActive ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="py-2 px-3 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 cursor-pointer"
                  >
                    Stop Camera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="ops-btn-primary"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Start Camera</span>
                  </button>
                )}

                <label className="ops-btn-secondary">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload QR Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadQrImage}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
