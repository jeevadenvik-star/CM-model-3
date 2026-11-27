
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const requireLogin: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // Allow access if already authenticated.
  if (auth.loggedIn()) {
    return true;
  }

  const path = state.url.split('?')[0];

  const isMaintenance =
    path === '/maintenance' ||
    path === '/settings/maintenance';

  return router.createUrlTree(
    [isMaintenance ? '/pin/maintenance' : '/pin/settings'],
    {
      queryParams: {
        returnUrl: state.url
      }
    }
  );
};
