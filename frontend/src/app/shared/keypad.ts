import { ChangeDetectionStrategy, Component, output } from '@angular/core';

/** Numeric keypad for PINs and number fields. Emits keys; the parent owns the value. */
@Component({
  selector: 'app-keypad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pad">
      @for (k of keys; track k) {
        <button class="btn" type="button" (click)="key.emit(k)">{{ k }}</button>
      }
    </div>`,
  styles: `.pad{display:grid;grid-template-columns:repeat(3,80px);gap:10px}
           .pad .btn{padding:0;min-height:64px}`,
})
export class Keypad {
  readonly keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  readonly key = output<string>();
}
