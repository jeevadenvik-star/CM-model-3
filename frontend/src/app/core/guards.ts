import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Settings routes need a token; otherwise go to the PIN screen. */
export const requireLogin: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.loggedIn() ? true : inject(Router).parseUrl('/pin/settings');
};
