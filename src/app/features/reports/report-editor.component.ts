import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import {
  ActivityReport,
  AiQuota,
  AttendanceRecord,
  ReportPhoto,
} from '../../core/models/nss.models';
import { AiService } from '../../core/services/ai.service';
import { DocxGeneratorService } from '../../core/services/docx-generator.service';
import { MAX_PHOTOS_PER_REPORT, ReportService } from '../../core/services/report.service';
import { StudentService } from '../../core/services/student.service';

interface PendingUpload {
  id: string;
  file: File;
  progress: number;
  error?: string;
}

@Component({
  selector: 'app-report-editor',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="container">
      @if (loading()) {
        <div class="card"><p class="muted">Loading report...</p></div>
      } @else if (!report()) {
        <div class="card">
          <p class="alert alert-error">Report not found or you do not have access.</p>
          <a routerLink="/reports" class="btn btn-secondary">Back to Reports</a>
        </div>
      } @else {
        <!-- Top Header -->
        <div class="card no-print">
          <div class="space-between">
            <div>
              <div class="row">
                <h2 style="margin: 0;">{{ report()!.title || 'Activity Report' }}</h2>
                <span class="badge" [class]="'badge-' + report()!.status.toLowerCase()">
                  {{ report()!.status }}
                </span>
              </div>
              <p class="muted" style="margin: 4px 0 0;">
                Date: {{ report()!.activityDate }} • Participants: {{ presentCount() }}
              </p>
            </div>
            <div class="row">
              <button class="btn btn-secondary btn-sm" type="button" (click)="downloadDocx()" [disabled]="generatingDocx()">
                {{ generatingDocx() ? 'Generating...' : 'Download DOCX' }}
              </button>
              <button class="btn btn-secondary btn-sm" type="button" (click)="printReport()">
                Print / Save PDF
              </button>
              <button class="btn btn-secondary btn-sm" type="button" (click)="showAiDrawer.set(!showAiDrawer())">
                AI Assistant
              </button>
            </div>
          </div>

          @if (report()!.status === 'Returned' && report()!.reviewComment) {
            <div class="alert alert-error" style="margin-top: 12px; margin-bottom: 0;">
              <strong>Returned by Program Officer:</strong> {{ report()!.reviewComment }}
            </div>
          }

          <div class="row" style="margin-top: 14px; border-top: 1px solid var(--border); padding-top: 12px;">
            <button class="btn btn-sm" [class.btn-secondary]="activeTab() !== 'details'" type="button" (click)="activeTab.set('details')">
              1. Details
            </button>
            <button class="btn btn-sm" [class.btn-secondary]="activeTab() !== 'attendance'" type="button" (click)="activeTab.set('attendance')">
              2. Attendance ({{ presentCount() }}/{{ attendance().length }})
            </button>
            <button class="btn btn-sm" [class.btn-secondary]="activeTab() !== 'photos'" type="button" (click)="activeTab.set('photos')">
              3. Photos ({{ photos().length }}/{{ maxPhotos }})
            </button>
          </div>
        </div>

        @if (message()) {
          <div class="alert alert-success no-print">{{ message() }}</div>
        }
        @if (error()) {
          <div class="alert alert-error no-print">{{ error() }}</div>
        }

        <!-- Tab 1: Details -->
        @if (activeTab() === 'details') {
          <div class="card no-print">
            <div class="grid-2">
              <div>
                <label>Activity Date</label>
                <input type="date" [(ngModel)]="formDate" [disabled]="!canEdit()" />
              </div>
              <div>
                <label>Duration (hours)</label>
                <input type="number" min="0.5" step="0.5" [(ngModel)]="formHours" [disabled]="!canEdit()" />
              </div>
              <div>
                <label>Program Title</label>
                <input [(ngModel)]="formTitle" [disabled]="!canEdit()" placeholder="e.g. NSS Day" />
              </div>
              <div>
                <label>Place / Venue</label>
                <input [(ngModel)]="formPlace" [disabled]="!canEdit()" placeholder="e.g. College Auditorium" />
              </div>
            </div>

            <div style="margin-top: 12px;">
              <label>Volunteer Notes (used for AI drafting, optional)</label>
              <textarea rows="3" [(ngModel)]="formNotes" [disabled]="!canEdit()" placeholder="Key points, speakers, activities..."></textarea>
            </div>

            <div style="margin-top: 12px;">
              <div class="space-between" style="margin-bottom: 4px;">
                <label style="margin: 0;">Activity Summary / Highlights</label>
                @if (canEdit()) {
                  <button class="btn btn-secondary btn-sm" type="button" (click)="generateAiDraft()" [disabled]="aiLoading()">
                    {{ aiLoading() ? 'Drafting...' : 'Draft with AI' }}
                  </button>
                }
              </div>
              <textarea rows="5" [(ngModel)]="formSummary" [disabled]="!canEdit()" placeholder="Detailed description of the activity..."></textarea>
            </div>

            @if (aiDraftPreview()) {
              <div class="alert alert-info" style="margin-top: 10px;">
                <strong>AI Suggested Draft:</strong>
                <p style="white-space: pre-wrap; margin: 6px 0;">{{ aiDraftPreview() }}</p>
                <div class="row">
                  <button class="btn btn-sm" type="button" (click)="acceptAiDraft()">Apply to Summary</button>
                  <button class="btn btn-secondary btn-sm" type="button" (click)="aiDraftPreview.set('')">Dismiss</button>
                </div>
              </div>
            }

            <div style="margin-top: 12px;">
              <label>Outcomes & Impact</label>
              <textarea rows="3" [(ngModel)]="formOutcomes" [disabled]="!canEdit()" placeholder="Results and community/campus impact..."></textarea>
            </div>

            @if (canEdit()) {
              <div class="row" style="margin-top: 16px;">
                <button class="btn" type="button" (click)="saveDetails()" [disabled]="saving()">
                  {{ saving() ? 'Saving...' : 'Save Draft' }}
                </button>
                <button class="btn btn-success" type="button" (click)="submitForApproval()" [disabled]="saving()">
                  Submit for Approval
                </button>
                @if (report()!.status === 'Draft') {
                  <button class="btn btn-danger btn-sm" type="button" (click)="deleteDraft()" [disabled]="saving()">
                    Delete Draft
                  </button>
                }
              </div>
            }
          </div>
        }

        <!-- Tab 2: Attendance -->
        @if (activeTab() === 'attendance') {
          <div class="card no-print">
            <div class="space-between" style="margin-bottom: 12px;">
              <div class="row">
                <span class="badge badge-approved">Present: {{ presentCount() }}</span>
                <span class="badge badge-returned">Absent: {{ absentCount() }}</span>
                <span class="badge badge-draft">Unmarked: {{ unmarkedCount() }}</span>
              </div>
              @if (canEdit()) {
                <button class="btn btn-secondary btn-sm" type="button" (click)="markAllPresent()">
                  Mark All Present
                </button>
              }
            </div>

            <div class="grid-2" style="margin-bottom: 12px;">
              <input [ngModel]="attSearch()" (ngModelChange)="attSearch.set($event)" placeholder="Search student name or roll no..." />
              <select [ngModel]="attClassFilter()" (ngModelChange)="attClassFilter.set($event)">
                <option value="">All Classes</option>
                @for (c of attClasses(); track c) {
                  <option [value]="c">{{ c }}</option>
                }
              </select>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Roll No</th>
                    <th>Name</th>
                    <th>Class</th>
                    <th>Attendance</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of filteredAttendance(); track row.studentId) {
                    <tr>
                      <td><strong>{{ row.rollNo }}</strong></td>
                      <td>{{ row.name }}</td>
                      <td>{{ row.class || '-' }}</td>
                      <td class="row">
                        <button
                          type="button"
                          class="btn btn-sm"
                          [class.btn-success]="row.present === true"
                          [class.btn-secondary]="row.present !== true"
                          [disabled]="!canEdit()"
                          (click)="setAttendance(row, true)"
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          class="btn btn-sm"
                          [class.btn-danger]="row.present === false"
                          [class.btn-secondary]="row.present !== false"
                          [disabled]="!canEdit()"
                          (click)="setAttendance(row, false)"
                        >
                          Absent
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <!-- Tab 3: Photos -->
        @if (activeTab() === 'photos') {
          <div class="card no-print">
            <h3 style="margin-top: 0;">Activity Photographs (Original Files & EXIF Preserved)</h3>
            <p class="muted">
              Maximum {{ maxPhotos }} photos (JPG, JPEG, PNG, up to 10 MB each). Original files are uploaded untouched.
            </p>

            @if (canEdit() && photos().length < maxPhotos) {
              <input type="file" accept="image/jpeg,image/jpg,image/png" multiple (change)="onPhotosSelected($event)" />
            }

            @for (u of pendingUploads(); track u.id) {
              <div class="alert alert-info" style="margin-top: 10px;">
                <div class="space-between">
                  <span>{{ u.file.name }} ({{ u.progress }}%)</span>
                  @if (u.error) {
                    <button class="btn btn-sm" type="button" (click)="retryUpload(u)">Retry</button>
                  }
                </div>
                @if (u.error) {
                  <div style="color: var(--danger); margin-top: 4px;">{{ u.error }}</div>
                }
              </div>
            }

            <div class="grid-2" style="margin-top: 14px;">
              @for (p of photos(); track p.photoId) {
                <div class="card" style="margin: 0; padding: 10px;">
                  @if (photoUrls()[p.photoId]) {
                    <img [src]="photoUrls()[p.photoId]" [alt]="p.fileName" style="width: 100%; height: 180px; object-fit: cover; border-radius: 6px;" />
                  }
                  <div class="space-between" style="margin-top: 8px;">
                    <span class="muted" style="font-size: 0.8rem; word-break: break-all;">{{ p.fileName }}</span>
                    @if (canEdit()) {
                      <button class="btn btn-danger btn-sm" type="button" (click)="removePhoto(p)">Remove</button>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- Program Officer Review Controls -->
        @if (auth.isPO() && report()!.status === 'Submitted') {
          <div class="card no-print">
            <h3 style="margin-top: 0;">Program Officer Review</h3>
            <label>Review Comment (required if returning)</label>
            <textarea rows="2" [(ngModel)]="reviewComment" placeholder="Add feedback or approval note..."></textarea>
            <div class="row" style="margin-top: 10px;">
              <button class="btn btn-success" type="button" (click)="review('Approved')" [disabled]="saving()">Approve Report</button>
              <button class="btn btn-danger" type="button" (click)="review('Returned')" [disabled]="saving()">Return for Corrections</button>
            </div>
          </div>
        }

        <!-- AI Chatbot Drawer -->
        @if (showAiDrawer()) {
          <div class="card no-print" style="border-color: var(--primary);">
            <div class="space-between">
              <h3 style="margin: 0;">AI Report Assistant</h3>
              @if (aiQuota()) {
                <span class="muted">Remaining today: {{ aiQuota()!.remaining }}/{{ aiQuota()!.limit }}</span>
              }
            </div>
            <p class="muted" style="margin-top: 4px;">
              Uses only the open report fields. Student names, attendance, and photos are never sent to AI.
            </p>
            <div class="row">
              <input [(ngModel)]="chatQuestion" placeholder="Ask to improve grammar, suggest headings, or check missing details..." />
              <button class="btn" type="button" (click)="askAiChat()" [disabled]="aiLoading()">Ask</button>
            </div>
            @if (chatReply()) {
              <div class="alert alert-info" style="margin-top: 10px; white-space: pre-wrap;">{{ chatReply() }}</div>
            }
          </div>
        }

        <!-- Print-Only College Format View (P1) -->
        <div class="card" style="display: none;" [style.display]="'none'"></div>
        <div class="print-sheet card" style="margin-top: 16px;">
          <h2 style="text-align: center; color: var(--primary); margin-top: 0;">REPORTS OF CAMPUS ACTIVITIES</h2>
          <table>
            <tbody>
              <tr><th style="width: 35%;">Date</th><td>{{ docx.formatDateDDMMYYYY(formDate) }}</td></tr>
              <tr><th>Duration</th><td>{{ formHours }} hrs</td></tr>
              <tr><th>No. of Volunteers Participated</th><td>{{ presentCount() }}</td></tr>
              <tr><th>Program</th><td>{{ formTitle }}</td></tr>
              <tr><th>Place</th><td>{{ formPlace || '-' }}</td></tr>
            </tbody>
          </table>
          <h3>Highlights of Program</h3>
          <p style="white-space: pre-wrap;">{{ formSummary || '-' }}</p>
          @if (formOutcomes) {
            <h3>Outcomes</h3>
            <p style="white-space: pre-wrap;">{{ formOutcomes }}</p>
          }
          @if (photos().length > 0) {
            <h3>Photographs</h3>
            <div class="grid-2">
              @for (p of photos(); track p.photoId) {
                @if (photoUrls()[p.photoId]) {
                  <img [src]="photoUrls()[p.photoId]" [alt]="p.fileName" style="width: 100%; max-height: 200px; object-fit: cover;" />
                }
              }
            </div>
          }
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
  private readonly studentService = inject(StudentService);
  private readonly aiService = inject(AiService);

  readonly maxPhotos = MAX_PHOTOS_PER_REPORT;
  readonly report = signal<ActivityReport | null>(null);
  readonly attendance = signal<AttendanceRecord[]>([]);
  readonly photos = signal<ReportPhoto[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly pendingUploads = signal<PendingUpload[]>([]);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly generatingDocx = signal(false);
  readonly aiLoading = signal(false);
  readonly activeTab = signal<'details' | 'attendance' | 'photos'>('details');
  readonly showAiDrawer = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  readonly aiDraftPreview = signal('');
  readonly chatReply = signal('');
  readonly aiQuota = signal<AiQuota | null>(null);

  formDate = '';
  formHours = 2;
  formTitle = '';
  formPlace = '';
  formNotes = '';
  formSummary = '';
  formOutcomes = '';
  reviewComment = '';
  chatQuestion = '';

  readonly attSearch = signal('');
  readonly attClassFilter = signal('');

  readonly presentCount = computed(() => this.attendance().filter((a) => a.present === true).length);
  readonly absentCount = computed(() => this.attendance().filter((a) => a.present === false).length);
  readonly unmarkedCount = computed(() => this.attendance().filter((a) => a.present === null).length);

  readonly attClasses = computed(() =>
    Array.from(new Set(this.attendance().map((a) => a.class).filter(Boolean))).sort(),
  );

  readonly filteredAttendance = computed(() => {
    const term = this.attSearch().trim().toLowerCase();
    const cls = this.attClassFilter();
    return this.attendance().filter((a) => {
      const okClass = !cls || a.class === cls;
      const okTerm = !term || a.name.toLowerCase().includes(term) || a.rollNo.toLowerCase().includes(term);
      return okClass && okTerm;
    });
  });

  readonly canEdit = computed(() => {
    const r = this.report();
    if (!r) return false;
    if (this.auth.isPO()) return true;
    return r.createdBy === this.auth.firebaseUser()?.uid && (r.status === 'Draft' || r.status === 'Returned');
  });

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    const unitId = this.auth.unitId();
    const user = this.auth.firebaseUser();

    if (!id || !unitId || !user) {
      this.loading.set(false);
      return;
    }

    try {
      if (id === 'new') {
        const students = await this.studentService.listStudents(unitId);
        const activeStudents = students.filter((s) => s.active);
        const created = await this.reportService.createDraftReport(
          unitId,
          user.uid,
          this.auth.profile()?.name || user.email || 'Volunteer',
          {},
          activeStudents,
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
    const [r, att, ph] = await Promise.all([
      this.reportService.getReport(reportId),
      this.reportService.listAttendance(reportId),
      this.reportService.listPhotos(reportId),
    ]);
    this.report.set(r);
    this.attendance.set(att);
    this.photos.set(ph);

    if (r) {
      this.formDate = r.activityDate;
      this.formHours = r.hours;
      this.formTitle = r.title;
      this.formPlace = r.place;
      this.formNotes = r.notes;
      this.formSummary = r.summary;
      this.formOutcomes = r.outcomes;
      this.reviewComment = r.reviewComment || '';
    }

    for (const p of ph) {
      this.loadPhotoUrl(p);
    }
  }

  private async loadPhotoUrl(p: ReportPhoto): Promise<void> {
    try {
      const url = await this.reportService.getPhotoDownloadUrl(p.storagePath);
      this.photoUrls.update((curr) => ({ ...curr, [p.photoId]: url }));
    } catch {
      // Ignore individual preview error
    }
  }

  async saveDetails(): Promise<void> {
    const r = this.report();
    if (!r) return;
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const patch: Partial<ActivityReport> = {
        activityDate: this.formDate,
        hours: Number(this.formHours) || 0,
        title: this.formTitle.trim(),
        place: this.formPlace.trim(),
        notes: this.formNotes,
        summary: this.formSummary,
        outcomes: this.formOutcomes,
        participants: this.presentCount(),
        presentCount: this.presentCount(),
        absentCount: this.absentCount(),
      };
      await this.reportService.updateReport(r.reportId, patch);
      this.report.set({ ...r, ...patch });
      this.message.set('Draft saved.');
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to save draft.');
    } finally {
      this.saving.set(false);
    }
  }

  async submitForApproval(): Promise<void> {
    const r = this.report();
    if (!r) return;
    if (this.unmarkedCount() > 0) {
      this.error.set(
        `Cannot submit while ${this.unmarkedCount()} student(s) remain unmarked in Attendance.`,
      );
      this.activeTab.set('attendance');
      return;
    }
    await this.saveDetails();
    this.saving.set(true);
    try {
      await this.reportService.submitReport(r.reportId, this.presentCount(), this.absentCount());
      this.report.set({ ...r, status: 'Submitted' });
      this.message.set('Report submitted for Program Officer review.');
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Submission failed.');
    } finally {
      this.saving.set(false);
    }
  }

  async deleteDraft(): Promise<void> {
    const r = this.report();
    if (!r) return;
    this.saving.set(true);
    try {
      await this.reportService.deleteDraftReport(r.reportId);
      await this.router.navigateByUrl('/reports');
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Delete failed.');
      this.saving.set(false);
    }
  }

  async setAttendance(row: AttendanceRecord, present: boolean): Promise<void> {
    const r = this.report();
    if (!r) return;
    await this.reportService.setAttendanceStatus(r.reportId, row.studentId, present);
    this.attendance.update((list) =>
      list.map((item) => (item.studentId === row.studentId ? { ...item, present } : item)),
    );
  }

  async markAllPresent(): Promise<void> {
    const r = this.report();
    if (!r) return;
    await this.reportService.markAllPresent(r.reportId, this.attendance());
    this.attendance.update((list) => list.map((item) => ({ ...item, present: true })));
  }

  async onPhotosSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = '';
    const r = this.report();
    const user = this.auth.firebaseUser();
    if (!r || !user) return;

    const availableSlots = MAX_PHOTOS_PER_REPORT - this.photos().length;
    if (files.length > availableSlots) {
      this.error.set(`You can upload at most ${availableSlots} more photo(s) (limit ${MAX_PHOTOS_PER_REPORT}).`);
    }

    for (const file of files.slice(0, availableSlots)) {
      const uploadItem: PendingUpload = { id: crypto.randomUUID(), file, progress: 0 };
      this.pendingUploads.update((list) => [...list, uploadItem]);
      await this.runPhotoUpload(uploadItem);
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
    await this.reportService.deletePhoto(r.reportId, photo);
    this.photos.update((list) => list.filter((p) => p.photoId !== photo.photoId));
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
        hours: Number(this.formHours) || 0,
        title: this.formTitle,
        place: this.formPlace,
        summary: this.formSummary,
        outcomes: this.formOutcomes,
        participants: this.presentCount(),
      });
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'DOCX generation failed.');
    } finally {
      this.generatingDocx.set(false);
    }
  }

  printReport(): void {
    window.print();
  }

  async review(decision: 'Approved' | 'Returned'): Promise<void> {
    const r = this.report();
    if (!r) return;
    if (decision === 'Returned' && !this.reviewComment.trim()) {
      this.error.set('Please enter a comment explaining the required corrections.');
      return;
    }
    this.saving.set(true);
    try {
      await this.reportService.reviewReport(r.reportId, decision, this.reviewComment);
      this.report.set({ ...r, status: decision, reviewComment: this.reviewComment });
      this.message.set(`Report ${decision.toLowerCase()}.`);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Review update failed.');
    } finally {
      this.saving.set(false);
    }
  }

  async generateAiDraft(): Promise<void> {
    this.aiLoading.set(true);
    this.error.set('');
    try {
      const res = await this.aiService.generateDraft({
        title: this.formTitle,
        activityDate: this.formDate,
        place: this.formPlace,
        hours: this.formHours,
        participants: this.presentCount(),
        notes: this.formNotes,
        outcomes: this.formOutcomes,
      });
      this.aiDraftPreview.set(res.draft);
      this.aiQuota.set(res.quota);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'AI drafting failed.');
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
    this.error.set('');
    try {
      const res = await this.aiService.askChatbot(this.chatQuestion, {
        title: this.formTitle,
        activityDate: this.formDate,
        place: this.formPlace,
        hours: this.formHours,
        participants: this.presentCount(),
        notes: this.formNotes,
        summary: this.formSummary,
        outcomes: this.formOutcomes,
      });
      this.chatReply.set(res.reply);
      this.aiQuota.set(res.quota);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'AI chatbot failed.');
    } finally {
      this.aiLoading.set(false);
    }
  }
}
