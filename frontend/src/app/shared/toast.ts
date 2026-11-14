import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { StoreService } from '../core/store.service';

/**
 * Non-blocking status toast. Every screen stays usable when the controller (or even the backend)
 * is not answering; the toast only tells the person why there is no data. It shows when the
 * problem appears and again each time a new page opens, then fades after a few seconds.
 */
@Component({
  selector: 'app-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (visible() && message()) { <div class="toast" role="status">{{ message() }}</div> }`,
  styles: `.toast{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:100;pointer-events:none;
           background:var(--err);color:#fff;padding:12px 24px;border-radius:var(--radius);font-weight:600;
           box-shadow:0 4px 16px #0008}`,
})
export class Toast {
  private readonly store = inject(StoreService);
  private readonly router = inject(Router);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly visible = signal(false);
  protected readonly message = computed(() => {
    if (!this.store.started()) return '';                       // nothing yet: do not flash a false alarm
    if (!this.store.wsConnected()) return 'Cannot reach the machine software';
    if (!this.store.controllerOnline()) return 'No response from controller';
    if (!this.store.inService()) return 'Machine is out of service';
    return '';
  });

  constructor() {
    effect(() => { if (this.message()) untracked(() => this.flash()); else this.visible.set(false); });
    this.router.events.pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => { if (this.message()) this.flash(); });
  }

  private flash(): void {
    this.visible.set(true);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.visible.set(false), 6000);
  }
}
