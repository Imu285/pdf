import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Italic,
  Lock,
  Pipette,
  RotateCcw,
  RotateCw,
  Trash2,
  Unlock,
} from 'lucide-react';
import { FontFamilyOption, PdfElement } from '../types/editor';

interface FloatingContextualBarProps {
  element: PdfElement;
  zoom: number;
  pageWidthPt: number;
  onUpdate: (patch: Partial<PdfElement>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSampleWhiteoutBg?: () => void;
}

const SWATCHES = ['#0f172a', '#1d4ed8', '#dc2626', '#15803d', '#ca8a04', '#ffffff'];
const HIGHLIGHT_SWATCHES = ['#fde047', '#86efac', '#93c5fd', '#fda4af', '#fdba74'];
const NOTE_SWATCHES = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fecdd3'];

export const FloatingContextualBar: React.FC<FloatingContextualBarProps> = ({
  element,
  zoom,
  pageWidthPt,
  onUpdate,
  onDuplicate,
  onDelete,
  onSampleWhiteoutBg,
}) => {
  const leftPx = Math.max(8, Math.min(pageWidthPt * zoom - 440, element.x * zoom));
  const topPx = element.y * zoom > 56 ? element.y * zoom - 48 : (element.y + element.height) * zoom + 10;

  return (
    <div
      style={{ left: `${leftPx}px`, top: `${topPx}px` }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute z-40 flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl shadow-lg px-2.5 py-1.5 text-xs text-slate-700 whitespace-nowrap"
    >
      {/* TEXT CONTROLS */}
      {element.type === 'text' && (
        <>
          <select
            value={element.fontFamily}
            onChange={(e) =>
              onUpdate({
                fontFamily: e.target.value as FontFamilyOption,
                scaleX: 1,
                hasCustomFont: true,
              })
            }
            className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="Helvetica">Sans (Helvetica)</option>
            <option value="TimesRoman">Serif (Times)</option>
            <option value="Courier">Mono (Courier)</option>
          </select>

          <div className="flex items-center border border-slate-200 rounded-md overflow-hidden bg-slate-50">
            <button
              type="button"
              onClick={() =>
                onUpdate({
                  fontSize: Math.max(6, element.fontSize - 1),
                  scaleX: 1,
                  hasCustomFont: true,
                })
              }
              className="px-1.5 py-1 hover:bg-white text-slate-600 cursor-pointer"
              title="Decrease font size"
            >
              -
            </button>
            <input
              type="number"
              min={6}
              max={96}
              value={Math.round(element.fontSize)}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (!Number.isNaN(val)) {
                  onUpdate({
                    fontSize: Math.max(6, Math.min(96, val)),
                    scaleX: 1,
                    hasCustomFont: true,
                  });
                }
              }}
              className="w-10 text-center bg-transparent font-mono text-xs tabular-nums focus:outline-none"
            />
            <button
              type="button"
              onClick={() =>
                onUpdate({
                  fontSize: Math.min(96, element.fontSize + 1),
                  scaleX: 1,
                  hasCustomFont: true,
                })
              }
              className="px-1.5 py-1 hover:bg-white text-slate-600 cursor-pointer"
              title="Increase font size"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => onUpdate({ bold: !element.bold, hasCustomStyle: true })}
            className={`p-1.5 rounded-md cursor-pointer ${
              element.bold ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-100'
            }`}
            title="Bold"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ italic: !element.italic, hasCustomStyle: true })}
            className={`p-1.5 rounded-md cursor-pointer ${
              element.italic ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-100'
            }`}
            title="Italic"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-slate-200 mx-0.5" />

          <button
            type="button"
            onClick={() => onUpdate({ align: 'left', hasCustomStyle: true })}
            className={`p-1.5 rounded-md cursor-pointer ${
              element.align === 'left' ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-100'
            }`}
            title="Align left"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ align: 'center', hasCustomStyle: true })}
            className={`p-1.5 rounded-md cursor-pointer ${
              element.align === 'center' ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-100'
            }`}
            title="Align center"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ align: 'right', hasCustomStyle: true })}
            className={`p-1.5 rounded-md cursor-pointer ${
              element.align === 'right' ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-100'
            }`}
            title="Align right"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-slate-200 mx-0.5" />

          <input
            type="color"
            value={element.color}
            onChange={(e) => onUpdate({ color: e.target.value, hasCustomColor: true })}
            className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
            title="Text color"
          />

          <button
            type="button"
            onClick={() =>
              onUpdate({
                backgroundColor:
                  element.backgroundColor && element.backgroundColor !== 'transparent'
                    ? 'transparent'
                    : '#ffffff',
              })
            }
            className={`px-1.5 py-1 rounded border text-[11px] cursor-pointer ${
              element.backgroundColor && element.backgroundColor !== 'transparent'
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
            title="Toggle optional text box background fill"
          >
            Bg
          </button>
          {element.backgroundColor && element.backgroundColor !== 'transparent' && (
            <input
              type="color"
              value={element.backgroundColor}
              onChange={(e) => onUpdate({ backgroundColor: e.target.value })}
              className="w-5 h-5 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
              title="Background fill color"
            />
          )}

          {element.originalStyle &&
            (element.hasCustomColor || element.hasCustomFont || element.hasCustomStyle) && (
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    fontFamily: element.originalStyle!.fontFamily,
                    fontSize: element.originalStyle!.fontSize,
                    bold: element.originalStyle!.bold,
                    italic: element.originalStyle!.italic,
                    color: element.originalStyle!.color,
                    scaleX: element.originalStyle!.scaleX ?? 1,
                    align: 'left',
                    hasCustomColor: false,
                    hasCustomFont: false,
                    hasCustomStyle: false,
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
                title="Reset to original detected style"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset style</span>
              </button>
            )}
        </>
      )}

      {/* WHITEOUT CONTROLS */}
      {element.type === 'whiteout' && (
        <>
          <span className="font-medium text-slate-600 px-1">Fill:</span>
          {['#ffffff', '#f8fafc', '#fefce8', '#f1f5f9'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdate({ color: c })}
              style={{ backgroundColor: c }}
              className={`w-5 h-5 rounded-full border cursor-pointer ${
                element.color.toLowerCase() === c ? 'ring-2 ring-blue-500 border-white' : 'border-slate-300'
              }`}
              title={`Fill ${c}`}
            />
          ))}
          <input
            type="color"
            value={element.color}
            onChange={(e) => onUpdate({ color: e.target.value })}
            className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
            title="Custom mask color"
          />
          {onSampleWhiteoutBg && (
            <button
              type="button"
              onClick={onSampleWhiteoutBg}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
              title="Sample nearby page background color"
            >
              <Pipette className="w-3.5 h-3.5" />
              <span>Match bg</span>
            </button>
          )}
        </>
      )}

      {/* HIGHLIGHT / UNDERLINE / STRIKE */}
      {(element.type === 'highlight' || element.type === 'underline' || element.type === 'strike') && (
        <>
          {HIGHLIGHT_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdate({ color: c })}
              style={{ backgroundColor: c }}
              className={`w-5 h-5 rounded-full border cursor-pointer ${
                element.color.toLowerCase() === c ? 'ring-2 ring-blue-500 border-white' : 'border-slate-300'
              }`}
            />
          ))}
          <input
            type="color"
            value={element.color}
            onChange={(e) => onUpdate({ color: e.target.value })}
            className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
          />
          <label className="flex items-center gap-1.5 pl-1 text-slate-600">
            <span>Opacity</span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={element.opacity}
              onChange={(e) => onUpdate({ opacity: Number(e.target.value) })}
              className="w-16 accent-blue-600"
            />
          </label>
        </>
      )}

      {/* FREEHAND DRAW */}
      {element.type === 'draw' && (
        <>
          {SWATCHES.slice(0, 5).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdate({ color: c })}
              style={{ backgroundColor: c }}
              className={`w-5 h-5 rounded-full border cursor-pointer ${
                element.color.toLowerCase() === c ? 'ring-2 ring-blue-500 border-white' : 'border-slate-300'
              }`}
            />
          ))}
          <input
            type="color"
            value={element.color}
            onChange={(e) => onUpdate({ color: e.target.value })}
            className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
          />
          <label className="flex items-center gap-1 pl-1">
            <span className="text-slate-600">Width</span>
            <select
              value={element.strokeWidth}
              onChange={(e) => onUpdate({ strokeWidth: Number(e.target.value) })}
              className="px-1.5 py-1 rounded border border-slate-200 bg-slate-50 font-mono text-xs"
            >
              {[1, 1.5, 2, 3, 4, 6, 8].map((w) => (
                <option key={w} value={w}>
                  {w}pt
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {/* STICKY NOTE */}
      {element.type === 'note' && (
        <>
          <span className="text-slate-600 px-1">Note:</span>
          {NOTE_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdate({ color: c })}
              style={{ backgroundColor: c }}
              className={`w-5 h-5 rounded-full border cursor-pointer ${
                element.color.toLowerCase() === c ? 'ring-2 ring-blue-500 border-white' : 'border-slate-300'
              }`}
            />
          ))}
        </>
      )}

      {/* SHAPES */}
      {element.type === 'shape' && (
        <>
          <label className="flex items-center gap-1">
            <span className="text-slate-500">Stroke</span>
            <input
              type="color"
              value={element.strokeColor}
              onChange={(e) => onUpdate({ strokeColor: e.target.value })}
              className="w-5 h-5 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
            />
          </label>
          {(element.shapeKind === 'rect' || element.shapeKind === 'circle') && (
            <label className="flex items-center gap-1">
              <span className="text-slate-500">Fill</span>
              <button
                type="button"
                onClick={() =>
                  onUpdate({
                    fillColor: element.fillColor === 'transparent' ? '#eff6ff' : 'transparent',
                  })
                }
                className={`px-1.5 py-0.5 rounded border text-[11px] cursor-pointer ${
                  element.fillColor === 'transparent'
                    ? 'border-slate-200 text-slate-500 bg-slate-50'
                    : 'border-blue-200 text-blue-700 bg-blue-50'
                }`}
              >
                {element.fillColor === 'transparent' ? 'None' : 'Filled'}
              </button>
              {element.fillColor !== 'transparent' && (
                <input
                  type="color"
                  value={element.fillColor}
                  onChange={(e) => onUpdate({ fillColor: e.target.value })}
                  className="w-5 h-5 rounded border border-slate-200 cursor-pointer p-0 bg-transparent"
                />
              )}
            </label>
          )}
          <select
            value={element.strokeWidth}
            onChange={(e) => onUpdate({ strokeWidth: Number(e.target.value) })}
            className="px-1.5 py-1 rounded border border-slate-200 bg-slate-50 font-mono text-xs"
            title="Border thickness"
          >
            {[1, 1.5, 2, 3, 4, 6, 8].map((w) => (
              <option key={w} value={w}>
                {w}pt
              </option>
            ))}
          </select>
        </>
      )}

      {/* IMAGES */}
      {element.type === 'image' && (
        <>
          <button
            type="button"
            onClick={() => onUpdate({ lockAspectRatio: !element.lockAspectRatio })}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md cursor-pointer ${
              element.lockAspectRatio ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-100 text-slate-600'
            }`}
            title="Lock aspect ratio during resize"
          >
            {element.lockAspectRatio ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>Ratio</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ rotation: (element.rotation + 90) % 360 })}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-100 cursor-pointer"
            title="Rotate image 90° clockwise"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span className="tabular-nums">{element.rotation}°</span>
          </button>
          <label className="flex items-center gap-1.5 pl-1 text-slate-600">
            <span>Opacity</span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={element.opacity}
              onChange={(e) => onUpdate({ opacity: Number(e.target.value) })}
              className="w-14 accent-blue-600"
            />
          </label>
        </>
      )}

      {/* FORMS */}
      {(element.type === 'form-text' ||
        element.type === 'form-multiline' ||
        element.type === 'form-checkbox' ||
        element.type === 'form-radio' ||
        element.type === 'form-dropdown' ||
        element.type === 'form-signature') && (
        <>
          <input
            type="text"
            value={element.fieldName}
            onChange={(e) => onUpdate({ fieldName: e.target.value })}
            placeholder={element.type === 'form-radio' ? 'Radio group' : 'Field name'}
            className="w-26 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            title={element.type === 'form-radio' ? 'Radio group name' : 'Form field name'}
          />
          {(element.type === 'form-checkbox' || element.type === 'form-radio') && (
            <>
              {element.type === 'form-radio' && (
                <input
                  type="text"
                  value={element.radioValue ?? ''}
                  onChange={(e) => onUpdate({ radioValue: e.target.value })}
                  placeholder="Option value"
                  className="w-24 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              )}
              <button
                type="button"
                onClick={() => onUpdate({ checked: !element.checked })}
                className={`px-2 py-1 rounded border text-xs font-medium cursor-pointer ${
                  element.checked
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {element.checked ? 'Selected' : 'Unselected'}
              </button>
            </>
          )}
          {(element.type === 'form-text' || element.type === 'form-multiline') && (
            <input
              type="text"
              value={element.defaultValue}
              onChange={(e) => onUpdate({ defaultValue: e.target.value })}
              placeholder="Default text"
              className="w-28 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          )}
          {element.type === 'form-dropdown' && (
            <>
              <input
                type="text"
                value={(element.options ?? []).join(', ')}
                onChange={(e) => {
                  const opts = e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  onUpdate({
                    options: opts.length > 0 ? opts : ['Option 1'],
                    defaultValue: opts.includes(element.defaultValue)
                      ? element.defaultValue
                      : opts[0] ?? '',
                  });
                }}
                placeholder="Comma options"
                title="Dropdown options (comma separated)"
                className="w-36 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <select
                value={element.defaultValue}
                onChange={(e) => onUpdate({ defaultValue: e.target.value })}
                className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                title="Selected option"
              >
                {(element.options ?? ['Option 1']).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </>
          )}
          {element.type === 'form-signature' && (
            <input
              type="text"
              value={element.placeholder}
              onChange={(e) => onUpdate({ placeholder: e.target.value })}
              placeholder="Sign here label"
              className="w-28 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          )}
        </>
      )}

      {/* LINKS */}
      {element.type === 'link' && (
        <>
          <input
            type="url"
            value={element.url}
            onChange={(e) => onUpdate({ url: e.target.value })}
            placeholder="https://example.com"
            className="w-40 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <input
            type="text"
            value={element.label}
            onChange={(e) => onUpdate({ label: e.target.value })}
            placeholder="Link label (optional)"
            className="w-32 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => onUpdate({ showBorder: !element.showBorder })}
            className={`px-2 py-1 rounded border text-xs cursor-pointer ${
              element.showBorder
                ? 'bg-blue-50 border-blue-200 text-blue-700'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            Border
          </button>
        </>
      )}

      <div className="h-4 w-px bg-slate-200 mx-0.5" />

      <button
        type="button"
        onClick={onDuplicate}
        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        title="Duplicate element"
      >
        <Copy className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="p-1.5 rounded-md text-red-600 hover:bg-red-50 cursor-pointer"
        title="Delete element (Del)"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
