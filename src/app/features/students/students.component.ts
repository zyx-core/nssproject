import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { Student } from '../../core/models/nss.models';
import { CsvImportResult, StudentService } from '../../core/services/student.service';

@Component({
  selector: 'app-students',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="container">
      <div class="space-between" style="margin-bottom: 12px;">
        <div>
          <h2 style="margin: 0;">Student Management</h2>
          <p class="muted" style="margin: 2px 0 0;">Maintain active NSS unit volunteers for attendance snapshots.</p>
        </div>
        <button class="btn" type="button" (click)="openNewForm()">+ Add Student</button>
      </div>

      @if (message()) {
        <div class="alert alert-success">{{ message() }}</div>
      }
      @if (error()) {
        <div class="alert alert-error">{{ error() }}</div>
      }

      @if (showForm()) {
        <div class="card">
          <h3 style="margin-top: 0;">{{ editingId() ? 'Edit Student' : 'Add Student' }}</h3>
          <form (ngSubmit)="saveStudent()" class="grid-2">
            <div>
              <label>Roll Number</label>
              <input name="rollNo" [(ngModel)]="formRollNo" required placeholder="e.g. NSS-2026-01" />
            </div>
            <div>
              <label>Student Name</label>
              <input name="name" [(ngModel)]="formName" required placeholder="Full name" />
            </div>
            <div>
              <label>Class</label>
              <input name="class" [(ngModel)]="formClass" placeholder="e.g. S5 CSE" />
            </div>
            <div>
              <label>Batch</label>
              <input name="batch" [(ngModel)]="formBatch" placeholder="e.g. 2024-2027" />
            </div>
            <div class="row" style="grid-column: 1 / -1;">
              <button class="btn" type="submit" [disabled]="saving()">
                {{ saving() ? 'Saving...' : 'Save Student' }}
              </button>
              <button class="btn btn-secondary" type="button" (click)="showForm.set(false)">Cancel</button>
            </div>
          </form>
        </div>
      }

      <div class="card">
        <h3 style="margin-top: 0;">CSV Import</h3>
        <p class="muted">Columns: <code>rollNo, name, class, batch</code></p>
        <input type="file" accept=".csv,text/csv" (change)="onCsvSelected($event)" />
        @if (csvPreview()) {
          <div style="margin-top: 12px;">
            <p>
              Ready to import <strong>{{ csvPreview()!.valid.length }}</strong> student(s).
              @if (csvPreview()!.errors.length) {
                <span style="color: var(--danger);">({{ csvPreview()!.errors.length }} skipped)</span>
              }
            </p>
            @if (csvPreview()!.errors.length) {
              <ul class="muted" style="color: var(--danger); padding-left: 18px;">
                @for (err of csvPreview()!.errors.slice(0, 5); track err) {
                  <li>{{ err }}</li>
                }
              </ul>
            }
            @if (csvPreview()!.valid.length > 0) {
              <button class="btn btn-success btn-sm" type="button" (click)="confirmCsvImport()" [disabled]="saving()">
                Import {{ csvPreview()!.valid.length }} Students
              </button>
            }
          </div>
        }
      </div>

      <div class="card">
        <div class="grid-2" style="margin-bottom: 12px;">
          <div>
            <label>Search</label>
            <input [ngModel]="searchTerm()" (ngModelChange)="searchTerm.set($event)" placeholder="Search roll no or name..." />
          </div>
          <div>
            <label>Filter by Class</label>
            <select [ngModel]="classFilter()" (ngModelChange)="classFilter.set($event)">
              <option value="">All Classes</option>
              @for (c of uniqueClasses(); track c) {
                <option [value]="c">{{ c }}</option>
              }
            </select>
          </div>
        </div>

        @if (loading()) {
          <p class="muted">Loading students...</p>
        } @else if (filteredStudents().length === 0) {
          <p class="muted">No students match the current filter.</p>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Roll No</th>
                  <th>Name</th>
                  <th>Class</th>
                  <th>Batch</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (s of filteredStudents(); track s.studentId) {
                  <tr>
                    <td><strong>{{ s.rollNo }}</strong></td>
                    <td>{{ s.name }}</td>
                    <td>{{ s.class || '-' }}</td>
                    <td>{{ s.batch || '-' }}</td>
                    <td>
                      <span class="badge" [class.badge-approved]="s.active" [class.badge-draft]="!s.active">
                        {{ s.active ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="row">
                      <button class="btn btn-secondary btn-sm" type="button" (click)="editStudent(s)">Edit</button>
                      <button class="btn btn-secondary btn-sm" type="button" (click)="toggleActive(s)">
                        {{ s.active ? 'Deactivate' : 'Activate' }}
                      </button>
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
export class StudentsComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly studentService = inject(StudentService);

  readonly students = signal<Student[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly showForm = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly searchTerm = signal('');
  readonly classFilter = signal('');
  readonly message = signal('');
  readonly error = signal('');
  readonly csvPreview = signal<CsvImportResult | null>(null);

  formRollNo = '';
  formName = '';
  formClass = '';
  formBatch = '';

  readonly uniqueClasses = computed(() =>
    Array.from(new Set(this.students().map((s) => s.class).filter(Boolean))).sort(),
  );

  readonly filteredStudents = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const cls = this.classFilter();
    return this.students().filter((s) => {
      const matchesClass = !cls || s.class === cls;
      const matchesTerm =
        !term || s.name.toLowerCase().includes(term) || s.rollNo.toLowerCase().includes(term);
      return matchesClass && matchesTerm;
    });
  });

  async ngOnInit(): Promise<void> {
    await this.loadStudents();
  }

  async loadStudents(): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    try {
      this.students.set(await this.studentService.listStudents(unitId));
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load students.');
    } finally {
      this.loading.set(false);
    }
  }

  openNewForm(): void {
    this.editingId.set(null);
    this.formRollNo = '';
    this.formName = '';
    this.formClass = '';
    this.formBatch = '';
    this.showForm.set(true);
  }

  editStudent(s: Student): void {
    this.editingId.set(s.studentId);
    this.formRollNo = s.rollNo;
    this.formName = s.name;
    this.formClass = s.class;
    this.formBatch = s.batch;
    this.showForm.set(true);
  }

  async saveStudent(): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId) return;
    this.error.set('');
    this.message.set('');
    this.saving.set(true);

    try {
      await this.studentService.saveStudent(
        unitId,
        {
          rollNo: this.formRollNo.trim(),
          name: this.formName.trim(),
          class: this.formClass.trim(),
          batch: this.formBatch.trim(),
          active: true,
        },
        this.editingId() || undefined,
      );
      this.showForm.set(false);
      this.message.set('Student saved.');
      await this.loadStudents();
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to save student.');
    } finally {
      this.saving.set(false);
    }
  }

  async toggleActive(s: Student): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId) return;
    await this.studentService.setActive(unitId, s.studentId, !s.active);
    await this.loadStudents();
  }

  async onCsvSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    const existingRolls = new Set(this.students().map((s) => s.rollNo.toLowerCase()));
    this.csvPreview.set(this.studentService.parseCsv(text, existingRolls));
  }

  async confirmCsvImport(): Promise<void> {
    const unitId = this.auth.unitId();
    const preview = this.csvPreview();
    if (!unitId || !preview || preview.valid.length === 0) return;
    this.saving.set(true);
    try {
      const count = await this.studentService.importStudentsBatch(unitId, preview.valid);
      this.csvPreview.set(null);
      this.message.set(`Imported ${count} students.`);
      await this.loadStudents();
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'CSV import failed.');
    } finally {
      this.saving.set(false);
    }
  }
}
