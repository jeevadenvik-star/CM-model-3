import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { StoreService } from '../../core/store.service';

@Component({
  selector: 'app-stats',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen">
      <h1>Stats</h1>
      <div class="row grow" style="align-items:flex-start;gap:48px">
        <div><h2>Counts</h2>
          @for (c of counts(); track c[0]) { <div>{{ c[0] }}: {{ c[1] ?? '–' }}</div> }</div>
        <div><h2>Temperatures (°C)</h2>
          @for (t of temps(); track t[0]) { <div>{{ t[0] }}: {{ t[1] ?? '–' }}</div> }</div>
      </div>
      <div class="row">
        <button class="btn" (click)="go('/')">Back</button>
        <span class="grow"></span>
        <button class="btn" (click)="go('/pin/reset-counts')">Reset counts</button>
        <button class="btn primary" (click)="go('/pin/settings')">Settings</button>
      </div>
    </section>`,
})
export class Stats {
  private readonly store = inject(StoreService);
  private readonly router = inject(Router);
  protected counts() { return Object.entries(this.store.machine()?.counts ?? {}); }
  protected temps() { return Object.entries(this.store.machine()?.temps ?? {}); }
  protected go(p: string) { void this.router.navigateByUrl(p); }
}
