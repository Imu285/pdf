import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy, TextItem } from 'pdfjs-dist/types/src/display/api';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { DetectedTextSpan, FontFamilyOption, PageModel } from '../types/editor';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface LoadedPdfResult {
  pdfDoc: PDFDocumentProxy;
  pages: PageModel[];
}

export async function loadPdfDocument(bytes: Uint8Array): Promise<LoadedPdfResult> {
  // Pass a copy so pdfjs worker transfer does not detach our stored Uint8Array
  const dataCopy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
  const pdfDoc = await loadingTask.promise;

  const pages: PageModel[] = [];
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const baseViewport = page.getViewport({ scale: 1, rotation: page.rotate });
    const rawRotation = ((page.rotate % 360) + 360) % 360;
    const unrotatedViewport = page.getViewport({ scale: 1, rotation: 0 });
    pages.push({
      id: `page-${i}-${crypto.randomUUID().slice(0, 8)}`,
      sourcePageIndex: i - 1,
      rotation: rawRotation,
      widthPt: baseViewport.width,
      heightPt: baseViewport.height,
      baseWidthPt: unrotatedViewport.width,
      baseHeightPt: unrotatedViewport.height,
    });
  }

  return { pdfDoc, pages };
}

function classifyFont(fontName: string, styleFontFamily?: string, fallbackName?: string): {
  fontFamily: FontFamilyOption;
  bold: boolean;
  italic: boolean;
} {
  const combined = `${fontName} ${styleFontFamily ?? ''} ${fallbackName ?? ''}`.toLowerCase();
  // Prevent "sans-serif" from matching the substring "serif"
  const normalized = combined.replace(/sans[\s-]*serif/g, 'sansserif');

  let fontFamily: FontFamilyOption = 'Helvetica';
  if (
    normalized.includes('courier') ||
    normalized.includes('mono') ||
    normalized.includes('consolas') ||
    normalized.includes('menlo') ||
    normalized.includes('monaco') ||
    normalized.includes('inconsolata') ||
    normalized.includes('code')
  ) {
    fontFamily = 'Courier';
  } else if (
    /\bserif\b/.test(normalized) ||
    normalized.includes('times') ||
    normalized.includes('georgia') ||
    normalized.includes('garamond') ||
    normalized.includes('palatino') ||
    normalized.includes('cambria') ||
    normalized.includes('baskerville') ||
    normalized.includes('caslon') ||
    normalized.includes('charter') ||
    normalized.includes('merriweather')
  ) {
    fontFamily = 'TimesRoman';
  }

  const bold =
    normalized.includes('bold') ||
    normalized.includes('black') ||
    normalized.includes('heavy') ||
    normalized.includes('semibold') ||
    normalized.includes('demi') ||
    normalized.includes('-bd') ||
    normalized.includes('_bd') ||
    normalized.includes('700') ||
    normalized.includes('800') ||
    normalized.includes('900');
  const italic =
    normalized.includes('italic') ||
    normalized.includes('oblique') ||
    normalized.includes('-it') ||
    normalized.includes('_it') ||
    normalized.includes('slant');

  return { fontFamily, bold, italic };
}

export async function extractDetectedTextSpans(
  page: PDFPageProxy,
  rotation: number
): Promise<DetectedTextSpan[]> {
  const viewport = page.getViewport({ scale: 1, rotation });
  const textContent = await page.getTextContent();

  interface RawSpan {
    text: string;
    x: number;
    y: number;
    baselineY: number;
    width: number;
    height: number;
    fontSize: number;
    fontFamily: FontFamilyOption;
    bold: boolean;
    italic: boolean;
  }

  const rawItems: RawSpan[] = [];

  for (const item of textContent.items) {
    if (!('str' in item)) continue;
    const ti = item as TextItem;
    if (!ti.str || !ti.str.trim()) continue;

    const tx = pdfjsLib.Util.transform(viewport.transform, ti.transform);
    const verticalScale = Math.hypot(tx[2], tx[3]);
    const horizontalScale = Math.hypot(tx[0], tx[1]);
    const fontSize = Math.max(6, verticalScale || horizontalScale || ti.height || 10);
    const baselineX = tx[4];
    const baselineY = tx[5];
    const width = Math.max(4, ti.width);
    const height = fontSize * 1.18;
    const topY = baselineY - fontSize * 0.88;

    const style = textContent.styles[ti.fontName];
    let resolvedFontName = ti.fontName;
    let fontObjFallback = '';
    let fontObjBold = false;
    let fontObjItalic = false;
    try {
      if (page.commonObjs.has(ti.fontName)) {
        const fontObj = page.commonObjs.get(ti.fontName) as {
          name?: string;
          fallbackName?: string;
          cssFontInfo?: { fontFamily?: string };
          bold?: boolean;
          black?: boolean;
          italic?: boolean;
        } | null;
        if (fontObj) {
          if (fontObj.name) resolvedFontName = `${resolvedFontName} ${fontObj.name}`;
          if (fontObj.cssFontInfo?.fontFamily) {
            resolvedFontName = `${resolvedFontName} ${fontObj.cssFontInfo.fontFamily}`;
          }
          if (fontObj.fallbackName) fontObjFallback = fontObj.fallbackName;
          if (fontObj.bold || fontObj.black) fontObjBold = true;
          if (fontObj.italic) fontObjItalic = true;
        }
      }
    } catch {
      // Ignore unresolved font object
    }

    const classified = classifyFont(resolvedFontName, style?.fontFamily, fontObjFallback);
    const fontFamily = classified.fontFamily;
    const bold = classified.bold || fontObjBold;
    const italic = classified.italic || fontObjItalic;

    rawItems.push({
      text: ti.str,
      x: baselineX,
      y: topY,
      baselineY,
      width,
      height,
      fontSize,
      fontFamily,
      bold,
      italic,
    });
  }

  // Sort top-to-bottom, left-to-right
  rawItems.sort((a, b) => {
    if (Math.abs(a.baselineY - b.baselineY) > Math.min(a.fontSize, b.fontSize) * 0.45) {
      return a.baselineY - b.baselineY;
    }
    return a.x - b.x;
  });

  // Group adjacent words on the same baseline into clean editable fields/phrases
  const merged: DetectedTextSpan[] = [];
  for (const item of rawItems) {
    const prev = merged[merged.length - 1];
    if (prev) {
      const sameLine =
        Math.abs(prev.y + prev.fontSize * 0.88 - item.baselineY) <=
        Math.max(prev.fontSize, item.fontSize) * 0.4;
      const gap = item.x - (prev.x + prev.width);
      const sameSize = Math.abs(prev.fontSize - item.fontSize) <= 1.8;
      const sameFamily =
        prev.fontFamily === item.fontFamily &&
        prev.bold === item.bold &&
        prev.italic === item.italic;

      if (sameLine && sameSize && sameFamily && gap >= -item.fontSize * 0.35 && gap <= item.fontSize * 0.9) {
        const needsSpace =
          gap > item.fontSize * 0.16 &&
          !prev.text.endsWith(' ') &&
          !item.text.startsWith(' ');
        prev.text = `${prev.text}${needsSpace ? ' ' : ''}${item.text}`;
        const newRight = Math.max(prev.x + prev.width, item.x + item.width);
        prev.width = newRight - prev.x;
        prev.y = Math.min(prev.y, item.y);
        prev.baselineY = (prev.baselineY + item.baselineY) / 2;
        prev.height = Math.max(prev.height, item.height);
        continue;
      }
    }

    merged.push({
      id: `span-${merged.length}-${Math.round(item.x)}-${Math.round(item.y)}`,
      text: item.text,
      x: item.x,
      y: item.y,
      baselineY: item.baselineY,
      width: item.width,
      height: item.height,
      fontSize: Number(item.fontSize.toFixed(1)),
      fontFamily: item.fontFamily,
      bold: item.bold,
      italic: item.italic,
    });
  }

  return merged;
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [255, 255, 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Samples the clean background color around a rectangle on a rendered PDF canvas.
 */
export function sampleBackgroundColorFromCanvas(
  canvas: HTMLCanvasElement | null,
  xPt: number,
  yPt: number,
  wPt: number,
  hPt: number,
  cssScale: number
): string {
  if (!canvas) return '#ffffff';
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '#ffffff';

  const dprScale = canvas.width / Math.max(1, canvas.clientWidth || canvas.width / cssScale);
  const totalScale = cssScale * dprScale;

  const px = Math.round(xPt * totalScale);
  const py = Math.round(yPt * totalScale);
  const pw = Math.max(2, Math.round(wPt * totalScale));
  const ph = Math.max(2, Math.round(hPt * totalScale));

  const samples: Array<[number, number, number]> = [];
  const samplePoint = (sx: number, sy: number) => {
    if (sx < 0 || sy < 0 || sx >= canvas.width || sy >= canvas.height) return;
    const data = ctx.getImageData(sx, sy, 1, 1).data;
    if (data[3] < 200) return;
    samples.push([data[0], data[1], data[2]]);
  };

  const pad = Math.max(2, Math.round(2 * dprScale));
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const rx = px + Math.round((pw * i) / steps);
    const ry = py + Math.round((ph * i) / steps);
    samplePoint(rx, py - pad);
    samplePoint(rx, py + ph + pad);
    samplePoint(px - pad, ry);
    samplePoint(px + pw + pad, ry);
  }

  if (samples.length === 0) return '#ffffff';

  // Prefer light pixels if mixed with borders, otherwise use true median (supports dark table headers)
  const lightSamples = samples.filter(([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b >= 145);
  const pool = lightSamples.length >= Math.ceil(samples.length * 0.4) ? lightSamples : samples;

  const rs = pool.map((s) => s[0]).sort((a, b) => a - b);
  const gs = pool.map((s) => s[1]).sort((a, b) => a - b);
  const bs = pool.map((s) => s[2]).sort((a, b) => a - b);
  const mid = Math.floor(pool.length / 2);

  const mr = rs[mid];
  const mg = gs[mid];
  const mb = bs[mid];

  // Snap near-white anti-aliasing noise to pure white so masks never show a faint tint on white pages
  const spread = Math.max(mr, mg, mb) - Math.min(mr, mg, mb);
  if (mr >= 246 && mg >= 246 && mb >= 246 && spread <= 8) {
    return '#ffffff';
  }

  return rgbToHex(mr, mg, mb);
}

/**
 * Samples the crisp glyph core color of an existing PDF text span from the rendered canvas.
 * Filters out anti-aliased fringe pixels by taking the highest-contrast pixels against the background.
 */
export function sampleForegroundTextColorFromCanvas(
  canvas: HTMLCanvasElement | null,
  xPt: number,
  yPt: number,
  wPt: number,
  hPt: number,
  cssScale: number,
  backgroundHex = '#ffffff'
): string {
  const [bgR, bgG, bgB] = parseHexColor(backgroundHex);
  const bgLuma = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
  const fallback = bgLuma < 110 ? '#ffffff' : '#111827';

  if (!canvas) return fallback;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return fallback;

  const dprScale = canvas.width / Math.max(1, canvas.clientWidth || canvas.width / cssScale);
  const totalScale = cssScale * dprScale;

  // Sample inner glyph band to avoid picking up adjacent table rules or borders
  const insetX = wPt > 8 ? 1 : 0;
  const innerY = yPt + hPt * 0.14;
  const innerH = Math.max(2, hPt * 0.68);

  const px = Math.max(0, Math.floor((xPt + insetX) * totalScale));
  const py = Math.max(0, Math.floor(innerY * totalScale));
  const pw = Math.min(canvas.width - px, Math.max(2, Math.ceil((wPt - insetX * 2) * totalScale)));
  const ph = Math.min(canvas.height - py, Math.max(2, Math.ceil(innerH * totalScale)));

  if (pw <= 0 || ph <= 0) return fallback;

  const imageData = ctx.getImageData(px, py, pw, ph).data;
  const candidates: Array<{ r: number; g: number; b: number; dist: number }> = [];

  // Sample densely inside the inner glyph bounding box
  const stride = pw * ph > 35000 ? 2 : 1;
  for (let y = 0; y < ph; y += stride) {
    for (let x = 0; x < pw; x += stride) {
      const idx = (y * pw + x) * 4;
      const a = imageData[idx + 3];
      if (a < 180) continue;
      const r = imageData[idx];
      const g = imageData[idx + 1];
      const b = imageData[idx + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      if (dist >= 40) {
        candidates.push({ r, g, b, dist });
      }
    }
  }

  if (candidates.length < 3) return fallback;

  // Keep only the top 20% highest-contrast pixels (glyph cores, excluding blurred AA fringes)
  candidates.sort((a, b) => b.dist - a.dist);
  const coreCount = Math.max(3, Math.min(candidates.length, Math.ceil(candidates.length * 0.2)));
  const core = candidates.slice(0, coreCount);

  const rs = core.map((c) => c.r).sort((a, b) => a - b);
  const gs = core.map((c) => c.g).sort((a, b) => a - b);
  const bs = core.map((c) => c.b).sort((a, b) => a - b);
  const mid = Math.floor(core.length / 2);

  return rgbToHex(rs[mid], gs[mid], bs[mid]);
}
