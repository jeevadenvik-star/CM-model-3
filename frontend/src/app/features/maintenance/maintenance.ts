import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';

@Component({
  selector: 'app-maintenance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="screen"><h1>Maintenance</h1>
    <p class="grow">Start the cleaning cycle? The machine will be unavailable until it finishes.</p>
    <p class="msg error">{{ error() }}</p>
    <div class="row"><button class="btn" (click)="back()">Back</button><span class="grow"></span>
      <button class="btn primary" (click)="proceed()">Proceed</button></div></section>`,
})
export class Maintenance {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly error = signal('');
  protected back() { void this.router.navigateByUrl('/settings'); }
  protected async proceed() {
    try { await this.api.startCleaning(); void this.router.navigateByUrl('/'); }
    catch (e) { this.error.set(errorMessage(e)); }
  }
}
