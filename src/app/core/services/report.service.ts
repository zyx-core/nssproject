import { Injectable, inject } from '@angular/core';
import {
  QueryConstraint,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FirebaseService } from '../firebase.service';
import {
  ActivityReport,
  AttendanceSheetPhoto,
  ReportPhoto,
  ReportStatus,
} from '../models/nss.models';
import { StorageService } from './storage.service';

export const MAX_PHOTOS_PER_REPORT = 10;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly fb = inject(FirebaseService);
  private readonly storage = inject(StorageService);

  async listReportsByDateRange(
    unitId: string,
    fromDate?: string,
    toDate?: string,
    statusFilter?: ReportStatus,
  ): Promise<ActivityReport[]> {
    const col = collection(this.fb.db, 'reports');
    const constraints: QueryConstraint[] = [where('unitId', '==', unitId)];
    if (statusFilter) {
      constraints.push(where('status', '==', statusFilter));
    }
    if (fromDate) {
      constraints.push(where('activityDate', '>=', fromDate));
    }
    if (toDate) {
      constraints.push(where('activityDate', '<=', toDate));
    }
    constraints.push(orderBy('activityDate', 'desc'));

    const snap = await getDocs(query(col, ...constraints));
    return snap.docs.map((d) => this.normalizeReport(d.id, d.data()));
  }

  async listUnitReports(unitId: string): Promise<ActivityReport[]> {
    const snap = await getDocs(
      query(collection(this.fb.db, 'reports'), where('unitId', '==', unitId)),
    );
    return snap.docs
      .map((d) => this.normalizeReport(d.id, d.data()))
      .sort((a, b) => (b.activityDate || '').localeCompare(a.activityDate || ''));
  }

  async getReport(reportId: string): Promise<ActivityReport | null> {
    const snap = await getDoc(doc(this.fb.db, 'reports', reportId));
    if (!snap.exists()) return null;
    return this.normalizeReport(snap.id, snap.data());
  }

  private normalizeReport(id: string, raw: Record<string, unknown>): ActivityReport {
    const legacyHours = raw['hours'];
    const duration =
      typeof raw['duration'] === 'string'
        ? raw['duration']
        : legacyHours !== undefined && legacyHours !== null
          ? `${legacyHours} hrs`
          : '';
    return {
      ...(raw as unknown as ActivityReport),
      reportId: id,
      duration,
      place: (raw['place'] as string) || '',
      notes: (raw['notes'] as string) || '',
      summary: (raw['summary'] as string) || '',
      participants: Number(raw['participants'] || 0),
    };
  }

  async createDraftReport(
    unitId: string,
    userId: string,
    userName: string,
    initial: Partial<ActivityReport> = {},
  ): Promise<ActivityReport> {
    const now = new Date().toISOString();
    const reportRef = doc(collection(this.fb.db, 'reports'));

    const report: ActivityReport = {
      reportId: reportRef.id,
      unitId,
      createdBy: userId,
      createdByName: userName,
      activityDate: initial.activityDate || now.slice(0, 10),
      duration: initial.duration || '',
      title: initial.title?.trim() || '',
      place: initial.place?.trim() || '',
      participants: Number(initial.participants) || 0,
      notes: initial.notes || '',
      summary: initial.summary || '',
      attendanceSheet: null,
      photoCount: 0,
      status: 'Draft',
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(reportRef, report);
    return report;
  }

  async updateReport(reportId: string, patch: Partial<ActivityReport>): Promise<void> {
    await updateDoc(doc(this.fb.db, 'reports', reportId), {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }

  async submitReport(reportId: string): Promise<void> {
    const now = new Date().toISOString();
    await updateDoc(doc(this.fb.db, 'reports', reportId), {
      status: 'Submitted',
      submittedAt: now,
      updatedAt: now,
    });
  }

  async reviewReport(
    reportId: string,
    decision: 'Approved' | 'Returned',
    reviewComment: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    const patch: Partial<ActivityReport> = {
      status: decision,
      reviewComment: reviewComment.trim(),
      updatedAt: now,
    };
    if (decision === 'Approved') {
      patch.approvedAt = now;
    }
    await updateDoc(doc(this.fb.db, 'reports', reportId), patch);
  }

  async deleteDraftReport(reportId: string): Promise<void> {
    const report = await this.getReport(reportId);
    const photos = await this.listPhotos(reportId);
    for (const p of photos) {
      await this.deletePhoto(reportId, p, photos.length);
    }
    if (report?.attendanceSheet) {
      await this.removeAttendanceSheet(reportId, report.attendanceSheet);
    }
    await deleteDoc(doc(this.fb.db, 'reports', reportId));
  }

  // --- Photos (Supabase Storage, original bytes preserved) ---

  private async resolveImageFile(
    file: File,
  ): Promise<{ blob: Blob; contentType: string; fileName: string; sizeBytes: number }> {
    const lowerName = file.name.toLowerCase();
    let contentType = (file.type || '').toLowerCase();

    // iOS sometimes omits file.type; infer from extension
    if (!contentType) {
      if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
        contentType = 'image/jpeg';
      } else if (lowerName.endsWith('.png')) {
        contentType = 'image/png';
      } else if (lowerName.endsWith('.heic')) {
        contentType = 'image/heic';
      } else if (lowerName.endsWith('.heif')) {
        contentType = 'image/heif';
      }
    }

    // Convert iPhone HEIC/HEIF to JPEG so browsers and .docx can render it;
    // JPG/JPEG/PNG originals pass through untouched.
    if (
      contentType === 'image/heic' ||
      contentType === 'image/heif' ||
      lowerName.endsWith('.heic') ||
      lowerName.endsWith('.heif')
    ) {
      const { default: heic2any } = await import('heic2any');
      const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
      const jpegBlob = Array.isArray(converted) ? converted[0] : converted;
      if (jpegBlob.size > MAX_PHOTO_BYTES) {
        throw new Error(`"${file.name}" exceeds the 10 MB photo limit.`);
      }
      const nextName = file.name.replace(/\.(heic|heif)$/i, '.jpg');
      return {
        blob: jpegBlob,
        contentType: 'image/jpeg',
        fileName: nextName === file.name ? `${file.name}.jpg` : nextName,
        sizeBytes: jpegBlob.size,
      };
    }

    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(contentType)) {
      throw new Error(
        `Unsupported file type "${file.type || 'unknown'}". Only JPG, PNG, and iPhone HEIC are supported.`,
      );
    }
    if (file.size > MAX_PHOTO_BYTES) {
      throw new Error(`"${file.name}" exceeds the 10 MB photo limit.`);
    }

    return {
      blob: file,
      contentType,
      fileName: file.name,
      sizeBytes: file.size,
    };
  }

  async listPhotos(reportId: string): Promise<ReportPhoto[]> {
    const snap = await getDocs(
      query(collection(this.fb.db, 'reports', reportId, 'photos'), orderBy('uploadedAt', 'asc')),
    );
    return snap.docs.map((d) => ({ ...(d.data() as ReportPhoto), photoId: d.id }));
  }

  async uploadOriginalPhoto(
    unitId: string,
    reportId: string,
    userId: string,
    file: File,
    onProgress?: (pct: number) => void,
  ): Promise<ReportPhoto> {
    const resolved = await this.resolveImageFile(file);

    const photoRef = doc(collection(this.fb.db, 'reports', reportId, 'photos'));
    const safeName = resolved.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `units/${unitId}/reports/${reportId}/photos/${photoRef.id}_${safeName}`;

    await this.storage.uploadFile(
      storagePath,
      resolved.blob,
      resolved.contentType,
      'photo',
      onProgress,
    );

    const photoDoc: ReportPhoto = {
      photoId: photoRef.id,
      storagePath,
      fileName: resolved.fileName,
      contentType: resolved.contentType,
      sizeBytes: resolved.sizeBytes,
      uploadedBy: userId,
      uploadedAt: new Date().toISOString(),
    };
    await setDoc(photoRef, photoDoc);
    return photoDoc;
  }

  async deletePhoto(reportId: string, photo: ReportPhoto, nextCount?: number): Promise<void> {
    try {
      await this.storage.deleteFile(photo.storagePath);
    } catch {
      // Ignore if already removed
    }
    await deleteDoc(doc(this.fb.db, 'reports', reportId, 'photos', photo.photoId));
    if (typeof nextCount === 'number') {
      await this.updateReport(reportId, { photoCount: Math.max(0, nextCount) });
    }
  }

  // --- Attendance Sheet Photo (Required, always Page 2) ---

  async uploadAttendanceSheet(
    unitId: string,
    reportId: string,
    userId: string,
    file: File,
    previous?: AttendanceSheetPhoto | null,
    onProgress?: (pct: number) => void,
  ): Promise<AttendanceSheetPhoto> {
    const resolved = await this.resolveImageFile(file);

    const safeName = resolved.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `units/${unitId}/reports/${reportId}/attendance/${Date.now()}_${safeName}`;

    await this.storage.uploadFile(
      storagePath,
      resolved.blob,
      resolved.contentType,
      'attendance',
      onProgress,
    );

    if (previous?.storagePath) {
      try {
        await this.storage.deleteFile(previous.storagePath);
      } catch {
        // Ignore cleanup error
      }
    }

    const sheet: AttendanceSheetPhoto = {
      storagePath,
      fileName: resolved.fileName,
      contentType: resolved.contentType,
      sizeBytes: resolved.sizeBytes,
      uploadedBy: userId,
      uploadedAt: new Date().toISOString(),
    };
    await this.updateReport(reportId, { attendanceSheet: sheet });
    return sheet;
  }

  async removeAttendanceSheet(
    reportId: string,
    sheet: AttendanceSheetPhoto,
  ): Promise<void> {
    try {
      await this.storage.deleteFile(sheet.storagePath);
    } catch {
      // Ignore if already removed
    }
    await this.updateReport(reportId, { attendanceSheet: null });
  }

  async getStorageDownloadUrl(storagePath: string): Promise<string> {
    return this.storage.getDownloadUrl(storagePath);
  }

  async getStorageBytes(storagePath: string): Promise<ArrayBuffer> {
    return this.storage.getBytes(storagePath);
  }
}
