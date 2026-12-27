import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';

export type StorageKind = 'photo' | 'attendance' | 'template' | 'generated';

interface SignedUploadResponse {
  signedUrl: string;
  path: string;
  token: string;
  supabaseUrl: string;
  bucket: string;
}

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
    // Buffer raw bytes in memory first so clearing <input> cannot invalidate the File handle
    const rawBuffer = await file.arrayBuffer();
    if (rawBuffer.byteLength === 0) {
      throw new Error('Cannot upload an empty (0-byte) file.');
    }
    const payloadBlob = new Blob([rawBuffer], { type: contentType });

    onProgress?.(15);

    const signed = await this.requestSignedAction<SignedUploadResponse>({
      action: 'upload',
      storagePath,
      contentType,
      kind,
    });

    onProgress?.(40);

    const supabase = createClient(signed.supabaseUrl, signed.token, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error } = await supabase.storage
      .from(signed.bucket)
      .uploadToSignedUrl(signed.path, signed.token, payloadBlob, {
        contentType,
        upsert: true,
      });

    if (error) {
      throw new Error(error.message || 'Upload to storage failed.');
    }

    onProgress?.(100);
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
