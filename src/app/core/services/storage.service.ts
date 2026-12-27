import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';

export type StorageKind = 'photo' | 'attendance' | 'template' | 'generated';

@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private async requestSignedAction<T>(payload: Record<string, unknown>): Promise<T> {
    const token = await this.auth.getIdToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return firstValueFrom(this.http.post<T>('/api/storage/url', payload, { headers }));
  }

  async uploadFile(
    storagePath: string,
    file: Blob,
    contentType: string,
    kind: StorageKind,
    onProgress?: (pct: number) => void,
  ): Promise<void> {
    const { signedUrl } = await this.requestSignedAction<{ signedUrl: string }>({
      action: 'upload',
      storagePath,
      contentType,
      kind,
    });

    // Direct browser-to-Supabase FormData PUT matching supabase-js uploadToSignedUrl
    // (preserves raw File bytes & EXIF metadata without touching pixels)
    const formData = new FormData();
    formData.append('cacheControl', '3600');
    formData.append('', file);

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', signedUrl, true);
      xhr.setRequestHeader('x-upsert', 'true');

      xhr.upload.onprogress = (ev) => {
        if (onProgress && ev.lengthComputable && ev.total > 0) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve();
        } else {
          reject(new Error(`Upload failed (${xhr.status}).`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during file upload.'));
      xhr.send(formData);
    });
  }

  async getDownloadUrl(storagePath: string): Promise<string> {
    const { signedUrl } = await this.requestSignedAction<{ signedUrl: string }>({
      action: 'download',
      storagePath,
    });
    return signedUrl;
  }

  async getBytes(storagePath: string): Promise<ArrayBuffer> {
    const url = await this.getDownloadUrl(storagePath);
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch file (${res.status}).`);
    }
    return res.arrayBuffer();
  }

  async deleteFile(storagePath: string): Promise<void> {
    await this.requestSignedAction<{ deleted: boolean }>({
      action: 'delete',
      storagePath,
    });
  }
}
