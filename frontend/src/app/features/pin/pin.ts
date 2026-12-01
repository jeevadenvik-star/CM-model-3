import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal
} from '@angular/core';

import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, errorCode, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Scope } from '../../core/models';

type Purpose = 'settings' | 'maintenance' | 'reset-counts' | 'payment';
type PinStage = 'login' | 'old' | 'confirm-old' | 'new';

const TARGET: Record<Purpose, string> = {
  settings: '/settings',
  maintenance: '/maintenance?from=home',
  'reset-counts': '/stats',
  payment: '/settings/factory/mode'
};

@Component({
  selector: 'app-pin',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="pin-screen" aria-labelledby="pin-title">
      <section class="pin-card">

        <div class="intro">
          <div class="pin-icon" aria-hidden="true">🔐</div>

          <span class="eyebrow">SECURE ACCESS</span>
          <h1 id="pin-title">{{ title() }}</h1>
          <p class="subtitle">{{ instruction() }}</p>

          <div class="pin-digits" aria-hidden="true">
            @for (slot of slots; track slot) {
              <span
                class="digit-box"
                [class.filled]="value().length > slot">
                {{ value().length > slot ? '●' : '' }}
              </span>
            }
          </div>

          <span class="sr-only" role="status">
            {{ value().length }} of 4 digits entered
          </span>

          <p class="pin-error" role="alert">{{ error() }}</p>
        </div>

        <div class="controls">
          <div class="pin-pad" role="group" aria-label="Numeric keypad">
            @for (digit of digits; track digit) {
              <button
                class="number-key"
                type="button"
                [disabled]="busy()"
                (click)="press(digit)">
                {{ digit }}
              </button>
            }

            <button
              class="number-key zero"
              type="button"
              [disabled]="busy()"
              (click)="press('0')">
              0
            </button>

            <button
              class="number-key"
              type="button"
              aria-label="Delete last digit"
              [disabled]="busy() || !value().length"
              (click)="erase()">
              ⌫
            </button>
          </div>

          <div class="pin-actions">
            <button type="button" [disabled]="busy()" (click)="back()">
              Back
            </button>

            <button
              class="submit-button"
              type="button"
              [disabled]="busy() || value().length !== 4"
              (click)="submit()">
              {{ busy() ? 'Please wait…' : stage() === 'new' ? 'Reset PIN' : 'Continue →' }}
            </button>
          </div>

          @if (stage() === 'login') {
            <button
              class="reset-button"
              type="button"
              [disabled]="busy()"
              (click)="startReset()">
              Reset PIN?
            </button>
          }
        </div>

      </section>
    </main>
  `,

  styles: [`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      color-scheme: light;
      font-family: "Segoe UI", Arial, sans-serif;
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    .pin-screen {
      --ink: #20242a;
      --muted: #48535e;
      --edge: #828c96;
      --depth:
        0 2px 0 #68727d,
        0 4px 7px rgba(28, 38, 48, .24);

      display: flex;
      width: 100%;
      height: 100%;
      padding: 16px;
      overflow: auto;
      background: #fff;
      color: var(--ink);
    }

    .pin-card,
    .digit-box,
    .pin-screen button {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: #fff;
      color: var(--ink);
      box-shadow: var(--depth);
    }

    .pin-card {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 260px;
      gap: 28px;
      align-items: center;
      width: min(700px, 100%);
      margin: auto;
      padding: 24px 30px;
      border-radius: 18px;
      text-align: center;
    }

    .intro,
    .controls {
      min-width: 0;
    }

    .pin-icon {
      display: grid;
      place-items: center;
      width: 54px;
      height: 54px;
      margin: 0 auto 12px;
      background: #f6f1eb;
      border: 1px solid #d5ccc4;
      border-radius: 14px;
      font-size: 26px;
    }

    .eyebrow {
      color: #69462e;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 1.4px;
    }

    .pin-screen h1 {
      margin: 6px 0;
      color: var(--ink);
      font-size: 25px;
      line-height: 1.15;
    }

    .subtitle {
      margin: 0;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.45;
    }

    /* Masked PIN digits */

    .pin-digits {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 48px));
      justify-content: center;
      gap: 10px;
      margin: 22px 0 10px;
    }

    .digit-box {
      display: grid;
      place-items: center;
      height: 52px;
      font-size: 20px;
    }

    .pin-screen .digit-box.filled {
      color: #38251c;
      border-color: #70523d;
    }

    .pin-error {
      min-height: 20px;
      margin: 8px 0 0;
      color: #992b31;
      font-size: 13px;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }

    /* Keypad and actions */

    .controls {
      display: grid;
      gap: 12px;
    }

    .pin-pad {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    .pin-screen button {
      appearance: none;
      min-height: 60px;
      padding: 6px 8px;
      font: 700 15px/1.2 "Segoe UI", Arial, sans-serif;
      cursor: pointer;
      touch-action: manipulation;
    }

    .pin-screen .number-key {
      min-height: 64px;
      font-size: 23px;
    }

    .zero {
      grid-column: 2;
    }

    .pin-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .pin-screen .submit-button {
      color: #175e39;
      border-color: #537a62;
    }

    .pin-screen .reset-button {
      justify-self: center;
      color: #624329;
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    button:disabled {
      opacity: .48;
      cursor: not-allowed;
    }

    button:focus-visible {
      outline: 3px solid #2565a0;
      outline-offset: 2px;
    }

    @media (hover: hover) {
      .pin-screen button:hover:not(:disabled) {
        background: #f5f7f8;
      }
    }

    .pin-screen button:active:not(:disabled) {
      transform: translateY(1px);
      box-shadow:
        0 1px 0 #68727d,
        0 2px 3px rgba(28, 38, 48, .18);
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    /* Stack the prompt above the keypad on narrow screens. */

    @media (max-width: 640px) {
      .pin-screen {
        padding: 10px;
      }

      .pin-card {
        width: min(380px, 100%);
        grid-template-columns: 1fr;
        gap: 10px;
        padding: 16px;
      }

      .controls {
        width: min(260px, 100%);
        justify-self: center;
      }

      .pin-icon {
        width: 40px;
        height: 40px;
        margin-bottom: 4px;
        font-size: 21px;
      }

      .pin-digits {
        margin: 10px 0 0;
      }

      .pin-error:empty {
        min-height: 0;
        margin: 0;
      }
    }
  `]
})
export class PinScreen {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly purpose = this.getPurpose();
  private readonly returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');

  private oldPin = '';

  protected readonly slots = [0, 1, 2, 3];
  protected readonly digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  protected readonly stage = signal<PinStage>('login');
  protected readonly value = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected readonly title = computed(() => {
    switch (this.stage()) {
      case 'login': return 'Enter Your Passcode';
      case 'old': return 'Enter Old PIN';
      case 'confirm-old': return 'Confirm Old PIN';
      case 'new': return 'Enter New PIN';
    }
  });

  protected readonly instruction = computed(() => {
    switch (this.stage()) {
      case 'login':
        return this.purpose === 'maintenance'
          ? 'Enter your 4-digit PIN to access Maintenance'
          : 'Enter your 4-digit PIN to continue';

      case 'old':
        return 'Enter your current 4-digit PIN';

      case 'confirm-old':
        return 'Enter your current PIN again to confirm';

      case 'new':
        return 'Choose your new 4-digit PIN';
    }
  });

  /* Routing and authentication scope */

  private getPurpose(): Purpose {
    const purpose = this.route.snapshot.paramMap.get('purpose');

    switch (purpose) {
      case 'settings':
      case 'maintenance':
      case 'reset-counts':
      case 'payment':
        return purpose;

      default:
        return 'settings';
    }
  }

  private getScope(): Scope {
    return this.purpose === 'payment' ? 'payment' : 'settings';
  }

  private getDestination(): string {
    const fallback = TARGET[this.purpose];
    const url = this.returnUrl;

    if (!url || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) {
      return fallback;
    }

    const path = url.split(/[?#]/)[0];

    switch (this.purpose) {
      case 'maintenance':
        return path === '/maintenance' || path === '/settings/maintenance'
          ? url
          : fallback;

      case 'settings':
        return path === '/settings' || path.startsWith('/settings/')
          ? url
          : fallback;

      case 'reset-counts':
        return path === '/stats' ? url : fallback;

      case 'payment':
        return ['/settings/factory/mode', '/maintenance', '/settings/maintenance'].includes(path)
          ? url : fallback;
    }
  }

  /* Keypad */

  protected press(digit: string): void {
    if (this.busy() || !/^[0-9]$/.test(digit) || this.value().length >= 4) {
      return;
    }

    this.error.set('');
    this.value.update(current => current + digit);
  }

  protected erase(): void {
    if (this.busy()) return;

    this.error.set('');
    this.value.update(current => current.slice(0, -1));
  }

  /* Reset stages and Back button */

  protected startReset(): void {
    if (this.busy()) return;

    this.oldPin = '';
    this.moveTo('old');
  }

  private moveTo(stage: PinStage): void {
    this.value.set('');
    this.error.set('');
    this.stage.set(stage);
  }

  protected back(): void {
    if (this.busy()) return;

    switch (this.stage()) {
      case 'login':
        void this.router.navigateByUrl('/');
        return;

      case 'old':
        this.oldPin = '';
        this.moveTo('login');
        return;

      case 'confirm-old':
        this.oldPin = '';
        this.moveTo('old');
        return;

      case 'new':
        this.moveTo('confirm-old');
        return;
    }
  }

  /* Continue / Reset PIN */

  protected async submit(): Promise<void> {
    const pin = this.value();

    if (this.busy() || !/^[0-9]{4}$/.test(pin)) return;

    this.error.set('');

    switch (this.stage()) {
      case 'old':
        this.oldPin = pin;
        this.moveTo('confirm-old');
        return;

      case 'confirm-old':
        if (pin !== this.oldPin) {
          this.value.set('');
          this.error.set('PINs do not match. Please enter the old PIN again.');
          return;
        }

        this.moveTo('new');
        return;

      case 'new':
        await this.resetPin(pin);
        return;

      case 'login':
        await this.login(pin);
        return;
    }
  }

  private async login(pin: string): Promise<void> {
    this.busy.set(true);

    try {
      await this.auth.login(pin, this.getScope());

      if (this.purpose === 'reset-counts') {
        await this.api.resetCounts();
      }

      await this.router.navigateByUrl(this.getDestination());
    } catch (e) {
      this.error.set(
        errorCode(e) === 'WRONG_PIN'
          ? 'Incorrect PIN. Please try again.'
          : errorMessage(e)
      );
    } finally {
      this.value.set('');
      this.busy.set(false);
    }
  }

  private async resetPin(newPin: string): Promise<void> {
    if (newPin === this.oldPin) {
      this.value.set('');
      this.error.set('New PIN must be different from the old PIN.');
      return;
    }

    this.busy.set(true);

    try {
      await this.auth.login(this.oldPin, this.getScope());
      await this.auth.changePin(this.oldPin, newPin);

      this.oldPin = '';
      this.moveTo('login');

      await this.router.navigateByUrl(this.getDestination());
    } catch (e) {
      if (errorCode(e) === 'WRONG_PIN') {
        this.oldPin = '';
        this.moveTo('old');
        this.error.set('Old PIN is incorrect. Please try again.');
      } else {
        this.error.set(errorMessage(e));
      }
    } finally {
      this.value.set('');
      this.busy.set(false);
    }
  }
}