import { TestBed } from '@angular/core/testing';
import { ActivityReport } from '../models/nss.models';
import { DocxGeneratorService } from './docx-generator.service';

describe('NSS Core Services', () => {
  let docxService: DocxGeneratorService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    docxService = TestBed.inject(DocxGeneratorService);
  });

  it('should format ISO date to DD/MM/YYYY and build ZIP-safe DOCX filenames', () => {
    expect(docxService.formatDateDDMMYYYY('2026-09-24')).toBe('24/09/2026');

    const mockReport: ActivityReport = {
      reportId: 'rep123',
      unitId: 'unit1',
      createdBy: 'u1',
      activityDate: '2026-09-24',
      duration: '2 hrs',
      title: 'NSS Day Celebration!',
      place: 'Main Hall',
      participants: 50,
      notes: '',
      summary: '',
      attendanceSheet: null,
      status: 'Draft',
      createdAt: '',
      updatedAt: '',
    };

    expect(docxService.buildReportFileName(mockReport)).toBe(
      '2026-09-24_NSS_Day_Celebration_rep123.docx',
    );
  });
});
