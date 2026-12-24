import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { NssUnit } from '../../core/models/nss.models';
import { ErrorBannerComponent } from '../../shared/components/state-feedback.component';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [FormsModule, RouterLink, ErrorBannerComponent],
  template: `
    <main class="min-h-screen flex flex-col items-center justify-center p-page-margin md:p-gutter-lg bg-background">
      <div class="w-full max-w-md flex flex-col gap-gutter-lg">
        <!-- Brand Header -->
        <header class="flex flex-col items-center text-center gap-gutter-sm">
          <div class="w-12 h-12 rounded-md bg-primary text-on-primary flex items-center justify-center">
            <span class="material-symbols-outlined text-[26px]" aria-hidden="true">volunteer_activism</span>
          </div>
          <div class="flex flex-col gap-gutter-xs">
            <h1 class="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              NSS Report App
            </h1>
            <p class="font-body text-body-md text-on-surface-variant">
              National Service Scheme · College Unit Portal
            </p>
          </div>
        </header>

        <!-- Sign Up Card -->
        <article class="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div class="flex flex-col gap-gutter-xs">
            <h2 class="font-title text-title-lg text-on-surface">Create your volunteer account</h2>
            <p class="font-body text-body-sm text-on-surface-variant">
              New accounts start as pending Volunteers until activated by your unit Admin.
            </p>
          </div>

          <app-error-banner [message]="error()" />

          <!-- Google SSO -->
          <button
            type="button"
            (click)="signUpGoogle()"
            [disabled]="loading()"
            class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-surface border border-outline-variant text-on-surface hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
          >
            <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.05v3.14C3.09 21.22 7.26 24 12 24Z" />
              <path fill="#FBBC05" d="M5.03 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.05C.38 7.5 0 9.01 0 10.67c0 1.66.38 3.17 1.05 4.5l3.98-1.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.26 0 3.09 2.78 1.05 6.17l3.98 3.14c.98-2.95 3.73-5.14 6.97-5.14Z" />
            </svg>
            <span class="font-label text-label-lg">Continue with Google</span>
          </button>

          <!-- Divider -->
          <div class="relative flex items-center justify-center">
            <div class="border-t border-outline-variant w-full"></div>
            <span class="bg-surface px-gutter-sm font-label text-label-md text-outline whitespace-nowrap">
              or register with email
            </span>
            <div class="border-t border-outline-variant w-full"></div>
          </div>

          <!-- Sign Up Form (No Role selection: always pending Volunteer) -->
          <form class="flex flex-col gap-gutter-md" (ngSubmit)="submitSignUp()">
            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-md text-on-surface">Full Name</span>
              <div class="relative flex items-center">
                <span class="material-symbols-outlined text-outline text-[18px] absolute left-3 pointer-events-none" aria-hidden="true">person</span>
                <input
                  type="text"
                  name="name"
                  [(ngModel)]="name"
                  required
                  placeholder="Enter your full name"
                  autocomplete="name"
                  class="w-full rounded border border-outline-variant bg-surface pl-10 pr-3 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus-visible:ring-2 focus-visible:ring-primary focus:outline-none transition-colors duration-state-change ease-state-change"
                />
              </div>
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-md text-on-surface">College Email</span>
              <div class="relative flex items-center">
                <span class="material-symbols-outlined text-outline text-[18px] absolute left-3 pointer-events-none" aria-hidden="true">mail</span>
                <input
                  type="email"
                  name="email"
                  [(ngModel)]="email"
                  required
                  placeholder="volunteer@college.edu"
                  inputmode="email"
                  autocomplete="email"
                  class="w-full rounded border border-outline-variant bg-surface pl-10 pr-3 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus-visible:ring-2 focus-visible:ring-primary focus:outline-none transition-colors duration-state-change ease-state-change"
                />
              </div>
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-md text-on-surface">NSS Unit</span>
              <select
                name="unitId"
                [(ngModel)]="selectedUnitId"
                class="w-full rounded border border-outline-variant bg-surface px-3 py-2.5 text-body-md text-on-surface focus:border-primary focus-visible:ring-2 focus-visible:ring-primary focus:outline-none"
              >
                @if (units().length === 0) {
                  <option value="">Default Unit (assigned by Admin)</option>
                } @else {
                  <option value="">Select your NSS Unit</option>
                  @for (u of units(); track u.unitId) {
                    <option [value]="u.unitId">{{ u.name }} — {{ u.college }}</option>
                  }
                }
              </select>
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-md text-on-surface">Password</span>
              <div class="relative flex items-center">
                <span class="material-symbols-outlined text-outline text-[18px] absolute left-3 pointer-events-none" aria-hidden="true">lock</span>
                <input
                  [type]="showPassword() ? 'text' : 'password'"
                  name="password"
                  [(ngModel)]="password"
                  required
                  minlength="6"
                  placeholder="Create a password (min. 6 chars)"
                  autocomplete="new-password"
                  class="w-full rounded border border-outline-variant bg-surface pl-10 pr-10 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus-visible:ring-2 focus-visible:ring-primary focus:outline-none transition-colors duration-state-change ease-state-change"
                />
                <button
                  type="button"
                  (click)="showPassword.set(!showPassword())"
                  aria-label="Toggle password visibility"
                  class="absolute right-2.5 inline-flex items-center justify-center w-7 h-7 rounded text-outline hover:text-on-surface cursor-pointer"
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {{ showPassword() ? 'visibility_off' : 'visibility' }}
                  </span>
                </button>
              </div>
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-md text-on-surface">Confirm Password</span>
              <div class="relative flex items-center">
                <span class="material-symbols-outlined text-outline text-[18px] absolute left-3 pointer-events-none" aria-hidden="true">lock</span>
                <input
                  [type]="showPassword() ? 'text' : 'password'"
                  name="confirmPassword"
                  [(ngModel)]="confirmPassword"
                  required
                  placeholder="Re-enter password"
                  autocomplete="new-password"
                  class="w-full rounded border border-outline-variant bg-surface pl-10 pr-3 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus-visible:ring-2 focus-visible:ring-primary focus:outline-none transition-colors duration-state-change ease-state-change"
                />
              </div>
            </label>

            @if (submitted()) {
              <div role="status" class="rounded border border-emerald/40 bg-emerald-container p-3 flex items-center gap-2">
                <span class="material-symbols-outlined text-on-emerald-container text-[18px]" aria-hidden="true">check_circle</span>
                <span class="font-body text-body-sm text-on-emerald-container">
                  Account request submitted for unit verification.
                </span>
              </div>
            }

            <button
              type="submit"
              [disabled]="loading()"
              class="w-full mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
            >
              <span class="font-label text-label-lg">
                {{ loading() ? 'Creating Account...' : 'Create Account' }}
              </span>
            </button>
          </form>

          <p class="text-center font-body text-body-sm text-on-surface-variant">
            Already have an account?
            <a routerLink="/login" class="font-label text-label-md text-primary hover:underline">
              Sign in
            </a>
          </p>
        </article>

        <!-- Footer Note -->
        <p class="text-center font-body text-body-sm text-on-surface-variant">
          Authorized for NSS Volunteers &amp; Admins
        </p>
      </div>
    </main>
  `,
})
export class SignupComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly units = signal<NssUnit[]>([]);
  readonly showPassword = signal(false);
  readonly loading = signal(false);
  readonly submitted = signal(false);
  readonly error = signal('');

  name = '';
  email = '';
  selectedUnitId = '';
  password = '';
  confirmPassword = '';

  async ngOnInit(): Promise<void> {
    try {
      const list = await this.auth.listAvailableUnits();
      this.units.set(list);
      if (list.length === 1) {
        this.selectedUnitId = list[0].unitId;
      }
    } catch {
      // Optional if units have not been seeded yet
    }
  }

  async signUpGoogle(): Promise<void> {
    this.error.set('');
    this.loading.set(true);
    try {
      await this.auth.signInWithGoogle();
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Google sign-in failed.');
    } finally {
      this.loading.set(false);
    }
  }

  async submitSignUp(): Promise<void> {
    this.error.set('');
    if (!this.name.trim() || !this.email.trim()) {
      this.error.set('Please enter your full name and college email.');
      return;
    }
    if (this.password.length < 6) {
      this.error.set('Password must be at least 6 characters.');
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.error.set('Passwords do not match.');
      return;
    }

    this.loading.set(true);
    try {
      await this.auth.registerPendingVolunteer(
        this.name,
        this.email,
        this.password,
        this.selectedUnitId || null,
      );
      this.submitted.set(true);
      setTimeout(() => this.router.navigateByUrl('/reports'), 1200);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Registration failed.');
    } finally {
      this.loading.set(false);
    }
  }
}
