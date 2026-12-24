import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { ReportTemplate, TemplateType } from '../../core/models/nss.models';
import {
  REQUIRED_REPORT_PLACEHOLDERS,
  TemplateService,
  TemplateValidationResult,
} from '../../core/services/template.service';
import {
  EmptyStateComponent,
  ErrorBannerComponent,
  LoadingStateComponent,
} from '../../shared/components/state-feedback.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [
    FormsModule,
    StatusBadgeComponent,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorBannerComponent,
  ],
  template: `
    <div class="w-full max-w-7xl mx-auto px-page-margin lg:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-md">
      <div class="flex flex-wrap items-center justify-between gap-gutter-md">
        <div class="flex flex-col gap-gutter-xs">
          <h1 class="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Templates Management
          </h1>
          <p class="font-body text-body-md text-on-surface-variant">
            Upload .docx report or plan templates and validate required placeholders.
          </p>
        </div>

        <a
          href="/templates/nss-day-report-sample.docx"
          download
          class="inline-flex items-center gap-gutter-sm px-gutter-md py-2 rounded border border-outline-variant bg-surface text-primary hover:bg-surface-container font-label text-label-lg"
        >
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
          <span>Download Sample Template</span>
        </a>
      </div>

      <app-error-banner [message]="error()" [showRetry]="true" (retry)="loadTemplates()" />

      @if (message()) {
        <div role="status" class="rounded-md bg-emerald-container border border-emerald/40 px-gutter-md py-3 flex items-center gap-2">
          <span class="material-symbols-outlined text-emerald text-[18px]" aria-hidden="true">check_circle</span>
          <span class="font-label text-label-md text-on-emerald-container">{{ message() }}</span>
        </div>
      }

      <!-- Upload + Placeholder Validation Cards -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start">
        <article class="lg:col-span-6 bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <h2 class="font-title text-title-lg text-on-surface">Upload .docx Template</h2>

          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md text-on-surface">Template Name</span>
            <input
              type="text"
              [(ngModel)]="templateName"
              placeholder="e.g. College NSS Report Format 2026"
              class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </label>

          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md text-on-surface">Template Type</span>
            <select
              [(ngModel)]="templateType"
              (ngModelChange)="revalidateSelected()"
              class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="report">Report</option>
              <option value="plan">Plan (Upload &amp; Store)</option>
            </select>
          </label>

          <label class="rounded-md border-2 border-dashed border-outline-variant hover:border-primary bg-surface-container/50 p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm cursor-pointer">
            <input type="file" accept=".docx" class="hidden" (change)="onFileSelected($event)" />
            <span class="material-symbols-outlined text-primary text-[32px]" aria-hidden="true">description</span>
            <p class="font-title text-title-sm text-on-surface">
              {{ selectedFile ? selectedFile.name : 'Browse your .docx template file' }}
            </p>
            <p class="font-body text-body-sm text-on-surface-variant">
              Supports .docx up to 10 MB
            </p>
          </label>

          @if (validation()?.valid && selectedFile) {
            <button
              type="button"
              (click)="uploadTemplate()"
              [disabled]="uploading()"
              class="self-start inline-flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg cursor-pointer disabled:opacity-50"
            >
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span>
              <span>{{ uploading() ? 'Uploading...' : templateType === 'report' ? 'Upload & Set Active' : 'Upload Plan Template' }}</span>
            </button>
          }
        </article>

        <!-- Placeholder Validation Card -->
        <article class="lg:col-span-6 bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-title text-title-lg text-on-surface">Placeholder Validation</h2>
            @if (validation()) {
              <span
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-md"
                [class]="validation()!.valid ? 'bg-emerald-container text-on-emerald-container' : 'bg-error-container text-on-error-container'"
              >
                {{ validation()!.foundPlaceholders.length }}/{{ requiredTokens.length }} Matched
              </span>
            }
          </div>

          @if (validation()?.errors?.length) {
            <div class="rounded border border-error/30 bg-error-container p-3 flex flex-col gap-1">
              @for (err of validation()!.errors; track err) {
                <p class="font-body text-body-sm text-on-error-container">{{ err }}</p>
              }
            </div>
          }

          <div class="flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md text-on-surface-variant">
              Required Report Placeholders
            </span>
            <div class="flex flex-wrap gap-1.5">
              @for (token of requiredTokens; track token) {
                <span
                  class="px-2 py-1 rounded font-mono text-mono-sm"
                  [class]="isMatched(token) ? 'bg-emerald-container text-on-emerald-container' : 'bg-surface-container text-on-surface-variant'"
                >
                  {{ '{{' + token + '}}' }}
                </span>
              }
            </div>
          </div>

          @if (validation()?.unknownPlaceholders?.length) {
            <div class="flex flex-col gap-gutter-sm">
              <span class="font-label text-label-md text-on-error-container">Unknown Placeholders</span>
              <div class="flex flex-wrap gap-1.5">
                @for (u of validation()!.unknownPlaceholders; track u) {
                  <span class="px-2 py-1 rounded bg-error-container text-on-error-container font-mono text-mono-sm">
                    {{ '{{' + u + '}}' }}
                  </span>
                }
              </div>
            </div>
          } @else {
            <div class="flex flex-col gap-gutter-xs">
              <span class="font-label text-label-md text-on-surface-variant">Unknown Placeholders</span>
              <p class="font-body text-body-sm text-outline">
                {{ validation() ? 'None detected in uploaded template.' : 'Select a .docx file to validate placeholders.' }}
              </p>
            </div>
          }
        </article>
      </section>

      <!-- Unit Templates List -->
      <section class="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <h2 class="font-title text-title-lg text-on-surface">Unit Templates</h2>

        @if (loading()) {
          <app-loading-state message="Loading unit templates..." />
        } @else if (templates().length === 0) {
          <app-empty-state
            icon="description"
            title="No custom templates uploaded"
            description="Reports currently use the built-in college sample template."
          />
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-outline-variant bg-surface-container/60">
                  <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Name</th>
                  <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Type</th>
                  <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
                  <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline-variant">
                @for (t of templates(); track t.templateId) {
                  <tr class="hover:bg-surface-container/40">
                    <td class="px-gutter-md py-3.5 font-title text-title-sm text-on-surface">{{ t.name }}</td>
                    <td class="px-gutter-md py-3.5 font-body text-body-sm text-on-surface-variant capitalize">{{ t.type }}</td>
                    <td class="px-gutter-md py-3.5">
                      <app-status-badge
                        [status]="t.active ? 'Active' : 'Inactive'"
                        [label]="t.type === 'plan' ? 'Stored' : t.active ? 'Active' : 'Inactive'"
                        [showDot]="false"
                      />
                    </td>
                    <td class="px-gutter-md py-3.5 text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-1.5">
                        @if (t.type === 'report' && !t.active) {
                          <button
                            type="button"
                            (click)="activate(t)"
                            class="px-2.5 py-1 rounded border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-md cursor-pointer"
                          >
                            Set Active
                          </button>
                        }
                        <button
                          type="button"
                          (click)="remove(t)"
                          class="px-2.5 py-1 rounded border border-outline-variant text-on-error-container hover:bg-error-container font-label text-label-md cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
})
export class TemplatesComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly templateService = inject(TemplateService);

  readonly requiredTokens = REQUIRED_REPORT_PLACEHOLDERS;
  readonly templates = signal<ReportTemplate[]>([]);
  readonly validation = signal<TemplateValidationResult | null>(null);
  readonly loading = signal(true);
  readonly uploading = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  templateName = '';
  templateType: TemplateType = 'report';
  selectedFile: File | null = null;

  async ngOnInit(): Promise<void> {
    await this.loadTemplates();
  }

  async loadTemplates(): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    try {
      this.templates.set(await this.templateService.listTemplates(unitId));
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load templates.');
    } finally {
      this.loading.set(false);
    }
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.selectedFile = file;
    if (!this.templateName) {
      this.templateName = file.name.replace(/\.docx$/i, '');
    }
    this.validation.set(await this.templateService.validateDocxFile(file, this.templateType));
  }

  async revalidateSelected(): Promise<void> {
    if (this.selectedFile) {
      this.validation.set(
        await this.templateService.validateDocxFile(this.selectedFile, this.templateType),
      );
    }
  }

  isMatched(token: string): boolean {
    return this.validation()?.foundPlaceholders.includes(token) ?? false;
  }

  async uploadTemplate(): Promise<void> {
    const unitId = this.auth.unitId();
    const user = this.auth.firebaseUser();
    const val = this.validation();
    if (!unitId || !user || !this.selectedFile || !val?.valid) return;

    this.uploading.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await this.templateService.uploadTemplate(
        unitId,
        user.uid,
        this.templateName,
        this.templateType,
        this.selectedFile,
        val.foundPlaceholders,
        this.templateType === 'report',
      );
      this.selectedFile = null;
      this.validation.set(null);
      this.templateName = '';
      this.message.set(
        this.templateType === 'report'
          ? 'Report template uploaded and set active.'
          : 'Plan template uploaded and stored.',
      );
      await this.loadTemplates();
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Template upload failed.');
    } finally {
      this.uploading.set(false);
    }
  }

  async activate(t: ReportTemplate): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId) return;
    await this.templateService.setActiveTemplate(unitId, t.templateId, t.type);
    await this.loadTemplates();
  }

  async remove(t: ReportTemplate): Promise<void> {
    await this.templateService.deleteTemplate(t);
    await this.loadTemplates();
  }
}
