import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiService, errorMessage } from '../../core/api.service';
import { StoreService } from '../../core/store.service';

/** UPI: shows the QR while AWAITING_PAYMENT. Cash / paid: shows Proceed while READY_TO_START. */
@Component({
  selector: 'app-payment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen">
      <h1>{{ o()?.drink_name }} · ₹{{ o()?.price_rupees ?? '' }}</h1>
      @if (o()?.state === 'AWAITING_PAYMENT') {
        <div class="row grow">
          <img [src]="qr()" alt="UPI QR" width="320" height="320" style="background:#fff;border-radius:12px">
          <p class="muted">Scan with any UPI app to pay.</p>
        </div>
      } @else {
        <div class="grow row"><button class="btn primary" style="height:140px;font-size:1.6rem"
          [disabled]="busy()" (click)="start()">Proceed</button></div>
      }
      <p class="msg error">{{ error() }}</p>
      @if (!o()?.paid) { <button class="btn danger" (click)="cancel()">Cancel</button> }
    </section>`,
})
export class PaymentScreen {
  private readonly store = inject(StoreService);
  private readonly api = inject(ApiService);
  protected readonly o = this.store.order;
  protected readonly qr = computed(() => { const id = this.o()?.id; return id ? this.api.qrUrl(id) : ''; });
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  async start() {
    this.busy.set(true);
    try { await this.api.startOrder(); } catch (e) { this.error.set(errorMessage(e)); }
    finally { this.busy.set(false); }
  }
  async cancel() { try { await this.api.cancelOrder(); } catch (e) { this.error.set(errorMessage(e)); } }
}
