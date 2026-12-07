import React from 'react';
import { ArrowDown, ArrowUp, ListOrdered, X } from 'lucide-react';
import { FormElement } from '../types/editor';

interface TabOrderModalProps {
  isOpen: boolean;
  formElements: FormElement[];
  onReorder: (orderedIds: string[]) => void;
  onClose: () => void;
}

export const TabOrderModal: React.FC<TabOrderModalProps> = ({
  isOpen,
  formElements,
  onReorder,
  onClose,
}) => {
  if (!isOpen) return null;

  const sorted = [...formElements].sort((a, b) => (a.tabOrder ?? 999) - (b.tabOrder ?? 999));

  const move = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= sorted.length) return;
    const copy = [...sorted];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, item);
    onReorder(copy.map((f) => f.id));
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
            <ListOrdered className="w-4 h-4 text-[#0583F2]" />
            <h3 className="font-display text-base font-bold text-slate-900">Change Tab Order</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-80 overflow-y-auto space-y-2">
          {sorted.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              No form fields added yet. Add fields from the Forms menu first.
            </p>
          ) : (
            sorted.map((field, idx) => (
              <div
                key={field.id}
                className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 h-5 rounded bg-blue-50 text-[#0583F2] font-mono font-semibold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="truncate">
                    <div className="font-medium text-slate-800 truncate">{field.fieldName}</div>
                    <div className="text-[11px] text-slate-400">{field.type.replace('form-', '')}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => move(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 rounded hover:bg-white disabled:opacity-30 text-slate-600 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, 1)}
                    disabled={idx === sorted.length - 1}
                    className="p-1 rounded hover:bg-white disabled:opacity-30 text-slate-600 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#0583F2] hover:bg-[#0471D4] text-xs font-semibold text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
