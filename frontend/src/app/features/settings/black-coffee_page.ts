import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  ApiService,
  errorMessage,
  type BlackCoffeeSettings as ControllerBlackCoffee,
  type MachineSettingsResponse
} from '../../core/api.service';

interface BlackCoffeeTiming {
  black_coffee_on: number;
  black_hot_water_on: number;
}

type TimingKey = keyof BlackCoffeeTiming;
type TimingDraft = Record<TimingKey, number | null>;

interface TimingField {
  key: TimingKey;
  label: string;
  description: string;
}

interface ControllerField {
  key: keyof ControllerBlackCoffee;
  label: string;
  unit: string;
}

@Component({
  selector: 'app-black-coffee-settings',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="black-coffee-page">
      <header class="gemini-header">
        <div class="gemini-brand">
          <span class="brand-icon" aria-hidden="true">☕</span>

          <div class="brand-details">
            <h1>GEMINI</h1>
            <span>AUTOMATIC COFFEE MACHINE</span>
          </div>
        </div>

        <div class="header-clock">
          <strong>{{ timeText() }}</strong>
          <span>{{ dateText() }}</span>
        </div>
      </header>

      <div class="page-content">
        <div class="page-heading">
          <div class="heading-left">
            <span class="section-icon" aria-hidden="true">☕</span>

            <div>
              <span class="eyebrow">MACHINE CONFIGURATION</span>
              <h2>Black Coffee Settings</h2>
              <p>Review preparation values and adjust dispensing times.</p>
            </div>
          </div>

          <button
            type="button"
            [disabled]="loading || saving"
            (click)="loadSettings(true)">
            {{ loading ? 'Loading…' : '↻ Refresh' }}
          </button>
        </div>

        @if (error || successMessage) {
          <div
            class="notice"
            [class.error]="!!error"
            [class.success]="!!successMessage"
            [attr.role]="error ? 'alert' : 'status'">
            <span aria-hidden="true">{{ error ? '⚠' : '✓' }}</span>
            <span class="notice-text">{{ error || successMessage }}</span>
            <button
              type="button"
              class="dismiss-button"
              aria-label="Dismiss message"
              (click)="clearMessages()">
              ×
            </button>
          </div>
        }

        @if (!settingsLoaded) {
          <div class="loading-panel" role="status">
            <strong>
              {{ loading ? 'Reading machine configuration…' : 'Controller settings unavailable' }}
            </strong>
            @if (!loading) {
              <p>Press Refresh to load the machine settings and enable editing.</p>
            }
          </div>
        }

        <section class="settings-card">
          <div class="card-heading">
            <div>
              <span class="eyebrow">CONTROLLER CONFIGURATION</span>
              <h2>Black Coffee Parameters</h2>
              <p>Read-only values from the latest machine settings snapshot.</p>
            </div>
            <span class="section-icon" aria-hidden="true">☕</span>
          </div>

          <div class="field-grid">
            @for (field of controllerFields; track field.key) {
              <div class="reading">
                <span>{{ field.label }}</span>
                <strong>
                  {{ settingsLoaded ? controllerValues[field.key] : '—' }}
                  @if (settingsLoaded) {
                    <small>{{ field.unit }}</small>
                  }
                </strong>
              </div>
            }
          </div>
        </section>

        <section class="settings-card">
          <div class="card-heading">
            <div>
              <span class="eyebrow">PREPARATION CONTROL</span>
              <h2>Black Coffee Timing</h2>
              <p>Adjust dispensing times in 0.01-second increments.</p>
            </div>
            <span class="section-icon" aria-hidden="true">⏱️</span>
          </div>

          <div class="field-grid">
            @for (field of timingFields; track field.key) {
              <div class="field">
                <label [attr.for]="field.key">{{ field.label }}</label>

                <div class="stepper">
                  <button
                    type="button"
                    class="step-button"
                    [attr.aria-label]="'Decrease ' + field.label"
                    [disabled]="inputsDisabled || (timing[field.key] ?? 0) <= 0"
                    (click)="adjustTiming(field.key, -1)">
                    −
                  </button>

                  <input
                    type="number"
                    inputmode="decimal"
                    min="0"
                    max="3600"
                    step="0.01"
                    placeholder="—"
                    [id]="field.key"
                    [name]="field.key"
                    [attr.aria-describedby]="field.key + '-hint'"
                    [disabled]="inputsDisabled"
                    [(ngModel)]="timing[field.key]"
                    (ngModelChange)="clearMessages()">

                  <button
                    type="button"
                    class="step-button"
                    [attr.aria-label]="'Increase ' + field.label"
                    [disabled]="inputsDisabled || (timing[field.key] ?? 0) >= 3600"
                    (click)="adjustTiming(field.key, 1)">
                    +
                  </button>

                  <span class="unit">sec</span>
                </div>

                <small [id]="field.key + '-hint'">{{ field.description }}</small>
              </div>
            }
          </div>
        </section>

        <section class="settings-card">
          <div class="card-heading">
            <div>
              <span class="eyebrow">BREW CONFIGURATION</span>
              <h2>Decoction Strength</h2>
              <p>This ratio is shared with Coffee Settings.</p>
            </div>
            <span class="section-icon" aria-hidden="true">☕</span>
          </div>

          <div class="field-grid">
            <div class="field">
              <label for="decoction-strength">Decoction Strength</label>

              <div class="stepper">
                <button
                  type="button"
                  class="step-button"
                  aria-label="Decrease decoction strength"
                  [disabled]="inputsDisabled || (decoctionStrength ?? 1) <= 1"
                  (click)="adjustStrength(-1)">
                  −
                </button>

                <input
                  id="decoction-strength"
                  name="decoction_strength"
                  type="number"
                  inputmode="numeric"
                  min="1"
                  max="100000"
                  step="1"
                  placeholder="—"
                  aria-describedby="strength-hint"
                  [disabled]="inputsDisabled"
                  [(ngModel)]="decoctionStrength"
                  (ngModelChange)="clearMessages()">

                <button
                  type="button"
                  class="step-button"
                  aria-label="Increase decoction strength"
                  [disabled]="inputsDisabled || (decoctionStrength ?? 0) >= 100000"
                  (click)="adjustStrength(1)">
                  +
                </button>

                <span class="unit">ratio</span>
              </div>

              <small id="strength-hint">Enter a whole number from 1 to 100000.</small>
            </div>
          </div>
        </section>

        <section class="settings-card">
          <div class="card-heading">
            <div>
              <span class="eyebrow">CONFIGURATION OVERVIEW</span>
              <h2>Black Coffee Summary</h2>
              <p>Review your edits before saving.</p>
            </div>
            <span class="section-icon" aria-hidden="true">📋</span>
          </div>

          <div class="summary-grid">
            @for (field of timingFields; track field.key) {
              <div class="reading">
                <span>{{ field.label }}</span>
                <strong>
                  {{ timing[field.key] ?? '—' }}
                  @if (timing[field.key] !== null) { <small>sec</small> }
                </strong>
              </div>
            }

            @for (field of controllerFields; track field.key) {
              <div class="reading">
                <span>Controller · {{ field.label }}</span>
                <strong>
                  {{ settingsLoaded ? controllerValues[field.key] : '—' }}
                  @if (settingsLoaded) { <small>{{ field.unit }}</small> }
                </strong>
              </div>
            }

            <div class="reading">
              <span>Decoction Strength</span>
              <strong>{{ decoctionStrength ?? '—' }}</strong>
            </div>
          </div>

          <div class="card-actions">
            <button type="button" [disabled]="inputsDisabled" (click)="cancel()">
              Cancel
            </button>
            <button type="button" [disabled]="inputsDisabled" (click)="resetToSaved()">
              ↻ Revert Edits
            </button>
            <button
              type="button"
              class="save-button"
              [disabled]="inputsDisabled"
              (click)="save()">
              {{ saving ? 'Saving…' : '✓ Save Black Coffee' }}
            </button>
          </div>
        </section>
      </div>

      <footer class="menu-footer">
        <button type="button" (click)="back()">← Back</button>
        <span>GEMINI • COFFEE SYSTEM</span>
        <button type="button" (click)="home()">⌂ Home</button>
      </footer>
    </main>
  `,

  styles: [`
    :host {
      position: fixed;
      inset: 0;
      display: block;
      overflow: hidden;
      color-scheme: light;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .black-coffee-page {
      --ink: #20242a;
      --muted: #46515c;
      --edge: #828c96;
      --line: #c8cfd5;
      --raised: 0 2px 0 #68727d, 0 4px 7px rgba(28, 38, 48, .24);

      width: 100%;
      height: 100%;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 9px;
      padding: 9px 12px 8px;
      overflow: hidden;
      background: #fff;
      color: var(--ink);
      font: 14px/1.4 "Segoe UI", Arial, sans-serif;
    }

    .gemini-header, .settings-card, .reading, .notice,
    .loading-panel, button, input {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: #fff;
      color: var(--ink);
      box-shadow: var(--raised);
    }

    h1, h2, p {
      margin: 0;
    }

    h1, h2 {
      line-height: 1.16;
      font-weight: 800;
    }

    p, small, .unit, .reading > span {
      color: var(--muted);
    }

    p {
      margin-top: 4px;
    }

    small, .unit {
      font-size: 13px;
    }

    button, input {
      min-height: 60px;
      font: inherit;
    }

    button {
      min-width: 60px;
      padding: 8px 16px;
      font-weight: 750;
      cursor: pointer;
      touch-action: manipulation;
    }

    @media (hover: hover) {
      button:hover:not(:disabled) {
        background: #f5f7f8;
        border-color: #616d78;
      }
    }

    button:active:not(:disabled) {
      transform: translateY(1px);
      box-shadow: 0 1px 0 #68727d;
    }

    button:disabled, input:disabled {
      opacity: .55;
      cursor: not-allowed;
    }

    button:focus-visible, input:focus-visible {
      outline: 3px solid #2565a0;
      outline-offset: 2px;
    }

    .gemini-header {
      flex: none;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      min-height: 62px;
      padding: 6px 12px;
    }

    .gemini-brand, .heading-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .brand-icon, .section-icon {
      display: grid;
      flex: none;
      place-items: center;
      width: 42px;
      height: 42px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: #f5f7f8;
      font-size: 22px;
    }

    .brand-details, .header-clock {
      display: grid;
      gap: 2px;
    }

    .brand-details h1 {
      color: #38251c;
      -webkit-text-fill-color: currentColor;
      font-size: 21px;
      letter-spacing: 1.5px;
    }

    .brand-details span, .eyebrow, .menu-footer > span {
      color: var(--muted);
      font-size: 11px;
      font-weight: 750;
      letter-spacing: .7px;
    }

    .header-clock {
      text-align: center;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .header-clock strong { font-size: 19px; }
    .header-clock span { color: var(--muted); font-size: 12px; }

    .page-content {
      flex: 1 1 0;
      min-height: 0;
      min-width: 0;
      padding: 4px 7px 12px;
      overflow-y: auto;
      scrollbar-color: #8b969f transparent;
      scrollbar-width: thin;
    }

    .page-heading, .card-heading, .menu-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }

    .page-heading, .card-heading { margin-bottom: 14px; }
    .page-heading h2 { font-size: 23px; }
    .card-heading h2 { font-size: 19px; }

    .eyebrow {
      display: block;
      margin-bottom: 3px;
    }

    .settings-card, .notice, .loading-panel {
      margin-bottom: 14px;
      padding: 14px;
    }

    .notice {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .notice-text { flex: 1; }
    .notice.error { border-color: #b56b6e; color: #982e32; }
    .notice.success { border-color: #679478; color: #175e39; }
    .dismiss-button { padding: 4px; font-size: 22px; }

    .field-grid, .summary-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    .summary-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .field, .reading {
      display: grid;
      align-content: start;
      gap: 7px;
      min-width: 0;
    }

    .field label { font-weight: 750; }

    .reading {
      align-content: center;
      padding: 10px 13px;
      font-variant-numeric: tabular-nums;
    }

    .reading strong { font-size: 18px; }
    .reading small { font-weight: 500; }

    .stepper {
      display: grid;
      grid-template-columns: 60px minmax(0, 1fr) 60px auto;
      align-items: center;
      gap: 7px;
    }

    .step-button {
      width: 60px;
      padding: 4px;
      font-size: 25px;
    }

    .stepper input {
      width: 100%;
      min-width: 0;
      padding: 6px;
      text-align: center;
      font-size: 18px;
      font-weight: 750;
      font-variant-numeric: tabular-nums;
      appearance: textfield;
    }

    .stepper input::-webkit-inner-spin-button,
    .stepper input::-webkit-outer-spin-button {
      appearance: none;
      margin: 0;
    }

    .card-actions {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid var(--line);
    }

    .save-button { border-color: #52715f; color: #175e39; }

    .menu-footer {
      flex: none;
      padding-top: 5px;
      border-top: 1px solid var(--line);
    }

    .menu-footer button { min-width: 115px; }

    @media (max-width: 720px) {
      .field-grid { grid-template-columns: 1fr; }
      .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 540px) {
      .black-coffee-page { padding: 6px; }
      .gemini-header { grid-template-columns: minmax(0, 1fr) auto; }
      .page-heading { flex-wrap: wrap; }
      .heading-left > .section-icon, .menu-footer > span { display: none; }
      .summary-grid { grid-template-columns: 1fr; }
      .card-actions button { flex: 1 1 auto; }
    }
  `]
})
export class BlackCoffeeSettings implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly currentTime = signal(new Date());

  readonly timeText = computed(() =>
    this.currentTime().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    })
  );

  readonly dateText = computed(() =>
    this.currentTime().toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  );

  readonly controllerFields: readonly ControllerField[] = [
    { key: 'coffee_on_time', label: 'Coffee On Time', unit: 'sec' },
    { key: 'hot_water_on_time', label: 'Hot Water On Time', unit: 'sec' },
    { key: 'water_delay_time', label: 'Water Delay Time', unit: 'sec' },
    { key: 'rev_ratio', label: 'Motor Revolution Ratio', unit: 'ratio' }
  ];

  readonly timingFields: readonly TimingField[] = [
    {
      key: 'black_coffee_on',
      label: 'Black Coffee On Time',
      description: 'Coffee dispensing time, from 0 to 3600 seconds.'
    },
    {
      key: 'black_hot_water_on',
      label: 'Black Hot Water On Time',
      description: 'Hot water dispensing time, from 0 to 3600 seconds.'
    }
  ];

  controllerValues: ControllerBlackCoffee = {
    coffee_on_time: 0,
    hot_water_on_time: 0,
    water_delay_time: 0,
    rev_ratio: 0
  };

  timing: TimingDraft = {
    black_coffee_on: null,
    black_hot_water_on: null
  };

  decoctionStrength: number | null = null;

  private savedTiming: TimingDraft = { ...this.timing };
  private savedStrength: number | null = null;

  loading = false;
  saving = false;
  settingsLoaded = false;
  error = '';
  successMessage = '';

  get inputsDisabled(): boolean {
    return this.loading || this.saving || !this.settingsLoaded;
  }

  constructor() {
    const clock = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(clock));
  }

  ngOnInit(): void {
    void this.loadSettings(false);
  }

  clearMessages(): void {
    this.error = '';
    this.successMessage = '';
  }

  private readableError(err: unknown): string {
    return err instanceof Error && err.name !== 'HttpErrorResponse'
      ? err.message
      : errorMessage(err);
  }

  private validTiming(value: unknown): value is number {
    return typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 3600 &&
      Math.round(value * 100) / 100 === value;
  }

  private validStrength(value: unknown): value is number {
    return typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 100000;
  }

  private async readSettings(forceRefresh: boolean): Promise<MachineSettingsResponse> {
    if (forceRefresh) {
      return this.api.refreshMachineSettings();
    }

    try {
      return await this.api.getMachineSettings();
    } catch (err) {
      if (typeof err === 'object' && err !== null &&
        'status' in err && err.status === 503) {
        return this.api.refreshMachineSettings();
      }
      throw err;
    }
  }

  async loadSettings(forceRefresh: boolean): Promise<void> {
    if (this.loading || this.saving) return;

    this.loading = true;
    this.clearMessages();
    this.cdr.markForCheck();

    try {
      const data = await this.readSettings(forceRefresh);

      if (!data?.black_coffee || !data.coffee || !data.timing) {
        throw new Error('Incomplete black coffee settings response.');
      }

      for (const field of this.controllerFields) {
        if (!Number.isFinite(data.black_coffee[field.key])) {
          throw new Error('Invalid controller reading for ' + field.label + '.');
        }
      }

      for (const field of this.timingFields) {
        if (!Number.isFinite(data.timing[field.key])) {
          throw new Error('Invalid controller timing for ' + field.label + '.');
        }
      }

      if (!Number.isInteger(data.coffee.strength_ratio)) {
        throw new Error('Invalid decoction strength received.');
      }

      this.controllerValues = { ...data.black_coffee };
      this.savedTiming = {
        black_coffee_on: data.timing.black_coffee_on,
        black_hot_water_on: data.timing.black_hot_water_on
      };
      this.savedStrength = data.coffee.strength_ratio;
      this.timing = { ...this.savedTiming };
      this.decoctionStrength = this.savedStrength;
      this.settingsLoaded = true;

      if (forceRefresh) {
        this.successMessage = 'Black coffee settings refreshed.';
      }
    } catch (err) {
      this.error = 'Could not load black coffee settings. ' + this.readableError(err);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  adjustTiming(key: TimingKey, direction: -1 | 1): void {
    if (this.inputsDisabled) return;

    const current = this.timing[key] ?? 0;
    const hundredths = Math.round(current * 100) + direction;
    this.timing[key] = Math.min(360000, Math.max(0, hundredths)) / 100;
    this.clearMessages();
  }

  adjustStrength(direction: -1 | 1): void {
    if (this.inputsDisabled) return;

    const next = Math.round(this.decoctionStrength ?? 0) + direction;
    this.decoctionStrength = Math.min(100000, Math.max(1, next));
    this.clearMessages();
  }

  async save(): Promise<void> {
    if (this.inputsDisabled) return;

    this.clearMessages();

    const coffeeTime = this.timing.black_coffee_on;
    const waterTime = this.timing.black_hot_water_on;
    const strength = this.decoctionStrength;

    if (!this.validTiming(coffeeTime) || !this.validTiming(waterTime)) {
      this.error = 'Enter both dispensing times from 0 to 3600 seconds, with up to two decimal places.';
      return;
    }

    if (!this.validStrength(strength)) {
      this.error = 'Decoction strength must be a whole number from 1 to 100000.';
      return;
    }

    const timingChanged =
      coffeeTime !== this.savedTiming.black_coffee_on ||
      waterTime !== this.savedTiming.black_hot_water_on;
    const strengthChanged = strength !== this.savedStrength;

    if (!timingChanged && !strengthChanged) {
      this.successMessage = 'There are no edits to save.';
      return;
    }

    this.saving = true;
    this.cdr.markForCheck();
    let timingConfirmed = false;

    try {
      if (timingChanged) {
        const result = await this.api.updateTimingSettings({
          black_coffee_on: coffeeTime,
          black_hot_water_on: waterTime
        });

        if (!this.validTiming(result?.black_coffee_on) ||
          !this.validTiming(result?.black_hot_water_on)) {
          throw new Error('The controller returned an invalid timing confirmation.');
        }

        this.savedTiming = {
          black_coffee_on: result.black_coffee_on,
          black_hot_water_on: result.black_hot_water_on
        };
        this.timing = { ...this.savedTiming };
        timingConfirmed = true;
      }

      if (strengthChanged) {
        const result = await this.api.updateCoffeeSettings({
          strength_ratio: strength
        });

        if (!this.validStrength(result?.strength_ratio)) {
          throw new Error('The controller returned an invalid strength confirmation.');
        }

        this.savedStrength = result.strength_ratio;
        this.decoctionStrength = result.strength_ratio;
      }

      this.successMessage = 'Black coffee settings confirmed by the controller.';
    } catch (err) {
      const detail = this.readableError(err);
      this.error = timingConfirmed
        ? 'Timing saved. Decoction strength could not be confirmed. ' + detail
        : 'Could not confirm the settings update. ' + detail;
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  cancel(): void {
    if (this.inputsDisabled) return;

    this.timing = { ...this.savedTiming };
    this.decoctionStrength = this.savedStrength;
    this.clearMessages();
  }

  resetToSaved(): void {
    if (this.inputsDisabled) return;

    this.cancel();
    this.successMessage = 'Restored the last confirmed values.';
  }

  back(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}