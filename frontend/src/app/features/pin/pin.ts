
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
import { Keypad } from '../../shared/keypad';

type Purpose = 'settings' | 'reset-counts' | 'payment';
type PinStage = 'login' | 'old' | 'confirm-old' | 'new';

const TARGET: Record<Purpose, string> = {
  settings: '/settings',
  'reset-counts': '/stats',
  payment: '/settings/factory/mode',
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

        <span class="eyebrow">SECURE ACCESS</span>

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
            Enter your 4-digit PIN to continue
          } @else if (stage() === 'old') {
            Enter your current 4-digit PIN
          } @else if (stage() === 'confirm-old') {
            Enter your current PIN again to confirm
          } @else {
            Choose your new 4-digit PIN
          }
        </p>

        <div class="pin-digits">
          @for (slot of slots; track slot) {
            <div
              class="digit-box"
              [class.filled]="value().length > slot">
              {{ value().length > slot ? '●' : '' }}
            </div>
          }
        </div>

        <p class="pin-error">{{ error() }}</p>

        <div class="keypad-area">
          <app-keypad (key)="press($event)" />
        </div>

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

    .pin-screen {
      width: 100%;
      height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      box-sizing: border-box;
      background:
        radial-gradient(circle at 50% 0%, #69452c 0%, transparent 45%),
        linear-gradient(135deg, #21150f, #382419 65%, #24170f);
      color: #fff8ef;
      font-family: "Segoe UI", Arial, sans-serif;
    }

    .pin-card {
      width: min(480px, 100%);
      padding: 30px 35px;
      box-sizing: border-box;
      text-align: center;
      border: 1px solid #d58b4d70;
      border-radius: 22px;
      background: linear-gradient(145deg, #493020, #2a1a12);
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
    }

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
      transition: 0.2s ease;
    }

    .digit-box.filled {
      border-color: #d58b4d;
      background: #553721;
      box-shadow: 0 0 12px #d58b4d30;
    }

    .pin-error {
      min-height: 20px;
      margin: 5px 0 15px;
      color: #ff8b80;
      font-size: 12px;
    }

    .keypad-area {
      display: flex;
      justify-content: center;
      margin: 0 auto 22px;
    }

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

    .submit-button {
      border: 0;
      background: linear-gradient(135deg, #e3a66d, #bd7540);
      color: #29170f;
    }

    .submit-button:disabled,
    .back-button:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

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

    .reset-link:disabled {
      opacity: 0.4;
    }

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
  `]
})
export class PinScreen {

  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  private readonly purpose =
    (inject(ActivatedRoute).snapshot.paramMap.get('purpose') ?? 'settings') as Purpose;

  protected readonly slots = [0, 1, 2, 3];

  protected readonly stage = signal<PinStage>('login');
  protected readonly value = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  private oldPin = '';

  protected readonly masked = computed(
    () => '●'.repeat(this.value().length)
  );

  private getScope(): Scope {
    return this.purpose === 'payment' ? 'payment' : 'settings';
  }

  protected press(key: string): void {
    if (this.busy()) return;

    this.error.set('');

    if (key === '⌫') {
      this.value.update(v => v.slice(0, -1));
      return;
    }

    if (/^[0-9]$/.test(key) && this.value().length < 4) {
      this.value.update(v => v + key);
    }
  }

  protected startReset(): void {
    this.stage.set('old');
    this.value.set('');
    this.oldPin = '';
    this.error.set('');
  }

  protected back(): void {
    if (this.busy()) return;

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

    // Back from the main PIN screen goes to Home.
    void this.router.navigateByUrl('/');
  }

  protected async submit(): Promise<void> {
    if (this.value().length !== 4 || this.busy()) {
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
        this.error.set('PINs do not match. Please enter the old PIN again.');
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

  private async login(): Promise<void> {
    this.busy.set(true);

    try {
      await this.auth.login(this.value(), this.getScope());

      if (this.purpose === 'reset-counts') {
        await this.api.resetCounts();
      }

      await this.router.navigateByUrl(TARGET[this.purpose]);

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

  private async resetPin(): Promise<void> {
    const newPin = this.value();

    if (newPin === this.oldPin) {
      this.error.set('New PIN must be different from the old PIN.');
      this.value.set('');
      return;
    }

    this.busy.set(true);

    try {
      // Verify the old PIN with the backend first.
      await this.auth.login(this.oldPin, this.getScope());

      // Submit the old and new PINs to the existing change-PIN endpoint.
      await this.auth.changePin(this.oldPin, newPin);

      this.value.set('');
      this.oldPin = '';

      await this.router.navigateByUrl(TARGET[this.purpose]);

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
