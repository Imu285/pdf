export type ToolType =
  | 'select'
  | 'text'
  | 'whiteout'
  | 'annotate-highlight'
  | 'annotate-underline'
  | 'annotate-strike'
  | 'annotate-draw'
  | 'annotate-freehand-highlight'
  | 'annotate-note'
  | 'shape-rect'
  | 'shape-circle'
  | 'shape-line'
  | 'shape-arrow'
  | 'image'
  | 'delete-image'
  | 'stamp-check'
  | 'stamp-cross'
  | 'stamp-dot'
  | 'form-text'
  | 'form-multiline'
  | 'form-checkbox'
  | 'form-radio'
  | 'form-dropdown'
  | 'form-signature'
  | 'link';

export type FontFamilyOption = 'Helvetica' | 'TimesRoman' | 'Courier';

export interface PageModel {
  id: string;
  /** Original 0-based page index in the uploaded PDF, or null if blank page inserted */
  sourcePageIndex: number | null;
  /** Visual clockwise rotation in degrees (0, 90, 180, 270) */
  rotation: number;
  /** Current visual width in PDF points (72 DPI) */
  widthPt: number;
  /** Current visual height in PDF points (72 DPI) */
  heightPt: number;
  /** Unrotated width in PDF points */
  baseWidthPt: number;
  /** Unrotated height in PDF points */
  baseHeightPt: number;
}

export interface DetectedTextSpan {
  id: string;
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

interface BaseElement {
  id: string;
  pageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextOriginalStyle {
  fontFamily: FontFamilyOption;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  color: string;
  scaleX?: number;
}

export interface TextCoverMask {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  fontFamily: FontFamilyOption;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  color: string;
  align: 'left' | 'center' | 'right';
  /** Horizontal scale factor (0.85-1.15) to match original PDF span width/proportions */
  scaleX?: number;
  /** Original text and width of replaced PDF span for proportion fitting */
  originalText?: string;
  originalWidthPt?: number;
  /** Optional explicit background fill behind text ('transparent' by default) */
  backgroundColor?: string;
  /** Tight mask strictly covering the original replaced PDF characters */
  coverMask?: TextCoverMask;
  /** Original detected style from the PDF span when editing existing text */
  originalStyle?: TextOriginalStyle;
  /** Explicit user override flags so re-renders/zoom/export never overwrite custom styling */
  hasCustomColor?: boolean;
  hasCustomFont?: boolean;
  hasCustomStyle?: boolean;
  /** Optional linked whiteout ID created during click-to-replace */
  linkedWhiteoutId?: string;
}

export interface WhiteoutElement extends BaseElement {
  type: 'whiteout';
  color: string;
  borderColor?: string;
}

export interface MarkupElement extends BaseElement {
  type: 'highlight' | 'underline' | 'strike';
  color: string;
  opacity: number;
}

export interface DrawElement extends BaseElement {
  type: 'draw';
  /** Points relative to (x, y) in PDF points */
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeWidth: number;
  opacity: number;
  isHighlighter?: boolean;
}

export interface NoteElement extends BaseElement {
  type: 'note';
  text: string;
  color: string;
  isOpen?: boolean;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shapeKind: 'rect' | 'circle' | 'line' | 'arrow';
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  opacity: number;
  /** For line/arrow: normalized start & end inside bounding box (0 or 1) */
  flipX?: boolean;
  flipY?: boolean;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/svg+xml';
  rotation: number;
  lockAspectRatio: boolean;
  aspectRatio: number;
  opacity: number;
}

export interface FormElement extends BaseElement {
  type:
    | 'form-text'
    | 'form-multiline'
    | 'form-checkbox'
    | 'form-radio'
    | 'form-dropdown'
    | 'form-signature';
  fieldName: string;
  placeholder: string;
  defaultValue: string;
  checked: boolean;
  options?: string[];
  radioValue?: string;
  tabOrder?: number;
  fontSize: number;
  color: string;
  borderColor: string;
  backgroundColor: string;
}

export interface SavedSignature {
  id: string;
  label: string;
  dataUrl: string;
  aspectRatio: number;
}

export interface SavedStamp {
  id: string;
  label: string;
  color: string;
  dataUrl: string;
  aspectRatio: number;
}

export interface LinkElement extends BaseElement {
  type: 'link';
  url: string;
  label: string;
  showBorder: boolean;
  color: string;
}

export type PdfElement =
  | TextElement
  | WhiteoutElement
  | MarkupElement
  | DrawElement
  | NoteElement
  | ShapeElement
  | ImageElement
  | FormElement
  | LinkElement;

export interface DocumentSnapshot {
  pages: PageModel[];
  elements: PdfElement[];
}

export interface SnapGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
}

export interface DefaultToolSettings {
  fontFamily: FontFamilyOption;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  textColor: string;
  whiteoutColor: string;
  highlightColor: string;
  underlineColor: string;
  strikeColor: string;
  freehandHighlightColor: string;
  drawColor: string;
  drawWidth: number;
  shapeStrokeColor: string;
  shapeFillColor: string;
  shapeStrokeWidth: number;
  noteColor: string;
}
