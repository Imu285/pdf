import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import {
  CopyPlus,
  MessageSquare,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  DefaultToolSettings,
  DetectedTextSpan,
  PageModel,
  PdfElement,
  SnapGuide,
  TextElement,
  ToolType,
} from '../types/editor';
import {
  computeFittedScaleX,
  getCssBaselineOffsetRatio,
  getCssFontStack,
  measureCssTextWidth,
} from '../utils/fontMetrics';
import {
  extractDetectedTextSpans,
  sampleBackgroundColorFromCanvas,
  sampleForegroundTextColorFromCanvas,
} from '../utils/pdfRenderer';
import { computeSnapPosition } from '../utils/snapGuides';
import { FloatingContextualBar } from './FloatingContextualBar';

interface PageCanvasProps {
  pdfDoc: PDFDocumentProxy | null;
  pageModel: PageModel;
  pageIndex: number;
  totalPages: number;
  zoom: number;
  activeTool: ToolType;
  toolSettings: DefaultToolSettings;
  elements: PdfElement[];
  selectedElementId: string | null;
  editingTextId: string | null;
  showAnnotations: boolean;
  formEditMode: boolean;
  activeFindMatchSpanId?: string | null;
  onSelectElement: (id: string | null) => void;
  onStartEditingText: (id: string | null) => void;
  onAddElements: (newEls: PdfElement[], selectId?: string, editId?: string) => void;
  onUpdateElement: (id: string, patch: Partial<PdfElement>, recordHistory?: boolean) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onCommitHistorySnapshot: () => void;
  onRotatePage: (pageId: string, deltaDeg: number) => void;
  onDuplicatePage: (pageId: string) => void;
  onDeletePage: (pageId: string) => void;
  onInsertBlankPageAfter: (afterIndex: number) => void;
  onFocusPage: (pageIndex: number) => void;
  onSpansReady?: (pageId: string, spans: DetectedTextSpan[], canvasEl: HTMLCanvasElement | null) => void;
  containerRefCallback?: (el: HTMLDivElement | null) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface InteractionState {
  mode: 'drag' | 'resize' | 'create-rect' | 'freehand';
  elementId?: string;
  handle?: ResizeHandle;
  startClientX: number;
  startClientY: number;
  startPtX: number;
  startPtY: number;
  initialRect?: { x: number; y: number; width: number; height: number };
  currentRect?: { x: number; y: number; width: number; height: number };
  freehandPoints?: Array<{ x: number; y: number }>;
  historyRecorded?: boolean;
}

export const PageCanvas: React.FC<PageCanvasProps> = ({
  pdfDoc,
  pageModel,
  pageIndex,
  totalPages,
  zoom,
  activeTool,
  toolSettings,
  elements,
  selectedElementId,
  editingTextId,
  showAnnotations,
  formEditMode,
  activeFindMatchSpanId,
  onSelectElement,
  onStartEditingText,
  onAddElements,
  onUpdateElement,
  onDuplicateElement,
  onDeleteElement,
  onCommitHistorySnapshot,
  onRotatePage,
  onDuplicatePage,
  onDeletePage,
  onInsertBlankPageAfter,
  onFocusPage,
  onSpansReady,
  containerRefCallback,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [detectedSpans, setDetectedSpans] = useState<DetectedTextSpan[]>([]);
  const [hoveredSpanId, setHoveredSpanId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [interaction, setInteraction] = useState<InteractionState | null>(null);
  const [isPageRendering, setIsPageRendering] = useState(false);

  const pageWidthPx = pageModel.widthPt * zoom;
  const pageHeightPx = pageModel.heightPt * zoom;

  // Render PDF page onto high-DPI canvas & extract selectable text spans
  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const renderPage = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const dpr = Math.max(1.5, window.devicePixelRatio || 1);
      const renderScale = zoom * dpr;

      canvas.width = Math.max(1, Math.round(pageModel.widthPt * renderScale));
      canvas.height = Math.max(1, Math.round(pageModel.heightPt * renderScale));
      canvas.style.width = `${pageWidthPx}px`;
      canvas.style.height = `${pageHeightPx}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (pageModel.sourcePageIndex === null || !pdfDoc) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        setDetectedSpans([]);
        setIsPageRendering(false);
        return;
      }

      setIsPageRendering(true);
      try {
        const page = await pdfDoc.getPage(pageModel.sourcePageIndex + 1);
        if (cancelled) return;

        const viewport = page.getViewport({
          scale: renderScale,
          rotation: pageModel.rotation,
        });

        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
        if (cancelled) return;

        const spans = await extractDetectedTextSpans(page, pageModel.rotation);
        if (!cancelled) {
          setDetectedSpans(spans);
          onSpansReady?.(pageModel.id, spans, canvas);
        }
      } catch {
        // Ignore cancelled renders on rapid zoom/rotation
      } finally {
        if (!cancelled) {
          setIsPageRendering(false);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [
    pdfDoc,
    pageModel.sourcePageIndex,
    pageModel.rotation,
    pageModel.widthPt,
    pageModel.heightPt,
    zoom,
    pageWidthPx,
    pageHeightPx,
  ]);

  const clientToPagePt = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(pageModel.widthPt, (clientX - rect.left) / zoom)),
      y: Math.max(0, Math.min(pageModel.heightPt, (clientY - rect.top) / zoom)),
    };
  };

  // Global mouse move / up listener for active drag, resize, draw, or shape creation
  useEffect(() => {
    if (!interaction) return;

    const handleMove = (e: MouseEvent) => {
      const pt = clientToPagePt(e.clientX, e.clientY);

      if (interaction.mode === 'drag' && interaction.elementId && interaction.initialRect) {
        if (!interaction.historyRecorded) {
          onCommitHistorySnapshot();
          interaction.historyRecorded = true;
        }
        const dx = (e.clientX - interaction.startClientX) / zoom;
        const dy = (e.clientY - interaction.startClientY) / zoom;

        const rawX = Math.max(
          0,
          Math.min(pageModel.widthPt - interaction.initialRect.width, interaction.initialRect.x + dx)
        );
        const rawY = Math.max(
          0,
          Math.min(pageModel.heightPt - interaction.initialRect.height, interaction.initialRect.y + dy)
        );

        const others = elements.filter((el) => el.id !== interaction.elementId);
        const snapped = computeSnapPosition(
          {
            x: rawX,
            y: rawY,
            width: interaction.initialRect.width,
            height: interaction.initialRect.height,
          },
          pageModel.widthPt,
          pageModel.heightPt,
          others,
          detectedSpans,
          zoom
        );

        setSnapGuides(snapped.guides);
        onUpdateElement(interaction.elementId, { x: snapped.x, y: snapped.y }, false);
      } else if (
        interaction.mode === 'resize' &&
        interaction.elementId &&
        interaction.initialRect &&
        interaction.handle
      ) {
        if (!interaction.historyRecorded) {
          onCommitHistorySnapshot();
          interaction.historyRecorded = true;
        }
        const dx = (e.clientX - interaction.startClientX) / zoom;
        const dy = (e.clientY - interaction.startClientY) / zoom;
        const init = interaction.initialRect;
        const h = interaction.handle;
        const targetEl = elements.find((el) => el.id === interaction.elementId);

        let nextX = init.x;
        let nextY = init.y;
        let nextW = init.width;
        let nextH = init.height;

        if (h.includes('e')) nextW = Math.max(12, init.width + dx);
        if (h.includes('s')) nextH = Math.max(12, init.height + dy);
        if (h.includes('w')) {
          const w = Math.max(12, init.width - dx);
          nextX = init.x + (init.width - w);
          nextW = w;
        }
        if (h.includes('n')) {
          const ht = Math.max(12, init.height - dy);
          nextY = init.y + (init.height - ht);
          nextH = ht;
        }

        // Aspect ratio lock for images
        if (targetEl?.type === 'image' && targetEl.lockAspectRatio && targetEl.aspectRatio > 0) {
          const ratio = targetEl.aspectRatio;
          if (h === 'n' || h === 's') {
            nextW = nextH * ratio;
          } else {
            nextH = nextW / ratio;
            if (h.includes('n')) {
              nextY = init.y + init.height - nextH;
            }
          }
        }

        // Clamp within page
        nextX = Math.max(0, nextX);
        nextY = Math.max(0, nextY);
        nextW = Math.min(pageModel.widthPt - nextX, nextW);
        nextH = Math.min(pageModel.heightPt - nextY, nextH);

        onUpdateElement(
          interaction.elementId,
          { x: nextX, y: nextY, width: nextW, height: nextH },
          false
        );
      } else if (interaction.mode === 'create-rect') {
        const x = Math.min(interaction.startPtX, pt.x);
        const y = Math.min(interaction.startPtY, pt.y);
        const width = Math.abs(pt.x - interaction.startPtX);
        const height = Math.abs(pt.y - interaction.startPtY);
        setInteraction((prev) =>
          prev ? { ...prev, currentRect: { x, y, width, height } } : null
        );
      } else if (interaction.mode === 'freehand') {
        setInteraction((prev) => {
          if (!prev || !prev.freehandPoints) return prev;
          const last = prev.freehandPoints[prev.freehandPoints.length - 1];
          if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1.5) return prev;
          return { ...prev, freehandPoints: [...prev.freehandPoints, pt] };
        });
      }
    };

    const handleUp = (e: MouseEvent) => {
      if (interaction.mode === 'create-rect') {
        const endPt = clientToPagePt(e.clientX, e.clientY);
        const rawW = Math.abs(endPt.x - interaction.startPtX);
        const rawH = Math.abs(endPt.y - interaction.startPtY);
        const isClick = rawW < 5 && rawH < 5;

        const rx = isClick ? interaction.startPtX : Math.min(interaction.startPtX, endPt.x);
        const ry = isClick ? interaction.startPtY : Math.min(interaction.startPtY, endPt.y);

        createElementFromTool(rx, ry, rawW, rawH, isClick, endPt.x < interaction.startPtX, endPt.y < interaction.startPtY);
      } else if (interaction.mode === 'freehand' && interaction.freehandPoints) {
        const pts = interaction.freehandPoints;
        if (pts.length >= 2) {
          const xs = pts.map((p) => p.x);
          const ys = pts.map((p) => p.y);
          const minX = Math.min(...xs);
          const minY = Math.min(...ys);
          const maxX = Math.max(...xs);
          const maxY = Math.max(...ys);
          const width = Math.max(8, maxX - minX);
          const height = Math.max(8, maxY - minY);
          const id = `draw-${crypto.randomUUID().slice(0, 8)}`;
          const isFreehandHighlight = activeTool === 'annotate-freehand-highlight';
          onAddElements(
            [
              {
                id,
                type: 'draw',
                pageId: pageModel.id,
                x: minX,
                y: minY,
                width,
                height,
                points: pts.map((p) => ({ x: p.x - minX, y: p.y - minY })),
                color: isFreehandHighlight
                  ? toolSettings.freehandHighlightColor
                  : toolSettings.drawColor,
                strokeWidth: isFreehandHighlight ? 11 : toolSettings.drawWidth,
                opacity: isFreehandHighlight ? 0.38 : 1,
                isHighlighter: isFreehandHighlight,
              },
            ],
            id
          );
        }
      }

      setSnapGuides([]);
      setInteraction(null);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  });

  const createElementFromTool = (
    x: number,
    y: number,
    w: number,
    h: number,
    isClick: boolean,
    flipX: boolean,
    flipY: boolean
  ) => {
    const clampedX = Math.max(0, Math.min(pageModel.widthPt - 20, x));
    const clampedY = Math.max(0, Math.min(pageModel.heightPt - 20, y));

    if (activeTool === 'text') {
      const id = `text-${crypto.randomUUID().slice(0, 8)}`;
      const boxW = isClick ? 180 : Math.max(60, w);
      const boxH = isClick ? Math.max(24, toolSettings.fontSize * 1.5) : Math.max(22, h);
      onAddElements(
        [
          {
            id,
            type: 'text',
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: Math.min(boxW, pageModel.widthPt - clampedX),
            height: boxH,
            text: '',
            fontFamily: toolSettings.fontFamily,
            fontSize: toolSettings.fontSize,
            bold: toolSettings.bold,
            italic: toolSettings.italic,
            color: toolSettings.textColor,
            align: 'left',
          },
        ],
        id,
        id
      );
    } else if (activeTool === 'whiteout' || activeTool === 'delete-image') {
      const boxW = isClick ? (activeTool === 'delete-image' ? 84 : 110) : Math.max(12, w);
      const boxH = isClick ? (activeTool === 'delete-image' ? 48 : 20) : Math.max(10, h);
      const sampled = sampleBackgroundColorFromCanvas(
        canvasRef.current,
        clampedX,
        clampedY,
        boxW,
        boxH,
        zoom
      );
      const id = `whiteout-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type: 'whiteout',
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: boxW,
            height: boxH,
            color: sampled,
          },
        ],
        id
      );
    } else if (
      activeTool === 'stamp-check' ||
      activeTool === 'stamp-cross' ||
      activeTool === 'stamp-dot'
    ) {
      const symbol = activeTool === 'stamp-check' ? '✓' : activeTool === 'stamp-cross' ? '✕' : '●';
      const id = `text-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type: 'text',
            pageId: pageModel.id,
            x: Math.max(0, clampedX - 7),
            y: Math.max(0, clampedY - 9),
            width: 24,
            height: 22,
            text: symbol,
            fontFamily: 'Helvetica',
            fontSize: 14,
            bold: true,
            italic: false,
            color: '#0f172a',
            align: 'center',
            backgroundColor: 'transparent',
          },
        ],
        id
      );
    } else if (
      activeTool === 'annotate-highlight' ||
      activeTool === 'annotate-underline' ||
      activeTool === 'annotate-strike'
    ) {
      const boxW = isClick ? 120 : Math.max(14, w);
      const boxH = isClick ? 16 : Math.max(10, h);
      const type =
        activeTool === 'annotate-highlight'
          ? 'highlight'
          : activeTool === 'annotate-underline'
            ? 'underline'
            : 'strike';
      const id = `${type}-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type,
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: boxW,
            height: boxH,
            color:
              type === 'highlight'
                ? toolSettings.highlightColor
                : type === 'underline'
                  ? toolSettings.underlineColor
                  : toolSettings.strikeColor,
            opacity: type === 'highlight' ? 0.38 : 0.9,
          },
        ],
        id
      );
    } else if (activeTool === 'annotate-note') {
      const id = `note-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type: 'note',
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: isClick ? 165 : Math.max(100, w),
            height: isClick ? 90 : Math.max(60, h),
            text: 'Add comment...',
            color: toolSettings.noteColor,
          },
        ],
        id,
        id
      );
    } else if (activeTool.startsWith('shape-')) {
      const shapeKind = activeTool.replace('shape-', '') as 'rect' | 'circle' | 'line' | 'arrow';
      const id = `shape-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type: 'shape',
            shapeKind,
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: isClick ? 110 : Math.max(12, w),
            height: isClick ? (shapeKind === 'line' || shapeKind === 'arrow' ? 2 : 70) : Math.max(4, h),
            strokeColor: toolSettings.shapeStrokeColor,
            fillColor: toolSettings.shapeFillColor,
            strokeWidth: toolSettings.shapeStrokeWidth,
            opacity: 1,
            flipX,
            flipY,
          },
        ],
        id
      );
    } else if (activeTool === 'form-text' || activeTool === 'form-multiline') {
      const isMultiline = activeTool === 'form-multiline';
      const id = `formtext-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type: activeTool,
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: isClick ? (isMultiline ? 190 : 160) : Math.max(60, w),
            height: isClick ? (isMultiline ? 58 : 24) : Math.max(18, h),
            fieldName: `field_${Math.floor(Math.random() * 900 + 100)}`,
            placeholder: isMultiline ? 'Enter multiline text' : 'Enter text',
            defaultValue: '',
            checked: false,
            fontSize: 11,
            color: '#0f172a',
            borderColor: '#64748b',
            backgroundColor: '#f8fafc',
          },
        ],
        id
      );
    } else if (activeTool === 'form-dropdown') {
      const id = `dropdown-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type: 'form-dropdown',
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: isClick ? 150 : Math.max(70, w),
            height: isClick ? 24 : Math.max(18, h),
            fieldName: `select_${Math.floor(Math.random() * 900 + 100)}`,
            placeholder: 'Select option',
            defaultValue: 'Option 1',
            options: ['Option 1', 'Option 2', 'Option 3'],
            checked: false,
            fontSize: 11,
            color: '#0f172a',
            borderColor: '#64748b',
            backgroundColor: '#f8fafc',
          },
        ],
        id
      );
    } else if (activeTool === 'form-checkbox') {
      const id = `checkbox-${crypto.randomUUID().slice(0, 8)}`;
      const size = isClick ? 18 : Math.max(14, Math.min(36, Math.max(w, h)));
      onAddElements(
        [
          {
            id,
            type: 'form-checkbox',
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: size,
            height: size,
            fieldName: `check_${Math.floor(Math.random() * 900 + 100)}`,
            placeholder: '',
            defaultValue: '',
            checked: true,
            fontSize: 12,
            color: '#0583F2',
            borderColor: '#475569',
            backgroundColor: '#ffffff',
          },
        ],
        id
      );
    } else if (activeTool === 'form-radio') {
      const id = `radio-${crypto.randomUUID().slice(0, 8)}`;
      const size = isClick ? 18 : Math.max(14, Math.min(36, Math.max(w, h)));
      onAddElements(
        [
          {
            id,
            type: 'form-radio',
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: size,
            height: size,
            fieldName: 'radio_group_1',
            radioValue: `opt_${Math.floor(Math.random() * 90 + 10)}`,
            placeholder: '',
            defaultValue: '',
            checked: true,
            fontSize: 12,
            color: '#0583F2',
            borderColor: '#475569',
            backgroundColor: '#ffffff',
          },
        ],
        id
      );
    } else if (activeTool === 'form-signature') {
      const id = `sigbox-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type: 'form-signature',
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: isClick ? 170 : Math.max(70, w),
            height: isClick ? 44 : Math.max(26, h),
            fieldName: `signature_${Math.floor(Math.random() * 900 + 100)}`,
            placeholder: 'Sign here',
            defaultValue: '',
            checked: false,
            fontSize: 10,
            color: '#475569',
            borderColor: '#64748b',
            backgroundColor: '#f8fafc',
          },
        ],
        id
      );
    } else if (activeTool === 'link') {
      const id = `link-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type: 'link',
            pageId: pageModel.id,
            x: clampedX,
            y: clampedY,
            width: isClick ? 140 : Math.max(40, w),
            height: isClick ? 22 : Math.max(16, h),
            url: 'https://example.com',
            label: 'Click here',
            showBorder: true,
            color: '#0583F2',
          },
        ],
        id
      );
    }
  };

  const handleDetectedSpanClick = (e: React.MouseEvent, span: DetectedTextSpan) => {
    e.stopPropagation();
    onFocusPage(pageIndex);

    if (activeTool === 'whiteout') {
      const padX = 1.5;
      const padY = 1;
      const bg = sampleBackgroundColorFromCanvas(
        canvasRef.current,
        span.x - padX,
        span.y - padY,
        span.width + padX * 2,
        span.height + padY * 2,
        zoom
      );
      const wId = `whiteout-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id: wId,
            type: 'whiteout',
            pageId: pageModel.id,
            x: span.x - padX,
            y: span.y - padY,
            width: span.width + padX * 2,
            height: span.height + padY * 2,
            color: bg,
          },
        ],
        wId
      );
      return;
    }

    if (
      activeTool === 'annotate-highlight' ||
      activeTool === 'annotate-underline' ||
      activeTool === 'annotate-strike'
    ) {
      const type =
        activeTool === 'annotate-highlight'
          ? 'highlight'
          : activeTool === 'annotate-underline'
            ? 'underline'
            : 'strike';
      const id = `${type}-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id,
            type,
            pageId: pageModel.id,
            x: span.x,
            y: span.y,
            width: span.width,
            height: span.height,
            color:
              type === 'highlight'
                ? toolSettings.highlightColor
                : type === 'underline'
                  ? toolSettings.underlineColor
                  : toolSettings.strikeColor,
            opacity: type === 'highlight' ? 0.38 : 0.9,
          },
        ],
        id
      );
      return;
    }

    if (activeTool === 'select' || activeTool === 'text') {
      // Sejda-style click-to-replace: tight character cover mask + transparent-backed text matching original style
      const maskX = Math.max(0, span.x - 0.5);
      const maskY = Math.max(0, span.baselineY - span.fontSize * 0.8);
      const maskW = span.width + 1;
      const maskH = Math.max(6, span.fontSize * 1.02);

      const bg = sampleBackgroundColorFromCanvas(
        canvasRef.current,
        maskX,
        maskY,
        maskW,
        maskH,
        zoom
      );
      const fgColor = sampleForegroundTextColorFromCanvas(
        canvasRef.current,
        span.x,
        span.y,
        span.width,
        span.height,
        zoom,
        bg
      );
      const fittedScaleX = computeFittedScaleX({
        text: span.text,
        originalText: span.text,
        targetWidthPt: span.width,
        fontFamily: span.fontFamily,
        fontSize: span.fontSize,
        bold: span.bold,
        italic: span.italic,
      });
      const originalStyle = {
        fontFamily: span.fontFamily,
        fontSize: span.fontSize,
        bold: span.bold,
        italic: span.italic,
        color: fgColor,
        scaleX: fittedScaleX,
      };
      const baselineRatio = getCssBaselineOffsetRatio(span.fontFamily, span.bold, span.italic, 1.25);
      const textId = `text-${crypto.randomUUID().slice(0, 8)}`;
      onAddElements(
        [
          {
            id: textId,
            type: 'text',
            pageId: pageModel.id,
            x: Math.max(0, span.x - 2),
            y: Math.max(0, span.baselineY - span.fontSize * baselineRatio - 2),
            width: Math.max(span.width + 24, 90),
            height: Math.max(span.height + 4, span.fontSize * 1.45),
            text: span.text,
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
            coverMask: {
              x: maskX,
              y: maskY,
              width: maskW,
              height: maskH,
              color: bg,
            },
            originalStyle,
            hasCustomColor: false,
            hasCustomFont: false,
            hasCustomStyle: false,
          },
        ],
        textId,
        textId
      );
    }
  };

  const handleOverlayMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    onFocusPage(pageIndex);

    if (activeTool === 'select') {
      onSelectElement(null);
      onStartEditingText(null);
      return;
    }

    const pt = clientToPagePt(e.clientX, e.clientY);

    if (activeTool === 'annotate-draw' || activeTool === 'annotate-freehand-highlight') {
      onSelectElement(null);
      onStartEditingText(null);
      setInteraction({
        mode: 'freehand',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPtX: pt.x,
        startPtY: pt.y,
        freehandPoints: [pt],
      });
      return;
    }

    onSelectElement(null);
    onStartEditingText(null);
    setInteraction({
      mode: 'create-rect',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPtX: pt.x,
      startPtY: pt.y,
      currentRect: { x: pt.x, y: pt.y, width: 0, height: 0 },
    });
  };

  const selectedElement = elements.find((el) => el.id === selectedElementId) ?? null;

  const canShowDetectedSpans =
    activeTool === 'select' ||
    activeTool === 'text' ||
    activeTool === 'whiteout' ||
    activeTool === 'annotate-highlight' ||
    activeTool === 'annotate-underline' ||
    activeTool === 'annotate-strike';

  const cursorClass =
    activeTool === 'select'
      ? 'cursor-default'
      : activeTool === 'text'
        ? 'cursor-text'
        : 'cursor-crosshair';

  const layerZIndex: Record<PdfElement['type'], number> = {
    whiteout: 10,
    highlight: 12,
    underline: 12,
    strike: 12,
    shape: 14,
    image: 15,
    draw: 16,
    'form-text': 17,
    'form-multiline': 17,
    'form-checkbox': 17,
    'form-radio': 17,
    'form-dropdown': 17,
    'form-signature': 17,
    text: 20,
    note: 22,
    link: 24,
  };

  const renderElementContent = (el: PdfElement) => {
    const isEditing = editingTextId === el.id;

    if (el.type === 'whiteout') {
      return (
        <div
          className="w-full h-full"
          style={{
            backgroundColor: el.color,
            border: selectedElementId === el.id ? '1px dashed #3b82f6' : 'none',
          }}
        />
      );
    }

    if (el.type === 'highlight') {
      return (
        <div
          className="w-full h-full rounded-[2px]"
          style={{ backgroundColor: el.color, opacity: el.opacity }}
        />
      );
    }

    if (el.type === 'underline') {
      return (
        <div className="w-full h-full flex items-end">
          <div
            className="w-full"
            style={{
              height: `${Math.max(1.5, Math.min(4, el.height * 0.14)) * zoom}px`,
              backgroundColor: el.color,
              opacity: el.opacity,
            }}
          />
        </div>
      );
    }

    if (el.type === 'strike') {
      return (
        <div className="w-full h-full flex items-center">
          <div
            className="w-full"
            style={{
              height: `${Math.max(1.5, Math.min(4, el.height * 0.14)) * zoom}px`,
              backgroundColor: el.color,
              opacity: el.opacity,
            }}
          />
        </div>
      );
    }

    if (el.type === 'text') {
      const hasExplicitBg = Boolean(el.backgroundColor && el.backgroundColor !== 'transparent');
      const scaleX = el.scaleX ?? 1;
      const originX = el.align === 'right' ? 'right' : el.align === 'center' ? 'center' : 'left';
      const style: React.CSSProperties = {
        fontFamily: getCssFontStack(el.fontFamily),
        fontSize: `${el.fontSize * zoom}px`,
        fontWeight: el.bold ? 700 : 400,
        fontStyle: el.italic ? 'italic' : 'normal',
        color: el.color,
        backgroundColor: hasExplicitBg ? el.backgroundColor : 'transparent',
        textAlign: el.align,
        lineHeight: 1.25,
        letterSpacing: 'normal',
        boxSizing: 'border-box',
        border: 0,
        margin: 0,
        padding: `${2 * zoom}px ${scaleX !== 1 ? (2 / scaleX) * zoom : 2 * zoom}px`,
        width: scaleX !== 1 ? `${100 / scaleX}%` : '100%',
        height: '100%',
        transform: scaleX !== 1 ? `scaleX(${scaleX})` : undefined,
        transformOrigin: `${originX} top`,
      };

      if (isEditing) {
        return (
          <textarea
            autoFocus
            value={el.text}
            placeholder="Type text..."
            onChange={(e) => {
              const nextText = e.target.value;
              const patch: Partial<TextElement> = { text: nextText };
              if (!el.hasCustomFont && el.originalWidthPt) {
                const nextScaleX = computeFittedScaleX({
                  text: nextText,
                  originalText: el.originalText,
                  targetWidthPt: el.originalWidthPt,
                  fontFamily: el.fontFamily,
                  fontSize: el.fontSize,
                  bold: el.bold,
                  italic: el.italic,
                });
                patch.scaleX = nextScaleX;
                const neededW =
                  measureCssTextWidth(nextText, el.fontFamily, el.fontSize, el.bold, el.italic) *
                    nextScaleX +
                  12;
                if (neededW > el.width) {
                  patch.width = Math.min(pageModel.widthPt - el.x, neededW);
                }
              }
              onUpdateElement(el.id, patch, false);
            }}
            onBlur={() => {
              if (!el.text.trim()) {
                onDeleteElement(el.id);
              }
              onStartEditingText(null);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onStartEditingText(null);
              }
            }}
            style={style}
            className="resize-none bg-transparent outline-1 outline-blue-500 rounded-[2px] overflow-hidden"
          />
        );
      }

      return (
        <div
          style={style}
          className="whitespace-pre-wrap break-words select-none"
        >
          {el.text || <span className="text-slate-400 italic">Double-click to edit</span>}
        </div>
      );
    }

    if (el.type === 'note') {
      return (
        <div
          className="w-full h-full rounded-md border border-amber-400/70 shadow-sm p-2 flex flex-col"
          style={{ backgroundColor: el.color }}
        >
          <div className="flex items-center gap-1 text-[10px] font-medium text-amber-900/70 mb-1 shrink-0">
            <MessageSquare className="w-3 h-3" />
            <span>Note</span>
          </div>
          {isEditing ? (
            <textarea
              autoFocus
              value={el.text}
              onChange={(e) => onUpdateElement(el.id, { text: e.target.value }, false)}
              onBlur={() => onStartEditingText(null)}
              onMouseDown={(e) => e.stopPropagation()}
              className="w-full flex-1 resize-none bg-transparent text-slate-900 focus:outline-none leading-snug"
              style={{ fontSize: `${Math.max(10, 10 * zoom)}px` }}
            />
          ) : (
            <div
              className="w-full flex-1 overflow-hidden text-slate-900 whitespace-pre-wrap leading-snug"
              style={{ fontSize: `${Math.max(10, 10 * zoom)}px` }}
            >
              {el.text}
            </div>
          )}
        </div>
      );
    }

    if (el.type === 'shape') {
      const wPx = Math.max(4, el.width * zoom);
      const hPx = Math.max(4, el.height * zoom);
      const sw = el.strokeWidth * zoom;
      const hasFill = el.fillColor && el.fillColor !== 'transparent';

      return (
        <svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${wPx} ${hPx}`}
          className="overflow-visible block"
          style={{ opacity: el.opacity }}
        >
          {el.shapeKind === 'rect' && (
            <rect
              x={sw / 2}
              y={sw / 2}
              width={Math.max(1, wPx - sw)}
              height={Math.max(1, hPx - sw)}
              stroke={el.strokeColor}
              strokeWidth={sw}
              fill={hasFill ? el.fillColor : 'none'}
            />
          )}
          {el.shapeKind === 'circle' && (
            <ellipse
              cx={wPx / 2}
              cy={hPx / 2}
              rx={Math.max(1, (wPx - sw) / 2)}
              ry={Math.max(1, (hPx - sw) / 2)}
              stroke={el.strokeColor}
              strokeWidth={sw}
              fill={hasFill ? el.fillColor : 'none'}
            />
          )}
          {(el.shapeKind === 'line' || el.shapeKind === 'arrow') && (() => {
            const x1 = el.flipX ? wPx : 0;
            const y1 = el.flipY ? hPx : 0;
            const x2 = el.flipX ? 0 : wPx;
            const y2 = el.flipY ? 0 : hPx;
            const angle = Math.atan2(y2 - y1, x2 - x1);
            const headLen = Math.max(8 * zoom, sw * 3.5);
            const lx = x2 - headLen * Math.cos(angle - Math.PI / 6);
            const ly = y2 - headLen * Math.sin(angle - Math.PI / 6);
            const rx = x2 - headLen * Math.cos(angle + Math.PI / 6);
            const ry = y2 - headLen * Math.sin(angle + Math.PI / 6);
            return (
              <g>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={el.strokeColor}
                  strokeWidth={sw}
                  strokeLinecap="round"
                />
                {el.shapeKind === 'arrow' && (
                  <polyline
                    points={`${lx},${ly} ${x2},${y2} ${rx},${ry}`}
                    fill="none"
                    stroke={el.strokeColor}
                    strokeWidth={sw}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </g>
            );
          })()}
        </svg>
      );
    }

    if (el.type === 'draw') {
      const pathD = el.points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * zoom} ${p.y * zoom}`)
        .join(' ');
      return (
        <svg className="w-full h-full overflow-visible block" style={{ opacity: el.opacity }}>
          <path
            d={pathD}
            fill="none"
            stroke={el.color}
            strokeWidth={el.strokeWidth * zoom}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }

    if (el.type === 'image') {
      return (
        <img
          src={el.dataUrl}
          alt="Inserted PDF asset"
          draggable={false}
          className="w-full h-full object-fill select-none pointer-events-none"
          style={{
            opacity: el.opacity,
            transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
          }}
        />
      );
    }

    if (el.type === 'form-text' || el.type === 'form-multiline') {
      return (
        <div
          className={`w-full h-full flex ${el.type === 'form-multiline' ? 'items-start py-1' : 'items-center'} px-1.5 rounded-[2px]`}
          style={{
            backgroundColor: el.backgroundColor,
            border: `1px ${formEditMode ? 'dashed' : 'solid'} ${formEditMode ? '#0583F2' : el.borderColor}`,
            color: el.color,
            fontSize: `${el.fontSize * zoom}px`,
          }}
        >
          <span className="truncate opacity-80">
            {el.defaultValue || el.placeholder || el.fieldName}
          </span>
        </div>
      );
    }

    if (el.type === 'form-dropdown') {
      return (
        <div
          className="w-full h-full flex items-center justify-between px-1.5 rounded-[2px]"
          style={{
            backgroundColor: el.backgroundColor,
            border: `1px ${formEditMode ? 'dashed' : 'solid'} ${formEditMode ? '#0583F2' : el.borderColor}`,
            color: el.color,
            fontSize: `${el.fontSize * zoom}px`,
          }}
        >
          <span className="truncate">{el.defaultValue || el.options?.[0] || 'Select'}</span>
          <span className="text-[9px] opacity-70 ml-1">▾</span>
        </div>
      );
    }

    if (el.type === 'form-checkbox') {
      return (
        <div
          className="w-full h-full flex items-center justify-center rounded-[2px]"
          style={{
            backgroundColor: el.backgroundColor,
            border: `1px ${formEditMode ? 'dashed' : 'solid'} ${formEditMode ? '#0583F2' : el.borderColor}`,
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onUpdateElement(el.id, { checked: !el.checked });
          }}
        >
          {el.checked && (
            <svg viewBox="0 0 16 16" className="w-4/5 h-4/5">
              <path
                d="M3 8.5L6.5 12L13 4.5"
                fill="none"
                stroke={el.color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
      );
    }

    if (el.type === 'form-radio') {
      return (
        <div
          className="w-full h-full flex items-center justify-center rounded-full"
          style={{
            backgroundColor: el.backgroundColor,
            border: `1px ${formEditMode ? 'dashed' : 'solid'} ${formEditMode ? '#0583F2' : el.borderColor}`,
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onUpdateElement(el.id, { checked: !el.checked });
          }}
        >
          {el.checked && (
            <div
              className="w-1/2 h-1/2 rounded-full"
              style={{ backgroundColor: el.color }}
            />
          )}
        </div>
      );
    }

    if (el.type === 'form-signature') {
      return (
        <div
          className="w-full h-full flex items-center justify-between px-2 rounded-[2px]"
          style={{
            backgroundColor: el.backgroundColor,
            border: `1px dashed ${formEditMode ? '#0583F2' : el.borderColor}`,
            color: el.color,
            fontSize: `${Math.max(9, el.fontSize) * zoom}px`,
          }}
        >
          <span className="italic opacity-75 truncate">{el.placeholder || 'Sign here'}</span>
          <span className="text-[10px] opacity-60">✕</span>
        </div>
      );
    }

    if (el.type === 'link') {
      return (
        <div
          className="w-full h-full flex items-center px-1 rounded-[2px]"
          style={{
            border: el.showBorder ? `1px dashed ${el.color}` : '1px dashed rgba(5,131,242,0.35)',
            backgroundColor: 'rgba(5, 131, 242, 0.06)',
            color: el.color,
            fontSize: `${11 * zoom}px`,
          }}
        >
          <span className="truncate underline">{el.label || el.url}</span>
        </div>
      );
    }

    return null;
  };

  const handles: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const handlePositionClass: Record<ResizeHandle, string> = {
    nw: '-top-1.5 -left-1.5 cursor-nwse-resize',
    n: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
    ne: '-top-1.5 -right-1.5 cursor-nesw-resize',
    e: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize',
    se: '-bottom-1.5 -right-1.5 cursor-nwse-resize',
    s: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
    sw: '-bottom-1.5 -left-1.5 cursor-nesw-resize',
    w: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize',
  };

  return (
    <div ref={containerRefCallback} className="flex flex-col items-center">
      {/* Subtle Page Controls Header */}
      <div
        style={{ width: `${Math.max(320, pageWidthPx)}px` }}
        className="flex items-center justify-between px-1 py-2 text-xs text-slate-500"
      >
        <div className="flex items-center gap-2 tabular-nums">
          <span className="font-medium text-slate-700">
            Page {pageIndex + 1} of {totalPages}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {Math.round(pageModel.widthPt)} × {Math.round(pageModel.heightPt)} pt
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onRotatePage(pageModel.id, -90)}
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-white transition-colors cursor-pointer"
            title="Rotate left 90°"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRotatePage(pageModel.id, 90)}
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-white transition-colors cursor-pointer"
            title="Rotate right 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDuplicatePage(pageModel.id)}
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-white transition-colors cursor-pointer"
            title="Duplicate page"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeletePage(pageModel.id)}
            disabled={totalPages <= 1}
            className="p-1.5 rounded-md text-slate-600 hover:text-red-600 hover:bg-white disabled:opacity-30 transition-colors cursor-pointer"
            title="Delete page"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Page Sheet */}
      <div
        className="relative bg-white shadow-[0_2px_16px_rgba(15,23,42,0.09)] border border-slate-200/90 select-none"
        style={{
          width: `${pageWidthPx}px`,
          height: `${pageHeightPx}px`,
        }}
      >
        <canvas ref={canvasRef} className="block pointer-events-none" />

        {isPageRendering && (
          <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-white/90 border border-slate-200 text-[11px] text-slate-600 shadow-xs">
            Rendering...
          </div>
        )}

        {/* Interactive Overlay Layer */}
        <div
          ref={overlayRef}
          onMouseDown={handleOverlayMouseDown}
          className={`absolute inset-0 ${cursorClass}`}
        >
          {/* Detected Existing PDF Text Spans for Click-to-Replace / Whiteout / Find Highlight */}
          {detectedSpans.map((span) => {
            const isFindActive = activeFindMatchSpanId === span.id;
            const isHovered = hoveredSpanId === span.id;
            if (!canShowDetectedSpans && !isFindActive) return null;
            return (
              <div
                key={span.id}
                onMouseEnter={() => canShowDetectedSpans && setHoveredSpanId(span.id)}
                onMouseLeave={() => setHoveredSpanId(null)}
                onMouseDown={(e) => {
                  if (!canShowDetectedSpans) return;
                  e.stopPropagation();
                  handleDetectedSpanClick(e, span);
                }}
                style={{
                  left: `${span.x * zoom}px`,
                  top: `${span.y * zoom}px`,
                  width: `${span.width * zoom}px`,
                  height: `${span.height * zoom}px`,
                }}
                title={
                  activeTool === 'whiteout'
                    ? `Whiteout "${span.text}"`
                    : `Click to edit "${span.text}"`
                }
                className={`absolute z-[5] rounded-[2px] transition-colors ${
                  activeTool === 'text' || activeTool === 'select' ? 'cursor-text' : 'cursor-pointer'
                } ${
                  isFindActive
                    ? 'bg-amber-300/45 ring-2 ring-amber-500'
                    : isHovered
                      ? activeTool === 'whiteout'
                        ? 'bg-rose-500/15 ring-1 ring-rose-400/70'
                        : 'bg-blue-500/10 ring-1 ring-blue-400/70'
                      : 'bg-transparent'
                }`}
              />
            );
          })}

          {/* Tight Underlying Cover Masks for Replaced Text (non-interactive, borderless) */}
          {elements.map((el) =>
            el.type === 'text' && el.coverMask ? (
              <div
                key={`${el.id}-mask`}
                style={{
                  left: `${el.coverMask.x * zoom}px`,
                  top: `${el.coverMask.y * zoom}px`,
                  width: `${Math.max(2, el.coverMask.width * zoom)}px`,
                  height: `${Math.max(2, el.coverMask.height * zoom)}px`,
                  backgroundColor: el.coverMask.color,
                  zIndex: 9,
                }}
                className="absolute pointer-events-none"
              />
            ) : null
          )}

          {/* Editable Elements Layer */}
          {elements
            .filter((el) => {
              if (!showAnnotations) {
                const isAnnot =
                  el.type === 'highlight' ||
                  el.type === 'underline' ||
                  el.type === 'strike' ||
                  el.type === 'draw' ||
                  el.type === 'note';
                if (isAnnot) return false;
              }
              return true;
            })
            .map((el) => {
            const isSelected = selectedElementId === el.id;
            const isEditing = editingTextId === el.id;
            const canHoverHighlight =
              activeTool === 'select' || (activeTool === 'text' && el.type === 'text');

            return (
              <div
                key={el.id}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onFocusPage(pageIndex);
                  onSelectElement(el.id);

                  if (isEditing) return;

                  const pt = clientToPagePt(e.clientX, e.clientY);
                  setInteraction({
                    mode: 'drag',
                    elementId: el.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    startPtX: pt.x,
                    startPtY: pt.y,
                    initialRect: { x: el.x, y: el.y, width: el.width, height: el.height },
                    historyRecorded: false,
                  });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (el.type === 'text' || el.type === 'note') {
                    onStartEditingText(el.id);
                  }
                }}
                style={{
                  left: `${el.x * zoom}px`,
                  top: `${el.y * zoom}px`,
                  width: `${Math.max(4, el.width * zoom)}px`,
                  height: `${Math.max(4, el.height * zoom)}px`,
                  zIndex: isSelected ? 30 : layerZIndex[el.type] ?? 15,
                }}
                className={`group absolute ${isEditing ? 'cursor-text' : 'cursor-move'} ${
                  isSelected
                    ? 'ring-1.5 ring-[#0583F2]'
                    : canHoverHighlight
                      ? 'hover:ring-1 hover:ring-blue-300/60'
                      : ''
                }`}
              >
                {renderElementContent(el)}

                {/* 8 Resize Handles */}
                {isSelected && !isEditing && (
                  <>
                    {handles.map((h) => (
                      <div
                        key={h}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          const pt = clientToPagePt(e.clientX, e.clientY);
                          setInteraction({
                            mode: 'resize',
                            elementId: el.id,
                            handle: h,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            startPtX: pt.x,
                            startPtY: pt.y,
                            initialRect: { x: el.x, y: el.y, width: el.width, height: el.height },
                            historyRecorded: false,
                          });
                        }}
                        className={`absolute w-2.5 h-2.5 bg-white border border-[#0583F2] rounded-[2px] shadow-xs ${handlePositionClass[h]}`}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}

          {/* Drag-Creation Live Preview */}
          {interaction?.mode === 'create-rect' && interaction.currentRect && (
            <div
              style={{
                left: `${interaction.currentRect.x * zoom}px`,
                top: `${interaction.currentRect.y * zoom}px`,
                width: `${interaction.currentRect.width * zoom}px`,
                height: `${interaction.currentRect.height * zoom}px`,
              }}
              className="absolute z-35 border border-dashed border-[#0583F2] bg-blue-500/10 pointer-events-none"
            />
          )}

          {/* Freehand Ink / Highlight Live Preview */}
          {interaction?.mode === 'freehand' &&
            interaction.freehandPoints &&
            interaction.freehandPoints.length >= 2 && (
              <svg className="absolute inset-0 w-full h-full pointer-events-none z-35">
                <path
                  d={interaction.freehandPoints
                    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x * zoom} ${p.y * zoom}`)
                    .join(' ')}
                  fill="none"
                  stroke={
                    activeTool === 'annotate-freehand-highlight'
                      ? toolSettings.freehandHighlightColor
                      : toolSettings.drawColor
                  }
                  strokeWidth={
                    (activeTool === 'annotate-freehand-highlight' ? 11 : toolSettings.drawWidth) * zoom
                  }
                  strokeOpacity={activeTool === 'annotate-freehand-highlight' ? 0.38 : 1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}

          {/* Smart Alignment Snap Guides */}
          {snapGuides.map((guide, idx) =>
            guide.orientation === 'vertical' ? (
              <div
                key={`v-${idx}`}
                style={{ left: `${guide.position * zoom}px` }}
                className="absolute top-0 bottom-0 w-px bg-rose-500/80 pointer-events-none z-40"
              />
            ) : (
              <div
                key={`h-${idx}`}
                style={{ top: `${guide.position * zoom}px` }}
                className="absolute left-0 right-0 h-px bg-rose-500/80 pointer-events-none z-40"
              />
            )
          )}

          {/* Floating Contextual Toolbar for Selected Element */}
          {selectedElement && (
            <FloatingContextualBar
              element={selectedElement}
              zoom={zoom}
              pageWidthPt={pageModel.widthPt}
              onUpdate={(patch) => onUpdateElement(selectedElement.id, patch, true)}
              onDuplicate={() => onDuplicateElement(selectedElement.id)}
              onDelete={() => onDeleteElement(selectedElement.id)}
              onSampleWhiteoutBg={
                selectedElement.type === 'whiteout'
                  ? () => {
                      const sampled = sampleBackgroundColorFromCanvas(
                        canvasRef.current,
                        selectedElement.x,
                        selectedElement.y,
                        selectedElement.width,
                        selectedElement.height,
                        zoom
                      );
                      onUpdateElement(selectedElement.id, { color: sampled }, true);
                    }
                  : undefined
              }
            />
          )}
        </div>
      </div>

      {/* Insert Blank Page Divider Between Pages */}
      <div className="my-5 flex items-center justify-center">
        <button
          type="button"
          onClick={() => onInsertBlankPageAfter(pageIndex)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-700 text-xs font-medium text-slate-600 shadow-2xs transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Insert page here</span>
        </button>
      </div>
    </div>
  );
};
