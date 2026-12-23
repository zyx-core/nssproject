export type UserRole = 'admin' | 'po' | 'volunteer' | 'pending';

export type ReportStatus = 'Draft' | 'Submitted' | 'Approved' | 'Returned';

export type TemplateType = 'report' | 'plan';

export interface NssUnit {
  unitId: string;
  name: string;
  college: string;
  createdAt: string;
}

export interface NssUser {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  unitId: string | null;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Student {
  studentId: string;
  rollNo: string;
  name: string;
  class: string;
  batch: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityReport {
  reportId: string;
  unitId: string;
  createdBy: string;
  createdByName?: string;
  activityDate: string; // YYYY-MM-DD
  title: string;
  place: string;
  participants: number;
  presentCount?: number;
  absentCount?: number;
  hours: number;
  notes: string;
  summary: string;
  outcomes: string;
  status: ReportStatus;
  reviewComment?: string;
  templateId?: string;
  generatedDocPath?: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  approvedAt?: string;
}

export interface ReportPhoto {
  photoId: string;
  storagePath: string;
  fileName: string;
  contentType?: string;
  sizeBytes?: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface AttendanceRecord {
  studentId: string;
  rollNo: string;
  name: string;
  class: string;
  batch: string;
  present: boolean | null; // null = unmarked
}

export interface ReportTemplate {
  templateId: string;
  unitId: string;
  type: TemplateType;
  name: string;
  storagePath: string;
  uploadedBy: string;
  uploadedAt: string;
  active: boolean;
  placeholders?: string[];
}

export interface AiQuota {
  remaining: number;
  limit: number;
}
