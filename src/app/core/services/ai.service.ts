import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { AuthService } from '../auth.service';
import { ActivityReport, AiQuota } from '../models/nss.models';

@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private sanitizeReportForAi(report: Partial<ActivityReport>) {
    return {
      date: report.activityDate || '',
      duration: report.duration || '',
      program: report.title || '',
      volunteersParticipated: report.participants ?? 0,
      place: report.place || '',
      hints: report.notes || '',
      highlightsOfProgram: report.summary || '',
    };
  }

  async rephraseAndExpand(
    report: Partial<ActivityReport>,
  ): Promise<{ draft: string; quota: AiQuota }> {
    const token = await this.auth.getIdToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return firstValueFrom(
      this.http
        .post<{ draft: string; quota: AiQuota }>(
          '/api/draft',
          { report: this.sanitizeReportForAi(report) },
          { headers },
        )
        .pipe(timeout(12000)),
    );
  }

  async askChatbot(
    message: string,
    report: Partial<ActivityReport>,
  ): Promise<{ reply: string; quota: AiQuota }> {
    const token = await this.auth.getIdToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return firstValueFrom(
      this.http
        .post<{ reply: string; quota: AiQuota }>(
          '/api/chat',
          { message, report: this.sanitizeReportForAi(report) },
          { headers },
        )
        .pipe(timeout(12000)),
    );
  }
}
