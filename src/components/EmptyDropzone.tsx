import React, { useRef, useState } from 'react';
import { AlertCircle, FileText, FileUp, Sparkles } from 'lucide-react';

interface EmptyDropzoneProps {
  onFileSelected: (file: File) => void;
  onLoadSamplePdf: () => void;
  isLoading: boolean;
  errorMessage: string | null;
}

export const EmptyDropzone: React.FC<EmptyDropzoneProps> = ({
  onFileSelected,
  onLoadSamplePdf,
  isLoading,
  errorMessage,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6 md:p-12 overflow-y-auto">
      <div className="w-full max-w-2xl">
        <div className="text-center mb-8">
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900 text-balance">
            Edit any PDF with crisp vector precision
          </h1>
          <p className="mt-3 text-base text-slate-600 max-w-xl mx-auto">
            Replace existing text, apply clean whiteouts, draw annotations, insert signatures or
            images, and export a publication-ready document directly in your browser.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 flex items-start gap-3 text-sm text-red-800"
          >
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-red-900">Unable to open PDF</p>
              <p className="mt-0.5 text-red-700">{errorMessage}</p>
            </div>
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed transition-all p-10 md:p-14 text-center bg-white ${
            isDragging
              ? 'border-[#0583F2] bg-blue-50/40 scale-[1.005]'
              : 'border-slate-300 hover:border-slate-400'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFileSelected(file);
              e.target.value = '';
            }}
          />

          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#0583F2] flex items-center justify-center mx-auto mb-5">
            <FileUp className="w-7 h-7" />
          </div>

          <h2 className="font-display text-lg font-semibold text-slate-900">
            {isLoading ? 'Preparing PDF pages...' : 'Drop a PDF file here to begin editing'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Files stay on your device. Supports multi-page documents, forms, and high-DPI rendering.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0583F2] hover:bg-[#0471D4] disabled:opacity-60 text-white text-sm font-medium shadow-xs transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Choose PDF file
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadSamplePdf}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-slate-500" />
              Try sample invoice PDF
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500">
          <span>Click-to-replace PDF text</span>
          <span aria-hidden="true">·</span>
          <span>Auto-matched whiteout</span>
          <span aria-hidden="true">·</span>
          <span>Smart alignment guides</span>
          <span aria-hidden="true">·</span>
          <span>Vector export</span>
        </div>
      </div>
    </div>
  );
};
