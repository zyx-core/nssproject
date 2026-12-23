import { TestBed } from '@angular/core/testing';
import { ActivityReport } from '../models/nss.models';
import { DocxGeneratorService } from './docx-generator.service';
import { StudentService } from './student.service';

describe('NSS Core Services', () => {
  let studentService: StudentService;
  let docxService: DocxGeneratorService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    studentService = TestBed.inject(StudentService);
    docxService = TestBed.inject(DocxGeneratorService);
  });

  it('should parse valid CSV rows and reject duplicate roll numbers', () => {
    const csv = [
      'rollNo,name,class,batch',
      'NSS01,Ananya Menon,S5 CSE,2024-2027',
      'NSS02,Rahul Nair,S5 ECE,2024-2027',
      'NSS01,Duplicate Student,S5 CSE,2024-2027',
      ',Missing Roll,S5 CSE,2024-2027',
    ].join('\n');

    const res = studentService.parseCsv(csv, new Set(['nss99']));
    expect(res.valid.length).toBe(2);
    expect(res.errors.length).toBe(2);
    expect(res.valid[0].rollNo).toBe('NSS01');
    expect(res.valid[1].name).toBe('Rahul Nair');
  });

  it('should format ISO date to DD/MM/YYYY and build ZIP-safe DOCX filenames', () => {
    expect(docxService.formatDateDDMMYYYY('2026-09-24')).toBe('24/09/2026');

    const mockReport: ActivityReport = {
      reportId: 'rep123',
      unitId: 'unit1',
      createdBy: 'u1',
      activityDate: '2026-09-24',
      title: 'NSS Day Celebration!',
      place: 'Main Hall',
      participants: 50,
      hours: 2,
      notes: '',
      summary: '',
      outcomes: '',
      status: 'Draft',
      createdAt: '',
      updatedAt: '',
    };

    expect(docxService.buildReportFileName(mockReport)).toBe(
      '2026-09-24_NSS_Day_Celebration_rep123.docx',
    );
  });
});
