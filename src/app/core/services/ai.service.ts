import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';
import { ActivityReport, AiQuota } from '../models/nss.models';

@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private sanitizeReportForAi(report: Partial<ActivityReport>) {
    // Strictly omit student names, attendance lists, photos, and user info
    return {
      title: report.title || '',
      activityDate: report.activityDate || '',
      place: report.place || '',
      hours: report.hours ?? 0,
      participants: report.participants ?? 0,
      notes: report.notes || '',
      summary: report.summary || '',
      outcomes: report.outcomes || '',
    };
  }

  async generateDraft(report: Partial<ActivityReport>): Promise<{ draft: string; quota: AiQuota }> {
    const token = await this.auth.getIdToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return firstValueFrom(
      this.http.post<{ draft: string; quota: AiQuota }>(
        '/api/draft',
        { report: this.sanitizeReportForAi(report) },
        { headers },
      ),
    );
  }

  async askChatbot(
    message: string,
    report: Partial<ActivityReport>,
  ): Promise<{ reply: string; quota: AiQuota }> {
    const token = await this.auth.getIdToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return firstValueFrom(
      this.http.post<{ reply: string; quota: AiQuota }>(
        '/api/chat',
        { message, report: this.sanitizeReportForAi(report) },
        { headers },
      ),
    );
  }
}
