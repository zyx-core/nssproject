import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="container" style="max-width: 440px; padding-top: 40px;">
      <div class="card">
        <h1 style="margin: 0 0 6px; color: var(--primary);">NSS Report App</h1>
        <p class="muted" style="margin-top: 0;">
          {{ isRegisterMode() ? 'Create a volunteer account' : 'Sign in to manage NSS activity reports' }}
        </p>

        @if (error()) {
          <div class="alert alert-error">{{ error() }}</div>
        }

        <form (ngSubmit)="submitEmail()">
          @if (isRegisterMode()) {
            <div style="margin-bottom: 12px;">
              <label for="name">Full Name</label>
              <input id="name" name="name" [(ngModel)]="name" required placeholder="e.g. Ananya Menon" />
            </div>
          }

          <div style="margin-bottom: 12px;">
            <label for="email">Email</label>
            <input id="email" name="email" type="email" [(ngModel)]="email" required placeholder="you@college.edu" />
          </div>

          <div style="margin-bottom: 16px;">
            <label for="password">Password</label>
            <input id="password" name="password" type="password" [(ngModel)]="password" required minlength="6" />
          </div>

          <button class="btn" style="width: 100%;" type="submit" [disabled]="loading()">
            {{ loading() ? 'Please wait...' : isRegisterMode() ? 'Create Account' : 'Sign In with Email' }}
          </button>
        </form>

        <div style="text-align: center; margin: 14px 0;" class="muted">or</div>

        <button class="btn btn-secondary" style="width: 100%;" type="button" (click)="signInGoogle()" [disabled]="loading()">
          Continue with Google
        </button>

        <p style="text-align: center; margin: 16px 0 0;" class="muted">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            (click)="isRegisterMode.set(!isRegisterMode()); error.set('')"
          >
            {{ isRegisterMode() ? 'Already have an account? Sign In' : 'New volunteer? Register with Email' }}
          </button>
        </p>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);

  name = '';
  email = '';
  password = '';
  readonly isRegisterMode = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');

  async submitEmail(): Promise<void> {
    this.error.set('');
    this.loading.set(true);
    try {
      if (this.isRegisterMode()) {
        await this.auth.registerWithEmail(this.name, this.email, this.password);
      } else {
        await this.auth.signInWithEmail(this.email, this.password);
      }
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Authentication failed.');
    } finally {
      this.loading.set(false);
    }
  }

  async signInGoogle(): Promise<void> {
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
}
