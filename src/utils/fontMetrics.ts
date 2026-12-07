import { FontFamilyOption } from '../types/editor';

export const FONT_STACKS: Record<FontFamilyOption, string> = {
  Helvetica: '"Inter", "Liberation Sans", "Helvetica Neue", Arial, "Segoe UI", sans-serif',
  TimesRoman: '"Times New Roman", "Liberation Serif", "Tinos", "Georgia", serif',
  Courier: '"JetBrains Mono", "Liberation Mono", "Courier New", monospace',
};

export function getCssFontStack(family: FontFamilyOption): string {
  return FONT_STACKS[family] ?? FONT_STACKS.Helvetica;
}

let measureCanvas: HTMLCanvasElement | null = null;
let fontsPreloaded = false;

/**
 * Eagerly loads editor webfonts into document.fonts so Canvas width/baseline
 * measurements never use an unloaded fallback font on first click.
 */
export function preloadEditorFonts(): void {
  if (fontsPreloaded || typeof document === 'undefined' || !document.fonts?.load) return;
  fontsPreloaded = true;
  const specs = [
    '400 14px "Inter"',
    '700 14px "Inter"',
    'italic 400 14px "Inter"',
    'italic 700 14px "Inter"',
    '400 14px "Tinos"',
    '700 14px "Tinos"',
    'italic 400 14px "Tinos"',
    'italic 700 14px "Tinos"',
    '400 14px "JetBrains Mono"',
    '700 14px "JetBrains Mono"',
  ];
  for (const spec of specs) {
    document.fonts.load(spec).catch(() => {});
  }
}

export function measureCssTextWidth(
  text: string,
  family: FontFamilyOption,
  fontSizePt: number,
  bold: boolean,
  italic: boolean
): number {
  if (!text) return 0;
  if (typeof document === 'undefined') {
    return text.length * fontSizePt * 0.52;
  }
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
  }
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) {
    return text.length * fontSizePt * 0.52;
  }

  ctx.font = `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${fontSizePt}px ${getCssFontStack(family)}`;
  const lines = text.split('\n');
  let maxWidth = 0;
  for (const line of lines) {
    const w = ctx.measureText(line).width;
    if (w > maxWidth) maxWidth = w;
  }
  return maxWidth;
}

let baselineHost: HTMLDivElement | null = null;
let baselineProbe: HTMLSpanElement | null = null;
let baselineTextNode: Text | null = null;
const baselineRatioCache = new Map<string, number>();

/**
 * Returns the exact ratio of (baseline Y offset from CSS line-box top) / fontSize
 * by querying the browser's live inline-box baseline position.
 */
export function getCssBaselineOffsetRatio(
  family: FontFamilyOption,
  bold: boolean,
  italic: boolean,
  lineHeight = 1.25
): number {
  const fallback = (lineHeight + 0.9 - 0.22) / 2;
  if (typeof document === 'undefined' || !document.body) return fallback;

  let loadedCount = 0;
  document.fonts?.forEach((face) => {
    if (face.status === 'loaded') loadedCount++;
  });
  const cacheKey = `${family}|${bold ? 1 : 0}|${italic ? 1 : 0}|${lineHeight}|${loadedCount}`;
  const cached = baselineRatioCache.get(cacheKey);
  if (cached !== undefined) return cached;

  if (!baselineHost) {
    baselineHost = document.createElement('div');
    baselineHost.setAttribute('aria-hidden', 'true');
    baselineHost.style.position = 'fixed';
    baselineHost.style.left = '-9999px';
    baselineHost.style.top = '-9999px';
    baselineHost.style.visibility = 'hidden';
    baselineHost.style.pointerEvents = 'none';
    baselineHost.style.boxSizing = 'border-box';
    baselineHost.style.padding = '0';
    baselineHost.style.margin = '0';
    baselineHost.style.border = '0';
    baselineHost.style.whiteSpace = 'pre';

    baselineTextNode = document.createTextNode('Hg');
    baselineProbe = document.createElement('span');
    baselineProbe.style.display = 'inline-block';
    baselineProbe.style.width = '0px';
    baselineProbe.style.height = '0px';
    baselineProbe.style.overflow = 'hidden';
    baselineProbe.style.verticalAlign = 'baseline';

    baselineHost.appendChild(baselineTextNode);
    baselineHost.appendChild(baselineProbe);
    document.body.appendChild(baselineHost);
  }

  const refSize = 100;
  baselineHost.style.fontFamily = getCssFontStack(family);
  baselineHost.style.fontSize = `${refSize}px`;
  baselineHost.style.fontWeight = bold ? '700' : '400';
  baselineHost.style.fontStyle = italic ? 'italic' : 'normal';
  baselineHost.style.lineHeight = String(lineHeight);

  const hostRect = baselineHost.getBoundingClientRect();
  const probeRect = baselineProbe!.getBoundingClientRect();
  const offset = probeRect.top - hostRect.top;

  if (Number.isFinite(offset) && offset > 40 && offset < 160) {
    const ratio = offset / refSize;
    baselineRatioCache.set(cacheKey, ratio);
    return ratio;
  }

  return fallback;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeFittedScaleX(params: {
  text: string;
  originalText?: string;
  targetWidthPt?: number;
  fontFamily: FontFamilyOption;
  fontSize: number;
  bold: boolean;
  italic: boolean;
}): number {
  const { text, originalText, targetWidthPt, fontFamily, fontSize, bold, italic } = params;
  if (!targetWidthPt || targetWidthPt <= 0 || !text.trim()) return 1;

  const currentW = measureCssTextWidth(text, fontFamily, fontSize, bold, italic);
  if (currentW <= 0) return 1;

  const origW = originalText
    ? measureCssTextWidth(originalText, fontFamily, fontSize, bold, italic)
    : currentW;
  const fontMetricScale = origW > 0 ? clamp(targetWidthPt / origW, 0.85, 1.15) : 1;

  // For same-length or slightly wider/narrower replacements, fit cleanly into original span width
  const relativeDelta = origW > 0 ? Math.abs(currentW - origW) / origW : 0;
  if (text === originalText || relativeDelta <= 0.16 || currentW * fontMetricScale > targetWidthPt) {
    return Number(clamp(targetWidthPt / currentW, 0.85, 1.15).toFixed(3));
  }

  // For substantially shorter replacements, preserve the matched font's natural horizontal proportion
  return Number(fontMetricScale.toFixed(3));
}
