import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (auth.isSignedIn()) {
      <header class="no-print" style="background: var(--primary); color: #fff; padding: 12px 16px;">
        <div class="container space-between" style="padding: 0;">
          <a routerLink="/reports" style="color: #fff; text-decoration: none; font-weight: 700; font-size: 1.05rem;">
            NSS Report App
          </a>
          <nav class="row" style="gap: 8px;">
            <a routerLink="/reports" routerLinkActive="active-link" class="nav-link">Reports</a>
            @if (auth.isPO() || auth.isAdmin()) {
              <a routerLink="/students" routerLinkActive="active-link" class="nav-link">Students</a>
              <a routerLink="/templates" routerLinkActive="active-link" class="nav-link">Templates</a>
              <a routerLink="/admin" routerLinkActive="active-link" class="nav-link">
                {{ auth.isAdmin() ? 'Units & Users' : 'Unit Users' }}
              </a>
            }
            <button type="button" class="btn btn-secondary btn-sm" (click)="auth.logout()">
              Sign Out
            </button>
          </nav>
        </div>
      </header>
    }
    <main>
      <router-outlet />
    </main>
  `,
  styles: [
    `
      .nav-link {
        color: #dbeafe;
        text-decoration: none;
        font-size: 0.9rem;
        font-weight: 600;
        padding: 6px 10px;
        border-radius: 6px;
      }
      .nav-link:hover,
      .active-link {
        background: rgba(255, 255, 255, 0.16);
        color: #fff;
      }
    `,
  ],
})
export class AppComponent {
  readonly auth = inject(AuthService);
}
