import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="sticky top-0 z-30 bg-surface border-b border-outline-variant no-print">
      <div class="max-w-7xl mx-auto px-page-margin lg:px-gutter-xl h-16 flex items-center justify-between gap-gutter-md">
        <div class="flex items-center gap-gutter-lg min-w-0">
          <a routerLink="/reports" class="flex items-center gap-gutter-sm min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded">
            <div class="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[20px]" aria-hidden="true">volunteer_activism</span>
            </div>
            <span class="font-title text-title-md text-on-surface whitespace-nowrap truncate">NSS Report App</span>
          </a>

          <!-- Desktop Nav (Dashboard intentionally hidden) -->
          @if (auth.hasUnitAccess()) {
            <nav aria-label="Primary" class="hidden md:flex items-center gap-gutter-xs">
              <a
                routerLink="/reports"
                routerLinkActive="bg-primary-container text-primary"
                [routerLinkActiveOptions]="{ exact: false }"
                class="px-3 py-2 rounded font-label text-label-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface whitespace-nowrap transition-colors duration-state-change ease-state-change"
              >
                Reports
              </a>
              @if (auth.isAdmin()) {
                <a
                  routerLink="/admin"
                  routerLinkActive="bg-primary-container text-primary"
                  class="px-3 py-2 rounded font-label text-label-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface whitespace-nowrap transition-colors duration-state-change ease-state-change"
                >
                  Admin
                </a>
                <a
                  routerLink="/approval"
                  routerLinkActive="bg-primary-container text-primary"
                  class="px-3 py-2 rounded font-label text-label-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface whitespace-nowrap transition-colors duration-state-change ease-state-change"
                >
                  Approval
                </a>
                <a
                  routerLink="/templates"
                  routerLinkActive="bg-primary-container text-primary"
                  class="px-3 py-2 rounded font-label text-label-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface whitespace-nowrap transition-colors duration-state-change ease-state-change"
                >
                  Templates
                </a>
              }
            </nav>
          }
        </div>

        <div class="flex items-center gap-gutter-sm shrink-0">
          <span class="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-surface-container text-on-surface-container font-label text-label-md whitespace-nowrap">
            {{ unitRoleLabel() }}
          </span>
          <div
            class="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center font-label text-label-md shrink-0"
            [title]="auth.profile()?.email || ''"
          >
            {{ initials() }}
          </div>
          <button
            type="button"
            (click)="auth.logout()"
            class="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-label text-label-md cursor-pointer transition-colors duration-state-change ease-state-change"
          >
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">logout</span>
            <span>Sign Out</span>
          </button>
          <button
            type="button"
            (click)="mobileMenuOpen.set(!mobileMenuOpen())"
            aria-label="Toggle navigation menu"
            class="md:hidden inline-flex items-center justify-center w-9 h-9 rounded bg-surface border border-outline-variant text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">
              {{ mobileMenuOpen() ? 'close' : 'menu' }}
            </span>
          </button>
        </div>
      </div>

      <!-- Compact Mobile Nav Tabs -->
      @if (auth.hasUnitAccess()) {
        <nav aria-label="Mobile Primary" class="md:hidden px-page-margin pb-2 flex items-center gap-1 overflow-x-auto">
          <a
            routerLink="/reports"
            routerLinkActive="bg-primary-container text-primary"
            class="px-2.5 py-1.5 rounded font-label text-label-md text-on-surface-variant whitespace-nowrap"
          >
            Reports
          </a>
          @if (auth.isAdmin()) {
            <a
              routerLink="/admin"
              routerLinkActive="bg-primary-container text-primary"
              class="px-2.5 py-1.5 rounded font-label text-label-md text-on-surface-variant whitespace-nowrap"
            >
              Admin
            </a>
            <a
              routerLink="/approval"
              routerLinkActive="bg-primary-container text-primary"
              class="px-2.5 py-1.5 rounded font-label text-label-md text-on-surface-variant whitespace-nowrap"
            >
              Approval
            </a>
            <a
              routerLink="/templates"
              routerLinkActive="bg-primary-container text-primary"
              class="px-2.5 py-1.5 rounded font-label text-label-md text-on-surface-variant whitespace-nowrap"
            >
              Templates
            </a>
          }
        </nav>
      }

      @if (mobileMenuOpen()) {
        <div class="md:hidden border-t border-outline-variant bg-surface px-page-margin py-3 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="font-title text-title-sm text-on-surface truncate">{{ auth.profile()?.name || 'NSS User' }}</p>
            <p class="font-body text-body-sm text-on-surface-variant truncate">{{ unitRoleLabel() }}</p>
          </div>
          <button
            type="button"
            (click)="auth.logout()"
            class="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container font-label text-label-md cursor-pointer"
          >
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">logout</span>
            <span>Sign Out</span>
          </button>
        </div>
      }
    </header>
  `,
})
export class AppHeaderComponent {
  readonly auth = inject(AuthService);
  readonly mobileMenuOpen = signal(false);

  readonly initials = computed(() => {
    const name = this.auth.profile()?.name || this.auth.firebaseUser()?.email || 'NS';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  readonly unitRoleLabel = computed(() => {
    const role = this.auth.role();
    const roleLabel = role === 'admin' ? 'Admin' : role === 'volunteer' ? 'Volunteer' : 'Pending';
    const unit = this.auth.unitId();
    return unit ? `${unit} · ${roleLabel}` : roleLabel;
  });
}
