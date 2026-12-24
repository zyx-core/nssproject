import { Injectable, computed, signal } from '@angular/core';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'nss_pwa_banner_dismissed';

@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;

  readonly canNativeInstall = signal(false);
  readonly isStandalone = signal(false);
  readonly isIos = signal(false);
  readonly dismissed = signal(false);

  readonly showBanner = computed(
    () =>
      !this.isStandalone() &&
      !this.dismissed() &&
      (this.canNativeInstall() || this.isIos()),
  );

  constructor() {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    this.isStandalone.set(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    this.isIos.set(iosDevice);

    try {
      this.dismissed.set(sessionStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      // Ignore storage restrictions
    }

    window.addEventListener('beforeinstallprompt', (e: Event) => {
      e.preventDefault();
      this.deferredPrompt = e as BeforeInstallPromptEvent;
      this.canNativeInstall.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.canNativeInstall.set(false);
      this.isStandalone.set(true);
    });
  }

  async triggerInstall(): Promise<void> {
    if (!this.deferredPrompt) return;
    await this.deferredPrompt.prompt();
    const choice = await this.deferredPrompt.userChoice;
    this.deferredPrompt = null;
    this.canNativeInstall.set(false);
    if (choice.outcome === 'accepted') {
      this.isStandalone.set(true);
    }
  }

  dismiss(): void {
    this.dismissed.set(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
  }
}
