import React, { useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import { PageModel } from '../types/editor';

interface ThumbnailItemProps {
  pdfDoc: PDFDocumentProxy | null;
  pageModel: PageModel;
  pageNumber: number;
  isActive: boolean;
  editCount: number;
  onSelect: () => void;
}

const ThumbnailItem: React.FC<ThumbnailItemProps> = ({
  pdfDoc,
  pageModel,
  pageNumber,
  isActive,
  editCount,
  onSelect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const renderThumb = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const thumbWidth = 140;
      const scale = thumbWidth / pageModel.widthPt;
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      canvas.width = Math.round(pageModel.widthPt * scale * dpr);
      canvas.height = Math.round(pageModel.heightPt * scale * dpr);
      canvas.style.width = `${thumbWidth}px`;
      canvas.style.height = `${Math.round(pageModel.heightPt * scale)}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (pageModel.sourcePageIndex === null || !pdfDoc) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        return;
      }

      try {
        const page = await pdfDoc.getPage(pageModel.sourcePageIndex + 1);
        if (cancelled) return;
        const viewport = page.getViewport({
          scale: scale * dpr,
          rotation: pageModel.rotation,
        });
        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
      } catch {
        // Ignore cancelled thumbnail tasks
      }
    };

    renderThumb();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageModel.sourcePageIndex, pageModel.rotation, pageModel.widthPt, pageModel.heightPt]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full flex flex-col items-center p-2.5 rounded-xl transition-colors cursor-pointer ${
        isActive ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-slate-100'
      }`}
    >
      <div className="bg-white rounded-md shadow-xs border border-slate-200 overflow-hidden">
        <canvas ref={canvasRef} className="block" />
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-xs">
        <span className={`tabular-nums font-medium ${isActive ? 'text-blue-700' : 'text-slate-600'}`}>
          {pageNumber}
        </span>
        {editCount > 0 && (
          <span className="text-[11px] text-blue-600 tabular-nums">
            · {editCount} {editCount === 1 ? 'edit' : 'edits'}
          </span>
        )}
      </div>
    </button>
  );
};

interface PageThumbnailsProps {
  pdfDoc: PDFDocumentProxy | null;
  pages: PageModel[];
  activePageIndex: number;
  editCountsByPage: Record<string, number>;
  onSelectPage: (index: number) => void;
}

export const PageThumbnails: React.FC<PageThumbnailsProps> = ({
  pdfDoc,
  pages,
  activePageIndex,
  editCountsByPage,
  onSelectPage,
}) => {
  return (
    <aside className="w-48 bg-white border-r border-slate-200 overflow-y-auto p-3 space-y-2 shrink-0 hidden md:block">
      <div className="px-2 pb-1 text-xs font-medium text-slate-500">Pages</div>
      {pages.map((page, idx) => (
        <ThumbnailItem
          key={page.id}
          pdfDoc={pdfDoc}
          pageModel={page}
          pageNumber={idx + 1}
          isActive={idx === activePageIndex}
          editCount={editCountsByPage[page.id] ?? 0}
          onSelect={() => onSelectPage(idx)}
        />
      ))}
    </aside>
  );
};
