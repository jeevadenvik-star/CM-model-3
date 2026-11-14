import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { StoreService } from '../../core/store.service';

@Component({
  selector: 'app-dispensing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="screen" style="align-items:center;justify-content:center">
    <h1>Preparing your {{ store.order()?.drink_name }}</h1><p class="muted">Please wait…</p></section>`,
})
export class DispensingScreen { protected readonly store = inject(StoreService); }
