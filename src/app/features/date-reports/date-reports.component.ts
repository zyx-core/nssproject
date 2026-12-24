import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ActivityReport, ReportStatus } from '../../core/models/nss.models';
import { DocxGeneratorService, ExportOptions } from '../../core/services/docx-generator.service';
import { ReportService } from '../../core/services/report.service';
import {
  EmptyStateComponent,
  ErrorBannerComponent,
  LoadingStateComponent,
} from '../../shared/components/state-feedback.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

@Component({
  selector: 'app-date-reports',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    StatusBadgeComponent,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorBannerComponent,
  ],
  template: `
    <div class="w-full max-w-7xl mx-auto px-page-margin lg:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-md">
      <!-- Pending Unit Verification Banner -->
      @if (!auth.hasUnitAccess()) {
        <div role="status" class="rounded-md bg-amber-banner border border-amber-accent/40 p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <div class="flex items-start gap-2.5">
            <span class="material-symbols-outlined text-amber-accent text-[20px] shrink-0 mt-0.5" aria-hidden="true">hourglass_top</span>
            <div>
              <p class="font-title text-title-sm text-on-amber-banner">Pending Unit Verification</p>
              <p class="font-body text-body-sm text-on-amber-banner">
                Your account is waiting for an Admin to activate your access in your NSS unit.
              </p>
            </div>
          </div>
          <button
            type="button"
            (click)="auth.refreshClaims()"
            class="px-3 py-1.5 rounded border border-amber-accent/50 bg-surface text-on-amber-banner hover:bg-surface-container font-label text-label-md cursor-pointer"
          >
            Refresh Access
          </button>
        </div>
      } @else {
        <!-- Header Row -->
        <div class="flex flex-wrap items-center justify-between gap-gutter-md">
          <div class="flex flex-col gap-gutter-xs">
            <h1 class="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Saved Program Reports
            </h1>
            <p class="font-body text-body-md text-on-surface-variant">
              Date-wise archive of NSS unit activities, original photos, and Page 2 attendance sheets.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-gutter-sm w-full sm:w-auto">
            <button
              type="button"
              (click)="openExportModal()"
              class="flex-1 sm:flex-none inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-surface border border-outline-variant text-on-surface hover:bg-surface-container cursor-pointer whitespace-nowrap"
            >
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
              <span class="font-label text-label-lg">Download Complete Report</span>
            </button>

            <a
              routerLink="/reports/new"
              class="flex-1 sm:flex-none inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover cursor-pointer whitespace-nowrap"
            >
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
              <span class="font-label text-label-lg">New Report</span>
            </a>
          </div>
        </div>

        <app-error-banner [message]="error()" [showRetry]="true" (retry)="loadReports()" />

        @if (successBanner()) {
          <div role="status" class="rounded-md bg-emerald-container border border-emerald/40 px-gutter-md py-3 flex items-center justify-between gap-gutter-sm">
            <div class="flex items-center gap-gutter-sm">
              <span class="material-symbols-outlined text-emerald text-[20px] shrink-0" aria-hidden="true">check_circle</span>
              <span class="font-label text-label-lg text-on-emerald-container">{{ successBanner() }}</span>
            </div>
            <button type="button" (click)="successBanner.set('')" aria-label="Dismiss notification" class="text-on-emerald-container hover:opacity-75 cursor-pointer">
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
            </button>
          </div>
        }

        <!-- Filter & Search Bar -->
        <section class="bg-surface border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
          <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end">
            <label class="md:col-span-4 flex flex-col gap-1">
              <span class="font-label text-label-md text-on-surface-variant">Search Program</span>
              <div class="relative flex items-center">
                <span class="material-symbols-outlined text-outline text-[18px] absolute left-3 pointer-events-none" aria-hidden="true">search</span>
                <input
                  type="search"
                  [ngModel]="searchQuery()"
                  (ngModelChange)="searchQuery.set($event)"
                  placeholder="Search by program or activity name..."
                  class="w-full rounded border border-outline-variant bg-surface pl-9 pr-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
                />
              </div>
            </label>

            <label class="md:col-span-2 flex flex-col gap-1">
              <span class="font-label text-label-md text-on-surface-variant">From Date</span>
              <input
                type="date"
                [ngModel]="fromDate()"
                (ngModelChange)="fromDate.set($event); preset.set('custom')"
                class="w-full rounded border border-outline-variant bg-surface px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            <label class="md:col-span-2 flex flex-col gap-1">
              <span class="font-label text-label-md text-on-surface-variant">To Date</span>
              <input
                type="date"
                [ngModel]="toDate()"
                (ngModelChange)="toDate.set($event); preset.set('custom')"
                class="w-full rounded border border-outline-variant bg-surface px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            <label class="md:col-span-2 flex flex-col gap-1">
              <span class="font-label text-label-md text-on-surface-variant">Place</span>
              <select
                [ngModel]="placeFilter()"
                (ngModelChange)="placeFilter.set($event)"
                class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">All Places</option>
                @for (p of uniquePlaces(); track p) {
                  <option [value]="p">{{ p }}</option>
                }
              </select>
            </label>

            <label class="md:col-span-2 flex flex-col gap-1">
              <span class="font-label text-label-md text-on-surface-variant">Status</span>
              <select
                [ngModel]="statusFilter()"
                (ngModelChange)="statusFilter.set($event)"
                class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">All</option>
                <option value="Draft">Draft</option>
                <option value="Submitted">Submitted</option>
                <option value="Approved">Approved</option>
                <option value="Returned">Returned</option>
              </select>
            </label>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
            <div class="flex flex-wrap items-center gap-gutter-xs">
              <span class="font-label text-label-md text-on-surface-variant mr-1">Quick range:</span>
              <button
                type="button"
                (click)="applyPreset('today')"
                class="px-2.5 py-1 rounded-full font-label text-label-md cursor-pointer"
                [class]="preset() === 'today' ? 'bg-primary-container text-primary' : 'bg-surface-container text-on-surface-container hover:bg-surface-variant'"
              >
                Today
              </button>
              <button
                type="button"
                (click)="applyPreset('week')"
                class="px-2.5 py-1 rounded-full font-label text-label-md cursor-pointer"
                [class]="preset() === 'week' ? 'bg-primary-container text-primary' : 'bg-surface-container text-on-surface-container hover:bg-surface-variant'"
              >
                This Week
              </button>
              <button
                type="button"
                (click)="applyPreset('month')"
                class="px-2.5 py-1 rounded-full font-label text-label-md cursor-pointer"
                [class]="preset() === 'month' ? 'bg-primary-container text-primary' : 'bg-surface-container text-on-surface-container hover:bg-surface-variant'"
              >
                This Month
              </button>
              <button
                type="button"
                (click)="applyPreset('all')"
                class="px-2.5 py-1 rounded-full font-label text-label-md cursor-pointer"
                [class]="preset() === 'all' ? 'bg-primary-container text-primary' : 'bg-surface-container text-on-surface-container hover:bg-surface-variant'"
              >
                All Time
              </button>
            </div>

            <button
              type="button"
              (click)="resetFilters()"
              class="px-3 py-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-container font-label text-label-md cursor-pointer"
            >
              Reset
            </button>
          </div>
        </section>

        @if (loading()) {
          <app-loading-state message="Loading unit reports..." />
        } @else if (groupedDates().length === 0) {
          <app-empty-state
            icon="folder_open"
            title="No reports match your filters"
            description="Adjust the date range or create a new activity report for your NSS unit."
          >
            <a
              routerLink="/reports/new"
              class="mt-2 inline-flex items-center gap-1.5 px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
            >
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
              <span>New Report</span>
            </a>
          </app-empty-state>
        } @else {
          @for (group of groupedDates(); track group.date) {
            <section class="flex flex-col gap-gutter-sm">
              <h2 class="font-mono text-mono-sm text-on-surface-variant">{{ group.date }}</h2>

              <!-- Desktop Table View -->
              <div class="hidden md:block bg-surface border border-outline-variant rounded-md overflow-hidden">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-outline-variant bg-surface-container/60">
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Activity &amp; Summary</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Place</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Media &amp; Attendance</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-outline-variant">
                    @for (r of group.items; track r.reportId) {
                      <tr class="hover:bg-surface-container/40">
                        <td class="px-gutter-md py-3.5 max-w-md">
                          <div class="font-title text-title-sm text-on-surface">
                            {{ r.title || 'Untitled Activity' }}
                          </div>
                          @if (r.summary) {
                            <p class="font-body text-body-sm text-on-surface-variant mt-0.5 line-clamp-2">
                              {{ r.summary }}
                            </p>
                          }
                        </td>
                        <td class="px-gutter-md py-3.5 font-body text-body-sm text-on-surface whitespace-nowrap">
                          {{ r.place || '—' }}
                        </td>
                        <td class="px-gutter-md py-3.5 font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                          {{ r.photoCount ?? 0 }} Photos ·
                          {{ r.attendanceSheet ? 'Attendance Sheet' : 'No Sheet' }}
                        </td>
                        <td class="px-gutter-md py-3.5 whitespace-nowrap">
                          <app-status-badge [status]="r.status" [compact]="true" />
                        </td>
                        <td class="px-gutter-md py-3.5 text-right whitespace-nowrap">
                          <div class="inline-flex items-center gap-1">
                            <a
                              [routerLink]="['/reports', r.reportId]"
                              class="px-2.5 py-1 rounded border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-md"
                            >
                              View
                            </a>
                            <button
                              type="button"
                              (click)="downloadSingle(r)"
                              class="px-2.5 py-1 rounded border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-md cursor-pointer"
                            >
                              Download .docx
                            </button>
                            @if (auth.isAdmin() && r.status === 'Submitted') {
                              <a
                                [routerLink]="['/approval']"
                                [queryParams]="{ reportId: r.reportId }"
                                class="px-2.5 py-1 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                              >
                                Review
                              </a>
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>

              <!-- Mobile Card View -->
              <div class="md:hidden flex flex-col gap-gutter-sm">
                @for (r of group.items; track r.reportId) {
                  <article class="bg-surface border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                    <header class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <h3 class="font-title text-title-md text-on-surface">
                          {{ r.title || 'Untitled Activity' }}
                        </h3>
                        <p class="font-body text-body-sm text-on-surface-variant mt-0.5">
                          {{ r.place || 'No place specified' }}
                        </p>
                      </div>
                      <app-status-badge [status]="r.status" [compact]="true" />
                    </header>

                    @if (r.summary) {
                      <p class="font-body text-body-sm text-on-surface-container line-clamp-2">
                        {{ r.summary }}
                      </p>
                    }

                    <div class="flex items-center gap-2 font-body text-body-sm text-outline tabular-nums">
                      <span class="material-symbols-outlined text-[15px]" aria-hidden="true">photo_library</span>
                      <span>
                        {{ r.photoCount ?? 0 }} Photos ·
                        {{ r.attendanceSheet ? 'Attendance Sheet' : 'Missing Sheet' }}
                      </span>
                    </div>

                    <footer class="pt-gutter-sm border-t border-outline-variant flex items-center justify-between gap-2">
                      <div class="flex items-center gap-1.5">
                        <a
                          [routerLink]="['/reports', r.reportId]"
                          class="px-2.5 py-1 rounded border border-outline-variant text-on-surface font-label text-label-sm"
                        >
                          View
                        </a>
                        <button
                          type="button"
                          (click)="downloadSingle(r)"
                          class="px-2.5 py-1 rounded border border-outline-variant text-on-surface font-label text-label-sm cursor-pointer"
                        >
                          .docx
                        </button>
                      </div>
                      @if (auth.isAdmin() && r.status === 'Submitted') {
                        <a
                          [routerLink]="['/approval']"
                          [queryParams]="{ reportId: r.reportId }"
                          class="px-3 py-1 rounded bg-primary text-on-primary font-label text-label-sm"
                        >
                          Review
                        </a>
                      }
                    </footer>
                  </article>
                }
              </div>
            </section>
          }
        }
      }

      <!-- Export Complete Report Modal -->
      @if (showExportModal()) {
        <div class="fixed inset-0 z-40 bg-on-surface/50 flex items-center justify-center p-page-margin">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-modal-title"
            class="bg-surface border border-outline-variant rounded-md w-full max-w-lg flex flex-col overflow-hidden shadow-lg"
          >
            <header class="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-start justify-between gap-gutter-md">
              <div>
                <h2 id="export-modal-title" class="font-title text-title-lg text-on-surface">
                  Export Complete Report
                </h2>
                <p class="font-body text-body-sm text-on-surface-variant mt-1">
                  Download matching reports as a single ZIP (<span class="font-mono text-mono-sm">YYYY-MM-DD_title_id.docx</span>).
                </p>
              </div>
              <button
                type="button"
                (click)="showExportModal.set(false)"
                aria-label="Close modal"
                class="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container cursor-pointer shrink-0"
              >
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
              </button>
            </header>

            <div class="p-gutter-lg flex flex-col gap-gutter-md">
              <div class="grid grid-cols-2 gap-gutter-sm">
                <label class="flex flex-col gap-1">
                  <span class="font-body text-body-sm text-on-surface-variant">From Date</span>
                  <input
                    type="date"
                    [(ngModel)]="exportFrom"
                    class="w-full rounded border border-outline-variant bg-surface px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
                <label class="flex flex-col gap-1">
                  <span class="font-body text-body-sm text-on-surface-variant">To Date</span>
                  <input
                    type="date"
                    [(ngModel)]="exportTo"
                    class="w-full rounded border border-outline-variant bg-surface px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-md text-on-surface">Place</span>
                  <select
                    [(ngModel)]="exportPlace"
                    class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="">All Places</option>
                    @for (p of uniquePlaces(); track p) {
                      <option [value]="p">{{ p }}</option>
                    }
                  </select>
                </label>

                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-md text-on-surface">Status</span>
                  <select
                    [(ngModel)]="exportStatus"
                    class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="Approved">Approved Only</option>
                    <option value="">All Statuses</option>
                    <option value="Submitted">Submitted</option>
                    <option value="Draft">Draft</option>
                  </select>
                </label>
              </div>

              <fieldset class="flex flex-col gap-2 pt-gutter-xs">
                <legend class="font-label text-label-md text-on-surface mb-1">Report Inclusions</legend>
                <label class="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="exportOptions.includeHighlights" class="rounded border-outline-variant text-primary focus:ring-primary" />
                  <span class="font-body text-body-md text-on-surface">Include Highlights of program</span>
                </label>
                <label class="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="exportOptions.includePhotos" class="rounded border-outline-variant text-primary focus:ring-primary" />
                  <span class="font-body text-body-md text-on-surface">Include original activity photos</span>
                </label>
                <label class="flex items-center justify-between gap-2.5 cursor-not-allowed">
                  <span class="flex items-center gap-2.5">
                    <input type="checkbox" checked disabled class="rounded border-outline-variant text-primary opacity-80" />
                    <span class="font-body text-body-md text-on-surface">Include attendance sheet photo (Page 2)</span>
                  </span>
                  <span class="px-2 py-0.5 rounded-full bg-emerald-container text-on-emerald-container font-label text-label-sm whitespace-nowrap">
                    Always attached
                  </span>
                </label>
                <label class="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" [(ngModel)]="exportOptions.includeMetadata" class="rounded border-outline-variant text-primary focus:ring-primary" />
                  <span class="font-body text-body-md text-on-surface">Include activity metadata table</span>
                </label>
              </fieldset>
            </div>

            <footer class="px-gutter-lg py-gutter-md border-t border-outline-variant bg-surface-container/50 flex items-center justify-between gap-gutter-sm">
              <span class="font-body text-body-sm text-on-surface-variant">
                {{ exportMatchingReports().length }} report(s) matched
              </span>
              <div class="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  (click)="showExportModal.set(false)"
                  class="px-4 py-2 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container font-label text-label-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  (click)="downloadZip()"
                  [disabled]="zipping() || exportMatchingReports().length === 0"
                  class="inline-flex items-center gap-gutter-sm px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg cursor-pointer disabled:opacity-50"
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">folder_zip</span>
                  <span>{{ zipping() ? 'Building ZIP...' : 'Download ZIP' }}</span>
                </button>
              </div>
            </footer>
          </section>
        </div>
      }
    </div>
  `,
})
export class DateReportsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly reportService = inject(ReportService);
  private readonly docx = inject(DocxGeneratorService);

  readonly allReports = signal<ActivityReport[]>([]);
  readonly loading = signal(false);
  readonly zipping = signal(false);
  readonly error = signal('');
  readonly successBanner = signal('');
  readonly showExportModal = signal(false);

  readonly preset = signal<'today' | 'week' | 'month' | 'all' | 'custom'>('month');
  readonly searchQuery = signal('');
  readonly fromDate = signal('');
  readonly toDate = signal('');
  readonly placeFilter = signal('');
  readonly statusFilter = signal<ReportStatus | ''>('');

  exportFrom = '';
  exportTo = '';
  exportPlace = '';
  exportStatus: ReportStatus | '' = 'Approved';
  exportOptions: ExportOptions = {
    includeHighlights: true,
    includePhotos: true,
    includeMetadata: true,
  };

  readonly uniquePlaces = computed(() =>
    Array.from(new Set(this.allReports().map((r) => r.place).filter(Boolean))).sort(),
  );

  readonly filteredReports = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const from = this.fromDate();
    const to = this.toDate();
    const place = this.placeFilter();
    const status = this.statusFilter();

    return this.allReports().filter((r) => {
      if (from && r.activityDate < from) return false;
      if (to && r.activityDate > to) return false;
      if (place && r.place !== place) return false;
      if (status && r.status !== status) return false;
      if (q && !r.title.toLowerCase().includes(q) && !r.place.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  });

  readonly groupedDates = computed(() => {
    const map = new Map<string, ActivityReport[]>();
    for (const r of this.filteredReports()) {
      const list = map.get(r.activityDate) || [];
      list.push(r);
      map.set(r.activityDate, list);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, items]) => ({ date, items }));
  });

  readonly exportMatchingReports = computed(() =>
    this.allReports().filter((r) => {
      if (this.exportFrom && r.activityDate < this.exportFrom) return false;
      if (this.exportTo && r.activityDate > this.exportTo) return false;
      if (this.exportPlace && r.place !== this.exportPlace) return false;
      if (this.exportStatus && r.status !== this.exportStatus) return false;
      return true;
    }),
  );

  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const saved = params.get('saved');
    if (params.get('deleted') === '1') {
      this.successBanner.set('Draft report permanently deleted.');
    } else if (saved === 'draft') {
      this.successBanner.set('Draft saved to Reports!');
    } else if (saved === 'submitted') {
      this.successBanner.set('Report submitted for Admin approval and saved to Reports!');
    }
    if (params.get('deleted') || saved) {
      this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    }
    this.applyPreset('month');
    await this.loadReports();
  }

  applyPreset(p: 'today' | 'week' | 'month' | 'all'): void {
    this.preset.set(p);
    if (p === 'all') {
      this.fromDate.set('');
      this.toDate.set('');
      return;
    }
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
    this.fromDate.set(from);
    this.toDate.set(to);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.placeFilter.set('');
    this.statusFilter.set('');
    this.applyPreset('month');
  }

  async loadReports(): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId) return;
    this.loading.set(true);
    this.error.set('');
    try {
      this.allReports.set(await this.reportService.listUnitReports(unitId));
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load reports.');
    } finally {
      this.loading.set(false);
    }
  }

  openExportModal(): void {
    this.exportFrom = this.fromDate();
    this.exportTo = this.toDate();
    this.exportPlace = this.placeFilter();
    this.exportStatus = this.statusFilter() || 'Approved';
    this.showExportModal.set(true);
  }

  async downloadSingle(report: ActivityReport): Promise<void> {
    this.error.set('');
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
      await this.docx.downloadFilteredZip(
        this.exportMatchingReports(),
        this.exportFrom,
        this.exportTo,
        this.exportOptions,
      );
      this.showExportModal.set(false);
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
