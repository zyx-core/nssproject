import { Injectable, inject } from '@angular/core';
import {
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
  writeBatch,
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
  AttendanceRecord,
  ReportPhoto,
  ReportStatus,
  Student,
} from '../models/nss.models';

export const MAX_PHOTOS_PER_REPORT = 10;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly fb = inject(FirebaseService);

  async listReportsByDateRange(
    unitId: string,
    fromDate: string,
    toDate: string,
    statusFilter?: ReportStatus,
  ): Promise<ActivityReport[]> {
    const col = collection(this.fb.db, 'reports');
    const constraints = [
      where('unitId', '==', unitId),
      where('activityDate', '>=', fromDate),
      where('activityDate', '<=', toDate),
      orderBy('activityDate', 'desc'),
    ];
    if (statusFilter) {
      constraints.splice(1, 0, where('status', '==', statusFilter));
    }

    const snap = await getDocs(query(col, ...constraints));
    return snap.docs.map((d) => ({ ...(d.data() as ActivityReport), reportId: d.id }));
  }

  async getReport(reportId: string): Promise<ActivityReport | null> {
    const snap = await getDoc(doc(this.fb.db, 'reports', reportId));
    if (!snap.exists()) return null;
    return { ...(snap.data() as ActivityReport), reportId: snap.id };
  }

  async createDraftReport(
    unitId: string,
    userId: string,
    userName: string,
    initial: Partial<ActivityReport>,
    activeStudents: Student[],
  ): Promise<ActivityReport> {
    const now = new Date().toISOString();
    const reportRef = doc(collection(this.fb.db, 'reports'));

    const report: ActivityReport = {
      reportId: reportRef.id,
      unitId,
      createdBy: userId,
      createdByName: userName,
      activityDate: initial.activityDate || now.slice(0, 10),
      title: initial.title?.trim() || 'Untitled Activity',
      place: initial.place?.trim() || '',
      participants: 0,
      presentCount: 0,
      absentCount: 0,
      hours: Number(initial.hours) || 2,
      notes: initial.notes || '',
      summary: initial.summary || '',
      outcomes: initial.outcomes || '',
      status: 'Draft',
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(reportRef, report);

    // Initialize immutable attendance snapshot from currently active students
    for (let i = 0; i < activeStudents.length; i += 450) {
      const chunk = activeStudents.slice(i, i + 450);
      const batch = writeBatch(this.fb.db);
      for (const s of chunk) {
        const attRef = doc(this.fb.db, 'reports', report.reportId, 'attendance', s.studentId);
        const record: AttendanceRecord = {
          studentId: s.studentId,
          rollNo: s.rollNo,
          name: s.name,
          class: s.class,
          batch: s.batch,
          present: null,
        };
        batch.set(attRef, record);
      }
      await batch.commit();
    }

    return report;
  }

  async updateReport(reportId: string, patch: Partial<ActivityReport>): Promise<void> {
    await updateDoc(doc(this.fb.db, 'reports', reportId), {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }

  async submitReport(reportId: string, presentCount: number, absentCount: number): Promise<void> {
    const now = new Date().toISOString();
    await updateDoc(doc(this.fb.db, 'reports', reportId), {
      status: 'Submitted',
      participants: presentCount,
      presentCount,
      absentCount,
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
    const photos = await this.listPhotos(reportId);
    for (const p of photos) {
      await this.deletePhoto(reportId, p);
    }
    const attendance = await this.listAttendance(reportId);
    for (let i = 0; i < attendance.length; i += 450) {
      const batch = writeBatch(this.fb.db);
      for (const a of attendance.slice(i, i + 450)) {
        batch.delete(doc(this.fb.db, 'reports', reportId, 'attendance', a.studentId));
      }
      await batch.commit();
    }
    await deleteDoc(doc(this.fb.db, 'reports', reportId));
  }

  // --- Attendance ---

  async listAttendance(reportId: string): Promise<AttendanceRecord[]> {
    const snap = await getDocs(
      query(
        collection(this.fb.db, 'reports', reportId, 'attendance'),
        orderBy('rollNo', 'asc'),
      ),
    );
    return snap.docs.map((d) => d.data() as AttendanceRecord);
  }

  async setAttendanceStatus(
    reportId: string,
    studentId: string,
    present: boolean | null,
  ): Promise<void> {
    await updateDoc(doc(this.fb.db, 'reports', reportId, 'attendance', studentId), { present });
  }

  async markAllPresent(reportId: string, records: AttendanceRecord[]): Promise<void> {
    for (let i = 0; i < records.length; i += 450) {
      const batch = writeBatch(this.fb.db);
      for (const r of records.slice(i, i + 450)) {
        batch.update(doc(this.fb.db, 'reports', reportId, 'attendance', r.studentId), {
          present: true,
        });
      }
      await batch.commit();
    }
  }

  // --- Photos (Firebase Cloud Storage, original bytes & EXIF preserved) ---

  async listPhotos(reportId: string): Promise<ReportPhoto[]> {
    const snap = await getDocs(
      query(
        collection(this.fb.db, 'reports', reportId, 'photos'),
        orderBy('uploadedAt', 'asc'),
      ),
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
      return Promise.reject(new Error(`Unsupported file type "${file.type}". Only JPG, JPEG, and PNG are allowed.`));
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return Promise.reject(new Error(`"${file.name}" exceeds the 10 MB photo limit.`));
    }

    const photoRef = doc(collection(this.fb.db, 'reports', reportId, 'photos'));
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `units/${unitId}/reports/${reportId}/photos/${photoRef.id}_${safeName}`;
    const sRef = storageRef(this.fb.storage, storagePath);

    return new Promise<ReportPhoto>((resolve, reject) => {
      // Pass raw File directly so no compression, resizing, or EXIF stripping occurs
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

  async getPhotoDownloadUrl(storagePath: string): Promise<string> {
    return getDownloadURL(storageRef(this.fb.storage, storagePath));
  }

  async getPhotoBytes(storagePath: string): Promise<ArrayBuffer> {
    return getBytes(storageRef(this.fb.storage, storagePath));
  }

  async deletePhoto(reportId: string, photo: ReportPhoto): Promise<void> {
    try {
      await deleteObject(storageRef(this.fb.storage, photo.storagePath));
    } catch {
      // Ignore if already removed in Storage
    }
    await deleteDoc(doc(this.fb.db, 'reports', reportId, 'photos', photo.photoId));
  }
}
