import React, { useEffect, useRef, useState } from 'react';
import { PenTool, Trash2, Type, Upload, X } from 'lucide-react';
import { SavedSignature } from '../types/editor';

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveSignature: (sig: SavedSignature) => void;
}

type SignatureTab = 'type' | 'draw' | 'upload';

const SIGNATURE_FONTS = [
  { id: 'Dancing Script', label: 'Classic Script', css: '"Dancing Script", cursive' },
  { id: 'Great Vibes', label: 'Formal Calligraphic', css: '"Great Vibes", cursive' },
  { id: 'Caveat', label: 'Natural Hand', css: '"Caveat", cursive' },
  { id: 'Pacifico', label: 'Bold Brush', css: '"Pacifico", cursive' },
];

const INK_COLORS = [
  { label: 'Black', hex: '#0f172a' },
  { label: 'Royal Blue', hex: '#1d4ed8' },
  { label: 'Crimson', hex: '#dc2626' },
];

export const SignatureModal: React.FC<SignatureModalProps> = ({
  isOpen,
  onClose,
  onSaveSignature,
}) => {
  const [tab, setTab] = useState<SignatureTab>('type');
  const [typedName, setTypedName] = useState('J. Appleseed');
  const [selectedFontIdx, setSelectedFontIdx] = useState(0);
  const [inkColor, setInkColor] = useState('#0f172a');

  // Draw pad state
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawnStroke, setHasDrawnStroke] = useState(false);
  const [strokeWidth, setStrokeWidth] = useState(2.8);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  // Upload state
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setHasDrawnStroke(false);
    const canvas = drawCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const clearDrawPad = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnStroke(false);
  };

  const getPadPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = getPadPos(e);
    lastPointRef.current = pos;
    setIsDrawing(true);
    setHasDrawnStroke(true);
    const ctx = drawCanvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkColor;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, strokeWidth * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !lastPointRef.current) return;
    const pos = getPadPos(e);
    const ctx = drawCanvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = strokeWidth * 1.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    }
    lastPointRef.current = pos;
  };

  const handlePadPointerUp = () => {
    setIsDrawing(false);
    lastPointRef.current = null;
  };

  const trimTransparentCanvas = (sourceCanvas: HTMLCanvasElement): { dataUrl: string; aspectRatio: number } => {
    const ctx = sourceCanvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: sourceCanvas.toDataURL('image/png'), aspectRatio: 2.8 };
    }
    const { width, height } = sourceCanvas;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let found = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (pixels[(y * width + x) * 4 + 3] > 12) {
          found = true;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!found) {
      return { dataUrl: sourceCanvas.toDataURL('image/png'), aspectRatio: 2.8 };
    }

    const pad = 12;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
    const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);

    const out = document.createElement('canvas');
    out.width = Math.max(16, sw);
    out.height = Math.max(16, sh);
    out.getContext('2d')!.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return {
      dataUrl: out.toDataURL('image/png'),
      aspectRatio: Math.max(0.5, sw / sh),
    };
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setUploadedPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (tab === 'type') {
      const text = typedName.trim();
      if (!text) return;
      const font = SIGNATURE_FONTS[selectedFontIdx] ?? SIGNATURE_FONTS[0];
      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 280;
      const ctx = canvas.getContext('2d')!;
      ctx.font = `600 112px ${font.css}`;
      ctx.fillStyle = inkColor;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(text, canvas.width / 2, canvas.height / 2);

      const { dataUrl, aspectRatio } = trimTransparentCanvas(canvas);
      onSaveSignature({
        id: `sig-${crypto.randomUUID().slice(0, 8)}`,
        label: text,
        dataUrl,
        aspectRatio,
      });
      onClose();
      return;
    }

    if (tab === 'draw') {
      if (!drawCanvasRef.current || !hasDrawnStroke) return;
      const { dataUrl, aspectRatio } = trimTransparentCanvas(drawCanvasRef.current);
      onSaveSignature({
        id: `sig-${crypto.randomUUID().slice(0, 8)}`,
        label: 'Drawn signature',
        dataUrl,
        aspectRatio,
      });
      onClose();
      return;
    }

    if (tab === 'upload' && uploadedPreview) {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(100, img.naturalWidth);
        canvas.height = Math.max(40, img.naturalHeight);
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);

        if (removeWhiteBg) {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] > 230 && data[i + 1] > 230 && data[i + 2] > 230) {
              data[i + 3] = 0;
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }

        const { dataUrl, aspectRatio } = trimTransparentCanvas(canvas);
        onSaveSignature({
          id: `sig-${crypto.randomUUID().slice(0, 8)}`,
          label: 'Uploaded signature',
          dataUrl,
          aspectRatio,
        });
        onClose();
      };
      img.src = uploadedPreview;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      onMouseDown={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-slate-900">Create Signature</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-slate-200 px-5 gap-6 bg-slate-50/70">
          {[
            { id: 'type' as SignatureTab, label: 'Type', icon: Type },
            { id: 'draw' as SignatureTab, label: 'Draw', icon: PenTool },
            { id: 'upload' as SignatureTab, label: 'Upload image', icon: Upload },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-3 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0583F2] text-[#0583F2]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 space-y-4">
          {/* Ink Colors */}
          {tab !== 'upload' && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Ink color</span>
              <div className="flex items-center gap-2">
                {INK_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setInkColor(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className={`w-5 h-5 rounded-full cursor-pointer border ${
                      inkColor === c.hex ? 'ring-2 ring-offset-2 ring-[#0583F2]' : 'border-slate-300'
                    }`}
                    title={c.label}
                  />
                ))}
              </div>
            </div>
          )}

          {tab === 'type' && (
            <div className="space-y-3">
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Type your signature..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0583F2]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                {SIGNATURE_FONTS.map((font, idx) => (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => setSelectedFontIdx(idx)}
                    className={`h-20 px-3 rounded-xl border flex flex-col items-center justify-center transition-all cursor-pointer ${
                      selectedFontIdx === idx
                        ? 'border-[#0583F2] bg-blue-50/40 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <span
                      style={{ fontFamily: font.css, color: inkColor }}
                      className="text-2xl truncate max-w-full leading-none"
                    >
                      {typedName || 'Signature'}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-1.5">{font.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'draw' && (
            <div className="space-y-2.5">
              <div className="relative rounded-xl border border-dashed border-slate-300 bg-slate-50/50 overflow-hidden">
                <canvas
                  ref={drawCanvasRef}
                  width={800}
                  height={300}
                  onPointerDown={handlePadPointerDown}
                  onPointerMove={handlePadPointerMove}
                  onPointerUp={handlePadPointerUp}
                  onPointerCancel={handlePadPointerUp}
                  className="w-full h-44 cursor-crosshair touch-none block"
                />
                {!hasDrawnStroke && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-xs text-slate-400">
                    Sign here using mouse or touch
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <label className="flex items-center gap-2">
                  <span>Thickness</span>
                  <input
                    type="range"
                    min={1.5}
                    max={5}
                    step={0.5}
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="w-24 accent-[#0583F2]"
                  />
                </label>
                <button
                  type="button"
                  onClick={clearDrawPad}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-3">
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg"
                className="hidden"
                onChange={handleUploadFile}
              />
              {uploadedPreview ? (
                <div className="rounded-xl border border-slate-200 p-4 flex flex-col items-center gap-3 bg-slate-50">
                  <img
                    src={uploadedPreview}
                    alt="Uploaded signature preview"
                    className="max-h-28 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="text-xs font-medium text-[#0583F2] hover:underline cursor-pointer"
                  >
                    Choose another image
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="w-full h-36 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#0583F2] flex flex-col items-center justify-center gap-2 text-xs text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                >
                  <Upload className="w-5 h-5 text-slate-400" />
                  <span>Click to upload signature image (PNG or JPG)</span>
                </button>
              )}
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeWhiteBg}
                  onChange={(e) => setRemoveWhiteBg(e.target.checked)}
                  className="accent-[#0583F2]"
                />
                <span>Make white paper background transparent</span>
              </label>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/70 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={
              (tab === 'type' && !typedName.trim()) ||
              (tab === 'draw' && !hasDrawnStroke) ||
              (tab === 'upload' && !uploadedPreview)
            }
            className="px-4 py-2 rounded-lg bg-[#0583F2] hover:bg-[#0471D4] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
          >
            Save &amp; Place Signature
          </button>
        </div>
      </div>
    </div>
  );
};
