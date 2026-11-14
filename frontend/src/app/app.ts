import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { OrderRouter } from './core/order-router.service';
import { StoreService } from './core/store.service';
import { Toast } from './shared/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Toast],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet /><app-toast />`,
})
export class App {
  constructor() {
    document.addEventListener('contextmenu', (e) => e.preventDefault());   // kiosk: no browser menu
    inject(StoreService).connect();
    inject(OrderRouter).start();
  }
}
