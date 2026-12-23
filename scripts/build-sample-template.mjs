import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const outDir = path.resolve('public', 'templates');
fs.mkdirSync(outDir, { recursive: true });

const cellBorders = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '334155' },
};

function metaRow(label, placeholder) {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 35, type: WidthType.PERCENTAGE },
        borders: cellBorders,
        children: [
          new Paragraph({
            children: [new TextRun({ text: label, bold: true, size: 22 })],
          }),
        ],
      }),
      new TableCell({
        width: { size: 65, type: WidthType.PERCENTAGE },
        borders: cellBorders,
        children: [
          new Paragraph({
            children: [new TextRun({ text: placeholder, size: 22 })],
          }),
        ],
      }),
    ],
  });
}

const doc = new Document({
  sections: [
    {
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 240 },
          children: [
            new TextRun({
              text: 'REPORTS OF CAMPUS ACTIVITIES',
              bold: true,
              size: 28,
              color: '1E3A8A',
            }),
          ],
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            metaRow('Date', '{{activityDate}}'),
            metaRow('Duration', '{{hours}}'),
            metaRow('No. of Volunteers Participated', '{{participants}}'),
            metaRow('Program', '{{title}}'),
            metaRow('Place', '{{place}}'),
          ],
        }),
        new Paragraph({
          spacing: { before: 280, after: 120 },
          children: [new TextRun({ text: 'Highlights of Program', bold: true, size: 24 })],
        }),
        new Paragraph({
          spacing: { after: 180 },
          children: [new TextRun({ text: '{{summary}}', size: 22 })],
        }),
        new Paragraph({
          spacing: { before: 120, after: 120 },
          children: [new TextRun({ text: 'Outcomes', bold: true, size: 24 })],
        }),
        new Paragraph({
          spacing: { after: 240 },
          children: [new TextRun({ text: '{{outcomes}}', size: 22 })],
        }),
        new Paragraph({
          spacing: { before: 160, after: 120 },
          children: [new TextRun({ text: 'Photographs', bold: true, size: 24 })],
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  children: [new Paragraph('{{#photoRows}}')],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  children: [new Paragraph({ alignment: AlignmentType.CENTER, text: '{{left}}' })],
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  children: [new Paragraph({ alignment: AlignmentType.CENTER, text: '{{right}}' })],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  borders: cellBorders,
                  children: [new Paragraph('{{/photoRows}}')],
                }),
              ],
            }),
          ],
        }),
        new Paragraph({
          spacing: { before: 280, after: 120 },
          children: [
            new TextRun({
              text: 'Attendance (Present: {{presentCount}} | Absent: {{absentCount}})',
              bold: true,
              size: 24,
            }),
          ],
        }),
        new Paragraph({
          children: [new TextRun({ text: '{{attendance}}', size: 20 })],
        }),
      ],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
const outPath = path.join(outDir, 'nss-day-report-sample.docx');
fs.writeFileSync(outPath, buffer);
console.log('Generated sample template:', outPath);
