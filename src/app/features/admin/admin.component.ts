import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ActivityReport, NssUser, ReportTemplate, UserRole } from '../../core/models/nss.models';
import { AdminService } from '../../core/services/admin.service';
import { ReportService } from '../../core/services/report.service';
import { TemplateService } from '../../core/services/template.service';
import {
  EmptyStateComponent,
  ErrorBannerComponent,
  LoadingStateComponent,
} from '../../shared/components/state-feedback.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

@Component({
  selector: 'app-admin',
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
      <!-- Header Row -->
      <div class="flex flex-wrap items-center justify-between gap-gutter-md">
        <div class="flex flex-col gap-gutter-xs">
          <h1 class="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Admin Console
          </h1>
          <p class="font-body text-body-md text-on-surface-variant">
            Activate pending Volunteers, manage unit roles, and review submitted reports.
          </p>
        </div>

        <a
          routerLink="/approval"
          class="inline-flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover whitespace-nowrap"
        >
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">gavel</span>
          <span class="font-label text-label-lg">Open Approval Queue</span>
        </a>
      </div>

      <app-error-banner [message]="error()" [showRetry]="true" (retry)="load()" />

      @if (message()) {
        <div role="status" class="rounded-md bg-emerald-container border border-emerald/40 px-gutter-md py-3 flex items-center gap-2">
          <span class="material-symbols-outlined text-emerald text-[18px]" aria-hidden="true">check_circle</span>
          <span class="font-label text-label-md text-on-emerald-container">{{ message() }}</span>
        </div>
      }

      @if (loading()) {
        <app-loading-state message="Loading unit overview..." />
      } @else {
        <!-- Summary Metric Cards -->
        <section aria-label="Unit overview metrics" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <article class="bg-surface border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-md text-on-surface-variant">Total Users</span>
              <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">group</span>
            </div>
            <span class="font-headline text-headline-md text-on-surface tabular-nums">{{ users().length }}</span>
            <span class="font-body text-body-sm text-on-surface-variant">
              {{ volunteerCount() }} Volunteers · {{ adminCount() }} Admins
            </span>
          </article>

          <article class="bg-surface border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-md text-on-surface-variant">Pending Reviews</span>
              <span class="material-symbols-outlined text-amber-accent text-[20px]" aria-hidden="true">pending_actions</span>
            </div>
            <span class="font-headline text-headline-md text-on-surface tabular-nums">{{ pendingReports().length }}</span>
            <span class="font-body text-body-sm text-on-surface-variant">Awaiting admin approval</span>
          </article>

          <article class="bg-surface border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-md text-on-surface-variant">Approved Reports</span>
              <span class="material-symbols-outlined text-emerald text-[20px]" aria-hidden="true">verified</span>
            </div>
            <span class="font-headline text-headline-md text-on-surface tabular-nums">{{ approvedCount() }}</span>
            <span class="font-body text-body-sm text-on-surface-variant">Ready for archive export</span>
          </article>

          <article class="bg-surface border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
            <div class="flex items-center justify-between">
              <span class="font-label text-label-md text-on-surface-variant">Active Template</span>
              <span class="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">description</span>
            </div>
            <span class="font-headline text-headline-md text-on-surface">
              {{ activeTemplate() ? 'Custom' : 'Default' }}
            </span>
            <span class="font-mono text-mono-sm text-on-surface-variant truncate">
              {{ activeTemplate()?.name || 'nss-day-report-sample.docx' }}
            </span>
          </article>
        </section>

        <!-- Admin Section Tabs -->
        <div role="tablist" aria-label="Admin Console Views" class="flex flex-wrap items-center gap-gutter-xs border-b border-outline-variant pb-2">
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'users'"
            (click)="activeTab.set('users')"
            class="px-3.5 py-2 rounded font-label text-label-lg cursor-pointer"
            [class]="activeTab() === 'users' ? 'bg-primary text-on-primary' : 'bg-surface text-on-surface-variant hover:bg-surface-container'"
          >
            Users (Volunteers &amp; Admins)
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'queue'"
            (click)="activeTab.set('queue')"
            class="px-3.5 py-2 rounded font-label text-label-lg cursor-pointer"
            [class]="activeTab() === 'queue' ? 'bg-primary text-on-primary' : 'bg-surface text-on-surface-variant hover:bg-surface-container'"
          >
            Pending Report Queue ({{ pendingReports().length }})
          </button>
        </div>

        <!-- TAB 1: Users -->
        @if (activeTab() === 'users') {
          <section class="flex flex-col gap-gutter-md">
            <div class="bg-surface border border-outline-variant rounded-md p-gutter-md grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end">
              <label class="md:col-span-6 flex flex-col gap-1">
                <span class="font-label text-label-md text-on-surface-variant">Search Users</span>
                <div class="relative flex items-center">
                  <span class="material-symbols-outlined text-outline text-[18px] absolute left-3 pointer-events-none" aria-hidden="true">search</span>
                  <input
                    type="search"
                    [ngModel]="userSearch()"
                    (ngModelChange)="userSearch.set($event)"
                    placeholder="Search by name or email..."
                    class="w-full rounded border border-outline-variant bg-surface pl-9 pr-3 py-2 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
                  />
                </div>
              </label>

              <label class="md:col-span-3 flex flex-col gap-1">
                <span class="font-label text-label-md text-on-surface-variant">Role</span>
                <select
                  [ngModel]="roleFilter()"
                  (ngModelChange)="roleFilter.set($event)"
                  class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="">All Roles</option>
                  <option value="volunteer">Volunteer</option>
                  <option value="admin">Admin</option>
                  <option value="pending">Pending</option>
                </select>
              </label>

              <label class="md:col-span-3 flex flex-col gap-1">
                <span class="font-label text-label-md text-on-surface-variant">Status</span>
                <select
                  [ngModel]="statusFilter()"
                  (ngModelChange)="statusFilter.set($event)"
                  class="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive / Pending</option>
                </select>
              </label>
            </div>

            @if (filteredUsers().length === 0) {
              <app-empty-state
                icon="group_off"
                title="No users match your filters"
                description="Volunteers who sign up for your unit will appear here for activation."
              />
            } @else {
              <div class="bg-surface border border-outline-variant rounded-md overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-outline-variant bg-surface-container/60">
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">User</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Role</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-outline-variant">
                    @for (u of filteredUsers(); track u.userId) {
                      <tr class="hover:bg-surface-container/40">
                        <td class="px-gutter-md py-3.5">
                          <div class="font-title text-title-sm text-on-surface">{{ u.name }}</div>
                          <div class="font-body text-body-sm text-on-surface-variant">{{ u.email }}</div>
                        </td>
                        <td class="px-gutter-md py-3.5">
                          <app-status-badge
                            [status]="u.role === 'admin' ? 'Admin' : u.role === 'volunteer' ? 'Volunteer' : 'Pending'"
                            [showDot]="false"
                          />
                        </td>
                        <td class="px-gutter-md py-3.5">
                          <app-status-badge [status]="u.active ? 'Active' : 'Inactive'" [showDot]="false" />
                        </td>
                        <td class="px-gutter-md py-3.5 text-right whitespace-nowrap">
                          <div class="inline-flex items-center gap-1.5">
                            @if (!u.active || u.role === 'pending') {
                              <button
                                type="button"
                                (click)="updateUser(u, 'volunteer', true)"
                                [disabled]="busyUid() === u.userId"
                                class="px-2.5 py-1 rounded border border-outline-variant text-on-emerald-container hover:bg-emerald-container font-label text-label-md cursor-pointer disabled:opacity-50"
                              >
                                Activate Volunteer
                              </button>
                            } @else {
                              @if (u.role === 'volunteer') {
                                <button
                                  type="button"
                                  (click)="updateUser(u, 'admin', true)"
                                  [disabled]="busyUid() === u.userId"
                                  class="px-2.5 py-1 rounded border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-md cursor-pointer disabled:opacity-50"
                                >
                                  Promote to Admin
                                </button>
                              } @else if (u.userId !== auth.firebaseUser()?.uid) {
                                <button
                                  type="button"
                                  (click)="updateUser(u, 'volunteer', true)"
                                  [disabled]="busyUid() === u.userId"
                                  class="px-2.5 py-1 rounded border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-md cursor-pointer disabled:opacity-50"
                                >
                                  Set Volunteer
                                </button>
                              }
                              @if (u.userId !== auth.firebaseUser()?.uid) {
                                <button
                                  type="button"
                                  (click)="updateUser(u, u.role, false)"
                                  [disabled]="busyUid() === u.userId"
                                  class="px-2.5 py-1 rounded border border-outline-variant text-on-error-container hover:bg-error-container font-label text-label-md cursor-pointer disabled:opacity-50"
                                >
                                  Deactivate
                                </button>
                              }
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }

        <!-- TAB 2: Pending Report Queue -->
        @if (activeTab() === 'queue') {
          <section class="flex flex-col gap-gutter-md">
            @if (queueReports().length === 0) {
              <app-empty-state
                icon="task_alt"
                title="No reports awaiting review"
                description="Submitted reports from your unit volunteers will appear here."
              />
            } @else {
              <div class="bg-surface border border-outline-variant rounded-md overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-outline-variant bg-surface-container/60">
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Report</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Submitted By</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Attachments</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
                      <th class="px-gutter-md py-3 font-label text-label-md text-on-surface-variant text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-outline-variant">
                    @for (r of queueReports(); track r.reportId) {
                      <tr class="hover:bg-surface-container/40">
                        <td class="px-gutter-md py-3.5">
                          <div class="font-title text-title-sm text-on-surface">{{ r.title }}</div>
                          <div class="font-mono text-mono-sm text-on-surface-variant mt-0.5">
                            {{ r.activityDate }} · {{ r.place || '—' }}
                          </div>
                        </td>
                        <td class="px-gutter-md py-3.5 font-body text-body-sm text-on-surface">
                          {{ r.createdByName || 'Volunteer' }}
                        </td>
                        <td class="px-gutter-md py-3.5 font-body text-body-sm text-on-surface-variant">
                          {{ r.photoCount ?? 0 }} Photos ·
                          {{ r.attendanceSheet ? 'Attendance Sheet' : 'Missing Sheet' }}
                        </td>
                        <td class="px-gutter-md py-3.5">
                          <app-status-badge [status]="r.status" [compact]="true" />
                        </td>
                        <td class="px-gutter-md py-3.5 text-right whitespace-nowrap">
                          <a
                            [routerLink]="['/approval']"
                            [queryParams]="{ reportId: r.reportId }"
                            class="px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                          >
                            Review
                          </a>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }
      }
    </div>
  `,
})
export class AdminComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly adminService = inject(AdminService);
  private readonly reportService = inject(ReportService);
  private readonly templateService = inject(TemplateService);

  readonly users = signal<NssUser[]>([]);
  readonly reports = signal<ActivityReport[]>([]);
  readonly activeTemplate = signal<ReportTemplate | null>(null);
  readonly loading = signal(true);
  readonly busyUid = signal<string | null>(null);
  readonly activeTab = signal<'users' | 'queue'>('users');
  readonly message = signal('');
  readonly error = signal('');

  readonly userSearch = signal('');
  readonly roleFilter = signal('');
  readonly statusFilter = signal('');

  readonly volunteerCount = computed(
    () => this.users().filter((u) => u.role === 'volunteer' && u.active).length,
  );
  readonly adminCount = computed(() => this.users().filter((u) => u.role === 'admin').length);
  readonly pendingReports = computed(() =>
    this.reports().filter((r) => r.status === 'Submitted'),
  );
  readonly approvedCount = computed(
    () => this.reports().filter((r) => r.status === 'Approved').length,
  );
  readonly queueReports = computed(() =>
    this.reports().filter((r) => r.status === 'Submitted' || r.status === 'Returned'),
  );

  readonly filteredUsers = computed(() => {
    const q = this.userSearch().trim().toLowerCase();
    const role = this.roleFilter();
    const status = this.statusFilter();

    return this.users().filter((u) => {
      if (role && u.role !== role) return false;
      if (status === 'active' && !u.active) return false;
      if (status === 'inactive' && u.active) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    const unitId = this.auth.unitId();
    if (!unitId) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const [users, reports, tpl] = await Promise.all([
        this.adminService.listUnitUsers(unitId),
        this.reportService.listUnitReports(unitId),
        this.templateService.getActiveReportTemplate(unitId),
      ]);
      this.users.set(users);
      this.reports.set(reports);
      this.activeTemplate.set(tpl);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load admin console.');
    } finally {
      this.loading.set(false);
    }
  }

  async updateUser(u: NssUser, role: UserRole, active: boolean): Promise<void> {
    this.error.set('');
    this.message.set('');
    this.busyUid.set(u.userId);
    try {
      await this.adminService.assignRole(u.userId, role, active);
      this.users.update((list) =>
        list.map((item) => (item.userId === u.userId ? { ...item, role, active } : item)),
      );
      this.message.set(
        `Updated ${u.name} (${role}, ${active ? 'Active' : 'Inactive'}). User should refresh access or sign in again.`,
      );
    } catch (e: unknown) {
      const httpErr = e as { error?: { error?: string }; message?: string };
      this.error.set(httpErr?.error?.error || httpErr?.message || 'Failed to update user.');
    } finally {
      this.busyUid.set(null);
    }
  }
}
