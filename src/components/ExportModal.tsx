import React from 'react';
import { CheckCircle2, Download, Loader2, X } from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  isExporting: boolean;
  progress: number;
  statusMessage: string;
  downloadUrl: string | null;
  outputFileName: string;
  error: string | null;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  isExporting,
  progress,
  statusMessage,
  downloadUrl,
  outputFileName,
  error,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            {isExporting ? 'Exporting edited PDF' : error ? 'Export failed' : 'Your PDF is ready'}
          </h3>
          {!isExporting && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {isExporting && (
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
              <span className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0583F2]" />
                {statusMessage}
              </span>
              <span className="font-mono tabular-nums font-medium">{progress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#0583F2] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {!isExporting && error && (
          <div className="mt-4">
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3.5">
              {error}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {!isExporting && !error && downloadUrl && (
          <div className="mt-4">
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium truncate">{outputFileName}</p>
                <p className="text-xs text-emerald-700">
                  All vector text, whiteouts, forms, and annotations applied cleanly.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
              >
                Continue editing
              </button>
              <a
                href={downloadUrl}
                download={outputFileName}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0583F2] hover:bg-[#0471D4] text-white text-sm font-medium"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
