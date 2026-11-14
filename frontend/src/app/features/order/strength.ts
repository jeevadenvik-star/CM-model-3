import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ApiService, errorMessage } from '../../core/api.service';
import { Strength } from '../../core/models';
import { StoreService } from '../../core/store.service';

@Component({
  selector: 'app-strength',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen">
      <h1>{{ store.order()?.drink_name }} – choose strength</h1>
      <div class="row grow">
        @for (s of options; track s) {
          <button class="btn primary grow" style="height:200px;font-size:1.6rem" [disabled]="busy()" (click)="pick(s)">
            {{ s }}</button>
        }
      </div>
      <p class="msg error">{{ error() }}</p>
      <button class="btn danger" (click)="cancel()">Cancel</button>
    </section>`,
})
export class StrengthScreen {
  protected readonly store = inject(StoreService);
  private readonly api = inject(ApiService);
  protected readonly options: Strength[] = ['light', 'medium', 'strong'];
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  async pick(s: Strength) {
    this.busy.set(true); this.error.set('');
    try { await this.api.setStrength(s); } catch (e) { this.error.set(errorMessage(e)); }
    finally { this.busy.set(false); }
  }
  async cancel() { try { await this.api.cancelOrder(); } catch (e) { this.error.set(errorMessage(e)); } }
}
