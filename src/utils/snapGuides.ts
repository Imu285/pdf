import { DetectedTextSpan, PdfElement, SnapGuide } from '../types/editor';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const SNAP_THRESHOLD_PT = 5;

export function computeSnapPosition(
  movingRect: Rect,
  pageWidth: number,
  pageHeight: number,
  otherElements: PdfElement[],
  detectedSpans: DetectedTextSpan[],
  zoom: number
): { x: number; y: number; guides: SnapGuide[] } {
  const threshold = SNAP_THRESHOLD_PT / Math.max(0.5, zoom);

  const verticalTargets: number[] = [
    pageWidth / 2,
    36,
    54,
    72,
    pageWidth - 36,
    pageWidth - 54,
    pageWidth - 72,
  ];
  const horizontalTargets: number[] = [
    pageHeight / 2,
    36,
    54,
    72,
    pageHeight - 36,
    pageHeight - 54,
    pageHeight - 72,
  ];

  for (const el of otherElements) {
    verticalTargets.push(el.x, el.x + el.width / 2, el.x + el.width);
    horizontalTargets.push(el.y, el.y + el.height / 2, el.y + el.height);
  }

  for (const span of detectedSpans) {
    verticalTargets.push(span.x, span.x + span.width);
    horizontalTargets.push(span.y, span.y + span.height);
  }

  // Evaluate vertical snap (left, centerX, right)
  const myXPoints = [
    { offset: 0, val: movingRect.x },
    { offset: movingRect.width / 2, val: movingRect.x + movingRect.width / 2 },
    { offset: movingRect.width, val: movingRect.x + movingRect.width },
  ];

  let bestDx = Infinity;
  let snappedX = movingRect.x;
  let bestVGuide: number | null = null;

  for (const pt of myXPoints) {
    for (const target of verticalTargets) {
      const dist = Math.abs(pt.val - target);
      if (dist <= threshold && dist < Math.abs(bestDx)) {
        bestDx = target - pt.val;
        snappedX = target - pt.offset;
        bestVGuide = target;
      }
    }
  }

  // Evaluate horizontal snap (top, centerY, bottom)
  const myYPoints = [
    { offset: 0, val: movingRect.y },
    { offset: movingRect.height / 2, val: movingRect.y + movingRect.height / 2 },
    { offset: movingRect.height, val: movingRect.y + movingRect.height },
  ];

  let bestDy = Infinity;
  let snappedY = movingRect.y;
  let bestHGuide: number | null = null;

  for (const pt of myYPoints) {
    for (const target of horizontalTargets) {
      const dist = Math.abs(pt.val - target);
      if (dist <= threshold && dist < Math.abs(bestDy)) {
        bestDy = target - pt.val;
        snappedY = target - pt.offset;
        bestHGuide = target;
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (bestVGuide !== null) {
    guides.push({ orientation: 'vertical', position: bestVGuide });
  }
  if (bestHGuide !== null) {
    guides.push({ orientation: 'horizontal', position: bestHGuide });
  }

  return {
    x: snappedX,
    y: snappedY,
    guides,
  };
}
