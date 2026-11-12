
import { Component, output, signal, inject } from '@angular/core';
import { SensorService } from '../core/services/sensor.service';

@Component({
  selector: 'app-pin-pad',
  standalone: true,

  template: `
    <div class="pin-overlay">
      <div class="pin-box">

        <div class="pin-lock-icon">
          <svg
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
        </div>

        <h2 class="pin-title">Admin Access</h2>

        <p class="pin-sub">
          Enter your 4-digit PIN to access Settings
        </p>

        <div class="pin-dots">
          @for (i of [0, 1, 2, 3]; track i) {
            <div
              class="pin-dot"
              [class.filled]="pin().length > i"
            ></div>
          }
        </div>

        @if (errorMsg()) {
          <div
            class="pin-error"
            [class.shake]="isShaking()"
          >
            {{ errorMsg() }}
          </div>
        }

        <div class="numpad">

          @for (key of numKeys; track key) {
            <button
              type="button"
              class="num-key"
              (click)="onKey(key)"
              [disabled]="isLoading()"
            >
              {{ key }}
            </button>
          }

          <button
            type="button"
            class="num-key clear-key"
            (click)="onBackspace()"
            [disabled]="isLoading()"
            aria-label="Delete last digit"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
            >
              <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/>
              <line x1="18" y1="9" x2="12" y2="15"/>
              <line x1="12" y1="9" x2="18" y2="15"/>
            </svg>
          </button>

          <button
            type="button"
            class="num-key zero-key"
            (click)="onKey('0')"
            [disabled]="isLoading()"
          >
            0
          </button>

          <button
            type="button"
            class="num-key enter-key"
            (click)="onSubmit()"
            [disabled]="isLoading() || pin().length !== 4"
            aria-label="Submit PIN"
          >
            @if (isLoading()) {
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                style="animation: spin 0.8s linear infinite"
              >
                <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
              </svg>
            } @else {
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
              >
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            }
          </button>

        </div>
      </div>
    </div>
  `,

  styles: [`
    .pin-overlay {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 70vh;
      padding: 24px;
    }

    /* Main orange glass panel */
    .pin-box {
      background: var(--glass-background, rgba(244, 126, 90, 0.477));
      border: 1px solid rgba(255, 255, 255, 0.38);
      border-radius: 24px;
      padding: 40px 36px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 20px;
      box-shadow:
        0 12px 35px rgba(70, 35, 10, 0.18),
        inset 0 1px 0 rgba(255, 255, 255, 0.25);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      max-width: 360px;
      width: 100%;
    }

    /* Lock icon */
    .pin-lock-icon {
      width: 72px;
      height: 72px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.22);
      border: 2px solid rgba(255, 255, 255, 0.55);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #754323;
      box-shadow: 0 4px 12px rgba(70, 35, 10, 0.12);
    }

    .pin-title {
      font-size: 1.5rem;
      font-weight: 800;
      color: #ffffff;
      text-align: center;
      margin: 0;
      text-shadow: 0 2px 5px rgba(70, 35, 10, 0.18);
    }

    .pin-sub {
      font-size: 0.85rem;
      color: #fffaf5;
      text-align: center;
      margin: -8px 0 0;
    }

    /* PIN indicators */
    .pin-dots {
      display: flex;
      gap: 16px;
      margin: 4px 0;
      padding: 12px 24px;
      border-radius: 30px;
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid rgba(255, 255, 255, 0.25);
    }

    .pin-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.8);
      background: transparent;
      transition: all 0.15s ease;
    }

    .pin-dot.filled {
      background: #754323;
      border-color: #754323;
      transform: scale(1.1);
      box-shadow: 0 0 8px rgba(117, 67, 35, 0.35);
    }

    /* Error message - red semantic status */
    .pin-error {
      font-size: 0.82rem;
      color: #991b1b;
      font-weight: 700;
      text-align: center;
      padding: 10px 16px;
      background: rgba(254, 226, 226, 0.88);
      border: 1px solid rgba(220, 38, 38, 0.4);
      border-radius: 10px;
      overflow-wrap: anywhere;
      width: 100%;
      box-sizing: border-box;
    }

    .pin-error.shake {
      animation: shake 0.4s ease;
    }

    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20% { transform: translateX(-10px); }
      40% { transform: translateX(10px); }
      60% { transform: translateX(-8px); }
      80% { transform: translateX(8px); }
    }

    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    /* Number pad */
    .numpad {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      width: 100%;
    }

    .num-key {
      height: 68px;
      border-radius: 14px;
      font-size: 1.5rem;
      font-weight: 700;
      color: #754323;
      background: rgba(255, 255, 255, 0.25);
      border: 1.5px solid rgba(255, 255, 255, 0.48);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.15s ease;
      touch-action: manipulation;
      cursor: pointer;
      box-shadow: 0 3px 8px rgba(70, 35, 10, 0.08);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .num-key:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.48);
      color: #5b3219;
      border-color: rgba(255, 255, 255, 0.8);
      transform: translateY(-2px);
      box-shadow: 0 6px 14px rgba(70, 35, 10, 0.14);
    }

    .num-key:active:not(:disabled) {
      transform: scale(0.93);
    }

    .num-key:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    /* Backspace */
    .clear-key {
      background: rgba(254, 226, 226, 0.45);
      border-color: rgba(220, 38, 38, 0.35);
      color: #b91c1c;
    }

    .clear-key:hover:not(:disabled) {
      background: rgba(220, 38, 38, 0.85);
      border-color: #dc2626;
      color: #ffffff;
    }

    /* Submit */
    .enter-key {
      background: #754323;
      border-color: #754323;
      color: #ffffff;
    }

    .enter-key:hover:not(:disabled) {
      background: #5b3219;
      border-color: #5b3219;
      color: #ffffff;
    }

    .enter-key:disabled {
      background: rgba(117, 67, 35, 0.45);
      border-color: rgba(117, 67, 35, 0.35);
      color: rgba(255, 255, 255, 0.75);
    }

    @media (max-width: 480px) {
      .pin-overlay {
        padding: 16px;
      }

      .pin-box {
        padding: 32px 22px;
      }

      .num-key {
        height: 62px;
      }
    }
  `]
})

export class PinPadComponent {

  private sensorService = inject(SensorService);

  unlocked = output<void>();

  pin = signal<string>('');

  errorMsg = signal<string>('');

  isLoading = signal<boolean>(false);

  isShaking = signal<boolean>(false);

  numKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  // Add a digit
  onKey(key: string): void {

    if (this.isLoading()) return;

    if (this.pin().length >= 4) return;

    this.pin.update(currentPin => currentPin + key);

    this.errorMsg.set('');

    if (this.pin().length === 4) {
      this.onSubmit();
    }
  }

  // Remove last digit
  onBackspace(): void {

    if (this.isLoading()) return;

    this.pin.update(currentPin => currentPin.slice(0, -1));

    this.errorMsg.set('');
  }

  // Display error and trigger animation
  private showError(message: string): void {

    this.errorMsg.set(message);

    this.isShaking.set(true);

    setTimeout(() => {
      this.isShaking.set(false);
    }, 450);
  }

  // Convert HTTP errors into useful messages
  private getLoginErrorMessage(err: any): string {

    console.error('LOGIN ERROR:', {
      status: err?.status,
      message: err?.message,
      detail: err?.error?.detail,
      code: err?.error?.code,
      url: err?.url
    });

    if (err?.status === 401) {
      return 'PIN verification failed. Check the configured PIN.';
    }

    if (err?.status === 503) {
      return 'PINs are not provisioned in the active database.';
    }

    if (err?.status === 404) {
      return 'Login API endpoint not found. Check the API URL and route.';
    }

    if (err?.status === 0) {
      return 'Cannot connect to backend. Check whether the server is running.';
    }

    if (err?.status >= 500) {
      return 'Backend server error. Check the backend terminal.';
    }

    const detail =
      err?.error?.detail ||
      err?.error?.message ||
      err?.error?.code;

    return detail
      ? `Login failed: ${detail}`
      : `Login failed with HTTP status ${err?.status ?? 'unknown'}.`;
  }

  // Submit PIN to backend
  onSubmit(): void {

    const enteredPin = this.pin();

    if (enteredPin.length !== 4 || this.isLoading()) {
      return;
    }

    this.isLoading.set(true);

    this.errorMsg.set('');

    this.sensorService.loginSettings(enteredPin).subscribe({

      next: () => {

        this.isLoading.set(false);

        this.pin.set('');

        this.unlocked.emit();

      },

      error: (err) => {

        this.isLoading.set(false);

        this.pin.set('');

        this.showError(this.getLoginErrorMessage(err));

      }

    });
  }
}
