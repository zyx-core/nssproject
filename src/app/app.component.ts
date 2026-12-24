import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { AppHeaderComponent } from './shared/components/app-header.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, AppHeaderComponent],
  template: `
    <div class="min-h-screen flex flex-col bg-background text-on-background">
      @if (auth.isSignedIn()) {
        <app-header />
      }
      <main class="flex-1 flex flex-col">
        <router-outlet />
      </main>
    </div>
  `,
})
export class AppComponent {
  readonly auth = inject(AuthService);
}
