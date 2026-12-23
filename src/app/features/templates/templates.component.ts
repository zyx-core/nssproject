import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { ReportTemplate, TemplateType } from '../../core/models/nss.models';
import {
  SUPPORTED_PLACEHOLDERS,
  TemplateService,
  TemplateValidationResult,
} from '../../core/services/template.service';

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="container">
      <div class="space-between" style="margin-bottom: 12px;">
        <div>
          <h2 style="margin: 0;">DOCX Report Templates</h2>
          <p class="muted" style="margin: 2px 0 0;">Upload college DOCX templates and validate supported placeholders.</p>
        </div>
        <a href="/templates/nss-day-report-sample.docx" download class="btn btn-secondary btn-sm">
          Download Sample Template
        </a>
      </div>

      @if (message()) {
        <div class="alert alert-success">{{ message() }}</div>
      }
      @if (error()) {
        <div class="alert alert-error">{{ error() }}</div>
      }

      <div class="card">
        <h3 style="margin-top: 0;">Upload New Template</h3>
        <p class="muted">
          Supported placeholders:
          <code>{{ supportedList }}</code>
        </p>

        <div class="grid-2" style="margin-bottom: 12px;">
          <div>
            <label>Template Name</label>
            <input [(ngModel)]="templateName" placeholder="e.g. College NSS Report Format 2026" />
          </div>
          <div>
            <label>Template Type</label>
            <select [(ngModel)]="templateType">
              <option value="report">Report Template</option>
              <option value="plan">Plan Template</option>
            </select>
          </div>
        </div>

        <input type="file" accept=".docx" (change)="onFileSelected($event)" />

        @if (validation()) {
          <div style="margin-top: 12px;">
            @if (validation()!.errors.length > 0) {
              <div class="alert alert-error">
                @for (err of validation()!.errors; track err) {
                  <div>{{ err }}</div>
                }
              </div>
            } @else {
              <div class="alert alert-success">
                Valid DOCX template. Found placeholders:
                <code>{{ validation()!.foundPlaceholders.join(', ') }}</code>
              </div>
            }
            @if (validation()!.missingRecommended.length > 0) {
              <div class="alert alert-info">
                Recommended placeholders not found:
                <code>{{ validation()!.missingRecommended.join(', ') }}</code>
              </div>
            }
            @if (validation()!.valid && selectedFile) {
              <button class="btn" type="button" (click)="uploadTemplate()" [disabled]="uploading()">
                {{ uploading() ? 'Uploading...' : 'Upload & Set Active' }}
              </button>
            }
          </div>
        }
      </div>

      <div class="card">
        <h3 style="margin-top: 0;">Unit Templates</h3>
        @if (templates().length === 0) {
          <p class="muted">No custom templates uploaded yet. Using the built-in college sample template.</p>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (t of templates(); track t.templateId) {
                  <tr>
                    <td><strong>{{ t.name }}</strong></td>
                    <td>{{ t.type }}</td>
                    <td>
                      <span class="badge" [class.badge-approved]="t.active" [class.badge-draft]="!t.active">
                        {{ t.active ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="row">
                      @if (!t.active) {
                        <button class="btn btn-secondary btn-sm" type="button" (click)="activate(t)">Set Active</button>
                      }
                      <button class="btn btn-danger btn-sm" type="button" (click)="remove(t)">Delete</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
})
export class TemplatesComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly templateService = inject(TemplateService);

  readonly supportedList = SUPPORTED_PLACEHOLDERS.map((p) => `{{${p}}}`).join(', ');
  readonly templates = signal<ReportTemplate[]>([]);
  readonly validation = signal<TemplateValidationResult | null>(null);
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
    if (!unitId) return;
    this.templates.set(await this.templateService.listTemplates(unitId));
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.selectedFile = file;
    if (!this.templateName) {
      this.templateName = file.name.replace(/\.docx$/i, '');
    }
    this.validation.set(await this.templateService.validateDocxFile(file));
  }

  async uploadTemplate(): Promise<void> {
    const unitId = this.auth.unitId();
    const user = this.auth.firebaseUser();
    const val = this.validation();
    if (!unitId || !user || !this.selectedFile || !val?.valid) return;

    this.uploading.set(true);
    this.error.set('');
    try {
      await this.templateService.uploadTemplate(
        unitId,
        user.uid,
        this.templateName,
        this.templateType,
        this.selectedFile,
        val.foundPlaceholders,
        true,
      );
      this.selectedFile = null;
      this.validation.set(null);
      this.templateName = '';
      this.message.set('Template uploaded and activated.');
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
