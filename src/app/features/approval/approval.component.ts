import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ActivityReport, ReportPhoto } from '../../core/models/nss.models';
import { DocxGeneratorService } from '../../core/services/docx-generator.service';
import { ReportService } from '../../core/services/report.service';
import {
  EmptyStateComponent,
  ErrorBannerComponent,
  LoadingStateComponent,
} from '../../shared/components/state-feedback.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

@Component({
  selector: 'app-approval',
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
      <!-- Page Header -->
      <div class="flex flex-wrap items-center justify-between gap-gutter-md">
        <div class="flex flex-col gap-1">
          <div class="flex items-center gap-2">
            <a routerLink="/admin" class="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline">
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
              <span>Admin Console</span>
            </a>
            <span class="text-outline">/</span>
            <span class="font-label text-label-md text-on-surface-variant">Report Approval</span>
          </div>
          <h1 class="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Report Approval Queue
          </h1>
          <p class="font-body text-body-md text-on-surface-variant">
            Inspect submitted activity reports with their Page 2 attendance sheet before approving or returning.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-gutter-xs">
          <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-info-container text-on-info-container font-label text-label-md">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">pending_actions</span>
            <span>{{ pendingCount() }} Pending Review</span>
          </span>
          <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-container text-on-emerald-container font-label text-label-md">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">verified</span>
            <span>{{ approvedCount() }} Approved</span>
          </span>
        </div>
      </div>

      <app-error-banner [message]="error()" [showRetry]="true" (retry)="loadQueue()" />

      @if (decisionMessage()) {
        <div role="status" class="rounded-md bg-emerald-container border border-emerald/40 px-gutter-md py-3 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-emerald text-[20px] shrink-0" aria-hidden="true">check_circle</span>
            <span class="font-label text-label-md text-on-emerald-container">{{ decisionMessage() }}</span>
          </div>
          <button type="button" (click)="decisionMessage.set('')" aria-label="Dismiss" class="text-on-emerald-container hover:opacity-75 cursor-pointer">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>
      }

      @if (loading()) {
        <app-loading-state message="Loading submission queue..." />
      } @else if (queueReports().length === 0) {
        <app-empty-state
          icon="task_alt"
          title="No reports in approval queue"
          description="Submitted and returned reports for your unit will appear here."
        />
      } @else {
        <!-- 3-Column Approval Workspace -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start">
          <!-- Left Column: Queue List -->
          <aside class="lg:col-span-3 bg-surface border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-title text-title-md text-on-surface">Submission Queue</h2>
              <span class="font-mono text-mono-sm text-on-surface-variant">
                {{ filteredQueue().length }} items
              </span>
            </div>

            <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filter queue by status">
              <button
                type="button"
                (click)="queueFilter.set('all')"
                class="px-2.5 py-1 rounded-full font-label text-label-sm cursor-pointer"
                [class]="queueFilter() === 'all' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-container hover:bg-surface-variant'"
              >
                All
              </button>
              <button
                type="button"
                (click)="queueFilter.set('Submitted')"
                class="px-2.5 py-1 rounded-full font-label text-label-sm cursor-pointer"
                [class]="queueFilter() === 'Submitted' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-container hover:bg-surface-variant'"
              >
                Pending
              </button>
              <button
                type="button"
                (click)="queueFilter.set('Returned')"
                class="px-2.5 py-1 rounded-full font-label text-label-sm cursor-pointer"
                [class]="queueFilter() === 'Returned' ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-container hover:bg-surface-variant'"
              >
                Returned
              </button>
            </div>

            <div class="flex flex-col gap-2 pt-1 max-h-[540px] overflow-y-auto">
              @for (item of filteredQueue(); track item.reportId) {
                <button
                  type="button"
                  (click)="selectReport(item)"
                  class="text-left w-full rounded-md p-3 flex flex-col gap-1.5 cursor-pointer transition-colors"
                  [class]="selected()?.reportId === item.reportId ? 'border-2 border-primary bg-primary-container/40' : 'border border-outline-variant bg-surface hover:bg-surface-container/50'"
                >
                  <div class="flex items-start justify-between gap-2">
                    <span class="font-title text-title-sm text-on-surface leading-snug">
                      {{ item.title || 'Untitled Activity' }}
                    </span>
                    <app-status-badge [status]="item.status" [compact]="true" [showDot]="false" />
                  </div>
                  <span class="font-body text-body-sm text-on-surface-variant">
                    {{ item.createdByName || 'Volunteer' }} · {{ item.activityDate }}
                  </span>
                  <span class="inline-flex items-center gap-1 font-label text-label-sm text-on-emerald-container">
                    <span class="material-symbols-outlined text-[14px]" aria-hidden="true">attach_file</span>
                    {{ item.attendanceSheet ? '2 pages · Attendance attached' : 'Missing attendance sheet' }}
                  </span>
                </button>
              }
            </div>
          </aside>

          <!-- Center Column: 2-Page Report Document Preview -->
          @if (selected(); as r) {
            <section class="lg:col-span-6 flex flex-col gap-gutter-md">
              <!-- Page 1: Official Report Template -->
              <article class="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <header class="flex items-center justify-between border-b border-outline-variant pb-gutter-sm gap-2">
                  <div class="flex flex-col gap-0.5">
                    <span class="font-label text-label-sm text-primary uppercase tracking-wide">
                      Page 1 of 2 · Activity Report
                    </span>
                    <h2 class="font-headline text-headline-sm text-on-surface tracking-tight">
                      REPORTS OF CAMPUS ACTIVITIES
                    </h2>
                  </div>
                  <app-status-badge [status]="r.status" />
                </header>

                <dl class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm rounded border border-outline-variant bg-surface-container/40 p-gutter-md">
                  <div class="flex flex-col gap-0.5">
                    <dt class="font-label text-label-sm text-on-surface-variant">Date</dt>
                    <dd class="font-mono text-mono-sm text-on-surface">{{ docx.formatDateDDMMYYYY(r.activityDate) }}</dd>
                  </div>
                  <div class="flex flex-col gap-0.5">
                    <dt class="font-label text-label-sm text-on-surface-variant">Duration</dt>
                    <dd class="font-body text-body-md text-on-surface">{{ r.duration || '—' }}</dd>
                  </div>
                  <div class="flex flex-col gap-0.5">
                    <dt class="font-label text-label-sm text-on-surface-variant">No. of Volunteers Participated</dt>
                    <dd class="font-mono text-mono-sm text-on-surface">{{ r.participants }}</dd>
                  </div>
                  <div class="flex flex-col gap-0.5">
                    <dt class="font-label text-label-sm text-on-surface-variant">Place</dt>
                    <dd class="font-body text-body-md text-on-surface">{{ r.place || '—' }}</dd>
                  </div>
                  <div class="flex flex-col gap-0.5 sm:col-span-2">
                    <dt class="font-label text-label-sm text-on-surface-variant">Program</dt>
                    <dd class="font-title text-title-sm text-on-surface">{{ r.title || '—' }}</dd>
                  </div>
                </dl>

                <div class="flex flex-col gap-gutter-xs">
                  <h3 class="font-title text-title-sm text-on-surface">Highlights of program</h3>
                  <p class="font-body text-body-md text-on-surface-container whitespace-pre-wrap">
                    {{ r.summary || 'No highlights provided.' }}
                  </p>
                </div>

                <div class="flex flex-col gap-gutter-sm">
                  <h3 class="font-title text-title-sm text-on-surface">
                    Activity Photos ({{ selectedPhotos().length }})
                  </h3>
                  @if (selectedPhotos().length === 0) {
                    <p class="font-body text-body-sm text-on-surface-variant">No activity photos attached.</p>
                  } @else {
                    <div class="grid grid-cols-2 gap-gutter-sm">
                      @for (p of selectedPhotos(); track p.photoId) {
                        @if (photoUrls()[p.photoId]) {
                          <img
                            [src]="photoUrls()[p.photoId]"
                            [alt]="p.fileName"
                            class="w-full aspect-[4/3] object-cover rounded border border-outline-variant"
                          />
                        }
                      }
                    </div>
                  }
                </div>
              </article>

              <!-- Page 2: Always-Attached Attendance Sheet -->
              <article class="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <header class="flex items-center justify-between border-b border-outline-variant pb-gutter-sm gap-2">
                  <div class="flex flex-col gap-0.5">
                    <span class="font-label text-label-sm text-primary uppercase tracking-wide">
                      Page 2 of 2 · Always Attached
                    </span>
                    <h2 class="font-title text-title-lg text-on-surface">Signed Attendance Sheet</h2>
                  </div>
                  <span
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-sm shrink-0"
                    [class]="r.attendanceSheet ? 'bg-emerald-container text-on-emerald-container' : 'bg-error-container text-on-error-container'"
                  >
                    <span class="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {{ r.attendanceSheet ? 'verified' : 'warning' }}
                    </span>
                    <span>{{ r.attendanceSheet ? 'Attached with Report' : 'Missing' }}</span>
                  </span>
                </header>

                @if (attendanceSheetUrl()) {
                  <div class="rounded-md border border-outline-variant overflow-hidden bg-surface-container/30">
                    <img
                      [src]="attendanceSheetUrl()"
                      alt="Signed physical NSS attendance sheet attached as Page 2"
                      class="w-full max-h-[460px] object-contain"
                    />
                  </div>
                  <div class="flex flex-wrap items-center justify-between gap-2 text-body-sm text-on-surface-variant">
                    <span class="font-mono text-mono-sm">{{ r.attendanceSheet?.fileName }}</span>
                    <span>Included automatically in report export &amp; archive</span>
                  </div>
                } @else {
                  <p class="font-body text-body-sm text-on-surface-variant">
                    No attendance sheet photo attached.
                  </p>
                }
              </article>
            </section>

            <!-- Right Column: Admin Approval Decision Panel -->
            <aside class="lg:col-span-3 lg:sticky lg:top-24 bg-surface border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
              <div class="flex items-center justify-between gap-2">
                <h2 class="font-title text-title-lg text-on-surface">Approval Decision</h2>
                <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">gavel</span>
              </div>

              <div class="rounded border border-outline-variant bg-surface-container/40 p-3 flex flex-col gap-2">
                <span class="font-label text-label-sm text-on-surface-variant">Submission Checks</span>
                <div class="flex items-center gap-2 font-body text-body-sm text-on-surface">
                  <span class="material-symbols-outlined text-on-emerald-container text-[16px]" aria-hidden="true">check_circle</span>
                  <span>{{ selectedPhotos().length }} activity photo(s)</span>
                </div>
                <div class="flex items-center gap-2 font-body text-body-sm text-on-surface">
                  <span
                    class="material-symbols-outlined text-[16px]"
                    [class]="r.attendanceSheet ? 'text-on-emerald-container' : 'text-error'"
                    aria-hidden="true"
                  >
                    {{ r.attendanceSheet ? 'check_circle' : 'cancel' }}
                  </span>
                  <span>Attendance sheet (Page 2)</span>
                </div>
              </div>

              @if (decisionMessage()) {
                <div role="status" class="rounded border border-emerald/40 bg-emerald-container p-3 flex items-start gap-2">
                  <span class="material-symbols-outlined text-on-emerald-container text-[18px] shrink-0 mt-0.5" aria-hidden="true">check_circle</span>
                  <p class="font-body text-body-sm text-on-emerald-container">{{ decisionMessage() }}</p>
                </div>
              }

              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-md text-on-surface">Admin Review Note</span>
                <textarea
                  rows="4"
                  [(ngModel)]="reviewNote"
                  placeholder="Optional note on approval, or required reason when returning to volunteer..."
                  class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
                ></textarea>
              </label>

              <div class="flex flex-col gap-gutter-sm">
                <button
                  type="button"
                  (click)="decide('Approved')"
                  [disabled]="saving()"
                  class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-on-emerald-container text-on-primary hover:opacity-90 font-label text-label-lg cursor-pointer disabled:opacity-50"
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                  <span>Approve Report</span>
                </button>

                <button
                  type="button"
                  (click)="decide('Returned')"
                  [disabled]="saving()"
                  class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-error text-on-error hover:opacity-90 font-label text-label-lg cursor-pointer disabled:opacity-50"
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">assignment_return</span>
                  <span>Return for Revision</span>
                </button>
              </div>
            </aside>
          }
        </div>
      }
    </div>
  `,
})
export class ApprovalComponent implements OnInit {
  readonly docx = inject(DocxGeneratorService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly reportService = inject(ReportService);

  readonly allReports = signal<ActivityReport[]>([]);
  readonly selected = signal<ActivityReport | null>(null);
  readonly selectedPhotos = signal<ReportPhoto[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly attendanceSheetUrl = signal('');

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly decisionMessage = signal('');
  readonly queueFilter = signal<'all' | 'Submitted' | 'Returned'>('all');

  reviewNote = '';

  readonly pendingCount = computed(
    () => this.allReports().filter((r) => r.status === 'Submitted').length,
  );
  readonly approvedCount = computed(
    () => this.allReports().filter((r) => r.status === 'Approved').length,
  );
  readonly queueReports = computed(() =>
    this.allReports().filter((r) => r.status === 'Submitted' || r.status === 'Returned'),
  );
  readonly filteredQueue = computed(() => {
    const f = this.queueFilter();
    if (f === 'all') return this.queueReports();
    return this.queueReports().filter((r) => r.status === f);
  });

  async ngOnInit(): Promise<void> {
    await this.loadQueue();
  }

  async loadQueue(): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const list = await this.reportService.listUnitReports(unitId);
      this.allReports.set(list);

      const requestedId = this.route.snapshot.queryParamMap.get('reportId');
      const initial =
        list.find((r) => r.reportId === requestedId) ||
        list.find((r) => r.status === 'Submitted') ||
        list.find((r) => r.status === 'Returned') ||
        null;

      if (initial) {
        await this.selectReport(initial);
      }
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load approval queue.');
    } finally {
      this.loading.set(false);
    }
  }

  async selectReport(report: ActivityReport): Promise<void> {
    this.selected.set(report);
    this.reviewNote = report.reviewComment || '';
    this.decisionMessage.set('');
    this.error.set('');
    this.photoUrls.set({});
    this.attendanceSheetUrl.set('');

    const photos = await this.reportService.listPhotos(report.reportId);
    this.selectedPhotos.set(photos);

    for (const p of photos) {
      this.reportService
        .getStorageDownloadUrl(p.storagePath)
        .then((url) => this.photoUrls.update((m) => ({ ...m, [p.photoId]: url })))
        .catch(() => undefined);
    }

    if (report.attendanceSheet?.storagePath) {
      try {
        this.attendanceSheetUrl.set(
          await this.reportService.getStorageDownloadUrl(report.attendanceSheet.storagePath),
        );
      } catch {
        // Ignore preview failure
      }
    }
  }

  async decide(decision: 'Approved' | 'Returned'): Promise<void> {
    const r = this.selected();
    if (!r) return;

    if (decision === 'Returned' && !this.reviewNote.trim()) {
      this.error.set('Please enter an Admin Review Note explaining why the report is returned.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.decisionMessage.set('');
    try {
      await this.reportService.reviewReport(r.reportId, decision, this.reviewNote);
      const updated: ActivityReport = {
        ...r,
        status: decision,
        reviewComment: this.reviewNote.trim(),
      };
      this.allReports.update((list) =>
        list.map((item) => (item.reportId === r.reportId ? updated : item)),
      );

      if (decision === 'Approved') {
        await this.router.navigate(['/approval'], { replaceUrl: true });
        const nextPending =
          this.allReports().find((item) => item.status === 'Submitted') ||
          this.allReports().find((item) => item.status === 'Returned') ||
          null;
        if (nextPending) {
          await this.selectReport(nextPending);
        } else {
          this.selected.set(null);
          this.selectedPhotos.set([]);
          this.photoUrls.set({});
          this.attendanceSheetUrl.set('');
        }
        this.decisionMessage.set('Report approved and locked for export.');
      } else {
        this.selected.set(updated);
        this.decisionMessage.set('Report returned to volunteer for revision.');
      }
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to save review decision.');
    } finally {
      this.saving.set(false);
    }
  }
}
