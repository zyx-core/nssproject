import { Injectable, inject } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { FirebaseService } from '../firebase.service';
import { Student } from '../models/nss.models';

export interface CsvImportResult {
  valid: Array<Omit<Student, 'studentId' | 'createdAt' | 'updatedAt'>>;
  errors: string[];
}

@Injectable({ providedIn: 'root' })
export class StudentService {
  private readonly fb = inject(FirebaseService);

  async listStudents(unitId: string): Promise<Student[]> {
    const ref = collection(this.fb.db, 'units', unitId, 'students');
    const snap = await getDocs(query(ref, orderBy('rollNo', 'asc')));
    return snap.docs.map((d) => ({ ...(d.data() as Student), studentId: d.id }));
  }

  async saveStudent(
    unitId: string,
    payload: Omit<Student, 'studentId' | 'createdAt' | 'updatedAt'>,
    studentId?: string,
  ): Promise<string> {
    const now = new Date().toISOString();
    const ref = studentId
      ? doc(this.fb.db, 'units', unitId, 'students', studentId)
      : doc(collection(this.fb.db, 'units', unitId, 'students'));

    if (studentId) {
      await updateDoc(ref, { ...payload, updatedAt: now });
    } else {
      const student: Student = {
        ...payload,
        studentId: ref.id,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(ref, student);
    }
    return ref.id;
  }

  async setActive(unitId: string, studentId: string, active: boolean): Promise<void> {
    const ref = doc(this.fb.db, 'units', unitId, 'students', studentId);
    await updateDoc(ref, { active, updatedAt: new Date().toISOString() });
  }

  async deleteStudent(unitId: string, studentId: string): Promise<void> {
    await deleteDoc(doc(this.fb.db, 'units', unitId, 'students', studentId));
  }

  parseCsv(csvText: string, existingRollNos: Set<string>): CsvImportResult {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) {
      return { valid: [], errors: ['CSV file is empty.'] };
    }

    const header = this.splitCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
    const rollIdx = header.findIndex((h) => h === 'rollno' || h === 'roll number' || h === 'roll');
    const nameIdx = header.findIndex((h) => h === 'name' || h === 'student name');
    const classIdx = header.findIndex((h) => h === 'class');
    const batchIdx = header.findIndex((h) => h === 'batch');

    if (rollIdx === -1 || nameIdx === -1) {
      return {
        valid: [],
        errors: ['CSV header must include at least "rollNo" (or "Roll Number") and "name".'],
      };
    }

    const seenInFile = new Set<string>();
    const valid: CsvImportResult['valid'] = [];
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = this.splitCsvLine(lines[i]);
      const rollNo = (cols[rollIdx] || '').trim();
      const name = (cols[nameIdx] || '').trim();
      const studentClass = classIdx >= 0 ? (cols[classIdx] || '').trim() : '';
      const batch = batchIdx >= 0 ? (cols[batchIdx] || '').trim() : '';

      if (!rollNo || !name) {
        errors.push(`Row ${i + 1}: Missing roll number or name.`);
        continue;
      }
      if (seenInFile.has(rollNo.toLowerCase()) || existingRollNos.has(rollNo.toLowerCase())) {
        errors.push(`Row ${i + 1}: Duplicate roll number "${rollNo}".`);
        continue;
      }

      seenInFile.add(rollNo.toLowerCase());
      valid.push({
        rollNo,
        name,
        class: studentClass,
        batch,
        active: true,
      });
    }

    return { valid, errors };
  }

  async importStudentsBatch(
    unitId: string,
    students: CsvImportResult['valid'],
  ): Promise<number> {
    const now = new Date().toISOString();
    let imported = 0;

    // Firestore batch limit is 500 writes
    for (let i = 0; i < students.length; i += 450) {
      const chunk = students.slice(i, i + 450);
      const batch = writeBatch(this.fb.db);
      for (const item of chunk) {
        const ref = doc(collection(this.fb.db, 'units', unitId, 'students'));
        batch.set(ref, {
          ...item,
          studentId: ref.id,
          createdAt: now,
          updatedAt: now,
        });
        imported++;
      }
      await batch.commit();
    }
    return imported;
  }

  private splitCsvLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }
}
