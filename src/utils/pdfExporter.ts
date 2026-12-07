import {
  PDFArray,
  PDFDocument,
  PDFFont,
  PDFName,
  PDFPage,
  PDFString,
  StandardFonts,
  degrees,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setCharacterSqueeze,
} from 'pdf-lib';
import {
  FontFamilyOption,
  FormElement,
  ImageElement,
  PageModel,
  PdfElement,
  TextElement,
} from '../types/editor';
import { getCssBaselineOffsetRatio, getCssFontStack, measureCssTextWidth } from './fontMetrics';

interface CropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return rgb(r, g, b);
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return rgb(r, g, b);
  }
  return rgb(0, 0, 0);
}

/**
 * Maps a visual (top-left origin) point (vx, vy) into raw PDF page coordinates
 * accounting for CropBox offset and clockwise page rotation (0, 90, 180, 270).
 */
function mapVisualPoint(
  vx: number,
  vy: number,
  box: CropBox,
  rotation: number
): { x: number; y: number } {
  const rot = ((rotation % 360) + 360) % 360;
  switch (rot) {
    case 90:
      return { x: box.x + vy, y: box.y + vx };
    case 180:
      return { x: box.x + box.width - vx, y: box.y + vy };
    case 270:
      return { x: box.x + box.width - vy, y: box.y + box.height - vx };
    default:
      return { x: box.x + vx, y: box.y + box.height - vy };
  }
}

/**
 * Maps a visual rectangle (vx, vy, vw, vh) into raw PDF coordinates + rotation angle
 * for pdf-lib drawRectangle / drawImage.
 */
function mapVisualRect(
  vx: number,
  vy: number,
  vw: number,
  vh: number,
  box: CropBox,
  rotation: number
): { x: number; y: number; width: number; height: number; rotateDeg: number } {
  const rot = ((rotation % 360) + 360) % 360;
  const bl = mapVisualPoint(vx, vy + vh, box, rot);
  return {
    x: bl.x,
    y: bl.y,
    width: vw,
    height: vh,
    rotateDeg: rot,
  };
}

function getStandardFontKey(
  family: FontFamilyOption,
  bold: boolean,
  italic: boolean
): StandardFonts {
  if (family === 'TimesRoman') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'Courier') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

function canEncodeWinAnsi(font: PDFFont, text: string): boolean {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

async function rasterizeTextToPngBytes(
  el: TextElement,
  scale = 4
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4, Math.ceil(el.width * scale));
  canvas.height = Math.max(4, Math.ceil(el.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const cssFamily = getCssFontStack(el.fontFamily);
  ctx.font = `${el.italic ? 'italic ' : ''}${el.bold ? '700 ' : '400 '}${el.fontSize}px ${cssFamily}`;
  ctx.fillStyle = el.color;
  ctx.textBaseline = 'alphabetic';

  const scaleX = el.scaleX ?? 1;
  const lines = el.text.split('\n');
  const lineHeight = el.fontSize * 1.25;
  const baselineRatio = getCssBaselineOffsetRatio(el.fontFamily, el.bold, el.italic, 1.25);
  lines.forEach((line, i) => {
    const metrics = ctx.measureText(line);
    const visualW = metrics.width * scaleX;
    let drawX = 2;
    if (el.align === 'center') drawX = Math.max(0, (el.width - visualW) / 2);
    if (el.align === 'right') drawX = Math.max(0, el.width - visualW - 2);
    ctx.save();
    ctx.translate(drawX, 2 + baselineRatio * el.fontSize + i * lineHeight);
    if (scaleX !== 1) ctx.scale(scaleX, 1);
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))), 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function dataUrlToPngOrJpg(
  el: ImageElement
): Promise<{ bytes: Uint8Array; kind: 'png' | 'jpg' }> {
  if (el.mimeType === 'image/jpeg') {
    const res = await fetch(el.dataUrl);
    return { bytes: new Uint8Array(await res.arrayBuffer()), kind: 'jpg' };
  }
  if (el.mimeType === 'image/png') {
    const res = await fetch(el.dataUrl);
    return { bytes: new Uint8Array(await res.arrayBuffer()), kind: 'png' };
  }

  // Rasterize SVG at high resolution (4x) so it exports crisply as PNG
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load SVG image for export.'));
    image.src = el.dataUrl;
  });

  const scale = 4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(el.width * scale));
  canvas.height = Math.max(16, Math.round(el.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('SVG rasterization failed'))), 'image/png');
  });
  return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: 'png' };
}

function addUriLinkAnnotation(
  doc: PDFDocument,
  page: PDFPage,
  rect: [number, number, number, number],
  url: string,
  showBorder: boolean,
  colorHex: string
) {
  const cleanUrl = url.match(/^https?:\/\//i) || url.startsWith('mailto:') ? url : `https://${url}`;
  const linkColor = hexToRgb(colorHex);
  const borderWidth = showBorder ? 1 : 0;

  const linkAnnotDict = doc.context.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: rect,
    Border: [0, 0, borderWidth],
    C: showBorder ? [linkColor.red, linkColor.green, linkColor.blue] : [],
    A: {
      Type: 'Action',
      S: 'URI',
      URI: PDFString.of(cleanUrl),
    },
  });

  const linkRef = doc.context.register(linkAnnotDict);
  const existingAnnots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (existingAnnots) {
    existingAnnots.push(linkRef);
  } else {
    page.node.set(PDFName.of('Annots'), doc.context.obj([linkRef]));
  }
}

export async function exportEditedPdf(
  originalPdfBytes: Uint8Array | null,
  pages: PageModel[],
  elements: PdfElement[],
  onProgress?: (percent: number, message: string) => void
): Promise<Uint8Array> {
  onProgress?.(5, 'Initializing PDF compiler...');
  const outDoc = await PDFDocument.create();
  const srcDoc = originalPdfBytes ? await PDFDocument.load(originalPdfBytes) : null;

  const fontCache = new Map<StandardFonts, PDFFont>();
  const getFont = async (key: StandardFonts): Promise<PDFFont> => {
    const cached = fontCache.get(key);
    if (cached) return cached;
    const embedded = await outDoc.embedFont(key);
    fontCache.set(key, embedded);
    return embedded;
  };

  const form = outDoc.getForm();
  const totalPages = Math.max(1, pages.length);

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    const pageModel = pages[pageIdx];
    const progressPct = 10 + Math.round(((pageIdx + 1) / totalPages) * 82);
    onProgress?.(progressPct, `Rendering edits on page ${pageIdx + 1} of ${pages.length}...`);

    let targetPage: PDFPage;
    if (pageModel.sourcePageIndex !== null && srcDoc) {
      const [copied] = await outDoc.copyPages(srcDoc, [pageModel.sourcePageIndex]);
      copied.setRotation(degrees(pageModel.rotation));
      targetPage = outDoc.addPage(copied);
    } else {
      targetPage = outDoc.addPage([pageModel.baseWidthPt, pageModel.baseHeightPt]);
      if (pageModel.rotation !== 0) {
        targetPage.setRotation(degrees(pageModel.rotation));
      }
    }

    const cropBox = targetPage.getCropBox() || targetPage.getMediaBox();
    const pageElements = elements.filter((el) => el.pageId === pageModel.id);

    // Layer order: whiteout first, then highlights/markups, shapes, images, draws, forms, text, notes, links
    const layerOrder: Record<PdfElement['type'], number> = {
      whiteout: 1,
      highlight: 2,
      underline: 2,
      strike: 2,
      shape: 3,
      image: 4,
      draw: 5,
      'form-text': 6,
      'form-multiline': 6,
      'form-checkbox': 6,
      'form-radio': 6,
      'form-dropdown': 6,
      'form-signature': 6,
      text: 7,
      note: 8,
      link: 9,
    };

    const sorted = [...pageElements].sort((a, b) => {
      const layerDiff = (layerOrder[a.type] ?? 5) - (layerOrder[b.type] ?? 5);
      if (layerDiff !== 0) return layerDiff;
      if (a.type.startsWith('form-') && b.type.startsWith('form-')) {
        return ((a as FormElement).tabOrder ?? 999) - ((b as FormElement).tabOrder ?? 999);
      }
      return 0;
    });

    const radioGroupMap = new Map<string, ReturnType<typeof form.createRadioGroup>>();

    for (const el of sorted) {
      if (el.type === 'whiteout') {
        const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
        targetPage.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          rotate: degrees(rect.rotateDeg),
          color: hexToRgb(el.color),
          borderColor: el.borderColor ? hexToRgb(el.borderColor) : undefined,
          borderWidth: el.borderColor ? 0.5 : 0,
        });
      } else if (el.type === 'highlight') {
        const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
        targetPage.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          rotate: degrees(rect.rotateDeg),
          color: hexToRgb(el.color),
          opacity: el.opacity,
        });
      } else if (el.type === 'underline' || el.type === 'strike') {
        const lineY = el.type === 'underline' ? el.y + el.height - 1.5 : el.y + el.height / 2;
        const p1 = mapVisualPoint(el.x, lineY, cropBox, pageModel.rotation);
        const p2 = mapVisualPoint(el.x + el.width, lineY, cropBox, pageModel.rotation);
        targetPage.drawLine({
          start: p1,
          end: p2,
          thickness: Math.max(1.2, Math.min(3, el.height * 0.12)),
          color: hexToRgb(el.color),
          opacity: el.opacity,
        });
      } else if (el.type === 'shape') {
        const strokeColor = hexToRgb(el.strokeColor);
        const hasFill = el.fillColor && el.fillColor !== 'transparent';
        const fillColor = hasFill ? hexToRgb(el.fillColor) : undefined;

        if (el.shapeKind === 'rect') {
          const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
          targetPage.drawRectangle({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotate: degrees(rect.rotateDeg),
            borderColor: strokeColor,
            borderWidth: el.strokeWidth,
            color: fillColor,
            opacity: el.opacity,
            borderOpacity: el.opacity,
          });
        } else if (el.shapeKind === 'circle') {
          const center = mapVisualPoint(
            el.x + el.width / 2,
            el.y + el.height / 2,
            cropBox,
            pageModel.rotation
          );
          const rot = ((pageModel.rotation % 360) + 360) % 360;
          const xScale = rot === 90 || rot === 270 ? el.height / 2 : el.width / 2;
          const yScale = rot === 90 || rot === 270 ? el.width / 2 : el.height / 2;
          targetPage.drawEllipse({
            x: center.x,
            y: center.y,
            xScale: Math.max(1, xScale),
            yScale: Math.max(1, yScale),
            borderColor: strokeColor,
            borderWidth: el.strokeWidth,
            color: fillColor,
            opacity: el.opacity,
            borderOpacity: el.opacity,
          });
        } else {
          // line or arrow
          const vx1 = el.flipX ? el.x + el.width : el.x;
          const vy1 = el.flipY ? el.y + el.height : el.y;
          const vx2 = el.flipX ? el.x : el.x + el.width;
          const vy2 = el.flipY ? el.y : el.y + el.height;

          const p1 = mapVisualPoint(vx1, vy1, cropBox, pageModel.rotation);
          const p2 = mapVisualPoint(vx2, vy2, cropBox, pageModel.rotation);

          targetPage.drawLine({
            start: p1,
            end: p2,
            thickness: el.strokeWidth,
            color: strokeColor,
            opacity: el.opacity,
          });

          if (el.shapeKind === 'arrow') {
            const angle = Math.atan2(vy2 - vy1, vx2 - vx1);
            const headLen = Math.max(8, el.strokeWidth * 3.5);
            const leftWing = mapVisualPoint(
              vx2 - headLen * Math.cos(angle - Math.PI / 6),
              vy2 - headLen * Math.sin(angle - Math.PI / 6),
              cropBox,
              pageModel.rotation
            );
            const rightWing = mapVisualPoint(
              vx2 - headLen * Math.cos(angle + Math.PI / 6),
              vy2 - headLen * Math.sin(angle + Math.PI / 6),
              cropBox,
              pageModel.rotation
            );
            targetPage.drawLine({
              start: p2,
              end: leftWing,
              thickness: el.strokeWidth,
              color: strokeColor,
              opacity: el.opacity,
            });
            targetPage.drawLine({
              start: p2,
              end: rightWing,
              thickness: el.strokeWidth,
              color: strokeColor,
              opacity: el.opacity,
            });
          }
        }
      } else if (el.type === 'draw') {
        if (el.points.length >= 2) {
          const strokeColor = hexToRgb(el.color);
          for (let i = 1; i < el.points.length; i++) {
            const pA = mapVisualPoint(
              el.x + el.points[i - 1].x,
              el.y + el.points[i - 1].y,
              cropBox,
              pageModel.rotation
            );
            const pB = mapVisualPoint(
              el.x + el.points[i].x,
              el.y + el.points[i].y,
              cropBox,
              pageModel.rotation
            );
            targetPage.drawLine({
              start: pA,
              end: pB,
              thickness: el.strokeWidth,
              color: strokeColor,
              opacity: el.opacity,
            });
          }
        }
      } else if (el.type === 'image') {
        const { bytes, kind } = await dataUrlToPngOrJpg(el);
        const embeddedImg =
          kind === 'jpg' ? await outDoc.embedJpg(bytes) : await outDoc.embedPng(bytes);

        // Map center then handle combined rotation
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        const rad = (el.rotation * Math.PI) / 180;
        const dx = -el.width / 2;
        const dy = el.height / 2;
        // Visual bottom-left rotated around center by el.rotation clockwise
        const rotBlVx = cx + dx * Math.cos(rad) - dy * Math.sin(rad);
        const rotBlVy = cy + dx * Math.sin(rad) + dy * Math.cos(rad);
        const rawOrigin = mapVisualPoint(rotBlVx, rotBlVy, cropBox, pageModel.rotation);

        targetPage.drawImage(embeddedImg, {
          x: rawOrigin.x,
          y: rawOrigin.y,
          width: el.width,
          height: el.height,
          rotate: degrees(pageModel.rotation - el.rotation),
          opacity: el.opacity,
        });
      } else if (el.type === 'text') {
        if (el.coverMask) {
          const maskRect = mapVisualRect(
            el.coverMask.x,
            el.coverMask.y,
            el.coverMask.width,
            el.coverMask.height,
            cropBox,
            pageModel.rotation
          );
          targetPage.drawRectangle({
            x: maskRect.x,
            y: maskRect.y,
            width: maskRect.width,
            height: maskRect.height,
            rotate: degrees(maskRect.rotateDeg),
            color: hexToRgb(el.coverMask.color),
            borderWidth: 0,
          });
        }

        if (el.backgroundColor && el.backgroundColor !== 'transparent') {
          const bgRect = mapVisualRect(
            el.x,
            el.y,
            el.width,
            el.height,
            cropBox,
            pageModel.rotation
          );
          targetPage.drawRectangle({
            x: bgRect.x,
            y: bgRect.y,
            width: bgRect.width,
            height: bgRect.height,
            rotate: degrees(bgRect.rotateDeg),
            color: hexToRgb(el.backgroundColor),
            borderWidth: 0,
          });
        }

        const fontKey = getStandardFontKey(el.fontFamily, el.bold, el.italic);
        const font = await getFont(fontKey);

        if (canEncodeWinAnsi(font, el.text)) {
          const textColor = hexToRgb(el.color);
          const lines = el.text.split('\n');
          const lineHeight = el.fontSize * 1.25;
          const paddingX = 2;
          const topPad = 2;
          const baselineRatio = getCssBaselineOffsetRatio(el.fontFamily, el.bold, el.italic, 1.25);

          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (!line) continue;
            const rawPdfWidth = font.widthOfTextAtSize(line, el.fontSize);
            const canvasLineWidth =
              measureCssTextWidth(line, el.fontFamily, el.fontSize, el.bold, el.italic) *
              (el.scaleX ?? 1);
            let exportScaleX = 1;
            if (rawPdfWidth > 0 && canvasLineWidth > 0 && (el.scaleX !== undefined || el.originalWidthPt)) {
              const ratio = canvasLineWidth / rawPdfWidth;
              exportScaleX = Math.max(0.8, Math.min(1.2, ratio));
              if (Math.abs(exportScaleX - 1) < 0.015) exportScaleX = 1;
            }
            const textWidth = rawPdfWidth * exportScaleX;

            let vx = el.x + paddingX;
            if (el.align === 'center') {
              vx = el.x + Math.max(0, (el.width - textWidth) / 2);
            } else if (el.align === 'right') {
              vx = el.x + Math.max(0, el.width - textWidth - paddingX);
            }
            const vyBaseline = el.y + topPad + baselineRatio * el.fontSize + i * lineHeight;
            const pt = mapVisualPoint(vx, vyBaseline, cropBox, pageModel.rotation);

            if (exportScaleX !== 1) {
              targetPage.pushOperators(
                pushGraphicsState(),
                setCharacterSqueeze(Number((exportScaleX * 100).toFixed(2)))
              );
            }
            targetPage.drawText(line, {
              x: pt.x,
              y: pt.y,
              size: el.fontSize,
              font,
              color: textColor,
              rotate: degrees(pageModel.rotation),
            });
            if (exportScaleX !== 1) {
              targetPage.pushOperators(popGraphicsState());
            }
          }
        } else {
          // High-DPI fallback for non-WinAnsi characters (e.g. Unicode symbols, CJK, emoji)
          const pngBytes = await rasterizeTextToPngBytes(el, 4);
          const pngImg = await outDoc.embedPng(pngBytes);
          const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
          targetPage.drawImage(pngImg, {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotate: degrees(rect.rotateDeg),
          });
        }
      } else if (el.type === 'note') {
        const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
        const noteBg = hexToRgb(el.color);
        targetPage.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          rotate: degrees(rect.rotateDeg),
          color: noteBg,
          borderColor: rgb(0.75, 0.58, 0.12),
          borderWidth: 0.75,
        });
        if (el.text.trim()) {
          const font = await getFont(StandardFonts.Helvetica);
          const safeText = canEncodeWinAnsi(font, el.text) ? el.text : el.text.replace(/[^\x20-\x7E\n]/g, '?');
          const lines = safeText.split('\n').slice(0, 8);
          for (let i = 0; i < lines.length; i++) {
            const pt = mapVisualPoint(
              el.x + 8,
              el.y + 16 + i * 12,
              cropBox,
              pageModel.rotation
            );
            targetPage.drawText(lines[i], {
              x: pt.x,
              y: pt.y,
              size: 9.5,
              font,
              color: rgb(0.15, 0.15, 0.15),
              rotate: degrees(pageModel.rotation),
            });
          }
        }
      } else if (el.type === 'form-text' || el.type === 'form-multiline') {
        const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
        const uniqueName = `${el.fieldName || 'text_field'}_${el.id.slice(0, 6)}`;
        if (pageModel.rotation === 0) {
          const field = form.createTextField(uniqueName);
          if (el.type === 'form-multiline') field.enableMultiline();
          if (el.defaultValue) field.setText(el.defaultValue);
          field.addToPage(targetPage, {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            borderColor: hexToRgb(el.borderColor),
            borderWidth: 1,
            backgroundColor: hexToRgb(el.backgroundColor),
            textColor: hexToRgb(el.color),
          });
        } else {
          targetPage.drawRectangle({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotate: degrees(rect.rotateDeg),
            borderColor: hexToRgb(el.borderColor),
            borderWidth: 1,
            color: hexToRgb(el.backgroundColor),
          });
          if (el.defaultValue) {
            const font = await getFont(StandardFonts.Helvetica);
            const pt = mapVisualPoint(el.x + 5, el.y + el.fontSize + 4, cropBox, pageModel.rotation);
            targetPage.drawText(el.defaultValue, {
              x: pt.x,
              y: pt.y,
              size: el.fontSize,
              font,
              color: hexToRgb(el.color),
              rotate: degrees(pageModel.rotation),
            });
          }
        }
      } else if (el.type === 'form-dropdown') {
        const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
        const uniqueName = `${el.fieldName || 'dropdown'}_${el.id.slice(0, 6)}`;
        const opts = el.options && el.options.length > 0 ? el.options : ['Option 1', 'Option 2'];
        if (pageModel.rotation === 0) {
          const dd = form.createDropdown(uniqueName);
          dd.addOptions(opts);
          if (el.defaultValue && opts.includes(el.defaultValue)) {
            dd.select(el.defaultValue);
          } else {
            dd.select(opts[0]);
          }
          dd.addToPage(targetPage, {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            borderColor: hexToRgb(el.borderColor),
            borderWidth: 1,
            backgroundColor: hexToRgb(el.backgroundColor),
            textColor: hexToRgb(el.color),
          });
        } else {
          targetPage.drawRectangle({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotate: degrees(rect.rotateDeg),
            borderColor: hexToRgb(el.borderColor),
            borderWidth: 1,
            color: hexToRgb(el.backgroundColor),
          });
        }
      } else if (el.type === 'form-checkbox') {
        const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
        const uniqueName = `${el.fieldName || 'checkbox'}_${el.id.slice(0, 6)}`;
        if (pageModel.rotation === 0) {
          const cb = form.createCheckBox(uniqueName);
          if (el.checked) cb.check();
          cb.addToPage(targetPage, {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            borderColor: hexToRgb(el.borderColor),
            borderWidth: 1,
            backgroundColor: hexToRgb(el.backgroundColor),
            textColor: hexToRgb(el.color),
          });
        } else {
          targetPage.drawRectangle({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotate: degrees(rect.rotateDeg),
            borderColor: hexToRgb(el.borderColor),
            borderWidth: 1,
            color: hexToRgb(el.backgroundColor),
          });
          if (el.checked) {
            const p1 = mapVisualPoint(el.x + el.width * 0.22, el.y + el.height * 0.55, cropBox, pageModel.rotation);
            const p2 = mapVisualPoint(el.x + el.width * 0.44, el.y + el.height * 0.78, cropBox, pageModel.rotation);
            const p3 = mapVisualPoint(el.x + el.width * 0.8, el.y + el.height * 0.25, cropBox, pageModel.rotation);
            targetPage.drawLine({ start: p1, end: p2, thickness: 1.8, color: hexToRgb(el.color) });
            targetPage.drawLine({ start: p2, end: p3, thickness: 1.8, color: hexToRgb(el.color) });
          }
        }
      } else if (el.type === 'form-radio') {
        const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
        const groupName = `${pageModel.id.slice(0, 6)}_${el.fieldName || 'radio_group'}`;
        const optionVal = el.radioValue || el.id.slice(0, 6);
        if (pageModel.rotation === 0) {
          let rg = radioGroupMap.get(groupName);
          if (!rg) {
            rg = form.createRadioGroup(groupName);
            radioGroupMap.set(groupName, rg);
          }
          rg.addOptionToPage(optionVal, targetPage, {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            borderColor: hexToRgb(el.borderColor),
            borderWidth: 1,
            backgroundColor: hexToRgb(el.backgroundColor),
            textColor: hexToRgb(el.color),
          });
          if (el.checked) {
            rg.select(optionVal);
          }
        } else {
          const center = mapVisualPoint(el.x + el.width / 2, el.y + el.height / 2, cropBox, pageModel.rotation);
          const r = Math.max(4, Math.min(el.width, el.height) / 2);
          targetPage.drawEllipse({
            x: center.x,
            y: center.y,
            xScale: r,
            yScale: r,
            borderColor: hexToRgb(el.borderColor),
            borderWidth: 1,
            color: hexToRgb(el.backgroundColor),
          });
          if (el.checked) {
            targetPage.drawEllipse({
              x: center.x,
              y: center.y,
              xScale: r * 0.48,
              yScale: r * 0.48,
              color: hexToRgb(el.color),
            });
          }
        }
      } else if (el.type === 'form-signature') {
        const rect = mapVisualRect(el.x, el.y, el.width, el.height, cropBox, pageModel.rotation);
        targetPage.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          rotate: degrees(rect.rotateDeg),
          borderColor: hexToRgb(el.borderColor),
          borderWidth: 1,
          color: hexToRgb(el.backgroundColor),
          opacity: 0.9,
        });
        const font = await getFont(StandardFonts.Helvetica);
        const label = el.placeholder || 'Sign here';
        const pt = mapVisualPoint(el.x + 8, el.y + el.height / 2 + 3.5, cropBox, pageModel.rotation);
        targetPage.drawText(canEncodeWinAnsi(font, label) ? label : 'Sign here', {
          x: pt.x,
          y: pt.y,
          size: 9.5,
          font,
          color: rgb(0.45, 0.5, 0.58),
          rotate: degrees(pageModel.rotation),
        });
      } else if (el.type === 'link') {
        const p1 = mapVisualPoint(el.x, el.y, cropBox, pageModel.rotation);
        const p2 = mapVisualPoint(el.x + el.width, el.y + el.height, cropBox, pageModel.rotation);
        const minX = Math.min(p1.x, p2.x);
        const minY = Math.min(p1.y, p2.y);
        const maxX = Math.max(p1.x, p2.x);
        const maxY = Math.max(p1.y, p2.y);

        if (el.label.trim()) {
          const font = await getFont(StandardFonts.Helvetica);
          const safeLabel = canEncodeWinAnsi(font, el.label) ? el.label : el.url;
          const pt = mapVisualPoint(el.x + 2, el.y + 13, cropBox, pageModel.rotation);
          targetPage.drawText(safeLabel, {
            x: pt.x,
            y: pt.y,
            size: 11,
            font,
            color: hexToRgb(el.color),
            rotate: degrees(pageModel.rotation),
          });
        }
        if (el.url.trim()) {
          addUriLinkAnnotation(
            outDoc,
            targetPage,
            [minX, minY, maxX, maxY],
            el.url,
            el.showBorder,
            el.color
          );
        }
      }
    }
  }

  onProgress?.(95, 'Finalizing PDF stream...');
  const finalBytes = await outDoc.save({ useObjectStreams: false });
  onProgress?.(100, 'Export complete');
  return finalBytes;
}
