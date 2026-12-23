import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ActivityReport } from '../../core/models/nss.models';
import { DocxGeneratorService } from '../../core/services/docx-generator.service';
import { ReportService } from '../../core/services/report.service';

@Component({
  selector: 'app-date-reports',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="container">
      <div class="space-between" style="margin-bottom: 12px;">
        <div>
          <h2 style="margin: 0;">Activity Reports</h2>
          <p class="muted" style="margin: 2px 0 0;">Filter by activity date, open drafts, or download DOCX / ZIP.</p>
        </div>
        @if (auth.hasUnitAccess()) {
          <a routerLink="/reports/new" class="btn">+ New Activity Report</a>
        }
      </div>

      @if (!auth.hasUnitAccess()) {
        <div class="alert alert-info">
          Your account is currently <strong>pending unit assignment</strong>. Ask your Program Officer or Admin to assign you to an NSS unit.
          <button class="btn btn-secondary btn-sm" type="button" style="margin-left: 8px;" (click)="auth.refreshClaims()">
            Refresh Access
          </button>
        </div>
      }

      @if (error()) {
        <div class="alert alert-error">{{ error() }}</div>
      }

      <div class="card">
        <div class="row" style="margin-bottom: 12px;">
          <button class="btn btn-sm" [class.btn-secondary]="preset() !== 'today'" type="button" (click)="applyPreset('today')">Today</button>
          <button class="btn btn-sm" [class.btn-secondary]="preset() !== 'week'" type="button" (click)="applyPreset('week')">This Week</button>
          <button class="btn btn-sm" [class.btn-secondary]="preset() !== 'month'" type="button" (click)="applyPreset('month')">This Month</button>
          <button class="btn btn-sm" [class.btn-secondary]="preset() !== 'custom'" type="button" (click)="preset.set('custom')">Custom</button>
        </div>

        <div class="grid-2">
          <div>
            <label>From Date</label>
            <input type="date" [(ngModel)]="fromDate" (ngModelChange)="preset.set('custom'); loadReports()" />
          </div>
          <div>
            <label>To Date</label>
            <input type="date" [(ngModel)]="toDate" (ngModelChange)="preset.set('custom'); loadReports()" />
          </div>
        </div>

        <div class="space-between" style="margin-top: 12px;">
          <span class="muted">{{ reports().length }} report(s) found</span>
          <button
            class="btn btn-secondary btn-sm"
            type="button"
            (click)="downloadZip()"
            [disabled]="reports().length === 0 || zipping()"
          >
            {{ zipping() ? 'Building ZIP...' : 'Download All as ZIP' }}
          </button>
        </div>
      </div>

      @if (loading()) {
        <div class="card"><p class="muted">Loading reports...</p></div>
      } @else if (groupedDates().length === 0) {
        <div class="card"><p class="muted">No reports found in this date range.</p></div>
      } @else {
        @for (group of groupedDates(); track group.date) {
          <div class="card">
            <h3 style="margin: 0 0 10px; color: var(--primary);">{{ group.date }}</h3>
            @for (r of group.items; track r.reportId) {
              <div class="space-between" style="padding: 10px 0; border-top: 1px solid var(--border);">
                <div>
                  <div class="row">
                    <strong>{{ r.title }}</strong>
                    <span class="badge" [class]="'badge-' + r.status.toLowerCase()">{{ r.status }}</span>
                  </div>
                  <div class="muted" style="font-size: 0.82rem;">
                    By {{ r.createdByName || 'Volunteer' }} • {{ r.place || 'No venue' }} • {{ r.participants }} participants
                  </div>
                </div>
                <div class="row">
                  <a [routerLink]="['/reports', r.reportId]" class="btn btn-secondary btn-sm">Open</a>
                  <button class="btn btn-sm" type="button" (click)="downloadSingle(r)">DOCX</button>
                </div>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class DateReportsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly reportService = inject(ReportService);
  private readonly docx = inject(DocxGeneratorService);

  readonly reports = signal<ActivityReport[]>([]);
  readonly loading = signal(false);
  readonly zipping = signal(false);
  readonly error = signal('');
  readonly preset = signal<'today' | 'week' | 'month' | 'custom'>('month');

  fromDate = '';
  toDate = '';

  readonly groupedDates = computed(() => {
    const map = new Map<string, ActivityReport[]>();
    for (const r of this.reports()) {
      const list = map.get(r.activityDate) || [];
      list.push(r);
      map.set(r.activityDate, list);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, items]) => ({ date, items }));
  });

  async ngOnInit(): Promise<void> {
    await this.applyPreset('month');
  }

  async applyPreset(p: 'today' | 'week' | 'month'): Promise<void> {
    this.preset.set(p);
    const now = new Date();
    const to = this.isoDate(now);
    let from = to;

    if (p === 'week') {
      const d = new Date(now);
      d.setDate(now.getDate() - now.getDay());
      from = this.isoDate(d);
    } else if (p === 'month') {
      from = `${to.slice(0, 7)}-01`;
    }

    this.fromDate = from;
    this.toDate = to;
    await this.loadReports();
  }

  async loadReports(): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId || !this.fromDate || !this.toDate) return;
    this.loading.set(true);
    this.error.set('');
    try {
      this.reports.set(
        await this.reportService.listReportsByDateRange(unitId, this.fromDate, this.toDate),
      );
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load reports.');
    } finally {
      this.loading.set(false);
    }
  }

  async downloadSingle(report: ActivityReport): Promise<void> {
    try {
      await this.docx.downloadSingleReport(report);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'DOCX download failed.');
    }
  }

  async downloadZip(): Promise<void> {
    this.zipping.set(true);
    this.error.set('');
    try {
      await this.docx.downloadDateRangeZip(this.reports(), this.fromDate, this.toDate);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'ZIP export failed.');
    } finally {
      this.zipping.set(false);
    }
  }

  private isoDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
