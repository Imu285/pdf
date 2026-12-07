import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Replace, Search, X } from 'lucide-react';

interface FindReplaceModalProps {
  isOpen: boolean;
  findText: string;
  replaceText: string;
  matchCase: boolean;
  wholeWord: boolean;
  matchCount: number;
  activeMatchIndex: number;
  isSearching: boolean;
  onFindTextChange: (val: string) => void;
  onReplaceTextChange: (val: string) => void;
  onToggleMatchCase: () => void;
  onToggleWholeWord: () => void;
  onPrevMatch: () => void;
  onNextMatch: () => void;
  onReplaceCurrent: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({
  isOpen,
  findText,
  replaceText,
  matchCase,
  wholeWord,
  matchCount,
  activeMatchIndex,
  isSearching,
  onFindTextChange,
  onReplaceTextChange,
  onToggleMatchCase,
  onToggleWholeWord,
  onPrevMatch,
  onNextMatch,
  onReplaceCurrent,
  onReplaceAll,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed top-28 right-6 z-50 w-88 bg-white rounded-xl border border-slate-200 shadow-xl p-4 text-sm text-slate-800"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Search className="w-4 h-4 text-[#0583F2]" />
          <span>Find &amp; Replace</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-2.5">
        <div>
          <div className="flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500/30 focus-within:border-[#0583F2]">
            <input
              ref={inputRef}
              type="text"
              value={findText}
              onChange={(e) => onFindTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.shiftKey) onPrevMatch();
                  else onNextMatch();
                } else if (e.key === 'Escape') {
                  onClose();
                }
              }}
              placeholder="Find text in PDF..."
              className="flex-1 text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={onToggleMatchCase}
              className={`px-1.5 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                matchCase
                  ? 'bg-blue-50 text-[#0583F2] ring-1 ring-blue-200'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
              title="Match case"
            >
              Aa
            </button>
            <button
              type="button"
              onClick={onToggleWholeWord}
              className={`px-1.5 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                wholeWord
                  ? 'bg-blue-50 text-[#0583F2] ring-1 ring-blue-200'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
              title="Match whole word"
            >
              W
            </button>
          </div>
          <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500">
            <span className="tabular-nums">
              {isSearching
                ? 'Scanning pages...'
                : findText.trim()
                  ? matchCount === 0
                    ? 'No matches found'
                    : `Match ${activeMatchIndex + 1} of ${matchCount}`
                  : 'Enter text to search'}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onPrevMatch}
                disabled={matchCount === 0}
                className="p-1 rounded hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                title="Previous match (Shift+Enter)"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onNextMatch}
                disabled={matchCount === 0}
                className="p-1 rounded hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                title="Next match (Enter)"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500/30 focus-within:border-[#0583F2]">
          <Replace className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => onReplaceTextChange(e.target.value)}
            placeholder="Replace with..."
            className="flex-1 text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onReplaceCurrent}
            disabled={matchCount === 0}
            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 cursor-pointer"
          >
            Replace
          </button>
          <button
            type="button"
            onClick={onReplaceAll}
            disabled={matchCount === 0}
            className="flex-1 px-3 py-1.5 rounded-lg bg-[#0583F2] hover:bg-[#0471D4] disabled:opacity-40 text-xs font-medium text-white cursor-pointer"
          >
            Replace all ({matchCount})
          </button>
        </div>
      </div>
    </div>
  );
};
