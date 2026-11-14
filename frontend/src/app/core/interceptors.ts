import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';

/** Adds the bearer token and slides the idle timer on every API call. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const t = auth.token();
  if (!t) return next(req);
  auth.touch();
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${t}` } }));
};
