import { Injectable, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { StoreService } from './store.service';

/**
 * The backend decides which screen the customer is on; the UI only follows.
 * Order state -> route. Anything not an order (stats, settings) is left alone.
 */
@Injectable({ providedIn: 'root' })
export class OrderRouter {
  private readonly store = inject(StoreService);
  private readonly router = inject(Router);

  start(): void {
    effect(() => {
      const o = this.store.order();
      const res = this.store.result();
      const url = this.router.url;
      if (o) {
        const target = {
          AWAITING_FLAVOUR: '/order/strength', AWAITING_PAYMENT: '/order/payment',
          READY_TO_START: '/order/payment', DISPENSING: '/order/dispensing',
        }[o.state as string] ?? '/';
        if (url !== target) void this.router.navigateByUrl(target);
      } else if (res) {
        if (url !== '/order/result') void this.router.navigateByUrl('/order/result');
      } else if (url.startsWith('/order')) {
        void this.router.navigateByUrl('/');
      }
    });
  }
}
