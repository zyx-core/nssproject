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
import {
  deleteObject,
  getBytes,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import { FirebaseService } from '../firebase.service';
import {
  ActivityReport,
  AttendanceSheetPhoto,
  ReportPhoto,
  ReportStatus,
} from '../models/nss.models';

export const MAX_PHOTOS_PER_REPORT = 10;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly fb = inject(FirebaseService);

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
      query(
        collection(this.fb.db, 'reports'),
        where('unitId', '==', unitId),
        orderBy('activityDate', 'desc'),
      ),
    );
    return snap.docs.map((d) => this.normalizeReport(d.id, d.data()));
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

  // --- Photos (Firebase Cloud Storage, original bytes preserved) ---

  async listPhotos(reportId: string): Promise<ReportPhoto[]> {
    const snap = await getDocs(
      query(collection(this.fb.db, 'reports', reportId, 'photos'), orderBy('uploadedAt', 'asc')),
    );
    return snap.docs.map((d) => ({ ...(d.data() as ReportPhoto), photoId: d.id }));
  }

  uploadOriginalPhoto(
    unitId: string,
    reportId: string,
    userId: string,
    file: File,
    onProgress?: (pct: number) => void,
  ): Promise<ReportPhoto> {
    const validMime = ['image/jpeg', 'image/jpg', 'image/png'].includes(file.type.toLowerCase());
    if (!validMime) {
      return Promise.reject(
        new Error(`Unsupported file type "${file.type}". Only JPG, JPEG, and PNG are allowed.`),
      );
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return Promise.reject(new Error(`"${file.name}" exceeds the 10 MB photo limit.`));
    }

    const photoRef = doc(collection(this.fb.db, 'reports', reportId, 'photos'));
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `units/${unitId}/reports/${reportId}/photos/${photoRef.id}_${safeName}`;
    const sRef = storageRef(this.fb.storage, storagePath);

    return new Promise<ReportPhoto>((resolve, reject) => {
      // Pass raw File directly so original bytes and metadata remain untouched
      const task = uploadBytesResumable(sRef, file, { contentType: file.type });

      task.on(
        'state_changed',
        (snapshot) => {
          if (onProgress && snapshot.totalBytes > 0) {
            onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          }
        },
        (err) => reject(err),
        async () => {
          try {
            const photoDoc: ReportPhoto = {
              photoId: photoRef.id,
              storagePath,
              fileName: file.name,
              contentType: file.type,
              sizeBytes: file.size,
              uploadedBy: userId,
              uploadedAt: new Date().toISOString(),
            };
            await setDoc(photoRef, photoDoc);
            resolve(photoDoc);
          } catch (e) {
            reject(e);
          }
        },
      );
    });
  }

  async deletePhoto(reportId: string, photo: ReportPhoto, nextCount?: number): Promise<void> {
    try {
      await deleteObject(storageRef(this.fb.storage, photo.storagePath));
    } catch {
      // Ignore if already removed
    }
    await deleteDoc(doc(this.fb.db, 'reports', reportId, 'photos', photo.photoId));
    if (typeof nextCount === 'number') {
      await this.updateReport(reportId, { photoCount: Math.max(0, nextCount) });
    }
  }

  // --- Attendance Sheet Photo (Required, always Page 2) ---

  uploadAttendanceSheet(
    unitId: string,
    reportId: string,
    userId: string,
    file: File,
    previous?: AttendanceSheetPhoto | null,
    onProgress?: (pct: number) => void,
  ): Promise<AttendanceSheetPhoto> {
    const validMime = ['image/jpeg', 'image/jpg', 'image/png'].includes(file.type.toLowerCase());
    if (!validMime) {
      return Promise.reject(
        new Error(`Unsupported file type "${file.type}". Upload a JPG or PNG attendance sheet photo.`),
      );
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return Promise.reject(new Error(`"${file.name}" exceeds the 10 MB limit.`));
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `units/${unitId}/reports/${reportId}/attendance/${Date.now()}_${safeName}`;
    const sRef = storageRef(this.fb.storage, storagePath);

    return new Promise<AttendanceSheetPhoto>((resolve, reject) => {
      const task = uploadBytesResumable(sRef, file, { contentType: file.type });

      task.on(
        'state_changed',
        (snapshot) => {
          if (onProgress && snapshot.totalBytes > 0) {
            onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          }
        },
        (err) => reject(err),
        async () => {
          try {
            if (previous?.storagePath) {
              try {
                await deleteObject(storageRef(this.fb.storage, previous.storagePath));
              } catch {
                // Ignore cleanup error
              }
            }
            const sheet: AttendanceSheetPhoto = {
              storagePath,
              fileName: file.name,
              contentType: file.type,
              sizeBytes: file.size,
              uploadedBy: userId,
              uploadedAt: new Date().toISOString(),
            };
            await this.updateReport(reportId, { attendanceSheet: sheet });
            resolve(sheet);
          } catch (e) {
            reject(e);
          }
        },
      );
    });
  }

  async removeAttendanceSheet(
    reportId: string,
    sheet: AttendanceSheetPhoto,
  ): Promise<void> {
    try {
      await deleteObject(storageRef(this.fb.storage, sheet.storagePath));
    } catch {
      // Ignore if already removed
    }
    await this.updateReport(reportId, { attendanceSheet: null });
  }

  async getStorageDownloadUrl(storagePath: string): Promise<string> {
    return getDownloadURL(storageRef(this.fb.storage, storagePath));
  }

  async getStorageBytes(storagePath: string): Promise<ArrayBuffer> {
    return getBytes(storageRef(this.fb.storage, storagePath));
  }
}
