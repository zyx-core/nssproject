import { Injectable, inject } from '@angular/core';
import { MimeType, TemplateHandler } from 'easy-template-x';
import JSZip from 'jszip';
import { ActivityReport } from '../models/nss.models';
import { ReportService } from './report.service';
import { StorageService } from './storage.service';
import { TemplateService } from './template.service';

export interface ExportOptions {
  includeHighlights: boolean;
  includePhotos: boolean;
  includeMetadata: boolean;
}

@Injectable({ providedIn: 'root' })
export class DocxGeneratorService {
  private readonly storage = inject(StorageService);
  private readonly reportService = inject(ReportService);
  private readonly templateService = inject(TemplateService);

  formatDateDDMMYYYY(isoDate: string): string {
    const parts = (isoDate || '').split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  buildReportFileName(report: ActivityReport): string {
    const safeTitle =
      (report.title || 'report')
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 50) || 'report';
    return `${report.activityDate}_${safeTitle}_${report.reportId}.docx`;
  }

  private detectMimeType(contentType?: string, fileName?: string): MimeType {
    const isPng =
      contentType?.toLowerCase().includes('png') ||
      fileName?.toLowerCase().endsWith('.png');
    return isPng ? MimeType.Png : MimeType.Jpeg;
  }

  async generateReportBlob(
    report: ActivityReport,
    options: ExportOptions = {
      includeHighlights: true,
      includePhotos: true,
      includeMetadata: true,
    },
  ): Promise<Blob> {
    const [photos, activeTemplate] = await Promise.all([
      options.includePhotos ? this.reportService.listPhotos(report.reportId) : Promise.resolve([]),
      this.templateService.getActiveReportTemplate(report.unitId),
    ]);

    const templateBuffer = await this.templateService.fetchTemplateBytes(
      activeTemplate?.storagePath,
    );

    const imageEntries = await Promise.all(
      photos.map(async (photo) => {
        const bytes = await this.reportService.getStorageBytes(photo.storagePath);
        return {
          _type: 'image' as const,
          source: bytes,
          format: this.detectMimeType(photo.contentType, photo.fileName),
          width: 240,
          height: 170,
          altText: photo.fileName,
        };
      }),
    );

    // Pair photos into 2-column rows for a 2x2 grid
    const photoRows: Array<{ left: unknown; right: unknown }> = [];
    for (let i = 0; i < imageEntries.length; i += 2) {
      photoRows.push({
        left: imageEntries[i],
        right: imageEntries[i + 1] ?? '',
      });
    }

    // Attendance sheet photo is ALWAYS included as Page 2
    let attendanceSheetPhoto: unknown = 'No attendance sheet photo attached.';
    if (report.attendanceSheet?.storagePath) {
      const sheetBytes = await this.reportService.getStorageBytes(
        report.attendanceSheet.storagePath,
      );
      attendanceSheetPhoto = {
        _type: 'image' as const,
        source: sheetBytes,
        format: this.detectMimeType(
          report.attendanceSheet.contentType,
          report.attendanceSheet.fileName,
        ),
        width: 480,
        height: 620,
        altText: report.attendanceSheet.fileName,
      };
    }

    const handler = new TemplateHandler({
      delimiters: {
        tagStart: '{{',
        tagEnd: '}}',
        containerTagOpen: '#',
        containerTagClose: '/',
      },
    });

    const data: Record<string, unknown> = {
      date: options.includeMetadata ? this.formatDateDDMMYYYY(report.activityDate) : '',
      duration: options.includeMetadata ? report.duration || '' : '',
      program: options.includeMetadata ? report.title || '' : '',
      volunteersParticipated: options.includeMetadata ? report.participants || 0 : '',
      place: options.includeMetadata ? report.place || '' : '',
      highlightsOfProgram: options.includeHighlights
        ? report.summary || report.notes || ''
        : '',
      photos: imageEntries.map((img, i) => ({ index: i + 1, image: img })),
      photoRows,
      attendanceSheetPhoto: report.attendanceSheet?.storagePath ? attendanceSheetPhoto : '',
    };

    const rawOutput = await handler.process(templateBuffer, data as never);
    const cleaned = await this.stripUnreplacedPlaceholders(rawOutput);
    return new Blob([cleaned], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }

  private async stripUnreplacedPlaceholders(docxBytes: ArrayBuffer | Uint8Array): Promise<ArrayBuffer> {
    const zip = await JSZip.loadAsync(docxBytes);
    const xmlPaths = Object.keys(zip.files).filter(
      (name) => name.startsWith('word/') && name.endsWith('.xml'),
    );
    const tagPattern = /\{\{[^}]*\}\}/g;

    for (const path of xmlPaths) {
      const content = await zip.file(path)!.async('string');
      if (tagPattern.test(content)) {
        zip.file(path, content.replace(tagPattern, ''));
      }
    }

    return zip.generateAsync({ type: 'arraybuffer' });
  }

  async downloadSingleReport(report: ActivityReport, cacheToStorage = true): Promise<void> {
    const blob = await this.generateReportBlob(report);
    const fileName = this.buildReportFileName(report);
    this.triggerBrowserDownload(blob, fileName);

    if (cacheToStorage) {
      try {
        const storagePath = `units/${report.unitId}/reports/${report.reportId}/generated/${fileName}`;
        await this.storage.uploadFile(
          storagePath,
          blob,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'generated',
        );
        await this.reportService.updateReport(report.reportId, { generatedDocPath: storagePath });
      } catch {
        // Non-blocking
      }
    }
  }

  async downloadFilteredZip(
    reports: ActivityReport[],
    fromDate: string,
    toDate: string,
    options?: ExportOptions,
  ): Promise<void> {
    const zip = new JSZip();

    for (const report of reports) {
      if (fromDate && report.activityDate < fromDate) continue;
      if (toDate && report.activityDate > toDate) continue;
      const blob = await this.generateReportBlob(report, options);
      zip.file(this.buildReportFileName(report), blob);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const rangeLabel = fromDate && toDate ? `${fromDate}_to_${toDate}` : 'all';
    this.triggerBrowserDownload(zipBlob, `NSS_Reports_${rangeLabel}.zip`);
  }

  private triggerBrowserDownload(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
