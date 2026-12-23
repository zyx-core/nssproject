import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { NssUnit, NssUser, UserRole } from '../../core/models/nss.models';
import { AdminService } from '../../core/services/admin.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="container">
      <h2 style="margin-top: 0;">Unit & Access Management</h2>

      @if (message()) {
        <div class="alert alert-success">{{ message() }}</div>
      }
      @if (error()) {
        <div class="alert alert-error">{{ error() }}</div>
      }

      @if (auth.isAdmin()) {
        <div class="card">
          <h3 style="margin-top: 0;">Create NSS Unit</h3>
          <form (ngSubmit)="createUnit()" class="grid-2">
            <div>
              <label>Unit Name</label>
              <input name="unitName" [(ngModel)]="unitName" required placeholder="e.g. NSS Unit 101" />
            </div>
            <div>
              <label>College</label>
              <input name="college" [(ngModel)]="collegeName" required placeholder="College Name" />
            </div>
            <div style="grid-column: 1 / -1;">
              <button class="btn" type="submit">Create Unit</button>
            </div>
          </form>
        </div>
      }

      <div class="card">
        <h3 style="margin-top: 0;">Users & Role Assignment</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Unit</th>
                <th>Save</th>
              </tr>
            </thead>
            <tbody>
              @for (u of users(); track u.userId) {
                <tr>
                  <td>{{ u.name }}</td>
                  <td>{{ u.email }}</td>
                  <td>
                    <select [(ngModel)]="u.role">
                      <option value="pending">pending</option>
                      <option value="volunteer">volunteer</option>
                      @if (auth.isAdmin()) {
                        <option value="po">po</option>
                        <option value="admin">admin</option>
                      }
                    </select>
                  </td>
                  <td>
                    @if (auth.isAdmin()) {
                      <select [(ngModel)]="u.unitId">
                        <option [ngValue]="null">None</option>
                        @for (unit of units(); track unit.unitId) {
                          <option [ngValue]="unit.unitId">{{ unit.name }}</option>
                        }
                      </select>
                    } @else {
                      <span>{{ auth.unitId() }}</span>
                    }
                  </td>
                  <td>
                    <button class="btn btn-sm" type="button" (click)="saveUserRole(u)">Assign</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class AdminComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly adminService = inject(AdminService);

  readonly units = signal<NssUnit[]>([]);
  readonly users = signal<NssUser[]>([]);
  readonly message = signal('');
  readonly error = signal('');

  unitName = '';
  collegeName = '';

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    try {
      if (this.auth.isAdmin()) {
        this.units.set(await this.adminService.listUnits());
        this.users.set(await this.adminService.listUsers());
      } else if (this.auth.isPO() && this.auth.unitId()) {
        this.users.set(await this.adminService.listUsers(this.auth.unitId()!));
      }
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load admin data.');
    }
  }

  async createUnit(): Promise<void> {
    if (!this.unitName.trim() || !this.collegeName.trim()) return;
    this.error.set('');
    try {
      await this.adminService.createUnit(this.unitName, this.collegeName);
      this.unitName = '';
      this.collegeName = '';
      this.message.set('NSS Unit created.');
      await this.load();
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to create unit.');
    }
  }

  async saveUserRole(u: NssUser): Promise<void> {
    this.error.set('');
    this.message.set('');
    try {
      const targetUnit = this.auth.isPO() ? this.auth.unitId() : u.unitId;
      await this.adminService.assignRole(u.userId, u.role as UserRole, targetUnit, u.active);
      this.message.set(`Updated role for ${u.email}. User should refresh access or sign in again.`);
    } catch (e: unknown) {
      const httpErr = e as { error?: { error?: string }; message?: string };
      this.error.set(httpErr?.error?.error || httpErr?.message || 'Failed to update role.');
    }
  }
}
