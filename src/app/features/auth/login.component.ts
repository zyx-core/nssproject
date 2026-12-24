import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ErrorBannerComponent } from '../../shared/components/state-feedback.component';

@Component({
  selector: 'app-login',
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

        <!-- Sign In Card -->
        <article class="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
          <div class="flex flex-col gap-gutter-xs">
            <h2 class="font-title text-title-lg text-on-surface">Sign in to your unit</h2>
            <p class="font-body text-body-sm text-on-surface-variant">
              Access activity reports, attendance sheet uploads, and unit exports.
            </p>
          </div>

          <app-error-banner [message]="error()" />

          @if (resetSent()) {
            <div role="status" class="rounded border border-emerald/40 bg-emerald-container p-3 flex items-center gap-2">
              <span class="material-symbols-outlined text-on-emerald-container text-[18px]" aria-hidden="true">check_circle</span>
              <span class="font-body text-body-sm text-on-emerald-container">
                Password reset email sent. Check your inbox.
              </span>
            </div>
          }

          <!-- Google SSO -->
          <button
            type="button"
            (click)="signInGoogle()"
            [disabled]="loading()"
            class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-surface border border-outline-variant text-on-surface hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
              or sign in with email
            </span>
            <div class="border-t border-outline-variant w-full"></div>
          </div>

          <!-- Email & Password Form -->
          <form class="flex flex-col gap-gutter-md" (ngSubmit)="submitEmail()">
            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-md text-on-surface">Email</span>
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
                  class="w-full rounded border border-outline-variant bg-surface pl-10 pr-3 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors duration-state-change ease-state-change"
                />
              </div>
            </label>

            <label class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between">
                <span class="font-label text-label-md text-on-surface">Password</span>
                <button
                  type="button"
                  (click)="forgotPassword()"
                  [disabled]="loading()"
                  class="font-label text-label-md text-primary hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div class="relative flex items-center">
                <span class="material-symbols-outlined text-outline text-[18px] absolute left-3 pointer-events-none" aria-hidden="true">lock</span>
                <input
                  [type]="showPassword() ? 'text' : 'password'"
                  name="password"
                  [(ngModel)]="password"
                  required
                  placeholder="Enter your password"
                  autocomplete="current-password"
                  class="w-full rounded border border-outline-variant bg-surface pl-10 pr-10 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors duration-state-change ease-state-change"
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

            <button
              type="submit"
              [disabled]="loading()"
              class="w-full mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span class="font-label text-label-lg">
                {{ loading() ? 'Signing in...' : 'Sign In' }}
              </span>
            </button>
          </form>

          <p class="text-center font-body text-body-sm text-on-surface-variant">
            New to your NSS unit?
            <a routerLink="/signup" class="font-label text-label-md text-primary hover:underline">
              Create account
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
export class LoginComponent {
  private readonly auth = inject(AuthService);

  email = '';
  password = '';
  readonly showPassword = signal(false);
  readonly loading = signal(false);
  readonly resetSent = signal(false);
  readonly error = signal('');

  async submitEmail(): Promise<void> {
    if (!this.email.trim() || !this.password) {
      this.error.set('Please enter both email and password.');
      return;
    }
    this.error.set('');
    this.resetSent.set(false);
    this.loading.set(true);
    try {
      await this.auth.signInWithEmail(this.email, this.password);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Sign in failed.');
    } finally {
      this.loading.set(false);
    }
  }

  async signInGoogle(): Promise<void> {
    this.error.set('');
    this.resetSent.set(false);
    this.loading.set(true);
    try {
      await this.auth.signInWithGoogle();
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Google sign-in failed.');
    } finally {
      this.loading.set(false);
    }
  }

  async forgotPassword(): Promise<void> {
    if (!this.email.trim()) {
      this.error.set('Enter your email address first, then click Forgot password.');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    try {
      await this.auth.sendPasswordReset(this.email);
      this.resetSent.set(true);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Could not send reset email.');
    } finally {
      this.loading.set(false);
    }
  }
}
