import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

/**
 * Generates a clean multi-page sample invoice/agreement PDF using pdf-lib
 * so users can test text replacement, whiteout, signatures, forms, and annotations immediately.
 */
export async function generateSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  // Page 1: Service Statement / Invoice
  const p1 = doc.addPage([612, 792]); // US Letter
  const { height: h1 } = p1.getSize();

  // Header band
  p1.drawRectangle({
    x: 48,
    y: h1 - 108,
    width: 516,
    height: 60,
    color: rgb(0.965, 0.972, 0.984),
    borderColor: rgb(0.86, 0.89, 0.94),
    borderWidth: 1,
  });

  p1.drawText('NORTHSTAR CONSULTING GROUP', {
    x: 64,
    y: h1 - 74,
    size: 16,
    font: helveticaBold,
    color: rgb(0.08, 0.12, 0.2),
  });

  p1.drawText('Statement & Service Summary', {
    x: 64,
    y: h1 - 94,
    size: 10,
    font: helvetica,
    color: rgb(0.38, 0.44, 0.54),
  });

  p1.drawText('INV-2026-0419', {
    x: 446,
    y: h1 - 74,
    size: 12,
    font: mono,
    color: rgb(0.11, 0.35, 0.78),
  });

  p1.drawText('Date: December 07, 2026', {
    x: 422,
    y: h1 - 92,
    size: 9.5,
    font: helvetica,
    color: rgb(0.38, 0.44, 0.54),
  });

  // Client metadata columns
  p1.drawText('PREPARED FOR', {
    x: 48,
    y: h1 - 146,
    size: 8.5,
    font: helveticaBold,
    color: rgb(0.45, 0.5, 0.58),
  });
  p1.drawText('Clara Vance', {
    x: 48,
    y: h1 - 164,
    size: 12,
    font: helveticaBold,
    color: rgb(0.09, 0.12, 0.18),
  });
  p1.drawText('VP of Operations, Meridian Labs', {
    x: 48,
    y: h1 - 180,
    size: 10,
    font: helvetica,
    color: rgb(0.28, 0.33, 0.42),
  });
  p1.drawText('420 Market Street, Suite 900, San Francisco, CA', {
    x: 48,
    y: h1 - 196,
    size: 10,
    font: helvetica,
    color: rgb(0.28, 0.33, 0.42),
  });

  p1.drawText('ACCOUNT REFERENCE', {
    x: 370,
    y: h1 - 146,
    size: 8.5,
    font: helveticaBold,
    color: rgb(0.45, 0.5, 0.58),
  });
  p1.drawText('Client ID: ML-88412', {
    x: 370,
    y: h1 - 164,
    size: 10.5,
    font: mono,
    color: rgb(0.09, 0.12, 0.18),
  });
  p1.drawText('Terms: Net 30 Days', {
    x: 370,
    y: h1 - 180,
    size: 10,
    font: helvetica,
    color: rgb(0.28, 0.33, 0.42),
  });
  p1.drawText('Status: Pending Approval', {
    x: 370,
    y: h1 - 196,
    size: 10,
    font: helvetica,
    color: rgb(0.28, 0.33, 0.42),
  });

  // Table header
  const tableTop = h1 - 245;
  p1.drawRectangle({
    x: 48,
    y: tableTop - 24,
    width: 516,
    height: 24,
    color: rgb(0.11, 0.16, 0.25),
  });
  p1.drawText('Deliverable Description', {
    x: 60,
    y: tableTop - 16,
    size: 9.5,
    font: helveticaBold,
    color: rgb(1, 1, 1),
  });
  p1.drawText('Hours', {
    x: 365,
    y: tableTop - 16,
    size: 9.5,
    font: helveticaBold,
    color: rgb(1, 1, 1),
  });
  p1.drawText('Rate', {
    x: 430,
    y: tableTop - 16,
    size: 9.5,
    font: helveticaBold,
    color: rgb(1, 1, 1),
  });
  p1.drawText('Amount', {
    x: 502,
    y: tableTop - 16,
    size: 9.5,
    font: helveticaBold,
    color: rgb(1, 1, 1),
  });

  const rows = [
    ['Q4 Infrastructure Architecture Review', '24.0', '$185.00', '$4,440.00'],
    ['Compliance & Security Audit Workshop', '16.0', '$210.00', '$3,360.00'],
    ['Telemetry Pipeline Migration Support', '18.5', '$185.00', '$3,422.50'],
    ['Executive Summary & Handoff Playbook', '8.0', '$160.00', '$1,280.00'],
  ];

  rows.forEach((row, idx) => {
    const rowY = tableTop - 24 - (idx + 1) * 32;
    p1.drawRectangle({
      x: 48,
      y: rowY,
      width: 516,
      height: 32,
      color: idx % 2 === 1 ? rgb(0.975, 0.98, 0.99) : rgb(1, 1, 1),
      borderColor: rgb(0.89, 0.91, 0.95),
      borderWidth: 0.75,
    });
    p1.drawText(row[0], {
      x: 60,
      y: rowY + 11,
      size: 10,
      font: helvetica,
      color: rgb(0.12, 0.16, 0.23),
    });
    p1.drawText(row[1], {
      x: 368,
      y: rowY + 11,
      size: 10,
      font: mono,
      color: rgb(0.12, 0.16, 0.23),
    });
    p1.drawText(row[2], {
      x: 424,
      y: rowY + 11,
      size: 10,
      font: mono,
      color: rgb(0.12, 0.16, 0.23),
    });
    p1.drawText(row[3], {
      x: 492,
      y: rowY + 11,
      size: 10,
      font: mono,
      color: rgb(0.12, 0.16, 0.23),
    });
  });

  const totalY = tableTop - 24 - 4 * 32 - 42;
  p1.drawText('Total Balance Due:', {
    x: 375,
    y: totalY,
    size: 11,
    font: helveticaBold,
    color: rgb(0.12, 0.16, 0.23),
  });
  p1.drawText('$12,502.50', {
    x: 484,
    y: totalY,
    size: 13,
    font: helveticaBold,
    color: rgb(0.09, 0.33, 0.75),
  });

  // Authorization section at bottom
  p1.drawLine({
    start: { x: 48, y: 175 },
    end: { x: 564, y: 175 },
    thickness: 0.75,
    color: rgb(0.84, 0.87, 0.92),
  });

  p1.drawText('Authorization & Sign-off', {
    x: 48,
    y: 150,
    size: 11,
    font: helveticaBold,
    color: rgb(0.12, 0.16, 0.23),
  });

  p1.drawText(
    'Click any existing text field above to edit or whiteout, or place signatures, checkboxes, and notes below.',
    {
      x: 48,
      y: 132,
      size: 9.5,
      font: helvetica,
      color: rgb(0.4, 0.45, 0.53),
    }
  );

  p1.drawLine({
    start: { x: 48, y: 80 },
    end: { x: 260, y: 80 },
    thickness: 1,
    color: rgb(0.55, 0.6, 0.68),
  });
  p1.drawText('Authorized Signature', {
    x: 48,
    y: 66,
    size: 8.5,
    font: helvetica,
    color: rgb(0.45, 0.5, 0.58),
  });

  p1.drawLine({
    start: { x: 340, y: 80 },
    end: { x: 520, y: 80 },
    thickness: 1,
    color: rgb(0.55, 0.6, 0.68),
  });
  p1.drawText('Approval Date', {
    x: 340,
    y: 66,
    size: 8.5,
    font: helvetica,
    color: rgb(0.45, 0.5, 0.58),
  });

  // Page 2: Project Notes & Checklist
  const p2 = doc.addPage([612, 792]);
  const { height: h2 } = p2.getSize();

  p2.drawText('Engagement Notes & Verification Checklist', {
    x: 48,
    y: h2 - 68,
    size: 16,
    font: helveticaBold,
    color: rgb(0.09, 0.12, 0.18),
  });

  p2.drawText('Page 2 · Reference Document', {
    x: 48,
    y: h2 - 86,
    size: 9.5,
    font: helvetica,
    color: rgb(0.45, 0.5, 0.58),
  });

  const notes = [
    '1. Confirm final billing contact details and department cost center code.',
    '2. Verify delivery sign-off on all four architectural workstreams.',
    '3. Attach compliance certificate or add review comments directly on this page.',
    '4. Export high-resolution PDF via Apply Changes when ready for distribution.',
  ];

  notes.forEach((line, idx) => {
    p2.drawText(line, {
      x: 48,
      y: h2 - 135 - idx * 28,
      size: 11,
      font: helvetica,
      color: rgb(0.18, 0.22, 0.3),
    });
  });

  return await doc.save();
}
