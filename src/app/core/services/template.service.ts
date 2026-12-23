import { Injectable, inject } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  getBytes,
  getDownloadURL,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import JSZip from 'jszip';
import { FirebaseService } from '../firebase.service';
import { ReportTemplate, TemplateType } from '../models/nss.models';

export const SUPPORTED_PLACEHOLDERS = [
  'title',
  'activityDate',
  'place',
  'participants',
  'hours',
  'summary',
  'outcomes',
  'photos',
  'presentCount',
  'absentCount',
  'attendance',
] as const;

export const RECOMMENDED_REPORT_PLACEHOLDERS = [
  'title',
  'activityDate',
  'place',
  'participants',
  'hours',
  'summary',
  'outcomes',
  'photos',
] as const;

export interface TemplateValidationResult {
  valid: boolean;
  foundPlaceholders: string[];
  unknownPlaceholders: string[];
  missingRecommended: string[];
  errors: string[];
}

@Injectable({ providedIn: 'root' })
export class TemplateService {
  private readonly fb = inject(FirebaseService);

  async listTemplates(unitId: string): Promise<ReportTemplate[]> {
    const snap = await getDocs(
      query(
        collection(this.fb.db, 'templates'),
        where('unitId', '==', unitId),
        orderBy('uploadedAt', 'desc'),
      ),
    );
    return snap.docs.map((d) => ({ ...(d.data() as ReportTemplate), templateId: d.id }));
  }

  async getActiveReportTemplate(unitId: string): Promise<ReportTemplate | null> {
    const all = await this.listTemplates(unitId);
    return all.find((t) => t.type === 'report' && t.active) || null;
  }

  async validateDocxFile(file: File): Promise<TemplateValidationResult> {
    const errors: string[] = [];
    if (!file.name.toLowerCase().endsWith('.docx')) {
      return {
        valid: false,
        foundPlaceholders: [],
        unknownPlaceholders: [],
        missingRecommended: [...RECOMMENDED_REPORT_PLACEHOLDERS],
        errors: ['Only .docx files are supported.'],
      };
    }

    try {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const xmlFiles = Object.keys(zip.files).filter(
        (name) => name.startsWith('word/') && name.endsWith('.xml'),
      );

      if (xmlFiles.length === 0 || !zip.file('word/document.xml')) {
        return {
          valid: false,
          foundPlaceholders: [],
          unknownPlaceholders: [],
          missingRecommended: [...RECOMMENDED_REPORT_PLACEHOLDERS],
          errors: ['Invalid DOCX archive: missing word/document.xml.'],
        };
      }

      const foundSet = new Set<string>();
      const tagRegex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

      for (const path of xmlFiles) {
        const xml = await zip.file(path)!.async('string');
        // Strip XML tags inside runs so split Word runs like {{</w:t><w:t>title}} still match
        const plainText = xml.replace(/<[^>]+>/g, '');
        let match: RegExpExecArray | null;
        while ((match = tagRegex.exec(plainText)) !== null) {
          foundSet.add(match[1]);
        }
      }

      const foundPlaceholders = Array.from(foundSet);
      const supportedSet = new Set<string>(SUPPORTED_PLACEHOLDERS);
      const unknownPlaceholders = foundPlaceholders.filter((p) => !supportedSet.has(p));
      const missingRecommended = RECOMMENDED_REPORT_PLACEHOLDERS.filter((p) => !foundSet.has(p));

      if (unknownPlaceholders.length > 0) {
        errors.push(`Unknown placeholders: ${unknownPlaceholders.map((p) => `{{${p}}}`).join(', ')}`);
      }
      if (foundPlaceholders.length === 0) {
        errors.push('No placeholders found in template. Add tags such as {{title}}, {{activityDate}}, {{summary}}.');
      }

      return {
        valid: errors.length === 0,
        foundPlaceholders,
        unknownPlaceholders,
        missingRecommended,
        errors,
      };
    } catch {
      return {
        valid: false,
        foundPlaceholders: [],
        unknownPlaceholders: [],
        missingRecommended: [...RECOMMENDED_REPORT_PLACEHOLDERS],
        errors: ['Could not read DOCX file. Ensure it is a valid Word document.'],
      };
    }
  }

  async uploadTemplate(
    unitId: string,
    userId: string,
    name: string,
    type: TemplateType,
    file: File,
    placeholders: string[],
    setActive = true,
  ): Promise<ReportTemplate> {
    const templateRef = doc(collection(this.fb.db, 'templates'));
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `units/${unitId}/templates/${templateRef.id}/${safeName}`;

    await uploadBytes(storageRef(this.fb.storage, storagePath), file, {
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    const record: ReportTemplate = {
      templateId: templateRef.id,
      unitId,
      type,
      name: name.trim() || file.name,
      storagePath,
      uploadedBy: userId,
      uploadedAt: new Date().toISOString(),
      active: false,
      placeholders,
    };

    await setDoc(templateRef, record);

    if (setActive) {
      await this.setActiveTemplate(unitId, templateRef.id, type);
      record.active = true;
    }

    return record;
  }

  async setActiveTemplate(unitId: string, templateId: string, type: TemplateType): Promise<void> {
    const existing = await this.listTemplates(unitId);
    const batch = writeBatch(this.fb.db);

    for (const t of existing) {
      if (t.type === type) {
        batch.update(doc(this.fb.db, 'templates', t.templateId), {
          active: t.templateId === templateId,
        });
      }
    }
    await batch.commit();
  }

  async deleteTemplate(template: ReportTemplate): Promise<void> {
    try {
      await deleteObject(storageRef(this.fb.storage, template.storagePath));
    } catch {
      // Ignore missing object
    }
    await deleteDoc(doc(this.fb.db, 'templates', template.templateId));
  }

  async fetchTemplateBytes(storagePath?: string): Promise<ArrayBuffer> {
    if (storagePath) {
      return getBytes(storageRef(this.fb.storage, storagePath));
    }
    const res = await fetch('/templates/nss-day-report-sample.docx');
    if (!res.ok) {
      throw new Error('Could not load default sample template.');
    }
    return res.arrayBuffer();
  }

  async getTemplateDownloadUrl(storagePath: string): Promise<string> {
    return getDownloadURL(storageRef(this.fb.storage, storagePath));
  }
}
