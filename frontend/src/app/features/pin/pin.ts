
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal
} from '@angular/core';

import {
  ActivatedRoute,
  Router
} from '@angular/router';

import {
  ApiService,
  errorCode,
  errorMessage
} from '../../core/api.service';

import { AuthService } from '../../core/auth.service';
import { Scope } from '../../core/models';
import { Keypad } from '../../shared/keypad';

type Purpose =
  | 'settings'
  | 'maintenance'
  | 'reset-counts'
  | 'payment';

type PinStage =
  | 'login'
  | 'old'
  | 'confirm-old'
  | 'new';

/*
  Default destinations after successful authentication.
*/
const TARGET: Record<Purpose, string> = {
  settings: '/settings',
  maintenance: '/maintenance?from=home',
  'reset-counts': '/stats',
  payment: '/settings/factory/mode'
};

@Component({
  selector: 'app-pin',
  standalone: true,
  imports: [Keypad],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <section class="pin-screen">

      <div class="pin-card">

        <div class="pin-icon">🔐</div>

        <span class="eyebrow">
          SECURE ACCESS
        </span>

        <h1>
          @if (stage() === 'login') {
            Enter Your Passcode
          } @else if (stage() === 'old') {
            Enter Old PIN
          } @else if (stage() === 'confirm-old') {
            Confirm Old PIN
          } @else {
            Enter New PIN
          }
        </h1>

        <p class="subtitle">
          @if (stage() === 'login') {

            @if (purpose === 'maintenance') {
              Enter your 4-digit PIN to access Maintenance
            } @else {
              Enter your 4-digit PIN to continue
            }

          } @else if (stage() === 'old') {
            Enter your current 4-digit PIN
          } @else if (stage() === 'confirm-old') {
            Enter your current PIN again to confirm
          } @else {
            Choose your new 4-digit PIN
          }
        </p>

        <!-- PIN DIGITS -->
        <div class="pin-digits">

          @for (slot of slots; track slot) {

            <div
              class="digit-box"
              [class.filled]="value().length > slot">

              {{ value().length > slot ? '●' : '' }}

            </div>

          }

        </div>

        <!-- ERROR MESSAGE -->
        <p class="pin-error">
          {{ error() }}
        </p>

        <!-- KEYPAD -->
        <div class="keypad-area">
          <app-keypad (key)="press($event)" />
        </div>

        <!-- ACTION BUTTONS -->
        <div class="pin-actions">

          <button
            class="action-button back-button"
            type="button"
            [disabled]="busy()"
            (click)="back()">

            Back
          </button>

          <button
            class="action-button submit-button"
            type="button"
            [disabled]="busy() || value().length !== 4"
            (click)="submit()">

            @if (busy()) {
              Please wait...
            } @else if (stage() === 'new') {
              Reset PIN
            } @else {
              Continue →
            }

          </button>

        </div>

        <!-- RESET PIN -->
        @if (stage() === 'login') {

          <button
            class="reset-link"
            type="button"
            [disabled]="busy()"
            (click)="startReset()">

            Reset PIN?
          </button>

        }

      </div>

    </section>
  `,

  styles: [`

    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    * {
      box-sizing: border-box;
    }

    .pin-screen {
      width: 100%;
      height: 100vh;

      display: flex;
      align-items: center;
      justify-content: center;

      padding: 20px;

      background:
        radial-gradient(
          circle at 50% 0%,
          #69452c 0%,
          transparent 45%
        ),
        linear-gradient(
          135deg,
          #21150f,
          #382419 65%,
          #24170f
        );

      color: #fff8ef;
      font-family: "Segoe UI", Arial, sans-serif;
    }

    .pin-card {
      width: min(480px, 100%);
      padding: 30px 35px;

      text-align: center;

      border: 1px solid #d58b4d70;
      border-radius: 22px;

      background: linear-gradient(
        145deg,
        #493020,
        #2a1a12
      );

      box-shadow: 0 15px 45px #0006;
    }

    .pin-icon {
      width: 58px;
      height: 58px;

      margin: 0 auto 12px;

      display: grid;
      place-items: center;

      border-radius: 17px;
      background: #d58b4d25;

      font-size: 28px;
    }

    .eyebrow {
      color: #e4ad7b;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 2px;
    }

    h1 {
      margin: 10px 0 5px;
      font-size: 25px;
      font-weight: 800;
    }

    .subtitle {
      margin: 0;
      color: #cbb6a3;
      font-size: 13px;
      line-height: 1.5;
    }

    /* PIN DIGITS */

    .pin-digits {
      display: flex;
      justify-content: center;
      gap: 17px;

      margin: 28px 0 12px;
    }

    .digit-box {
      width: 55px;
      height: 58px;

      display: grid;
      place-items: center;

      border: 2px solid #805638;
      border-radius: 12px;

      background: #21160f;
      color: #ffd09f;

      font-size: 22px;
      transition: .2s ease;
    }

    .digit-box.filled {
      border-color: #d58b4d;
      background: #553721;

      box-shadow: 0 0 12px #d58b4d30;
    }

    /* ERROR */

    .pin-error {
      min-height: 20px;
      margin: 5px 0 15px;

      color: #ff8b80;
      font-size: 12px;
    }

    /* KEYPAD */

    .keypad-area {
      display: flex;
      justify-content: center;

      margin: 0 auto 22px;
    }

    /* BUTTONS */

    .pin-actions {
      display: flex;
      gap: 12px;
    }

    .action-button {
      flex: 1;
      min-height: 52px;

      border-radius: 11px;

      font-size: 14px;
      font-weight: 800;

      cursor: pointer;
    }

    .back-button {
      border: 1px solid #ffffff30;

      background: #ffffff12;
      color: #fff8ef;
    }

    .back-button:hover:not(:disabled) {
      background: #ffffff20;
    }

    .submit-button {
      border: 0;

      background: linear-gradient(
        135deg,
        #e3a66d,
        #bd7540
      );

      color: #29170f;
    }

    .submit-button:hover:not(:disabled) {
      filter: brightness(1.08);
    }

    .submit-button:disabled,
    .back-button:disabled {
      opacity: .4;
      cursor: not-allowed;
    }

    /* RESET BUTTON */

    .reset-link {
      margin-top: 17px;
      padding: 8px 15px;

      border: 0;
      background: transparent;

      color: #e4ad7b;

      font-size: 14px;
      font-weight: 700;

      cursor: pointer;
    }

    .reset-link:hover:not(:disabled) {
      color: #ffd09f;
    }

    .reset-link:disabled {
      opacity: .4;
    }

    /* 1024 x 600 DISPLAY */

    @media (max-height: 650px) {

      .pin-card {
        padding: 15px 25px;
      }

      .pin-icon {
        width: 42px;
        height: 42px;

        font-size: 22px;
        margin-bottom: 5px;
      }

      .pin-digits {
        margin: 15px 0 5px;
      }

      .keypad-area {
        margin-bottom: 12px;
      }

      .reset-link {
        margin-top: 5px;
      }

    }

    @media (max-width: 520px) {

      .pin-screen {
        padding: 10px;
      }

      .pin-card {
        padding: 18px 16px;
      }

      h1 {
        font-size: 21px;
      }

      .pin-digits {
        gap: 9px;
      }

      .digit-box {
        width: 46px;
        height: 50px;
      }

      .subtitle {
        font-size: 12px;
      }

    }

  `]
})
export class PinScreen {

  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /*
    Read the requested PIN purpose.
  */
  protected readonly purpose: Purpose =
    this.getPurpose();

  /*
    Preserve the page requested before authentication.
  */
  private readonly returnUrl =
    this.route.snapshot.queryParamMap.get('returnUrl');

  protected readonly slots = [0, 1, 2, 3];

  protected readonly stage =
    signal<PinStage>('login');

  protected readonly value =
    signal('');

  protected readonly error =
    signal('');

  protected readonly busy =
    signal(false);

  private oldPin = '';

  protected readonly masked = computed(
    () => '●'.repeat(this.value().length)
  );

  /* PURPOSE */

  private getPurpose(): Purpose {
    const value =
      this.route.snapshot.paramMap.get('purpose');

    if (
      value === 'settings' ||
      value === 'maintenance' ||
      value === 'reset-counts' ||
      value === 'payment'
    ) {
      return value;
    }

    return 'settings';
  }

  /* AUTHENTICATION SCOPE */

  private getScope(): Scope {
    return this.purpose === 'payment'
      ? 'payment'
      : 'settings';
  }

  /*
    Only accept an internal return URL that matches
    the PIN purpose.

    This prevents the returnUrl parameter from sending
    the user to an unrelated page.
  */
  private getDestination(): string {
    const fallback = TARGET[this.purpose];

    if (!this.returnUrl) {
      return fallback;
    }

    const requested = this.returnUrl;

    if (
      !requested.startsWith('/') ||
      requested.startsWith('//') ||
      requested.includes('\\')
    ) {
      return fallback;
    }

    const path = requested.split(/[?#]/)[0];

    if (this.purpose === 'maintenance') {
      return path === '/maintenance' ||
        path === '/settings/maintenance'
        ? requested
        : fallback;
    }

    if (this.purpose === 'settings') {
      return path === '/settings' ||
        path.startsWith('/settings/')
        ? requested
        : fallback;
    }

    if (this.purpose === 'reset-counts') {
      return path === '/stats'
        ? requested
        : fallback;
    }

    if (this.purpose === 'payment') {
      return path === '/settings/factory/mode'
        ? requested
        : fallback;
    }

    return fallback;
  }

  /* KEYPAD */

  protected press(key: string): void {
    if (this.busy()) {
      return;
    }

    this.error.set('');

    if (key === '⌫') {
      this.value.update(
        current => current.slice(0, -1)
      );
      return;
    }

    if (
      /^[0-9]$/.test(key) &&
      this.value().length < 4
    ) {
      this.value.update(
        current => current + key
      );
    }
  }

  /* RESET PIN */

  protected startReset(): void {
    this.stage.set('old');
    this.value.set('');

    this.oldPin = '';
    this.error.set('');
  }

  /* BACK */

  protected back(): void {
    if (this.busy()) {
      return;
    }

    if (this.stage() === 'old') {
      this.stage.set('login');
      this.value.set('');

      this.oldPin = '';
      this.error.set('');
      return;
    }

    if (this.stage() === 'confirm-old') {
      this.stage.set('old');
      this.value.set('');
      this.error.set('');
      return;
    }

    if (this.stage() === 'new') {
      this.stage.set('confirm-old');
      this.value.set('');
      this.error.set('');
      return;
    }

    void this.router.navigateByUrl('/');
  }

  /* SUBMIT */

  protected async submit(): Promise<void> {
    if (
      this.value().length !== 4 ||
      this.busy()
    ) {
      return;
    }

    this.error.set('');

    if (this.stage() === 'old') {
      this.oldPin = this.value();

      this.value.set('');
      this.stage.set('confirm-old');
      return;
    }

    if (this.stage() === 'confirm-old') {
      if (this.value() !== this.oldPin) {
        this.value.set('');

        this.error.set(
          'PINs do not match. Please enter the old PIN again.'
        );

        return;
      }

      this.value.set('');
      this.stage.set('new');
      return;
    }

    if (this.stage() === 'new') {
      await this.resetPin();
      return;
    }

    await this.login();
  }

  /* LOGIN */

  private async login(): Promise<void> {
    this.busy.set(true);

    try {
      /*
        Authenticate with the existing backend.

        Maintenance uses the existing settings scope.
      */
      await this.auth.login(
        this.value(),
        this.getScope()
      );

      /*
        Keep the existing Reset Counts behavior.
      */
      if (this.purpose === 'reset-counts') {
        await this.api.resetCounts();
      }

      /*
        Navigate to the requested destination,
        rather than always opening Settings.
      */
      const destination = this.getDestination();

      await this.router.navigateByUrl(destination);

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

  /* CHANGE PIN */

  private async resetPin(): Promise<void> {
    const newPin = this.value();

    if (newPin === this.oldPin) {
      this.error.set(
        'New PIN must be different from the old PIN.'
      );

      this.value.set('');
      return;
    }

    this.busy.set(true);

    try {
      /*
        Verify old PIN.
      */
      await this.auth.login(
        this.oldPin,
        this.getScope()
      );

      /*
        Use the existing change PIN API.
      */
      await this.auth.changePin(
        this.oldPin,
        newPin
      );

      this.value.set('');
      this.oldPin = '';

      /*
        Return to the originally requested page.
      */
      await this.router.navigateByUrl(
        this.getDestination()
      );

    } catch (e) {
      this.value.set('');

      this.error.set(
        errorCode(e) === 'WRONG_PIN'
          ? 'Old PIN is incorrect. Please try again.'
          : errorMessage(e)
      );

    } finally {
      this.busy.set(false);
    }
  }
}
