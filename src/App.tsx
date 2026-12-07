import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import { EditorToolbar } from './components/EditorToolbar';
import { EmptyDropzone } from './components/EmptyDropzone';
import { ExportModal } from './components/ExportModal';
import { FindReplaceModal } from './components/FindReplaceModal';
import { PageCanvas } from './components/PageCanvas';
import { PageThumbnails } from './components/PageThumbnails';
import { SignatureModal } from './components/SignatureModal';
import { StampModal, renderStampToPng } from './components/StampModal';
import { TabOrderModal } from './components/TabOrderModal';
import { TopBar } from './components/TopBar';
import {
  DefaultToolSettings,
  DetectedTextSpan,
  DocumentSnapshot,
  FormElement,
  ImageElement,
  PageModel,
  PdfElement,
  SavedSignature,
  SavedStamp,
  TextElement,
  ToolType,
} from './types/editor';
import {
  computeFittedScaleX,
  getCssBaselineOffsetRatio,
  preloadEditorFonts,
} from './utils/fontMetrics';
import { exportEditedPdf } from './utils/pdfExporter';
import {
  extractDetectedTextSpans,
  loadPdfDocument,
  sampleBackgroundColorFromCanvas,
  sampleForegroundTextColorFromCanvas,
} from './utils/pdfRenderer';
import { generateSamplePdfBytes } from './utils/samplePdf';

const DEFAULT_SETTINGS: DefaultToolSettings = {
  fontFamily: 'Helvetica',
  fontSize: 12,
  bold: false,
  italic: false,
  textColor: '#0f172a',
  whiteoutColor: '#ffffff',
  highlightColor: '#fde047',
  underlineColor: '#2563eb',
  strikeColor: '#dc2626',
  freehandHighlightColor: '#fde047',
  drawColor: '#0f172a',
  drawWidth: 2,
  shapeStrokeColor: '#0583F2',
  shapeFillColor: 'transparent',
  shapeStrokeWidth: 2,
  noteColor: '#fef08a',
};

const MAX_HISTORY = 50;
const SIGNATURES_STORAGE_KEY = 'folio_saved_signatures_v1';
const STAMPS_STORAGE_KEY = 'folio_saved_stamps_v1';

interface FindMatch {
  kind: 'span' | 'element';
  pageId: string;
  pageIndex: number;
  span?: DetectedTextSpan;
  element?: TextElement;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchRegex(query: string, matchCase: boolean, wholeWord: boolean): RegExp | null {
  if (!query) return null;
  const escaped = escapeRegExp(query);
  const pattern = wholeWord ? `\\b${escaped}\\b` : escaped;
  return new RegExp(pattern, matchCase ? 'g' : 'gi');
}

export default function App() {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pages, setPages] = useState<PageModel[]>([]);
  const [elements, setElements] = useState<PdfElement[]>([]);
  const [historyPast, setHistoryPast] = useState<DocumentSnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<DocumentSnapshot[]>([]);

  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolSettings, setToolSettings] = useState<DefaultToolSettings>(DEFAULT_SETTINGS);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  const [showAnnotations, setShowAnnotations] = useState<boolean>(true);
  const [formEditMode, setFormEditMode] = useState<boolean>(false);

  const [zoom, setZoom] = useState<number>(1.25);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [showSidebar, setShowSidebar] = useState<boolean>(true);

  // Saved Signatures & Stamps
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>(() => {
    try {
      const raw = localStorage.getItem(SIGNATURES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedSignature[]) : [];
    } catch {
      return [];
    }
  });

  const [savedStamps, setSavedStamps] = useState<SavedStamp[]>(() => {
    try {
      const raw = localStorage.getItem(STAMPS_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as SavedStamp[];
    } catch {
      // Fallback to default DRAFT stamp
    }
    if (typeof document !== 'undefined') {
      const draft = renderStampToPng({ text: 'DRAFT', color: '#dc2626' });
      return [
        {
          id: 'stamp-default-draft',
          label: 'DRAFT',
          color: '#dc2626',
          dataUrl: draft.dataUrl,
          aspectRatio: draft.aspectRatio,
        },
      ];
    }
    return [];
  });

  // Modals
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isStampModalOpen, setIsStampModalOpen] = useState(false);
  const [isTabOrderModalOpen, setIsTabOrderModalOpen] = useState(false);

  // Find & Replace state
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [findMatches, setFindMatches] = useState<FindMatch[]>([]);
  const [isSearchingMatches, setIsSearchingMatches] = useState(false);

  const [exportState, setExportState] = useState<{
    isOpen: boolean;
    isExporting: boolean;
    progress: number;
    message: string;
    downloadUrl: string | null;
    error: string | null;
  }>({
    isOpen: false,
    isExporting: false,
    progress: 0,
    message: '',
    downloadUrl: null,
    error: null,
  });

  const pdfFileInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const workspaceScrollRef = useRef<HTMLDivElement>(null);
  const pageContainerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pageSpansRef = useRef<Record<string, DetectedTextSpan[]>>({});
  const pageCanvasesRef = useRef<Record<string, HTMLCanvasElement | null>>({});

  // Eagerly preload editor fonts so first-click metric measurements match DOM rendering
  useEffect(() => {
    preloadEditorFonts();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SIGNATURES_STORAGE_KEY, JSON.stringify(savedSignatures));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedSignatures]);

  useEffect(() => {
    try {
      localStorage.setItem(STAMPS_STORAGE_KEY, JSON.stringify(savedStamps));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedStamps]);

  // Revoke previous blob URLs cleanly
  useEffect(() => {
    return () => {
      if (exportState.downloadUrl) {
        URL.revokeObjectURL(exportState.downloadUrl);
      }
    };
  }, [exportState.downloadUrl]);

  const pushHistory = useCallback(
    (snapshot?: DocumentSnapshot) => {
      const snap = snapshot ?? { pages, elements };
      setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
      setHistoryFuture([]);
    },
    [pages, elements]
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setHistoryFuture((f) => [{ pages, elements }, ...f.slice(0, MAX_HISTORY - 1)]);
      setPages(previous.pages);
      setElements(previous.elements);
      setSelectedElementId(null);
      setEditingTextId(null);
      return prev.slice(0, -1);
    });
  }, [pages, elements]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistoryPast((p) => [...p.slice(-(MAX_HISTORY - 1)), { pages, elements }]);
      setPages(next.pages);
      setElements(next.elements);
      setSelectedElementId(null);
      setEditingTextId(null);
      return prev.slice(1);
    });
  }, [pages, elements]);

  const openPdfBytes = useCallback(
    async (bytes: Uint8Array, name: string) => {
      setIsLoadingFile(true);
      setLoadError(null);
      try {
        const result = await loadPdfDocument(bytes);
        if (result.pages.length === 0) {
          throw new Error('This PDF contains zero pages.');
        }

        pdfDoc?.cleanup().catch(() => {});
        pageSpansRef.current = {};
        pageCanvasesRef.current = {};

        setOriginalBytes(bytes);
        setPdfDoc(result.pdfDoc);
        setPages(result.pages);
        setElements([]);
        setHistoryPast([]);
        setHistoryFuture([]);
        setSelectedElementId(null);
        setEditingTextId(null);
        setActivePageIndex(0);
        setFileName(name);
        setActiveTool('select');
        setIsFindReplaceOpen(false);

        const containerW = workspaceScrollRef.current?.clientWidth ?? 1100;
        const sidebarOffset = showSidebar ? 200 : 0;
        const availableW = Math.max(420, containerW - sidebarOffset - 96);
        const firstPageW = result.pages[0].widthPt;
        const fitted = Math.min(1.5, Math.max(0.7, Number((availableW / firstPageW).toFixed(2))));
        setZoom(fitted);
      } catch (err: unknown) {
        const rawMsg = err instanceof Error ? err.message : String(err);
        const lower = rawMsg.toLowerCase();
        if (lower.includes('password') || lower.includes('encrypted')) {
          setLoadError(
            'This PDF is encrypted or password-protected. Please unlock the PDF before uploading.'
          );
        } else if (lower.includes('invalid pdf') || lower.includes('corrupt')) {
          setLoadError(
            'The selected file appears to be corrupted or is not a valid PDF document.'
          );
        } else {
          setLoadError(rawMsg || 'Failed to read PDF file.');
        }
      } finally {
        setIsLoadingFile(false);
      }
    },
    [pdfDoc, showSidebar]
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        setLoadError('Please choose a valid .pdf document.');
        return;
      }
      const buffer = await file.arrayBuffer();
      await openPdfBytes(new Uint8Array(buffer), file.name);
    },
    [openPdfBytes]
  );

  const handleLoadSample = useCallback(async () => {
    setIsLoadingFile(true);
    try {
      const sampleBytes = await generateSamplePdfBytes();
      await openPdfBytes(sampleBytes, 'Northstar_Service_Statement.pdf');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to generate sample PDF.');
      setIsLoadingFile(false);
    }
  }, [openPdfBytes]);

  const handleAddElements = useCallback(
    (newEls: PdfElement[], selectId?: string, editId?: string) => {
      pushHistory();
      setElements((prev) => [...prev, ...newEls]);
      if (selectId) setSelectedElementId(selectId);
      if (editId) setEditingTextId(editId);
    },
    [pushHistory]
  );

  const handleUpdateElement = useCallback(
    (id: string, patch: Partial<PdfElement>, recordHistory = true) => {
      if (recordHistory) pushHistory();
      setElements((prev) =>
        prev.map((el) => (el.id === id ? ({ ...el, ...patch } as PdfElement) : el))
      );
    },
    [pushHistory]
  );

  const handleDeleteElement = useCallback(
    (id: string) => {
      pushHistory();
      setElements((prev) => {
        const target = prev.find((e) => e.id === id);
        const idsToRemove = new Set([id]);
        if (target?.type === 'text' && target.linkedWhiteoutId && !target.text.trim()) {
          idsToRemove.add(target.linkedWhiteoutId);
        }
        return prev.filter((e) => !idsToRemove.has(e.id));
      });
      if (selectedElementId === id) setSelectedElementId(null);
      if (editingTextId === id) setEditingTextId(null);
    },
    [pushHistory, selectedElementId, editingTextId]
  );

  const handleDuplicateElement = useCallback(
    (id: string) => {
      const target = elements.find((e) => e.id === id);
      if (!target) return;
      pushHistory();
      const copyId = `${target.type}-${crypto.randomUUID().slice(0, 8)}`;
      const cloned: PdfElement =
        target.type === 'text'
          ? {
              ...target,
              id: copyId,
              x: target.x + 14,
              y: target.y + 14,
              coverMask: undefined,
              linkedWhiteoutId: undefined,
            }
          : {
              ...target,
              id: copyId,
              x: target.x + 14,
              y: target.y + 14,
            };
      setElements((prev) => [...prev, cloned]);
      setSelectedElementId(copyId);
    },
    [elements, pushHistory]
  );

  // Page operations
  const handleRotatePage = useCallback(
    (pageId: string, deltaDeg: number) => {
      pushHistory();
      setPages((prev) =>
        prev.map((p) => {
          if (p.id !== pageId) return p;
          const nextRot = ((p.rotation + deltaDeg) % 360 + 360) % 360;
          const swap = Math.abs(deltaDeg) % 180 === 90;
          return {
            ...p,
            rotation: nextRot,
            widthPt: swap ? p.heightPt : p.widthPt,
            heightPt: swap ? p.widthPt : p.heightPt,
          };
        })
      );
    },
    [pushHistory]
  );

  const handleDuplicatePage = useCallback(
    (pageId: string) => {
      const idx = pages.findIndex((p) => p.id === pageId);
      if (idx === -1) return;
      pushHistory();
      const source = pages[idx];
      const newPageId = `page-dup-${crypto.randomUUID().slice(0, 8)}`;
      const clonedPage: PageModel = { ...source, id: newPageId };

      const clonedElements = elements
        .filter((el) => el.pageId === pageId)
        .map((el) => ({
          ...el,
          id: `${el.type}-${crypto.randomUUID().slice(0, 8)}`,
          pageId: newPageId,
        }));

      setPages((prev) => [...prev.slice(0, idx + 1), clonedPage, ...prev.slice(idx + 1)]);
      setElements((prev) => [...prev, ...clonedElements]);
    },
    [pages, elements, pushHistory]
  );

  const handleDeletePage = useCallback(
    (pageId: string) => {
      if (pages.length <= 1) return;
      pushHistory();
      setPages((prev) => prev.filter((p) => p.id !== pageId));
      setElements((prev) => prev.filter((el) => el.pageId !== pageId));
      setSelectedElementId(null);
      setEditingTextId(null);
    },
    [pages.length, pushHistory]
  );

  const handleInsertBlankPageAfter = useCallback(
    (afterIndex: number) => {
      pushHistory();
      const refPage = pages[afterIndex] ?? pages[0];
      const newPage: PageModel = {
        id: `page-blank-${crypto.randomUUID().slice(0, 8)}`,
        sourcePageIndex: null,
        rotation: 0,
        widthPt: refPage ? refPage.widthPt : 612,
        heightPt: refPage ? refPage.heightPt : 792,
        baseWidthPt: refPage ? refPage.widthPt : 612,
        baseHeightPt: refPage ? refPage.heightPt : 792,
      };
      setPages((prev) => [
        ...prev.slice(0, afterIndex + 1),
        newPage,
        ...prev.slice(afterIndex + 1),
      ]);
    },
    [pages, pushHistory]
  );

  const handleJumpToPage = useCallback(
    (pageNumber: number) => {
      const idx = Math.max(0, Math.min(pages.length - 1, pageNumber - 1));
      setActivePageIndex(idx);
      const pageId = pages[idx]?.id;
      if (pageId && pageContainerRefs.current[pageId]) {
        pageContainerRefs.current[pageId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [pages]
  );

  // Place PNG asset (signature or stamp) centered on active page
  const placeAssetOnActivePage = useCallback(
    (dataUrl: string, aspectRatio: number, targetWidthPt: number) => {
      const targetPage = pages[activePageIndex] ?? pages[0];
      if (!targetPage) return;
      const width = Math.min(targetWidthPt, targetPage.widthPt * 0.55);
      const height = Math.max(18, width / Math.max(0.25, aspectRatio));
      const imgEl: ImageElement = {
        id: `image-${crypto.randomUUID().slice(0, 8)}`,
        type: 'image',
        pageId: targetPage.id,
        x: Math.max(20, (targetPage.widthPt - width) / 2),
        y: Math.max(20, (targetPage.heightPt - height) / 2),
        width,
        height,
        dataUrl,
        mimeType: 'image/png',
        rotation: 0,
        lockAspectRatio: true,
        aspectRatio,
        opacity: 1,
      };
      handleAddElements([imgEl], imgEl.id);
      setActiveTool('select');
    },
    [pages, activePageIndex, handleAddElements]
  );

  // Image insertion
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mime =
      file.type === 'image/jpeg' ||
      file.name.toLowerCase().endsWith('.jpg') ||
      file.name.toLowerCase().endsWith('.jpeg')
        ? 'image/jpeg'
        : file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')
          ? 'image/svg+xml'
          : 'image/png';

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const targetPage = pages[activePageIndex] ?? pages[0];
        if (!targetPage) return;

        const natW = img.naturalWidth || 200;
        const natH = img.naturalHeight || 200;
        const aspect = natW / natH;
        const maxW = Math.min(220, targetPage.widthPt * 0.45);
        const width = Math.max(40, maxW);
        const height = width / aspect;

        const imgEl: ImageElement = {
          id: `image-${crypto.randomUUID().slice(0, 8)}`,
          type: 'image',
          pageId: targetPage.id,
          x: Math.max(20, (targetPage.widthPt - width) / 2),
          y: Math.max(20, (targetPage.heightPt - height) / 2),
          width,
          height,
          dataUrl,
          mimeType: mime,
          rotation: 0,
          lockAspectRatio: true,
          aspectRatio: aspect,
          opacity: 1,
        };

        handleAddElements([imgEl], imgEl.id);
        setActiveTool('select');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Helper to get spans for any page (cached or extracted on demand)
  const getSpansForPage = useCallback(
    async (pageModel: PageModel): Promise<DetectedTextSpan[]> => {
      const cached = pageSpansRef.current[pageModel.id];
      if (cached) return cached;
      if (!pdfDoc || pageModel.sourcePageIndex === null) return [];
      const page = await pdfDoc.getPage(pageModel.sourcePageIndex + 1);
      const spans = await extractDetectedTextSpans(page, pageModel.rotation);
      pageSpansRef.current[pageModel.id] = spans;
      return spans;
    },
    [pdfDoc]
  );

  // Detect blank form fields on active page (underscores, checkbox symbols, empty colon cues)
  const handleDetectFormFields = useCallback(async () => {
    const pageModel = pages[activePageIndex] ?? pages[0];
    if (!pageModel) return;

    const spans = await getSpansForPage(pageModel);
    const created: FormElement[] = [];

    for (const span of spans) {
      const trimmed = span.text.trim();
      if (/^[_\-]{4,}$/.test(trimmed) || /\.{5,}/.test(trimmed)) {
        created.push({
          id: `formtext-${crypto.randomUUID().slice(0, 8)}`,
          type: 'form-text',
          pageId: pageModel.id,
          x: span.x,
          y: Math.max(0, span.baselineY - 16),
          width: Math.max(64, span.width),
          height: 18,
          fieldName: `field_${created.length + 1}`,
          placeholder: 'Enter text',
          defaultValue: '',
          checked: false,
          fontSize: 10.5,
          color: '#0f172a',
          borderColor: '#0583F2',
          backgroundColor: '#eff6ff',
        });
      } else if (/^(?:☐|□|\[\s?\])$/.test(trimmed)) {
        created.push({
          id: `checkbox-${crypto.randomUUID().slice(0, 8)}`,
          type: 'form-checkbox',
          pageId: pageModel.id,
          x: span.x,
          y: span.y,
          width: Math.max(14, Math.min(20, span.height)),
          height: Math.max(14, Math.min(20, span.height)),
          fieldName: `check_${created.length + 1}`,
          placeholder: '',
          defaultValue: '',
          checked: false,
          fontSize: 11,
          color: '#0583F2',
          borderColor: '#0583F2',
          backgroundColor: '#ffffff',
        });
      } else if (trimmed.endsWith(':') && trimmed.length >= 3 && trimmed.length <= 28) {
        // Check if there's an existing span immediately to the right on the same row
        const rightEdge = span.x + span.width;
        const hasRightValue = spans.some(
          (other) =>
            other.id !== span.id &&
            Math.abs(other.baselineY - span.baselineY) <= span.fontSize * 0.5 &&
            other.x > rightEdge - 4 &&
            other.x < rightEdge + 120
        );
        if (!hasRightValue && rightEdge + 95 < pageModel.widthPt) {
          const cleanName = trimmed
            .replace(/[^a-zA-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .toLowerCase();
          created.push({
            id: `formtext-${crypto.randomUUID().slice(0, 8)}`,
            type: 'form-text',
            pageId: pageModel.id,
            x: rightEdge + 6,
            y: Math.max(0, span.baselineY - 13),
            width: 115,
            height: 18,
            fieldName: cleanName || `field_${created.length + 1}`,
            placeholder: trimmed.replace(':', ''),
            defaultValue: '',
            checked: false,
            fontSize: 10.5,
            color: '#0f172a',
            borderColor: '#0583F2',
            backgroundColor: '#eff6ff',
          });
        }
      }
    }

    if (created.length > 0) {
      setFormEditMode(true);
      handleAddElements(created, created[0].id);
    } else {
      setFormEditMode(true);
      setActiveTool('form-text');
    }
  }, [pages, activePageIndex, getSpansForPage, handleAddElements]);

  // Find & Replace scanning across all pages
  useEffect(() => {
    if (!isFindReplaceOpen || !findText.trim() || pages.length === 0) {
      setFindMatches([]);
      setActiveMatchIndex(0);
      return;
    }

    let cancelled = false;
    const scan = async () => {
      setIsSearchingMatches(true);
      const regex = buildSearchRegex(findText.trim(), matchCase, wholeWord);
      if (!regex) {
        setIsSearchingMatches(false);
        return;
      }

      const matches: FindMatch[] = [];
      for (let idx = 0; idx < pages.length; idx++) {
        const pageModel = pages[idx];
        const pageTextEls = elements.filter(
          (el): el is TextElement => el.pageId === pageModel.id && el.type === 'text'
        );

        for (const el of pageTextEls) {
          regex.lastIndex = 0;
          if (regex.test(el.text)) {
            matches.push({ kind: 'element', pageId: pageModel.id, pageIndex: idx, element: el });
          }
        }

        const spans = await getSpansForPage(pageModel);
        if (cancelled) return;
        for (const span of spans) {
          // Skip spans that have already been replaced by an overlapping TextElement
          const alreadyReplaced = pageTextEls.some(
            (el) =>
              el.coverMask &&
              Math.abs(el.coverMask.x - span.x) < 6 &&
              Math.abs(el.coverMask.y - span.y) < 10
          );
          if (alreadyReplaced) continue;

          regex.lastIndex = 0;
          if (regex.test(span.text)) {
            matches.push({ kind: 'span', pageId: pageModel.id, pageIndex: idx, span });
          }
        }
      }

      if (!cancelled) {
        setFindMatches(matches);
        setActiveMatchIndex((prev) => (matches.length === 0 ? 0 : Math.min(prev, matches.length - 1)));
        setIsSearchingMatches(false);
      }
    };

    const timer = setTimeout(scan, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isFindReplaceOpen, findText, matchCase, wholeWord, pages, elements, getSpansForPage]);

  const buildReplacementFromSpan = useCallback(
    (pageId: string, span: DetectedTextSpan, nextText: string): TextElement => {
      const canvas = pageCanvasesRef.current[pageId] ?? null;
      const maskX = Math.max(0, span.x - 0.5);
      const maskY = Math.max(0, span.baselineY - span.fontSize * 0.8);
      const maskW = span.width + 1;
      const maskH = Math.max(6, span.fontSize * 1.02);

      const bg = sampleBackgroundColorFromCanvas(canvas, maskX, maskY, maskW, maskH, zoom);
      const fgColor = sampleForegroundTextColorFromCanvas(
        canvas,
        span.x,
        span.y,
        span.width,
        span.height,
        zoom,
        bg
      );
      const fittedScaleX = computeFittedScaleX({
        text: nextText,
        originalText: span.text,
        targetWidthPt: span.width,
        fontFamily: span.fontFamily,
        fontSize: span.fontSize,
        bold: span.bold,
        italic: span.italic,
      });
      const baselineRatio = getCssBaselineOffsetRatio(span.fontFamily, span.bold, span.italic, 1.25);

      return {
        id: `text-${crypto.randomUUID().slice(0, 8)}`,
        type: 'text',
        pageId,
        x: Math.max(0, span.x - 2),
        y: Math.max(0, span.baselineY - span.fontSize * baselineRatio - 2),
        width: Math.max(span.width + 24, 90),
        height: Math.max(span.height + 4, span.fontSize * 1.45),
        text: nextText,
        fontFamily: span.fontFamily,
        fontSize: span.fontSize,
        bold: span.bold,
        italic: span.italic,
        color: fgColor,
        align: 'left',
        scaleX: fittedScaleX,
        originalText: span.text,
        originalWidthPt: span.width,
        backgroundColor: 'transparent',
        coverMask: { x: maskX, y: maskY, width: maskW, height: maskH, color: bg },
        originalStyle: {
          fontFamily: span.fontFamily,
          fontSize: span.fontSize,
          bold: span.bold,
          italic: span.italic,
          color: fgColor,
          scaleX: fittedScaleX,
        },
        hasCustomColor: false,
        hasCustomFont: false,
        hasCustomStyle: false,
      };
    },
    [zoom]
  );

  const handleReplaceCurrentMatch = useCallback(() => {
    const match = findMatches[activeMatchIndex];
    const regex = buildSearchRegex(findText.trim(), matchCase, wholeWord);
    if (!match || !regex) return;

    pushHistory();
    if (match.kind === 'element' && match.element) {
      const nextText = match.element.text.replace(regex, replaceText);
      const nextScaleX =
        !match.element.hasCustomFont && match.element.originalWidthPt
          ? computeFittedScaleX({
              text: nextText,
              originalText: match.element.originalText,
              targetWidthPt: match.element.originalWidthPt,
              fontFamily: match.element.fontFamily,
              fontSize: match.element.fontSize,
              bold: match.element.bold,
              italic: match.element.italic,
            })
          : match.element.scaleX;
      setElements((prev) =>
        prev.map((el) =>
          el.id === match.element!.id ? { ...el, text: nextText, scaleX: nextScaleX } : el
        )
      );
    } else if (match.kind === 'span' && match.span) {
      const nextText = match.span.text.replace(regex, replaceText);
      const newEl = buildReplacementFromSpan(match.pageId, match.span, nextText);
      setElements((prev) => [...prev, newEl]);
      setSelectedElementId(newEl.id);
    }
  }, [
    findMatches,
    activeMatchIndex,
    findText,
    replaceText,
    matchCase,
    wholeWord,
    pushHistory,
    buildReplacementFromSpan,
  ]);

  const handleReplaceAllMatches = useCallback(() => {
    const regex = buildSearchRegex(findText.trim(), matchCase, wholeWord);
    if (findMatches.length === 0 || !regex) return;

    pushHistory();
    const updatedElementMap = new Map<string, { text: string; scaleX?: number }>();
    const newElements: TextElement[] = [];

    for (const match of findMatches) {
      if (match.kind === 'element' && match.element) {
        regex.lastIndex = 0;
        const nextText = match.element.text.replace(regex, replaceText);
        const nextScaleX =
          !match.element.hasCustomFont && match.element.originalWidthPt
            ? computeFittedScaleX({
                text: nextText,
                originalText: match.element.originalText,
                targetWidthPt: match.element.originalWidthPt,
                fontFamily: match.element.fontFamily,
                fontSize: match.element.fontSize,
                bold: match.element.bold,
                italic: match.element.italic,
              })
            : match.element.scaleX;
        updatedElementMap.set(match.element.id, { text: nextText, scaleX: nextScaleX });
      } else if (match.kind === 'span' && match.span) {
        regex.lastIndex = 0;
        const nextText = match.span.text.replace(regex, replaceText);
        newElements.push(buildReplacementFromSpan(match.pageId, match.span, nextText));
      }
    }

    setElements((prev) => [
      ...prev.map((el) => {
        const patch = updatedElementMap.get(el.id);
        return patch && el.type === 'text' ? { ...el, ...patch } : el;
      }),
      ...newElements,
    ]);
  }, [findMatches, findText, replaceText, matchCase, wholeWord, pushHistory, buildReplacementFromSpan]);

  const navigateMatch = useCallback(
    (delta: -1 | 1) => {
      if (findMatches.length === 0) return;
      const nextIdx = (activeMatchIndex + delta + findMatches.length) % findMatches.length;
      setActiveMatchIndex(nextIdx);
      const target = findMatches[nextIdx];
      if (target) {
        handleJumpToPage(target.pageIndex + 1);
      }
    },
    [findMatches, activeMatchIndex, handleJumpToPage]
  );

  // Global keyboard shortcuts (Undo, Redo, Find, Delete, Escape, Arrow nudging)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && pages.length > 0) {
        e.preventDefault();
        setIsFindReplaceOpen(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (isTypingInput && editingTextId) return;
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (isTypingInput) return;
        e.preventDefault();
        handleRedo();
        return;
      }

      if (isTypingInput) return;

      if (e.key === 'Escape') {
        if (isFindReplaceOpen) {
          setIsFindReplaceOpen(false);
        } else if (editingTextId) {
          setEditingTextId(null);
        } else if (selectedElementId) {
          setSelectedElementId(null);
        } else {
          setActiveTool('select');
        }
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElementId) {
        e.preventDefault();
        handleDeleteElement(selectedElementId);
        return;
      }

      if (
        selectedElementId &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        const el = elements.find((item) => item.id === selectedElementId);
        if (!el) return;
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        handleUpdateElement(el.id, { x: Math.max(0, el.x + dx), y: Math.max(0, el.y + dy) }, true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    pages.length,
    isFindReplaceOpen,
    editingTextId,
    selectedElementId,
    elements,
    handleUndo,
    handleRedo,
    handleDeleteElement,
    handleUpdateElement,
  ]);

  const handleFitWidth = useCallback(() => {
    const page = pages[activePageIndex] ?? pages[0];
    if (!page) return;
    const containerW = workspaceScrollRef.current?.clientWidth ?? 1000;
    const available = Math.max(320, containerW - 96);
    const nextZoom = Math.min(2.2, Math.max(0.5, Number((available / page.widthPt).toFixed(2))));
    setZoom(nextZoom);
  }, [pages, activePageIndex]);

  const handleApplyChanges = async () => {
    if (pages.length === 0) return;

    if (exportState.downloadUrl) {
      URL.revokeObjectURL(exportState.downloadUrl);
    }

    setExportState({
      isOpen: true,
      isExporting: true,
      progress: 5,
      message: 'Preparing PDF export...',
      downloadUrl: null,
      error: null,
    });

    try {
      const outBytes = await exportEditedPdf(originalBytes, pages, elements, (progress, message) => {
        setExportState((prev) => ({ ...prev, progress, message }));
      });

      const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      setExportState({
        isOpen: true,
        isExporting: false,
        progress: 100,
        message: 'Export complete',
        downloadUrl: url,
        error: null,
      });

      const outputName = fileName
        ? fileName.replace(/\.pdf$/i, '') + '_edited.pdf'
        : 'edited_document.pdf';
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = outputName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      setExportState({
        isOpen: true,
        isExporting: false,
        progress: 0,
        message: '',
        downloadUrl: null,
        error: err instanceof Error ? err.message : 'An unexpected error occurred during export.',
      });
    }
  };

  const editCountsByPage = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const el of elements) {
      counts[el.pageId] = (counts[el.pageId] ?? 0) + 1;
    }
    return counts;
  }, [elements]);

  const formElements = useMemo(
    () => elements.filter((el): el is FormElement => el.type.startsWith('form-')),
    [elements]
  );

  const activeFindMatch = findMatches[activeMatchIndex];

  const outputFileName = fileName
    ? fileName.replace(/\.pdf$/i, '') + '_edited.pdf'
    : 'edited_document.pdf';

  const hasDocument = pages.length > 0;

  return (
    <div className="h-screen flex flex-col bg-[#EEF1F5] text-slate-900 overflow-hidden">
      <input
        ref={pdfFileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileSelected(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imageFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg"
        className="hidden"
        onChange={handleImageFileChange}
      />

      <TopBar
        fileName={fileName}
        pageCount={pages.length}
        editCount={elements.length}
        hasDocument={hasDocument}
        showSidebar={showSidebar}
        onToggleSidebar={() => setShowSidebar((s) => !s)}
        onReplaceFileClick={() => pdfFileInputRef.current?.click()}
        onApplyChanges={handleApplyChanges}
        isExporting={exportState.isExporting}
      />

      {hasDocument ? (
        <>
          <EditorToolbar
            activeTool={activeTool}
            toolSettings={toolSettings}
            onUpdateToolSettings={(patch) =>
              setToolSettings((prev) => ({ ...prev, ...patch }))
            }
            onSelectTool={(t) => {
              setActiveTool(t);
              setEditingTextId(null);
            }}
            onOpenFindReplace={() => setIsFindReplaceOpen((open) => !open)}
            onImageUploadClick={() => imageFileInputRef.current?.click()}
            onOpenStampModal={() => setIsStampModalOpen(true)}
            onOpenSignatureModal={() => setIsSignatureModalOpen(true)}
            onPlaceSignature={(sig) => placeAssetOnActivePage(sig.dataUrl, sig.aspectRatio, 135)}
            onDeleteSignature={(id) =>
              setSavedSignatures((prev) => prev.filter((s) => s.id !== id))
            }
            savedSignatures={savedSignatures}
            onPlaceStamp={(stamp) => placeAssetOnActivePage(stamp.dataUrl, stamp.aspectRatio, 125)}
            onDeleteStamp={(id) => setSavedStamps((prev) => prev.filter((s) => s.id !== id))}
            savedStamps={savedStamps}
            onDetectFormFields={handleDetectFormFields}
            formEditMode={formEditMode}
            onToggleFormEditMode={() => setFormEditMode((v) => !v)}
            onOpenTabOrderModal={() => setIsTabOrderModalOpen(true)}
            showAnnotations={showAnnotations}
            onToggleShowAnnotations={() => setShowAnnotations((v) => !v)}
            canUndo={historyPast.length > 0}
            canRedo={historyFuture.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            zoom={zoom}
            onZoomChange={setZoom}
            onFitWidth={handleFitWidth}
            currentPage={activePageIndex + 1}
            totalPages={pages.length}
            onJumpToPage={handleJumpToPage}
          />

          <div className="flex-1 flex min-h-0 overflow-hidden">
            {showSidebar && (
              <PageThumbnails
                pdfDoc={pdfDoc}
                pages={pages}
                activePageIndex={activePageIndex}
                editCountsByPage={editCountsByPage}
                onSelectPage={(idx) => handleJumpToPage(idx + 1)}
              />
            )}

            <main
              ref={workspaceScrollRef}
              onMouseDown={() => {
                setSelectedElementId(null);
                setEditingTextId(null);
              }}
              className="flex-1 overflow-auto px-6 md:px-12 py-6"
            >
              <div className="flex flex-col items-center pb-16">
                {pages.map((pageModel, idx) => (
                  <PageCanvas
                    key={pageModel.id}
                    pdfDoc={pdfDoc}
                    pageModel={pageModel}
                    pageIndex={idx}
                    totalPages={pages.length}
                    zoom={zoom}
                    activeTool={activeTool}
                    toolSettings={toolSettings}
                    elements={elements.filter((el) => el.pageId === pageModel.id)}
                    selectedElementId={selectedElementId}
                    editingTextId={editingTextId}
                    showAnnotations={showAnnotations}
                    formEditMode={formEditMode}
                    activeFindMatchSpanId={
                      activeFindMatch?.kind === 'span' && activeFindMatch.pageId === pageModel.id
                        ? activeFindMatch.span?.id ?? null
                        : null
                    }
                    onSelectElement={setSelectedElementId}
                    onStartEditingText={setEditingTextId}
                    onAddElements={handleAddElements}
                    onUpdateElement={handleUpdateElement}
                    onDuplicateElement={handleDuplicateElement}
                    onDeleteElement={handleDeleteElement}
                    onCommitHistorySnapshot={() => pushHistory()}
                    onRotatePage={handleRotatePage}
                    onDuplicatePage={handleDuplicatePage}
                    onDeletePage={handleDeletePage}
                    onInsertBlankPageAfter={handleInsertBlankPageAfter}
                    onFocusPage={setActivePageIndex}
                    onSpansReady={(pageId, spans, canvasEl) => {
                      pageSpansRef.current[pageId] = spans;
                      pageCanvasesRef.current[pageId] = canvasEl;
                    }}
                    containerRefCallback={(node) => {
                      pageContainerRefs.current[pageModel.id] = node;
                    }}
                  />
                ))}
              </div>
            </main>
          </div>
        </>
      ) : (
        <EmptyDropzone
          onFileSelected={handleFileSelected}
          onLoadSamplePdf={handleLoadSample}
          isLoading={isLoadingFile}
          errorMessage={loadError}
        />
      )}

      <FindReplaceModal
        isOpen={isFindReplaceOpen}
        findText={findText}
        replaceText={replaceText}
        matchCase={matchCase}
        wholeWord={wholeWord}
        matchCount={findMatches.length}
        activeMatchIndex={activeMatchIndex}
        isSearching={isSearchingMatches}
        onFindTextChange={setFindText}
        onReplaceTextChange={setReplaceText}
        onToggleMatchCase={() => setMatchCase((v) => !v)}
        onToggleWholeWord={() => setWholeWord((v) => !v)}
        onPrevMatch={() => navigateMatch(-1)}
        onNextMatch={() => navigateMatch(1)}
        onReplaceCurrent={handleReplaceCurrentMatch}
        onReplaceAll={handleReplaceAllMatches}
        onClose={() => setIsFindReplaceOpen(false)}
      />

      <SignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        onSaveSignature={(sig) => {
          setSavedSignatures((prev) => [sig, ...prev]);
          placeAssetOnActivePage(sig.dataUrl, sig.aspectRatio, 135);
        }}
      />

      <StampModal
        isOpen={isStampModalOpen}
        onClose={() => setIsStampModalOpen(false)}
        onSaveStamp={(stamp) => {
          setSavedStamps((prev) => [stamp, ...prev]);
          placeAssetOnActivePage(stamp.dataUrl, stamp.aspectRatio, 125);
        }}
      />

      <TabOrderModal
        isOpen={isTabOrderModalOpen}
        formElements={formElements}
        onReorder={(orderedIds) => {
          pushHistory();
          const rank = new Map(orderedIds.map((id, index) => [id, index + 1]));
          setElements((prev) =>
            prev.map((el) =>
              el.type.startsWith('form-') && rank.has(el.id)
                ? { ...el, tabOrder: rank.get(el.id) }
                : el
            )
          );
        }}
        onClose={() => setIsTabOrderModalOpen(false)}
      />

      <ExportModal
        isOpen={exportState.isOpen}
        isExporting={exportState.isExporting}
        progress={exportState.progress}
        statusMessage={exportState.message}
        downloadUrl={exportState.downloadUrl}
        outputFileName={outputFileName}
        error={exportState.error}
        onClose={() => setExportState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
