import { ChangeDetectionStrategy, Component, OnDestroy, inject } from '@angular/core';
import { StoreService } from '../../core/store.service';

/** Wording is a placeholder: refund text is decided later (requirements section 6.6). */
export const RESULT_TEXT: Record<string, string> = {
  DONE: 'Enjoy your drink!',
  CANCELLED: 'Order cancelled.',
  PAYMENT_TIMEOUT: 'Payment was not received in time.',
  PAYMENT_FAILED: 'Payment failed.',
  DISPENSE_FAILED: 'We could not prepare your drink.',
  EXPIRED: 'Order expired.',
};
export const REFUND_TEXT = 'REFUND_MESSAGE_TBD';

@Component({
  selector: 'app-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="screen" style="align-items:center;justify-content:center;text-align:center">
    <h1>{{ text(store.result()?.state) }}</h1>
    @if (store.result()?.refund_needed) { <p>{{ refund }}</p><p class="muted">Ref {{ store.result()?.id }}</p> }
    <button class="btn primary" (click)="store.dismissResult()">OK</button></section>`,
})
export class ResultScreen implements OnDestroy {
  protected readonly store = inject(StoreService);
  protected readonly refund = REFUND_TEXT;
  private readonly t = setTimeout(() => this.store.dismissResult(), 10000);
  protected text(s?: string) { return (s && RESULT_TEXT[s]) || ''; }
  ngOnDestroy() { clearTimeout(this.t); }
}
