import React from 'react';
import { Check, FileUp, PanelLeft } from 'lucide-react';

interface TopBarProps {
  fileName: string | null;
  pageCount: number;
  editCount: number;
  hasDocument: boolean;
  showSidebar: boolean;
  onToggleSidebar: () => void;
  onReplaceFileClick: () => void;
  onApplyChanges: () => void;
  isExporting: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  fileName,
  pageCount,
  editCount,
  hasDocument,
  showSidebar,
  onToggleSidebar,
  onReplaceFileClick,
  onApplyChanges,
  isExporting,
}) => {
  return (
    <header className="h-14 bg-white border-b border-slate-200 px-5 flex items-center justify-between gap-8 shrink-0 z-30">
      {/* Zone 1: Brand wordmark */}
      <div className="flex items-center gap-3 shrink-0">
        {hasDocument && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={showSidebar ? 'Hide page thumbnails' : 'Show page thumbnails'}
            className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}
        <span className="font-display text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Folio PDF
        </span>
      </div>

      {/* Zone 2: Document info & quick file switch */}
      <div className="hidden md:flex items-center gap-4 min-w-0">
        {hasDocument ? (
          <div className="flex items-center gap-2.5 text-sm text-slate-600 min-w-0">
            <span className="font-medium text-slate-800 truncate max-w-[280px]" title={fileName ?? undefined}>
              {fileName ?? 'Untitled.pdf'}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="tabular-nums text-xs text-slate-500 whitespace-nowrap shrink-0">
              {pageCount} {pageCount === 1 ? 'page' : 'pages'}
            </span>
            {editCount > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="tabular-nums text-xs text-blue-600 font-medium whitespace-nowrap shrink-0">
                  {editCount} {editCount === 1 ? 'edit' : 'edits'}
                </span>
              </>
            )}
            <span aria-hidden="true" className="text-slate-300">·</span>
            <button
              type="button"
              onClick={onReplaceFileClick}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
              Replace PDF
            </button>
          </div>
        ) : (
          <span className="text-sm text-slate-500 whitespace-nowrap">
            Precision browser PDF editor
          </span>
        )}
      </div>

      {/* Zone 3: Primary CTA */}
      <div className="flex items-center gap-3 shrink-0">
        {hasDocument ? (
          <button
            type="button"
            onClick={onApplyChanges}
            disabled={isExporting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0583F2] hover:bg-[#0471D4] active:bg-[#0362B8] disabled:opacity-60 text-white text-sm font-medium shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            {isExporting ? 'Exporting...' : 'Apply changes'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onReplaceFileClick}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            Upload PDF
          </button>
        )}
      </div>
    </header>
  );
};
