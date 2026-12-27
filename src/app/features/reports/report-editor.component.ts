import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ActivityReport, AiQuota, ReportPhoto } from '../../core/models/nss.models';
import { AiService } from '../../core/services/ai.service';
import { DocxGeneratorService } from '../../core/services/docx-generator.service';
import { MAX_PHOTOS_PER_REPORT, ReportService } from '../../core/services/report.service';
import {
  ErrorBannerComponent,
  LoadingStateComponent,
} from '../../shared/components/state-feedback.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

interface PendingUpload {
  id: string;
  file: File;
  progress: number;
  error?: string;
}

@Component({
  selector: 'app-report-editor',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    StatusBadgeComponent,
    LoadingStateComponent,
    ErrorBannerComponent,
  ],
  template: `
    <div class="min-h-screen flex flex-col pb-24">
      @if (loading()) {
        <div class="w-full max-w-3xl mx-auto px-page-margin md:px-gutter-lg py-gutter-md">
          <app-loading-state message="Loading activity report..." />
        </div>
      } @else if (!report()) {
        <div class="w-full max-w-3xl mx-auto px-page-margin md:px-gutter-lg py-gutter-md flex flex-col gap-gutter-md">
          <app-error-banner [message]="error() || 'Report not found or you do not have access.'" />
          <a
            routerLink="/reports"
            class="self-start inline-flex items-center gap-1.5 px-gutter-md py-2 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container font-label text-label-lg"
          >
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
            <span>Back to Reports</span>
          </a>
        </div>
      } @else {
        <!-- Main Form Content -->
        <main class="flex-1 w-full max-w-3xl mx-auto px-page-margin md:px-gutter-lg py-gutter-md flex flex-col gap-gutter-md no-print">
          <!-- Report Context Bar -->
          <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div class="flex items-center gap-gutter-sm min-w-0">
              <a
                routerLink="/reports"
                class="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
                <span>Reports</span>
              </a>
              <span class="text-outline">/</span>
              <app-status-badge [status]="report()!.status" [compact]="true" />
            </div>

            <div class="flex items-center gap-gutter-xs">
              <button
                type="button"
                (click)="downloadDocx()"
                [disabled]="generatingDocx() || preparingPrint()"
                class="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
                <span>{{ generatingDocx() ? 'Loading images...' : '.docx' }}</span>
              </button>
              <button
                type="button"
                (click)="printReport()"
                [disabled]="preparingPrint() || generatingDocx()"
                class="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">print</span>
                <span>{{ preparingPrint() ? 'Loading images...' : 'Print PDF' }}</span>
              </button>
            </div>
          </div>

          <app-error-banner [message]="error()" />

          @if (message()) {
            <div role="status" class="rounded-md bg-emerald-container border border-emerald/40 px-gutter-md py-3 flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald text-[18px]" aria-hidden="true">check_circle</span>
              <span class="font-label text-label-md text-on-emerald-container">{{ message() }}</span>
            </div>
          }

          @if (report()!.status === 'Returned' && report()!.reviewComment) {
            <div role="alert" class="rounded-md bg-error-container border border-error/30 px-gutter-md py-3 flex items-start gap-2">
              <span class="material-symbols-outlined text-error text-[18px] shrink-0 mt-0.5" aria-hidden="true">assignment_return</span>
              <div class="font-body text-body-sm text-on-error-container">
                <strong>Returned by Admin:</strong> {{ report()!.reviewComment }}
              </div>
            </div>
          }

          <!-- Activity Details Card -->
          <section class="bg-surface border border-outline-variant rounded-md p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
            <header class="flex items-center gap-gutter-sm">
              <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">event_note</span>
              <h2 class="font-title text-title-lg text-on-surface">Activity Details</h2>
            </header>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-md text-on-surface inline-flex items-center gap-1">
                  <span class="material-symbols-outlined text-outline text-[15px]" aria-hidden="true">calendar_today</span>
                  Date <span class="text-error">*</span>
                </span>
                <input
                  type="date"
                  [(ngModel)]="formDate"
                  required
                  [disabled]="!canEdit()"
                  class="w-full rounded border border-outline-variant bg-surface px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:bg-surface-container/60"
                />
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-md text-on-surface inline-flex items-center gap-1">
                  <span class="material-symbols-outlined text-outline text-[15px]" aria-hidden="true">schedule</span>
                  Duration <span class="text-error">*</span>
                </span>
                <input
                  type="text"
                  [(ngModel)]="formDuration"
                  required
                  [disabled]="!canEdit()"
                  placeholder="e.g. 2 hrs or 9:00 AM to 11:00 AM"
                  class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:bg-surface-container/60"
                />
              </label>

              <label class="flex flex-col gap-1.5 sm:col-span-2">
                <span class="font-label text-label-md text-on-surface inline-flex items-center gap-1">
                  <span class="material-symbols-outlined text-outline text-[15px]" aria-hidden="true">title</span>
                  Program <span class="text-error">*</span>
                </span>
                <input
                  type="text"
                  [(ngModel)]="formTitle"
                  required
                  [disabled]="!canEdit()"
                  placeholder="Enter program name"
                  class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:bg-surface-container/60"
                />
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-md text-on-surface inline-flex items-center gap-1">
                  <span class="material-symbols-outlined text-outline text-[15px]" aria-hidden="true">groups</span>
                  No. of Volunteers Participated <span class="text-error">*</span>
                </span>
                <input
                  type="number"
                  [(ngModel)]="formParticipants"
                  required
                  [disabled]="!canEdit()"
                  min="1"
                  class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:bg-surface-container/60"
                />
              </label>

              <label class="flex flex-col gap-1.5">
                <span class="font-label text-label-md text-on-surface inline-flex items-center gap-1">
                  <span class="material-symbols-outlined text-outline text-[15px]" aria-hidden="true">location_on</span>
                  Place <span class="text-error">*</span>
                </span>
                <input
                  type="text"
                  [(ngModel)]="formPlace"
                  required
                  [disabled]="!canEdit()"
                  placeholder="Venue, City"
                  class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:bg-surface-container/60"
                />
              </label>
            </div>
          </section>

          <!-- Section 1: Hints & AI Expansion (No @[location] instruction banner) -->
          <section class="bg-surface border border-outline-variant rounded-md p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
            <header class="flex items-center gap-gutter-sm">
              <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">edit_note</span>
              <h2 class="font-title text-title-lg text-on-surface">1. Hints &amp; AI Expansion</h2>
            </header>

            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-md text-on-surface">
                Activity Notes &amp; Hints <span class="text-error">*</span>
              </span>
              <textarea
                rows="3"
                [(ngModel)]="formNotes"
                required
                [disabled]="!canEdit()"
                placeholder="Enter key activity notes and hints..."
                class="w-full rounded border border-outline-variant bg-surface px-3 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:bg-surface-container/60"
              ></textarea>
            </label>

            @if (canEdit()) {
              <button
                type="button"
                (click)="rephraseAndExpand()"
                [disabled]="aiLoading()"
                class="w-full sm:w-auto self-start inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary-container border border-primary text-primary hover:bg-info-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
              >
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">auto_awesome</span>
                <span class="font-label text-label-lg">
                  {{ aiLoading() ? 'Expanding...' : 'Rephrase & Expand with AI' }}
                </span>
              </button>
            }

            @if (aiFallbackMessage()) {
              <div role="status" class="rounded border border-amber-accent/40 bg-amber-banner p-3 flex items-start gap-2">
                <span class="material-symbols-outlined text-amber-accent text-[18px] shrink-0 mt-0.5" aria-hidden="true">info</span>
                <span class="font-body text-body-sm text-on-amber-banner">{{ aiFallbackMessage() }}</span>
              </div>
            }

            @if (aiDraftPreview()) {
              <div class="rounded-md bg-primary-container/40 border border-primary/40 p-gutter-md flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-title text-title-sm text-on-primary-container">AI Suggested Highlights</span>
                  @if (aiQuota()) {
                    <span class="font-mono text-mono-sm text-on-surface-variant">
                      {{ aiQuota()!.remaining }}/{{ aiQuota()!.limit }} left today
                    </span>
                  }
                </div>
                <p class="font-body text-body-md text-on-surface whitespace-pre-wrap">{{ aiDraftPreview() }}</p>
                <div class="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    (click)="acceptAiDraft()"
                    class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md cursor-pointer"
                  >
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">check</span>
                    <span>Accept &amp; Apply</span>
                  </button>
                  <button
                    type="button"
                    (click)="aiDraftPreview.set('')"
                    class="px-3 py-1.5 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container font-label text-label-md cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            }

            <div class="rounded-md bg-surface-container/60 border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div class="flex items-center justify-between gap-gutter-sm">
                <span class="font-title text-title-sm text-on-surface">Highlights of program (Editable)</span>
              </div>
              <textarea
                rows="6"
                [(ngModel)]="formSummary"
                [disabled]="!canEdit()"
                placeholder="Write or refine the formal highlights of the program..."
                class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:bg-surface-container/60"
              ></textarea>
            </div>
          </section>

          <!-- Section 2: Activity Photos (Up to 10, original unchanged, no GPS OK badge) -->
          <section class="bg-surface border border-outline-variant rounded-md p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
            <header class="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div class="flex items-center gap-gutter-sm">
                <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">photo_library</span>
                <h2 class="font-title text-title-lg text-on-surface">
                  2. Activity Photos ({{ photos().length }}/{{ maxPhotos }})
                </h2>
              </div>
              <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-container text-on-emerald-container font-label text-label-sm">
                <span class="material-symbols-outlined text-[14px]" aria-hidden="true">verified</span>
                <span>Original JPG/PNG files preserved</span>
              </span>
            </header>

            @for (u of pendingUploads(); track u.id) {
              <div class="rounded border border-outline-variant bg-surface-container/50 p-3 flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="font-body text-body-sm text-on-surface truncate">{{ u.file.name }} ({{ u.progress }}%)</p>
                  @if (u.error) {
                    <p class="font-body text-body-sm text-error">{{ u.error }}</p>
                  }
                </div>
                @if (u.error) {
                  <button
                    type="button"
                    (click)="retryUpload(u)"
                    class="px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm cursor-pointer shrink-0"
                  >
                    Retry
                  </button>
                }
              </div>
            }

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
              @for (p of photos(); track p.photoId) {
                <div class="relative group rounded border border-outline-variant overflow-hidden bg-surface-container aspect-[4/3]">
                  @if (photoUrls()[p.photoId]) {
                    <img
                      [src]="photoUrls()[p.photoId]"
                      [alt]="p.fileName"
                      (error)="onPhotoImgError(p.photoId)"
                      class="w-full h-full object-cover"
                    />
                  } @else if (photoErrors()[p.photoId]) {
                    <div class="w-full h-full p-2 flex flex-col items-center justify-center text-center gap-1">
                      <span class="material-symbols-outlined text-error text-[20px]" aria-hidden="true">broken_image</span>
                      <span class="font-body text-body-sm text-on-error-container line-clamp-2">{{ photoErrors()[p.photoId] }}</span>
                      <button
                        type="button"
                        (click)="loadPhotoUrl(p)"
                        class="px-2 py-0.5 rounded bg-surface border border-outline-variant font-label text-label-sm text-primary cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  } @else {
                    <div class="w-full h-full flex items-center justify-center text-outline font-body text-body-sm">
                      Loading...
                    </div>
                  }
                  @if (canEdit()) {
                    <button
                      type="button"
                      (click)="removePhoto(p)"
                      aria-label="Remove photo"
                      class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-on-surface/80 text-surface flex items-center justify-center hover:bg-error cursor-pointer"
                    >
                      <span class="material-symbols-outlined text-[14px]" aria-hidden="true">close</span>
                    </button>
                  }
                </div>
              }

              @if (canEdit() && photos().length < maxPhotos) {
                <label class="aspect-[4/3] rounded border-2 border-dashed border-outline-variant bg-surface-container/50 hover:border-primary hover:bg-primary-container flex flex-col items-center justify-center gap-1 text-primary transition-colors duration-state-change ease-state-change cursor-pointer">
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/heic,image/heif,.heic,.heif"
                    multiple
                    class="hidden"
                    (change)="onPhotosSelected($event)"
                  />
                  <span class="material-symbols-outlined text-[22px]" aria-hidden="true">add_a_photo</span>
                  <span class="font-label text-label-md">+ Add Photo</span>
                </label>
              }
            </div>
          </section>

          <!-- Section 3: Attendance Sheet Photo (Required · Page 2) -->
          <section class="bg-surface border border-outline-variant rounded-md p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
            <header class="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div class="flex items-center gap-gutter-sm">
                <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">fact_check</span>
                <h2 class="font-title text-title-lg text-on-surface">3. Attendance Sheet Photo</h2>
              </div>
              <span
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-sm"
                [class]="report()!.attendanceSheet ? 'bg-emerald-container text-on-emerald-container' : 'bg-amber-banner text-on-amber-banner'"
              >
                <span class="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {{ report()!.attendanceSheet ? 'check_circle' : 'warning' }}
                </span>
                <span>{{ report()!.attendanceSheet ? 'Required · Page 2 Attached' : 'Required · Missing' }}</span>
              </span>
            </header>

            <p class="font-body text-body-sm text-on-surface-variant">
              Required before submission. Upload a clear JPG or PNG photo of the signed physical NSS attendance sheet—it is always attached as Page 2.
            </p>

            @if (sheetUploadProgress() !== null) {
              <div class="rounded border border-outline-variant bg-surface-container/50 p-3 font-body text-body-sm text-on-surface">
                Uploading attendance sheet... {{ sheetUploadProgress() }}%
              </div>
            }

            @if (report()!.attendanceSheet) {
              <div class="rounded-md border border-outline-variant bg-surface-container/40 p-3 flex items-center justify-between gap-gutter-sm">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-20 h-24 rounded border border-outline-variant overflow-hidden bg-surface shrink-0 flex items-center justify-center">
                    @if (attendanceSheetUrl()) {
                      <a [href]="attendanceSheetUrl()" target="_blank" rel="noopener" class="w-full h-full block" title="Open full-size attendance sheet">
                        <img
                          [src]="attendanceSheetUrl()"
                          alt="Signed NSS attendance sheet photo"
                          (error)="onSheetImgError()"
                          class="w-full h-full object-cover"
                        />
                      </a>
                    } @else if (sheetLoadError()) {
                      <button
                        type="button"
                        (click)="loadAttendanceSheetUrl()"
                        class="text-center p-1 font-label text-label-sm text-primary cursor-pointer"
                      >
                        Retry
                      </button>
                    } @else {
                      <span class="font-body text-body-sm text-outline">Loading...</span>
                    }
                  </div>
                  <div class="min-w-0 flex flex-col gap-0.5">
                    <span class="font-title text-title-sm text-on-surface truncate">
                      {{ report()!.attendanceSheet!.fileName }}
                    </span>
                    <span class="font-mono text-mono-sm text-on-surface-variant">
                      {{ formatBytes(report()!.attendanceSheet!.sizeBytes) }} · Original photo
                    </span>
                    @if (sheetLoadError()) {
                      <span class="font-body text-body-sm text-error">{{ sheetLoadError() }}</span>
                    } @else {
                      <span class="inline-flex items-center gap-1 font-label text-label-sm text-on-emerald-container mt-0.5">
                        <span class="material-symbols-outlined text-[14px]" aria-hidden="true">verified</span>
                        Always attached as Page 2
                      </span>
                    }
                  </div>
                </div>

                @if (canEdit()) {
                  <button
                    type="button"
                    (click)="removeAttendanceSheet()"
                    aria-label="Remove attendance sheet photo"
                    class="w-8 h-8 rounded border border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-container hover:text-error flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                  </button>
                }
              </div>
            }

            @if (canEdit()) {
              <label class="w-full rounded-md border-2 border-dashed border-outline-variant hover:border-primary hover:bg-primary-container/30 px-gutter-md py-4 flex flex-col items-center justify-center gap-1.5 text-on-surface-variant hover:text-primary transition-colors duration-state-change ease-state-change cursor-pointer">
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/heic,image/heif,.heic,.heif"
                  class="hidden"
                  (change)="onAttendanceSheetSelected($event)"
                />
                <span class="material-symbols-outlined text-[24px]" aria-hidden="true">upload_file</span>
                <span class="font-label text-label-lg">
                  {{ report()!.attendanceSheet ? 'Replace Attendance Sheet Photo' : '+ Add Required Attendance Sheet Photo' }}
                </span>
                <span class="font-body text-body-sm text-outline">
                  JPG or PNG · Always attached as Page 2
                </span>
              </label>
            }
          </section>
        </main>

        <!-- Floating AI Chatbot Trigger -->
        <button
          type="button"
          (click)="showAiDrawer.set(true)"
          aria-label="Open Report AI Assistant"
          class="no-print fixed bottom-20 right-4 md:right-8 z-40 w-12 h-12 rounded-full bg-primary text-on-primary border border-primary-hover hover:bg-primary-hover shadow-md flex items-center justify-center transition-colors duration-state-change ease-state-change cursor-pointer"
        >
          <span class="material-symbols-outlined text-[22px]" aria-hidden="true">smart_toy</span>
        </button>

        <!-- Sticky Bottom Action Bar -->
        @if (canEdit()) {
          <footer class="no-print fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-outline-variant">
            <div class="max-w-3xl mx-auto px-page-margin md:px-gutter-lg py-3 flex items-center justify-between gap-gutter-sm">
              <div class="flex items-center gap-gutter-xs">
                <a
                  routerLink="/reports"
                  class="px-3 py-2 rounded text-on-surface-variant hover:bg-surface-container font-label text-label-lg"
                >
                  Cancel
                </a>
                @if (report()!.status === 'Draft') {
                  <button
                    type="button"
                    (click)="showDeleteModal.set(true)"
                    [disabled]="saving() || deleting()"
                    class="px-3 py-2 rounded text-error hover:bg-error-container font-label text-label-md cursor-pointer disabled:opacity-50"
                  >
                    Delete
                  </button>
                }
              </div>

              <div class="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  (click)="saveDetails()"
                  [disabled]="saving() || isUploading()"
                  class="px-3.5 py-2 rounded bg-surface border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-lg cursor-pointer disabled:opacity-50"
                >
                  {{ isUploading() ? 'Uploading media...' : saving() ? 'Saving...' : 'Save Draft' }}
                </button>

                <button
                  type="button"
                  (click)="submitForApproval()"
                  [disabled]="saving() || isUploading() || !report()!.attendanceSheet"
                  [title]="!report()!.attendanceSheet ? 'Attach the signed attendance sheet photo (Page 2) before submitting' : ''"
                  class="px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Submit Report
                </button>
              </div>
            </div>
          </footer>
        }

        <!-- Delete Draft Confirmation Modal -->
        @if (showDeleteModal()) {
          <div class="no-print fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-page-margin">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-modal-title"
              class="bg-surface border border-outline-variant rounded-md w-full max-w-md overflow-hidden shadow-lg"
            >
              <header class="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="material-symbols-outlined text-error text-[20px]" aria-hidden="true">delete_forever</span>
                  <h2 id="delete-modal-title" class="font-title text-title-lg text-on-surface">Delete Draft Report?</h2>
                </div>
                <button
                  type="button"
                  [disabled]="deleting()"
                  (click)="showDeleteModal.set(false)"
                  aria-label="Close confirmation"
                  class="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container cursor-pointer disabled:opacity-50"
                >
                  <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
                </button>
              </header>

              <div class="p-gutter-lg flex flex-col gap-gutter-sm">
                <p class="font-body text-body-md text-on-surface">
                  Are you sure you want to permanently delete
                  <strong>{{ formTitle || 'Untitled Activity' }}</strong>?
                </p>
                <p class="font-body text-body-sm text-on-surface-variant">
                  This will remove the draft, all uploaded activity photos, and the attached attendance sheet. This action cannot be undone.
                </p>
              </div>

              <footer class="px-gutter-lg py-gutter-md border-t border-outline-variant bg-surface-container/50 flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  [disabled]="deleting()"
                  (click)="showDeleteModal.set(false)"
                  class="px-4 py-2 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container font-label text-label-lg cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  [disabled]="deleting()"
                  (click)="confirmDeleteDraft()"
                  class="inline-flex items-center gap-2 px-4 py-2 rounded bg-error text-on-error hover:opacity-90 font-label text-label-lg cursor-pointer disabled:opacity-60"
                >
                  @if (deleting()) {
                    <span class="w-4 h-4 rounded-full border-2 border-on-error/40 border-t-on-error animate-spin"></span>
                    <span>Deleting...</span>
                  } @else {
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
                    <span>Delete Draft</span>
                  }
                </button>
              </footer>
            </section>
          </div>
        }

        <!-- AI Chatbot Modal Drawer -->
        @if (showAiDrawer()) {
          <div class="no-print fixed inset-0 z-50 bg-on-surface/50 flex items-end md:items-center justify-center p-0 md:p-page-margin">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="ai-chat-title"
              class="bg-surface border border-outline-variant rounded-t-md md:rounded-md w-full max-w-md overflow-hidden shadow-lg"
            >
              <header class="px-gutter-md py-3 border-b border-outline-variant flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">auto_awesome</span>
                  <h2 id="ai-chat-title" class="font-title text-title-md text-on-surface">Report AI Assistant</h2>
                </div>
                <button
                  type="button"
                  (click)="showAiDrawer.set(false)"
                  aria-label="Close assistant"
                  class="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container cursor-pointer"
                >
                  <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
                </button>
              </header>

              <div class="p-gutter-md flex flex-col gap-gutter-md">
                <div class="flex items-center justify-between gap-2">
                  <p class="font-body text-body-sm text-on-surface-variant">
                    Uses only the open report fields. Changes apply only when accepted.
                  </p>
                  @if (aiQuota()) {
                    <span class="font-mono text-mono-sm text-outline shrink-0">
                      {{ aiQuota()!.remaining }}/{{ aiQuota()!.limit }}
                    </span>
                  }
                </div>

                <app-error-banner [message]="chatError()" />

                @if (chatReply()) {
                  <div class="rounded bg-surface-container p-3 flex flex-col gap-2 max-h-60 overflow-y-auto">
                    <span class="font-label text-label-sm text-primary">AI Suggestion</span>
                    <p class="font-body text-body-sm text-on-surface whitespace-pre-wrap">{{ chatReply() }}</p>
                    @if (canEdit()) {
                      <button
                        type="button"
                        (click)="applyChatToHighlights()"
                        class="self-start inline-flex items-center gap-1 px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md cursor-pointer"
                      >
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">check</span>
                        <span>Accept Suggestion</span>
                      </button>
                    }
                  </div>
                }

                <div class="flex items-center gap-2">
                  <input
                    type="text"
                    [(ngModel)]="chatQuestion"
                    (keyup.enter)="askAiChat()"
                    placeholder="Ask about this report..."
                    class="flex-1 rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    (click)="askAiChat()"
                    [disabled]="aiLoading()"
                    aria-label="Send message"
                    class="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary hover:bg-primary-hover cursor-pointer disabled:opacity-50"
                  >
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        }

        <!-- Print-Only 2-Page Report Sheet (Page 1: Report, Page 2: Attendance Sheet) -->
        <div class="hidden print:block p-6">
          <div style="page-break-after: always;">
            <h1 class="text-center font-bold text-xl mb-4">REPORTS OF CAMPUS ACTIVITIES</h1>
            <table class="w-full border-collapse border border-black text-sm mb-4">
              <tbody>
                <tr>
                  <th class="border border-black p-2 text-left">Date</th>
                  <td class="border border-black p-2">{{ docx.formatDateDDMMYYYY(formDate) }}</td>
                  <th class="border border-black p-2 text-left">Duration</th>
                  <td class="border border-black p-2">{{ formDuration || '-' }}</td>
                  <td class="border border-black p-2">No of volunteers Participated: {{ formParticipants }}</td>
                </tr>
                <tr>
                  <th class="border border-black p-2 text-left">Program</th>
                  <td colspan="4" class="border border-black p-2">{{ formTitle || '-' }}</td>
                </tr>
                <tr>
                  <th class="border border-black p-2 text-left">Place</th>
                  <td colspan="4" class="border border-black p-2">{{ formPlace || '-' }}</td>
                </tr>
                <tr>
                  <th class="border border-black p-2 text-left align-top">Highlights of program</th>
                  <td colspan="4" class="border border-black p-2 whitespace-pre-wrap">{{ formSummary || '-' }}</td>
                </tr>
              </tbody>
            </table>
            @if (photos().length > 0) {
              <div class="grid grid-cols-2 gap-3 mt-4">
                @for (p of photos(); track p.photoId) {
                  @if (photoUrls()[p.photoId]) {
                    <img [src]="photoUrls()[p.photoId]" [alt]="p.fileName" class="w-full h-48 object-cover border border-black" />
                  }
                }
              </div>
            }
          </div>

          <div>
            <h2 class="font-bold text-base mb-3">Signed Attendance Sheet (Page 2)</h2>
            @if (attendanceSheetUrl()) {
              <img [src]="attendanceSheetUrl()" alt="Signed Attendance Sheet" class="w-full max-h-[880px] object-contain border border-black" />
            } @else {
              <p>No attendance sheet attached.</p>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class ReportEditorComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly docx = inject(DocxGeneratorService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly reportService = inject(ReportService);
  private readonly aiService = inject(AiService);

  readonly maxPhotos = MAX_PHOTOS_PER_REPORT;
  readonly report = signal<ActivityReport | null>(null);
  readonly photos = signal<ReportPhoto[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly photoErrors = signal<Record<string, string>>({});
  readonly attendanceSheetUrl = signal<string>('');
  readonly sheetLoadError = signal<string>('');
  readonly pendingUploads = signal<PendingUpload[]>([]);
  readonly sheetUploadProgress = signal<number | null>(null);
  readonly isUploading = computed(
    () => this.pendingUploads().some((u) => !u.error) || this.sheetUploadProgress() !== null,
  );

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly showDeleteModal = signal(false);
  readonly generatingDocx = signal(false);
  readonly preparingPrint = signal(false);
  readonly aiLoading = signal(false);
  readonly aiFallbackMessage = signal('');
  readonly showAiDrawer = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  readonly aiDraftPreview = signal('');
  readonly chatReply = signal('');
  readonly chatError = signal('');
  readonly aiQuota = signal<AiQuota | null>(null);

  formDate = '';
  formDuration = '';
  formTitle = '';
  formParticipants = 0;
  formPlace = '';
  formNotes = '';
  formSummary = '';
  chatQuestion = '';

  readonly canEdit = computed(() => {
    const r = this.report();
    if (!r) return false;
    return (
      r.createdBy === this.auth.firebaseUser()?.uid &&
      (r.status === 'Draft' || r.status === 'Returned')
    );
  });

  async ngOnInit(): Promise<void> {
    // Wait for Firebase Auth + claims to finish initializing on direct page loads/refreshes
    if (!this.auth.authReady()) {
      await new Promise<void>((resolve) => {
        const t = setInterval(() => {
          if (this.auth.authReady()) {
            clearInterval(t);
            resolve();
          }
        }, 30);
      });
    }

    const id = this.route.snapshot.paramMap.get('id');
    const unitId = this.auth.unitId();
    const user = this.auth.firebaseUser();

    if (!id || !unitId || !user) {
      this.loading.set(false);
      return;
    }

    try {
      if (id === 'new') {
        const created = await this.reportService.createDraftReport(
          unitId,
          user.uid,
          this.auth.profile()?.name || user.email || 'Volunteer',
        );
        await this.router.navigate(['/reports', created.reportId], { replaceUrl: true });
        await this.loadReport(created.reportId);
      } else {
        await this.loadReport(id);
      }
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load report.');
    } finally {
      this.loading.set(false);
    }
  }

  private async loadReport(reportId: string): Promise<void> {
    const [r, ph] = await Promise.all([
      this.reportService.getReport(reportId),
      this.reportService.listPhotos(reportId),
    ]);
    this.report.set(r);
    this.photos.set(ph);

    if (r) {
      this.formDate = r.activityDate;
      this.formDuration = r.duration;
      this.formTitle = r.title;
      this.formParticipants = r.participants;
      this.formPlace = r.place;
      this.formNotes = r.notes;
      this.formSummary = r.summary;

      await Promise.all([
        this.loadAttendanceSheetUrl(),
        ...ph.map((p) => this.loadPhotoUrl(p)),
      ]);
    }
  }

  async loadAttendanceSheetUrl(): Promise<void> {
    const path = this.report()?.attendanceSheet?.storagePath;
    if (!path) return;
    this.sheetLoadError.set('');
    try {
      this.attendanceSheetUrl.set(await this.reportService.getStorageDownloadUrl(path));
    } catch (e: unknown) {
      this.attendanceSheetUrl.set('');
      this.sheetLoadError.set(
        e instanceof Error ? e.message : 'Could not load attendance sheet preview.',
      );
    }
  }

  async loadPhotoUrl(p: ReportPhoto): Promise<void> {
    this.photoErrors.update((curr) => {
      const next = { ...curr };
      delete next[p.photoId];
      return next;
    });
    try {
      const url = await this.reportService.getStorageDownloadUrl(p.storagePath);
      this.photoUrls.update((curr) => ({ ...curr, [p.photoId]: url }));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load photo.';
      this.photoErrors.update((curr) => ({ ...curr, [p.photoId]: msg }));
    }
  }

  async onPhotoImgError(photoId: string): Promise<void> {
    const url = this.photoUrls()[photoId];
    this.photoUrls.update((curr) => {
      const next = { ...curr };
      delete next[photoId];
      return next;
    });
    const detail = url ? await this.diagnoseImageUrl(url) : 'No URL';
    this.photoErrors.update((curr) => ({ ...curr, [photoId]: detail }));
  }

  async onSheetImgError(): Promise<void> {
    const url = this.attendanceSheetUrl();
    this.attendanceSheetUrl.set('');
    this.sheetLoadError.set(url ? await this.diagnoseImageUrl(url) : 'No URL');
  }

  private async diagnoseImageUrl(url: string): Promise<string> {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return `HTTP ${res.status}: ${body.slice(0, 80) || res.statusText}`;
      }
      const ct = res.headers.get('content-type') || 'unknown';
      const buf = new Uint8Array(await res.arrayBuffer());
      const hex = Array.from(buf.slice(0, 12))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join(' ');
      return `Unsupported image (${ct}, ${buf.length}B, head: ${hex})`;
    } catch (e: unknown) {
      return e instanceof Error ? e.message : 'Network/CORS error';
    }
  }

  private validateMandatoryFields(): string | null {
    const missing: string[] = [];
    if (!this.formDate.trim()) missing.push('Date');
    if (!this.formDuration.trim()) missing.push('Duration');
    if (!this.formTitle.trim()) missing.push('Program');
    if (!this.formParticipants || Number(this.formParticipants) < 1) {
      missing.push('No. of Volunteers Participated');
    }
    if (!this.formPlace.trim()) missing.push('Place');
    if (!this.formNotes.trim()) missing.push('Activity Notes & Hints');

    if (missing.length > 0) {
      return `Please fill in all required fields: ${missing.join(', ')}.`;
    }
    return null;
  }

  async saveDetails(redirectToList = true): Promise<boolean> {
    const r = this.report();
    if (!r) return false;

    const validationErr = this.validateMandatoryFields();
    if (validationErr) {
      this.error.set(validationErr);
      return false;
    }

    // If Highlights of program was not generated/entered, copy Hints into it
    if (!this.formSummary.trim() && this.formNotes.trim()) {
      this.formSummary = this.formNotes.trim();
    }

    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const patch: Partial<ActivityReport> = {
        activityDate: this.formDate,
        duration: this.formDuration.trim(),
        title: this.formTitle.trim(),
        participants: Number(this.formParticipants) || 0,
        place: this.formPlace.trim(),
        notes: this.formNotes.trim(),
        summary: this.formSummary.trim(),
        photoCount: this.photos().length,
      };
      await this.reportService.updateReport(r.reportId, patch);
      this.report.set({ ...r, ...patch });
      if (redirectToList) {
        await this.router.navigate(['/reports'], { queryParams: { saved: 'draft' } });
      } else {
        this.message.set('Draft saved.');
      }
      return true;
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to save draft.');
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  async submitForApproval(): Promise<void> {
    const r = this.report();
    if (!r) return;
    if (!r.attendanceSheet) {
      this.error.set('Please attach the signed attendance sheet photo (Page 2) before submitting.');
      return;
    }
    const saved = await this.saveDetails(false);
    if (!saved) return;

    this.saving.set(true);
    try {
      await this.reportService.submitReport(r.reportId);
      await this.router.navigate(['/reports'], { queryParams: { saved: 'submitted' } });
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Submission failed.');
    } finally {
      this.saving.set(false);
    }
  }

  async confirmDeleteDraft(): Promise<void> {
    const r = this.report();
    if (!r) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.reportService.deleteDraftReport(r.reportId);
      this.showDeleteModal.set(false);
      await this.router.navigate(['/reports'], { queryParams: { deleted: '1' } });
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Delete failed.');
      this.showDeleteModal.set(false);
    } finally {
      this.deleting.set(false);
    }
  }

  async onPhotosSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    const r = this.report();
    const user = this.auth.firebaseUser();
    if (!r || !user) {
      input.value = '';
      return;
    }

    const availableSlots = MAX_PHOTOS_PER_REPORT - this.photos().length;
    if (files.length > availableSlots) {
      this.error.set(
        `You can upload at most ${availableSlots} more photo(s) (limit ${MAX_PHOTOS_PER_REPORT}).`,
      );
    }

    try {
      for (const file of files.slice(0, availableSlots)) {
        const uploadItem: PendingUpload = { id: crypto.randomUUID(), file, progress: 0 };
        this.pendingUploads.update((list) => [...list, uploadItem]);
        await this.runPhotoUpload(uploadItem);
      }
    } finally {
      input.value = '';
    }
  }

  async retryUpload(item: PendingUpload): Promise<void> {
    this.pendingUploads.update((list) =>
      list.map((u) => (u.id === item.id ? { ...u, error: undefined, progress: 0 } : u)),
    );
    await this.runPhotoUpload(item);
  }

  private async runPhotoUpload(item: PendingUpload): Promise<void> {
    const r = this.report();
    const user = this.auth.firebaseUser();
    if (!r || !user) return;

    try {
      const uploaded = await this.reportService.uploadOriginalPhoto(
        r.unitId,
        r.reportId,
        user.uid,
        item.file,
        (pct) => {
          this.pendingUploads.update((list) =>
            list.map((u) => (u.id === item.id ? { ...u, progress: pct } : u)),
          );
        },
      );
      this.pendingUploads.update((list) => list.filter((u) => u.id !== item.id));
      this.photos.update((list) => [...list, uploaded]);
      await this.reportService.updateReport(r.reportId, { photoCount: this.photos().length });
      await this.loadPhotoUrl(uploaded);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Upload failed.';
      this.pendingUploads.update((list) =>
        list.map((u) => (u.id === item.id ? { ...u, error: msg } : u)),
      );
    }
  }

  async removePhoto(photo: ReportPhoto): Promise<void> {
    const r = this.report();
    if (!r) return;
    const next = this.photos().filter((p) => p.photoId !== photo.photoId);
    await this.reportService.deletePhoto(r.reportId, photo, next.length);
    this.photos.set(next);
  }

  async onAttendanceSheetSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const r = this.report();
    const user = this.auth.firebaseUser();
    if (!file || !r || !user) {
      input.value = '';
      return;
    }

    this.error.set('');
    this.sheetUploadProgress.set(0);
    try {
      const sheet = await this.reportService.uploadAttendanceSheet(
        r.unitId,
        r.reportId,
        user.uid,
        file,
        r.attendanceSheet,
        (pct) => this.sheetUploadProgress.set(pct),
      );
      this.report.set({ ...r, attendanceSheet: sheet });
      this.attendanceSheetUrl.set(
        await this.reportService.getStorageDownloadUrl(sheet.storagePath),
      );
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Attendance sheet upload failed.');
    } finally {
      this.sheetUploadProgress.set(null);
      input.value = '';
    }
  }

  async removeAttendanceSheet(): Promise<void> {
    const r = this.report();
    if (!r || !r.attendanceSheet) return;
    await this.reportService.removeAttendanceSheet(r.reportId, r.attendanceSheet);
    this.report.set({ ...r, attendanceSheet: null });
    this.attendanceSheetUrl.set('');
  }

  async downloadDocx(): Promise<void> {
    const r = this.report();
    if (!r) return;
    this.generatingDocx.set(true);
    this.error.set('');
    try {
      await this.docx.downloadSingleReport({
        ...r,
        activityDate: this.formDate,
        duration: this.formDuration,
        title: this.formTitle,
        place: this.formPlace,
        summary: this.formSummary,
        participants: Number(this.formParticipants) || 0,
      });
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'DOCX generation failed.');
    } finally {
      this.generatingDocx.set(false);
    }
  }

  async printReport(): Promise<void> {
    const r = this.report();
    if (!r) return;
    this.preparingPrint.set(true);
    this.error.set('');
    try {
      // 1. Ensure all signed photo URLs and the Page 2 attendance sheet URL are fetched
      await Promise.all(
        this.photos().map(async (p) => {
          if (!this.photoUrls()[p.photoId]) {
            await this.loadPhotoUrl(p);
          }
        }),
      );
      if (r.attendanceSheet?.storagePath && !this.attendanceSheetUrl()) {
        this.attendanceSheetUrl.set(
          await this.reportService.getStorageDownloadUrl(r.attendanceSheet.storagePath),
        );
      }

      // 2. Preload and decode every image in memory before opening print preview
      const urls = [
        ...this.photos().map((p) => this.photoUrls()[p.photoId]).filter(Boolean),
        this.attendanceSheetUrl(),
      ].filter(Boolean);

      await Promise.all(
        urls.map(
          (src) =>
            new Promise<void>((resolve) => {
              const img = new Image();
              img.onload = () => resolve();
              img.onerror = () => resolve();
              img.src = src;
            }),
        ),
      );

      // Give Angular one tick to render any newly populated src attributes
      await new Promise((r) => setTimeout(r, 80));
      window.print();
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Could not load images for printing.');
    } finally {
      this.preparingPrint.set(false);
    }
  }

  async rephraseAndExpand(): Promise<void> {
    this.aiLoading.set(true);
    this.aiFallbackMessage.set('');
    this.error.set('');
    try {
      const res = await this.aiService.rephraseAndExpand({
        activityDate: this.formDate,
        duration: this.formDuration,
        title: this.formTitle,
        participants: Number(this.formParticipants) || 0,
        place: this.formPlace,
        notes: this.formNotes,
        summary: this.formSummary,
      });
      if (!res.draft) {
        this.aiFallbackMessage.set(
          "Sorry, AI expansion couldn't generate text right now. Please add Highlights of program manually.",
        );
      } else {
        this.aiDraftPreview.set(res.draft);
        this.aiQuota.set(res.quota);
      }
    } catch {
      this.aiFallbackMessage.set(
        "Sorry, AI expansion couldn't complete right now. Please add or edit Highlights of program manually.",
      );
    } finally {
      this.aiLoading.set(false);
    }
  }

  acceptAiDraft(): void {
    this.formSummary = this.aiDraftPreview();
    this.aiDraftPreview.set('');
  }

  async askAiChat(): Promise<void> {
    if (!this.chatQuestion.trim()) return;
    this.aiLoading.set(true);
    this.chatError.set('');
    try {
      const res = await this.aiService.askChatbot(this.chatQuestion, {
        activityDate: this.formDate,
        duration: this.formDuration,
        title: this.formTitle,
        participants: Number(this.formParticipants) || 0,
        place: this.formPlace,
        notes: this.formNotes,
        summary: this.formSummary,
      });
      this.chatReply.set(res.reply);
      this.aiQuota.set(res.quota);
      this.chatQuestion = '';
    } catch (e: unknown) {
      const httpErr = e as { error?: { error?: string }; message?: string };
      this.chatError.set(httpErr?.error?.error || httpErr?.message || 'AI chatbot failed.');
    } finally {
      this.aiLoading.set(false);
    }
  }

  applyChatToHighlights(): void {
    if (this.chatReply()) {
      this.formSummary = this.chatReply();
      this.showAiDrawer.set(false);
    }
  }

  formatBytes(bytes?: number): string {
    if (!bytes) return 'Original file';
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
