import React, { useState } from 'react';
import { Stamp, X } from 'lucide-react';
import { SavedStamp } from '../types/editor';

interface StampModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveStamp: (stamp: SavedStamp) => void;
}

const PRESET_LABELS = ['DRAFT', 'APPROVED', 'CONFIDENTIAL', 'PAID', 'COPY', 'VOID'];
const STAMP_COLORS = [
  { label: 'Red', hex: '#dc2626' },
  { label: 'Emerald', hex: '#15803d' },
  { label: 'Blue', hex: '#1d4ed8' },
  { label: 'Slate', hex: '#334155' },
];

export function renderStampToPng(params: {
  text: string;
  color: string;
  includeDate?: boolean;
}): { dataUrl: string; aspectRatio: number } {
  const { text, color, includeDate = false } = params;
  const cleanText = (text || 'DRAFT').toUpperCase();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  ctx.font = '800 68px "Inter", Arial, sans-serif';
  const textWidth = ctx.measureText(cleanText).width;
  const subText = includeDate
    ? new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : '';
  ctx.font = '600 28px "Inter", Arial, sans-serif';
  const subWidth = subText ? ctx.measureText(subText).width : 0;

  const boxW = Math.max(240, Math.ceil(Math.max(textWidth, subWidth) + 72));
  const boxH = includeDate ? 148 : 108;
  canvas.width = boxW;
  canvas.height = boxH;

  ctx.clearRect(0, 0, boxW, boxH);
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, boxW - 16, boxH - 16);

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 64px "Inter", Arial, sans-serif';
  ctx.fillText(cleanText, boxW / 2, includeDate ? boxH * 0.41 : boxH / 2 + 2);

  if (subText) {
    ctx.font = '600 26px "Inter", Arial, sans-serif';
    ctx.fillText(subText, boxW / 2, boxH * 0.76);
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    aspectRatio: boxW / boxH,
  };
}

export const StampModal: React.FC<StampModalProps> = ({ isOpen, onClose, onSaveStamp }) => {
  const [label, setLabel] = useState('DRAFT');
  const [color, setColor] = useState('#dc2626');
  const [includeDate, setIncludeDate] = useState(false);

  if (!isOpen) return null;

  const handleCreate = () => {
    const clean = label.trim().toUpperCase();
    if (!clean) return;
    const { dataUrl, aspectRatio } = renderStampToPng({
      text: clean,
      color,
      includeDate,
    });
    onSaveStamp({
      id: `stamp-${crypto.randomUUID().slice(0, 8)}`,
      label: clean,
      color,
      dataUrl,
      aspectRatio,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      onMouseDown={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Stamp className="w-4 h-4 text-[#0583F2]" />
            <h3 className="font-display text-base font-bold text-slate-900">Create Stamp</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Preview */}
          <div className="h-28 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center p-4">
            <div
              style={{ borderColor: color, color }}
              className="border-[3px] px-5 py-1.5 text-center select-none"
            >
              <div className="font-extrabold text-2xl tracking-wider leading-tight">
                {(label || 'DRAFT').toUpperCase()}
              </div>
              {includeDate && (
                <div className="text-[11px] font-semibold mt-0.5">
                  {new Date().toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_LABELS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLabel(preset)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                  label.toUpperCase() === preset
                    ? 'bg-blue-50 border-blue-200 text-[#0583F2]'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Stamp text</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={24}
              placeholder="DRAFT"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#0583F2]"
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600">Color</span>
              {STAMP_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  style={{ backgroundColor: c.hex }}
                  className={`w-5 h-5 rounded-full border cursor-pointer ${
                    color === c.hex ? 'ring-2 ring-offset-2 ring-[#0583F2]' : 'border-slate-300'
                  }`}
                  title={c.label}
                />
              ))}
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDate}
                onChange={(e) => setIncludeDate(e.target.checked)}
                className="accent-[#0583F2]"
              />
              <span>Include date</span>
            </label>
          </div>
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
            onClick={handleCreate}
            disabled={!label.trim()}
            className="px-4 py-2 rounded-lg bg-[#0583F2] hover:bg-[#0471D4] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
          >
            Save &amp; Place Stamp
          </button>
        </div>
      </div>
    </div>
  );
};
