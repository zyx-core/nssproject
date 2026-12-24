import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';

const outDir = path.resolve('public', 'templates');
fs.mkdirSync(outDir, { recursive: true });

const cellBorders = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
};

const cellMargins = { top: 100, bottom: 100, left: 140, right: 140 };
const FONT = 'Times New Roman';

function textPara(text, { bold = false, align = AlignmentType.LEFT, size = 22 } = {}) {
  return new Paragraph({
    alignment: align,
    children: [new TextRun({ text, bold, font: FONT, size })],
  });
}

const doc = new Document({
  sections: [
    {
      properties: {
        page: {
          margin: { top: 720, bottom: 720, left: 860, right: 860 },
        },
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 },
          children: [
            new TextRun({
              text: 'REPORTS OF CAMPUS ACTIVITIES',
              bold: true,
              font: FONT,
              size: 30,
              color: '000000',
            }),
          ],
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 22, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('Date', { align: AlignmentType.CENTER })],
                }),
                new TableCell({
                  width: { size: 21, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('{{date}}', { align: AlignmentType.CENTER })],
                }),
                new TableCell({
                  width: { size: 17, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('Duration', { align: AlignmentType.CENTER })],
                }),
                new TableCell({
                  width: { size: 12, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('{{duration}}', { align: AlignmentType.CENTER })],
                }),
                new TableCell({
                  width: { size: 28, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    textPara('No of volunteers Participated: {{volunteersParticipated}}', {
                      align: AlignmentType.CENTER,
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 22, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('Program', { align: AlignmentType.CENTER })],
                }),
                new TableCell({
                  columnSpan: 4,
                  width: { size: 78, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('{{program}}')],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 22, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('Place', { align: AlignmentType.CENTER })],
                }),
                new TableCell({
                  columnSpan: 4,
                  width: { size: 78, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('{{place}}')],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 22, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: { top: 240, bottom: 240, left: 140, right: 140 },
                  verticalAlign: VerticalAlign.CENTER,
                  children: [textPara('Highlights of program', { align: AlignmentType.CENTER })],
                }),
                new TableCell({
                  columnSpan: 4,
                  width: { size: 78, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: { top: 180, bottom: 180, left: 180, right: 180 },
                  children: [textPara('{{highlightsOfProgram}}')],
                }),
              ],
            }),
          ],
        }),
        new Paragraph({ spacing: { before: 160, after: 80 } }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 2,
                  borders: {
                    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  },
                  children: [new Paragraph('{{#photoRows}}')],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [new Paragraph({ alignment: AlignmentType.CENTER, text: '{{left}}' })],
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  margins: cellMargins,
                  verticalAlign: VerticalAlign.CENTER,
                  children: [new Paragraph({ alignment: AlignmentType.CENTER, text: '{{right}}' })],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 2,
                  borders: {
                    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  },
                  children: [new Paragraph('{{/photoRows}}')],
                }),
              ],
            }),
          ],
        }),
        // Page 2: Always-attached Signed Attendance Sheet
        new Paragraph({ children: [new PageBreak()] }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 160 },
          children: [
            new TextRun({
              text: 'SIGNED ATTENDANCE SHEET',
              bold: true,
              font: FONT,
              size: 26,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: '{{attendanceSheetPhoto}}', font: FONT, size: 22 })],
        }),
      ],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
const outPath = path.join(outDir, 'nss-day-report-sample.docx');
fs.writeFileSync(outPath, buffer);
console.log('Generated sample template:', outPath);
