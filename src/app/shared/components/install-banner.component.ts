import { Component, inject, signal } from '@angular/core';
import { PwaInstallService } from '../../core/services/pwa-install.service';

@Component({
  selector: 'app-install-banner',
  standalone: true,
  template: `
    @if (pwa.showBanner()) {
      <div
        role="region"
        aria-label="Install NSS Report App"
        class="no-print bg-primary-container border-b border-outline-variant"
      >
        <div class="max-w-7xl mx-auto px-page-margin lg:px-gutter-xl py-2.5 flex items-center justify-between gap-gutter-sm">
          <div class="flex items-center gap-gutter-sm min-w-0">
            <img
              src="/icons/icon-192.png"
              alt="NSS Logo"
              class="w-8 h-8 rounded-full border border-outline-variant bg-surface shrink-0 object-cover"
            />
            <div class="min-w-0">
              <p class="font-title text-title-sm text-on-primary-container truncate">
                Install NSS Report App
              </p>
              <p class="font-body text-body-sm text-on-surface-variant truncate">
                @if (pwa.canNativeInstall()) {
                  Add to your home screen for quick mobile reporting.
                } @else {
                  Tap Share <span class="font-mono">⎋</span> then "Add to Home Screen".
                }
              </p>
            </div>
          </div>

          <div class="flex items-center gap-gutter-xs shrink-0">
            @if (pwa.canNativeInstall()) {
              <button
                type="button"
                (click)="pwa.triggerInstall()"
                class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md cursor-pointer"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
                <span>Install</span>
              </button>
            } @else if (pwa.isIos()) {
              <button
                type="button"
                (click)="showIosGuide.set(!showIosGuide())"
                class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md cursor-pointer"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">ios_share</span>
                <span>How to Install</span>
              </button>
            }
            <button
              type="button"
              (click)="pwa.dismiss()"
              aria-label="Dismiss install banner"
              class="w-8 h-8 rounded text-on-primary-container hover:bg-surface/60 inline-flex items-center justify-center cursor-pointer"
            >
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
            </button>
          </div>
        </div>

        @if (showIosGuide() && pwa.isIos()) {
          <div class="max-w-7xl mx-auto px-page-margin lg:px-gutter-xl pb-2.5">
            <p class="font-body text-body-sm text-on-primary-container bg-surface/80 border border-outline-variant rounded px-3 py-2">
              1. Tap the <strong>Share</strong> icon in Safari's toolbar. &nbsp;2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
          </div>
        }
      </div>
    }
  `,
})
export class InstallBannerComponent {
  readonly pwa = inject(PwaInstallService);
  readonly showIosGuide = signal(false);
}
