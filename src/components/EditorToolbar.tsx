import React, { useEffect, useRef, useState } from 'react';
import {
  AlignLeft,
  ArrowUpRight,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDot,
  Eraser,
  Eye,
  EyeOff,
  FileSignature,
  FormInput,
  Highlighter,
  ImagePlus,
  Link2,
  ListFilter,
  ListOrdered,
  Maximize2,
  MessageSquarePlus,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  Redo2,
  Search,
  Sparkles,
  Square,
  Stamp,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import {
  DefaultToolSettings,
  SavedSignature,
  SavedStamp,
  ToolType,
} from '../types/editor';

interface EditorToolbarProps {
  activeTool: ToolType;
  toolSettings: DefaultToolSettings;
  onUpdateToolSettings: (patch: Partial<DefaultToolSettings>) => void;
  onSelectTool: (tool: ToolType) => void;
  onOpenFindReplace: () => void;
  onImageUploadClick: () => void;
  onOpenStampModal: () => void;
  onOpenSignatureModal: () => void;
  onPlaceSignature: (sig: SavedSignature) => void;
  onDeleteSignature: (id: string) => void;
  savedSignatures: SavedSignature[];
  onPlaceStamp: (stamp: SavedStamp) => void;
  onDeleteStamp: (id: string) => void;
  savedStamps: SavedStamp[];
  onDetectFormFields: () => void;
  formEditMode: boolean;
  onToggleFormEditMode: () => void;
  onOpenTabOrderModal: () => void;
  showAnnotations: boolean;
  onToggleShowAnnotations: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  onFitWidth: () => void;
  currentPage: number;
  totalPages: number;
  onJumpToPage: (pageNumber: number) => void;
}

type MenuGroup = 'text' | 'forms' | 'images' | 'sign' | 'annotate' | 'shapes' | null;

const STRIKE_COLORS = ['#dc2626', '#0583F2', '#eab308'];
const MARKUP_COLORS = ['#fde047', '#86efac', '#fdba74', '#93c5fd', '#0f172a'];

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  activeTool,
  toolSettings,
  onUpdateToolSettings,
  onSelectTool,
  onOpenFindReplace,
  onImageUploadClick,
  onOpenStampModal,
  onOpenSignatureModal,
  onPlaceSignature,
  onDeleteSignature,
  savedSignatures,
  onPlaceStamp,
  onDeleteStamp,
  savedStamps,
  onDetectFormFields,
  formEditMode,
  onToggleFormEditMode,
  onOpenTabOrderModal,
  showAnnotations,
  onToggleShowAnnotations,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomChange,
  onFitWidth,
  currentPage,
  totalPages,
  onJumpToPage,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuGroup>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const isAnnotateActive = activeTool.startsWith('annotate-');
  const isShapeActive = activeTool.startsWith('shape-');
  const isFormActive = activeTool.startsWith('form-') || activeTool.startsWith('stamp-');
  const isImageActive = activeTool === 'image' || activeTool === 'delete-image';

  const btnBase =
    'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer';
  const btnIdle = 'text-slate-700 hover:bg-slate-100 hover:text-slate-900';
  const btnActive = 'bg-blue-50 text-blue-700 ring-1 ring-blue-200';

  const zoomPct = Math.round(zoom * 100);

  return (
    <div
      ref={toolbarRef}
      className="relative bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20"
    >
      {/* Left & Center: Editing Tools */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => {
            onSelectTool('select');
            setOpenMenu(null);
          }}
          className={`${btnBase} ${activeTool === 'select' ? btnActive : btnIdle}`}
          title="Select, move, or click existing PDF text (Esc)"
        >
          <MousePointer2 className="w-4 h-4" />
          <span>Select</span>
        </button>

        {/* Text Split Button with Find & Replace */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            onClick={() => {
              onSelectTool('text');
              setOpenMenu(null);
            }}
            className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 rounded-l-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTool === 'text' ? btnActive : btnIdle
            }`}
            title="Add or edit text anywhere on page"
          >
            <Type className="w-4 h-4" />
            <span>Text</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'text' ? null : 'text')}
            className={`px-1 py-1.5 rounded-r-lg border-l border-slate-200/80 transition-colors cursor-pointer ${
              openMenu === 'text' ? btnActive : btnIdle
            }`}
            title="Text actions & Find & Replace"
          >
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {openMenu === 'text' && (
            <div className="absolute left-0 top-full mt-1.5 w-48 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-50">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenFindReplace();
                }}
                className="w-full px-3 py-2 text-left text-[13px] flex items-center gap-2.5 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Search className="w-4 h-4 text-slate-500" />
                <span>Find &amp; Replace</span>
              </button>
            </div>
          )}
        </div>

        {/* Links */}
        <button
          type="button"
          onClick={() => {
            onSelectTool('link');
            setOpenMenu(null);
          }}
          className={`${btnBase} ${activeTool === 'link' ? btnActive : btnIdle}`}
          title="Add clickable URL link box"
        >
          <Link2 className="w-4 h-4" />
          <span>Links</span>
        </button>

        {/* Forms Dropdown (Sejda-style) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'forms' ? null : 'forms')}
            className={`${btnBase} ${isFormActive || formEditMode ? btnActive : btnIdle}`}
            title="Add text symbols, form fields, radio buttons, dropdowns, and signature boxes"
          >
            <FormInput className="w-4 h-4" />
            <span>Forms</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {openMenu === 'forms' && (
            <div className="absolute left-0 top-full mt-1.5 w-80 bg-white rounded-xl border border-slate-200 shadow-xl py-2.5 z-50 text-xs">
              <div className="px-3.5 pb-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Add Text and Symbols
              </div>
              <div className="px-3.5 pb-2.5 flex items-center justify-between border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    onSelectTool('text');
                    setOpenMenu(null);
                  }}
                  className={`px-2.5 py-1 rounded-md font-serif text-sm cursor-pointer ${
                    activeTool === 'text' ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                  title="Add Text"
                >
                  IA
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('stamp-cross');
                      setOpenMenu(null);
                    }}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      activeTool === 'stamp-cross'
                        ? 'bg-blue-50 text-blue-700'
                        : 'hover:bg-slate-100 text-slate-700'
                    }`}
                    title="Place Cross (✕)"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('stamp-check');
                      setOpenMenu(null);
                    }}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      activeTool === 'stamp-check'
                        ? 'bg-blue-50 text-blue-700'
                        : 'hover:bg-slate-100 text-slate-700'
                    }`}
                    title="Place Checkmark (✓)"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('stamp-dot');
                      setOpenMenu(null);
                    }}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      activeTool === 'stamp-dot'
                        ? 'bg-blue-50 text-blue-700'
                        : 'hover:bg-slate-100 text-slate-700'
                    }`}
                    title="Place Bullet / Dot (●)"
                  >
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-current" />
                  </button>
                </div>
              </div>

              <div className="px-3.5 pt-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Add New Form Fields
              </div>
              <div className="grid grid-cols-2 gap-0.5 px-2 pb-2 border-b border-slate-100">
                {[
                  { id: 'form-text' as ToolType, label: 'Text', icon: FormInput },
                  { id: 'form-radio' as ToolType, label: 'Radio button', icon: CircleDot },
                  { id: 'form-multiline' as ToolType, label: 'Text multiline', icon: AlignLeft },
                  { id: 'form-checkbox' as ToolType, label: 'Checkbox', icon: CheckSquare },
                  { id: 'form-dropdown' as ToolType, label: 'Drop-down list', icon: ListFilter },
                  { id: 'form-signature' as ToolType, label: 'Signature box', icon: FileSignature },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTool(item.id);
                        setOpenMenu(null);
                      }}
                      className={`px-2 py-1.5 rounded-lg text-left flex items-center gap-2 transition-colors cursor-pointer ${
                        activeTool === item.id
                          ? 'bg-blue-50 text-blue-700 font-medium'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onDetectFormFields();
                  }}
                  className="col-span-2 px-2 py-1.5 rounded-lg text-left flex items-center gap-2 text-slate-700 hover:bg-blue-50/70 hover:text-blue-700 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#0583F2]" />
                  <span>Detect fields</span>
                </button>
              </div>

              <div className="px-3.5 pt-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Change Existing Form Fields
              </div>
              <div className="px-2 space-y-0.5">
                <button
                  type="button"
                  onClick={onToggleFormEditMode}
                  className="w-full px-2 py-1.5 rounded-lg text-left flex items-center justify-between text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <span>Form Edit mode</span>
                  <span
                    className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                      formEditMode ? 'bg-[#0583F2] justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenTabOrderModal();
                  }}
                  className="w-full px-2 py-1.5 rounded-lg text-left flex items-center gap-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <ListOrdered className="w-3.5 h-3.5 text-slate-500" />
                  <span>Change tab order</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Images & Stamps Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'images' ? null : 'images')}
            className={`${btnBase} ${isImageActive ? btnActive : btnIdle}`}
            title="Insert images, remove existing images, or place stamps"
          >
            <ImagePlus className="w-4 h-4" />
            <span>Images</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {openMenu === 'images' && (
            <div className="absolute left-0 top-full mt-1.5 w-60 bg-white rounded-xl border border-slate-200 shadow-xl py-2 z-50 text-xs">
              {savedStamps.length > 0 && (
                <div className="px-2.5 pb-2 mb-1.5 border-b border-slate-100 space-y-1.5 max-h-44 overflow-y-auto">
                  {savedStamps.map((stamp) => (
                    <div
                      key={stamp.id}
                      className="group flex items-center justify-between gap-2 p-1.5 rounded-lg border border-slate-100 hover:border-blue-200 hover:bg-blue-50/30"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onPlaceStamp(stamp);
                          setOpenMenu(null);
                        }}
                        className="flex-1 flex items-center justify-center py-0.5 cursor-pointer"
                        title={`Place "${stamp.label}" stamp`}
                      >
                        <img
                          src={stamp.dataUrl}
                          alt={stamp.label}
                          className="max-h-7 object-contain"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteStamp(stamp.id)}
                        className="p-1 text-slate-300 hover:text-red-500 cursor-pointer"
                        title="Remove saved stamp"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="px-2 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onImageUploadClick();
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-blue-50/40 hover:bg-blue-50 text-[#0583F2] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Image</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectTool('delete-image');
                    setOpenMenu(null);
                  }}
                  className={`w-full px-3 py-2 rounded-lg border text-center flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTool === 'delete-image'
                      ? 'border-rose-300 bg-rose-50 text-rose-700 font-medium'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete existing image</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenStampModal();
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Stamp className="w-3.5 h-3.5" />
                  <span>New Stamp</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sign Dropdown (Sejda-style) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'sign' ? null : 'sign')}
            className={`${btnBase} ${openMenu === 'sign' ? btnActive : btnIdle}`}
            title="Create or place electronic signature"
          >
            <FileSignature className="w-4 h-4" />
            <span>Sign</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {openMenu === 'sign' && (
            <div className="absolute left-0 top-full mt-1.5 w-60 bg-white rounded-xl border border-slate-200 shadow-xl py-2 z-50 text-xs">
              {savedSignatures.length > 0 && (
                <div className="px-2.5 pb-2 mb-1.5 border-b border-slate-100 space-y-1.5 max-h-48 overflow-y-auto">
                  {savedSignatures.map((sig) => (
                    <div
                      key={sig.id}
                      className="flex items-center justify-between gap-2 p-1.5 rounded-lg border border-slate-100 hover:border-blue-200 hover:bg-blue-50/30"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onPlaceSignature(sig);
                          setOpenMenu(null);
                        }}
                        className="flex-1 flex items-center justify-center py-0.5 cursor-pointer"
                        title={`Place signature "${sig.label}"`}
                      >
                        <img
                          src={sig.dataUrl}
                          alt={sig.label}
                          className="max-h-9 object-contain"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSignature(sig.id)}
                        className="p-1 text-slate-300 hover:text-red-500 cursor-pointer"
                        title="Delete saved signature"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="px-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenSignatureModal();
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-blue-50/40 hover:bg-blue-50 text-[#0583F2] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Signature</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Whiteout */}
        <button
          type="button"
          onClick={() => {
            onSelectTool('whiteout');
            setOpenMenu(null);
          }}
          className={`${btnBase} ${activeTool === 'whiteout' ? btnActive : btnIdle}`}
          title="Whiteout existing text or regions"
        >
          <Eraser className="w-4 h-4" />
          <span>Whiteout</span>
        </button>

        {/* Annotate Dropdown (Sejda-style with Show annotations + color swatches) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'annotate' ? null : 'annotate')}
            className={`${btnBase} ${isAnnotateActive ? btnActive : btnIdle}`}
            title="Highlight, underline, strike, freehand highlight/draw, or add sticky notes"
          >
            <Highlighter className="w-4 h-4" />
            <span>Annotate</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {openMenu === 'annotate' && (
            <div className="absolute left-0 top-full mt-1.5 w-64 bg-white rounded-xl border border-slate-200 shadow-xl py-2 z-50 text-xs">
              <button
                type="button"
                onClick={onToggleShowAnnotations}
                className="w-full px-3.5 py-2 flex items-center justify-between text-slate-700 hover:bg-slate-50 border-b border-slate-100 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  {showAnnotations ? (
                    <Eye className="w-3.5 h-3.5 text-[#0583F2]" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>Show annotations</span>
                </span>
                <span
                  className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                    showAnnotations ? 'bg-[#0583F2] justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                </span>
              </button>

              <div className="px-3.5 pt-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Text
              </div>
              <div className="px-2 space-y-0.5 pb-2 border-b border-slate-100">
                <div
                  className={`px-2 py-1.5 rounded-lg flex items-center justify-between ${
                    activeTool === 'annotate-strike' ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('annotate-strike');
                      setOpenMenu(null);
                    }}
                    className="flex items-center gap-2 flex-1 text-left cursor-pointer"
                  >
                    <Strikethrough className="w-3.5 h-3.5" />
                    <span>Strike out</span>
                  </button>
                  <div className="flex items-center gap-1">
                    {STRIKE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          onUpdateToolSettings({ strikeColor: c });
                          onSelectTool('annotate-strike');
                          setOpenMenu(null);
                        }}
                        style={{ borderColor: c }}
                        className={`w-3.5 h-3.5 rounded-full border-2 cursor-pointer ${
                          toolSettings.strikeColor === c ? 'ring-1 ring-offset-1 ring-slate-400' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div
                  className={`px-2 py-1.5 rounded-lg flex items-center justify-between ${
                    activeTool === 'annotate-highlight' ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('annotate-highlight');
                      setOpenMenu(null);
                    }}
                    className="flex items-center gap-2 flex-1 text-left cursor-pointer"
                  >
                    <Highlighter className="w-3.5 h-3.5" />
                    <span>Highlight</span>
                  </button>
                  <div className="flex items-center gap-1">
                    {MARKUP_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          onUpdateToolSettings({ highlightColor: c });
                          onSelectTool('annotate-highlight');
                          setOpenMenu(null);
                        }}
                        style={{ borderColor: c }}
                        className={`w-3.5 h-3.5 rounded-full border-2 cursor-pointer ${
                          toolSettings.highlightColor === c ? 'ring-1 ring-offset-1 ring-slate-400' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div
                  className={`px-2 py-1.5 rounded-lg flex items-center justify-between ${
                    activeTool === 'annotate-underline' ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('annotate-underline');
                      setOpenMenu(null);
                    }}
                    className="flex items-center gap-2 flex-1 text-left cursor-pointer"
                  >
                    <Underline className="w-3.5 h-3.5" />
                    <span>Underline</span>
                  </button>
                  <div className="flex items-center gap-1">
                    {MARKUP_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          onUpdateToolSettings({ underlineColor: c });
                          onSelectTool('annotate-underline');
                          setOpenMenu(null);
                        }}
                        style={{ borderColor: c }}
                        className={`w-3.5 h-3.5 rounded-full border-2 cursor-pointer ${
                          toolSettings.underlineColor === c ? 'ring-1 ring-offset-1 ring-slate-400' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-3.5 pt-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Freehand
              </div>
              <div className="px-2 space-y-0.5">
                <div
                  className={`px-2 py-1.5 rounded-lg flex items-center justify-between ${
                    activeTool === 'annotate-freehand-highlight'
                      ? 'bg-blue-50 text-blue-700'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('annotate-freehand-highlight');
                      setOpenMenu(null);
                    }}
                    className="flex items-center gap-2 flex-1 text-left cursor-pointer"
                  >
                    <Highlighter className="w-3.5 h-3.5" />
                    <span>Highlight</span>
                  </button>
                  <div className="flex items-center gap-1">
                    {MARKUP_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          onUpdateToolSettings({ freehandHighlightColor: c });
                          onSelectTool('annotate-freehand-highlight');
                          setOpenMenu(null);
                        }}
                        style={{ borderColor: c }}
                        className={`w-3.5 h-3.5 rounded-full border-2 cursor-pointer ${
                          toolSettings.freehandHighlightColor === c
                            ? 'ring-1 ring-offset-1 ring-slate-400'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div
                  className={`px-2 py-1.5 rounded-lg flex items-center justify-between ${
                    activeTool === 'annotate-draw' ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTool('annotate-draw');
                      setOpenMenu(null);
                    }}
                    className="flex items-center gap-2 flex-1 text-left cursor-pointer"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Draw</span>
                  </button>
                  <div className="flex items-center gap-1">
                    {MARKUP_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          onUpdateToolSettings({ drawColor: c });
                          onSelectTool('annotate-draw');
                          setOpenMenu(null);
                        }}
                        style={{ borderColor: c }}
                        className={`w-3.5 h-3.5 rounded-full border-2 cursor-pointer ${
                          toolSettings.drawColor === c ? 'ring-1 ring-offset-1 ring-slate-400' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectTool('annotate-note');
                    setOpenMenu(null);
                  }}
                  className={`w-full px-2 py-1.5 rounded-lg text-left flex items-center gap-2 cursor-pointer ${
                    activeTool === 'annotate-note'
                      ? 'bg-blue-50 text-blue-700 font-medium'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Sticky note</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Shapes Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'shapes' ? null : 'shapes')}
            className={`${btnBase} ${isShapeActive ? btnActive : btnIdle}`}
            title="Draw ellipse, rectangle, line, or arrow"
          >
            <Square className="w-4 h-4" />
            <span>Shapes</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {openMenu === 'shapes' && (
            <div className="absolute left-0 top-full mt-1.5 w-44 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-50">
              {[
                { id: 'shape-circle' as ToolType, label: 'Ellipse', icon: Circle },
                { id: 'shape-rect' as ToolType, label: 'Rectangle', icon: Square },
                { id: 'shape-line' as ToolType, label: 'Line', icon: Minus },
                { id: 'shape-arrow' as ToolType, label: 'Arrow', icon: ArrowUpRight },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTool(item.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full px-3 py-2 text-left text-[13px] flex items-center gap-2.5 transition-colors cursor-pointer ${
                      activeTool === item.id
                        ? 'bg-blue-50 text-blue-700 font-medium'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-slate-200 mx-1 shrink-0" />

        {/* Undo / Redo */}
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className={`${btnBase} ${canUndo ? btnIdle : 'text-slate-300 cursor-not-allowed'}`}
          title="Undo (Ctrl/Cmd + Z)"
        >
          <Undo2 className="w-4 h-4" />
          <span>Undo</span>
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          className={`${btnBase} ${canRedo ? btnIdle : 'text-slate-300 cursor-not-allowed'}`}
          title="Redo (Ctrl/Cmd + Shift + Z)"
        >
          <Redo2 className="w-4 h-4" />
        </button>
      </div>

      {/* Right: Page Navigation & Zoom Controls */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1">
          <button
            type="button"
            onClick={() => onJumpToPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
            title="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-1.5 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
            {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => onJumpToPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
            title="Next page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.5, Number((zoom - 0.15).toFixed(2))))}
            disabled={zoom <= 0.5}
            className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
            title="Zoom out"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="w-11 text-center text-xs font-mono font-medium text-slate-700 tabular-nums">
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(2.5, Number((zoom + 0.15).toFixed(2))))}
            disabled={zoom >= 2.5}
            className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-white disabled:opacity-35 transition-colors cursor-pointer"
            title="Zoom in"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <div className="h-3.5 w-px bg-slate-200 mx-0.5" />
          <button
            type="button"
            onClick={onFitWidth}
            className="px-1.5 py-0.5 rounded text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-white transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Fit page width to workspace"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Fit</span>
          </button>
        </div>
      </div>
    </div>
  );
};
