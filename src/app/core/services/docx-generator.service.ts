import { Injectable, inject } from '@angular/core';
import { ref as storageRef, uploadBytes } from 'firebase/storage';
import { MimeType, TemplateHandler } from 'easy-template-x';
import JSZip from 'jszip';
import { FirebaseService } from '../firebase.service';
import { ActivityReport, AttendanceRecord, ReportPhoto } from '../models/nss.models';
import { ReportService } from './report.service';
import { TemplateService } from './template.service';

@Injectable({ providedIn: 'root' })
export class DocxGeneratorService {
  private readonly fb = inject(FirebaseService);
  private readonly reportService = inject(ReportService);
  private readonly templateService = inject(TemplateService);

  formatDateDDMMYYYY(isoDate: string): string {
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  buildReportFileName(report: ActivityReport): string {
    const safeTitle = (report.title || 'report')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50) || 'report';
    return `${report.activityDate}_${safeTitle}_${report.reportId}.docx`;
  }

  async generateReportBlob(report: ActivityReport): Promise<Blob> {
    const [photos, attendance, activeTemplate] = await Promise.all([
      this.reportService.listPhotos(report.reportId),
      this.reportService.listAttendance(report.reportId),
      this.templateService.getActiveReportTemplate(report.unitId),
    ]);

    const templateBuffer = await this.templateService.fetchTemplateBytes(
      activeTemplate?.storagePath,
    );

    const presentRecords = attendance.filter((a) => a.present === true);
    const absentRecords = attendance.filter((a) => a.present === false);
    const presentCount = presentRecords.length;
    const absentCount = absentRecords.length;

    const imageEntries = await Promise.all(
      photos.map(async (photo) => {
        const bytes = await this.reportService.getPhotoBytes(photo.storagePath);
        const isPng =
          photo.contentType?.toLowerCase().includes('png') ||
          photo.fileName.toLowerCase().endsWith('.png');
        return {
          _type: 'image' as const,
          source: new Uint8Array(bytes),
          format: isPng ? MimeType.Png : MimeType.Jpeg,
          width: 240,
          height: 170,
          altText: photo.fileName,
        };
      }),
    );

    // Pair photos into 2-column rows for a 2x2 grid in DOCX tables
    const photoRows: Array<{ left: unknown; right: unknown }> = [];
    for (let i = 0; i < imageEntries.length; i += 2) {
      photoRows.push({
        left: imageEntries[i],
        right: imageEntries[i + 1] ?? '',
      });
    }

    const attendanceText =
      attendance.length === 0
        ? 'No attendance records.'
        : attendance
            .map(
              (a, idx) =>
                `${idx + 1}. ${a.rollNo} - ${a.name} (${a.class || '-'}) : ${
                  a.present === true ? 'Present' : a.present === false ? 'Absent' : 'Unmarked'
                }`,
            )
            .join('\n');

    const highlights = [report.summary, report.outcomes ? `\nOutcomes:\n${report.outcomes}` : '']
      .filter(Boolean)
      .join('\n');

    const handler = new TemplateHandler({
      delimiters: {
        tagStart: '{{',
        tagEnd: '}}',
        containerTagOpen: '#',
        containerTagClose: '/',
      },
    });

    const data: Record<string, unknown> = {
      title: report.title,
      activityDate: this.formatDateDDMMYYYY(report.activityDate),
      place: report.place || '-',
      participants: presentCount || report.participants || 0,
      hours: `${report.hours} hrs`,
      summary: highlights || report.summary || '-',
      outcomes: report.outcomes || '-',
      presentCount,
      absentCount,
      attendance: attendanceText,
      photos: imageEntries.map((img, i) => ({ index: i + 1, image: img })),
      photoRows,
    };

    const output = await handler.process(templateBuffer, data as never);
    return new Blob([output], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }

  async downloadSingleReport(report: ActivityReport, cacheToStorage = true): Promise<void> {
    const blob = await this.generateReportBlob(report);
    const fileName = this.buildReportFileName(report);
    this.triggerBrowserDownload(blob, fileName);

    if (cacheToStorage) {
      try {
        const storagePath = `units/${report.unitId}/reports/${report.reportId}/generated/${fileName}`;
        await uploadBytes(storageRef(this.fb.storage, storagePath), blob, {
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });
        await this.reportService.updateReport(report.reportId, { generatedDocPath: storagePath });
      } catch {
        // Non-blocking: user already received the generated DOCX
      }
    }
  }

  async downloadDateRangeZip(
    reports: ActivityReport[],
    fromDate: string,
    toDate: string,
  ): Promise<void> {
    const zip = new JSZip();

    for (const report of reports) {
      if (report.activityDate < fromDate || report.activityDate > toDate) {
        continue;
      }
      const blob = await this.generateReportBlob(report);
      const fileName = this.buildReportFileName(report);
      zip.file(fileName, blob);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    this.triggerBrowserDownload(zipBlob, `NSS_Reports_${fromDate}_to_${toDate}.zip`);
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
