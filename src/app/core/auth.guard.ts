import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { UserRole } from './models/nss.models';

async function waitForAuthReady(auth: AuthService): Promise<void> {
  if (auth.authReady()) return;
  await new Promise<void>((resolve) => {
    const timer = setInterval(() => {
      if (auth.authReady()) {
        clearInterval(timer);
        resolve();
      }
    }, 30);
  });
}

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await waitForAuthReady(auth);

  if (!auth.isSignedIn()) {
    return router.createUrlTree(['/login']);
  }
  return true;
};

export function roleGuard(allowedRoles: UserRole[]): CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await waitForAuthReady(auth);

    if (!auth.isSignedIn()) {
      return router.createUrlTree(['/login']);
    }
    if (!allowedRoles.includes(auth.role())) {
      return router.createUrlTree(['/reports']);
    }
    return true;
  };
}
