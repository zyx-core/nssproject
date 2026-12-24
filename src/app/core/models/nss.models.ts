export type UserRole = 'admin' | 'volunteer' | 'pending';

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
  lastActiveAt?: string;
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

export interface AttendanceSheetPhoto {
  storagePath: string;
  fileName: string;
  contentType?: string;
  sizeBytes?: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ActivityReport {
  reportId: string;
  unitId: string;
  createdBy: string;
  createdByName?: string;
  activityDate: string; // YYYY-MM-DD
  duration: string; // Free text e.g. "2 hrs" or "9:00 AM to 11:00 AM"
  title: string; // Program
  place: string;
  participants: number; // No. of Volunteers Participated
  notes: string; // Hints
  summary: string; // Highlights of program (Editable)
  attendanceSheet?: AttendanceSheetPhoto | null;
  photoCount?: number;
  status: ReportStatus;
  reviewComment?: string;
  templateId?: string;
  generatedDocPath?: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  approvedAt?: string;
  // Legacy compatibility fields (read-only fallback for existing data)
  hours?: number | string;
  outcomes?: string;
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
