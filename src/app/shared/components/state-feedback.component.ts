import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-loading-state',
  standalone: true,
  template: `
    <div
      role="status"
      aria-live="polite"
      class="bg-surface border border-outline-variant rounded-md p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm"
    >
      <div class="w-8 h-8 rounded-full border-2 border-outline-variant border-t-primary animate-spin"></div>
      <p class="font-body text-body-md text-on-surface-variant">{{ message() }}</p>
    </div>
  `,
})
export class LoadingStateComponent {
  readonly message = input('Loading...');
}

@Component({
  selector: 'app-empty-state',
  standalone: true,
  template: `
    <div
      class="bg-surface border border-outline-variant rounded-md p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm"
    >
      <div class="w-12 h-12 rounded-md bg-surface-container text-outline flex items-center justify-center">
        <span class="material-symbols-outlined text-[24px]" aria-hidden="true">{{ icon() }}</span>
      </div>
      <div class="flex flex-col gap-1 max-w-sm">
        <h3 class="font-title text-title-md text-on-surface">{{ title() }}</h3>
        @if (description()) {
          <p class="font-body text-body-sm text-on-surface-variant">{{ description() }}</p>
        }
      </div>
      <ng-content />
    </div>
  `,
})
export class EmptyStateComponent {
  readonly icon = input('inbox');
  readonly title = input('Nothing here yet');
  readonly description = input('');
}

@Component({
  selector: 'app-error-banner',
  standalone: true,
  template: `
    @if (message()) {
      <div
        role="alert"
        class="rounded-md bg-error-container border border-error/30 px-gutter-md py-3 flex items-center justify-between gap-gutter-sm"
      >
        <div class="flex items-center gap-gutter-sm min-w-0">
          <span class="material-symbols-outlined text-error text-[20px] shrink-0" aria-hidden="true">error</span>
          <span class="font-body text-body-sm text-on-error-container break-words">{{ message() }}</span>
        </div>
        @if (showRetry()) {
          <button
            type="button"
            (click)="retry.emit()"
            class="px-2.5 py-1 rounded border border-error/40 bg-surface text-on-error-container hover:bg-error-container font-label text-label-md shrink-0 cursor-pointer"
          >
            Retry
          </button>
        }
      </div>
    }
  `,
})
export class ErrorBannerComponent {
  readonly message = input<string>('');
  readonly showRetry = input<boolean>(false);
  readonly retry = output<void>();
}
