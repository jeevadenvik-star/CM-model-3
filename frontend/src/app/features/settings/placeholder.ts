import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';

/** Stand-in for settings screens not built yet. Replace per module in the requirements doc. */
@Component({
  selector: 'app-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="screen"><h1>{{ title() }}</h1>
    <p class="muted grow">{{ note() }}</p>
    <div class="row"><button class="btn" (click)="back()">Back</button></div></section>`,
})
export class Placeholder {
  readonly title = input.required<string>();
  readonly note = input('Not built yet. See the Modules tab of the requirements document.');
  readonly backTo = input('/settings');
  private readonly router = inject(Router);
  protected back() { void this.router.navigateByUrl(this.backTo()); }
}
