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
  MachineSettingsResponse,
  TemperatureSettings,
  errorMessage
} from '../../core/api.service';

interface CoffeeValues {
  strength_ratio: number;
  total_quantity: number;
}

interface TimingValues {
  coffee_on: number;
  coffee_milk_on: number;
}

type Limits = Record<'gemini' | 'hot_water' | 'warmer' | 'milk', number>;
type Section = 'coffee' | 'temperature' | 'timing';

@Component({
  selector: 'app-coffee-settings',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="coffee-page">

      <!-- Header -->
      <header class="gemini-header raised">
        <div class="brand">
          <span class="icon" aria-hidden="true">☕</span>
          <div>
            <h1>GEMINI</h1>
            <small>AUTOMATIC COFFEE MACHINE</small>
          </div>
        </div>

        <div class="clock">
          <strong>{{ timeText() }}</strong>
          <small>{{ dateText() }}</small>
        </div>
      </header>

      <!-- Scrollable settings -->
      <div class="coffee-content">

        <div class="heading">
          <div>
            <span class="eyebrow">MACHINE CONFIGURATION</span>
            <h2>Coffee Settings</h2>
            <p>Configure coffee preparation parameters.</p>
          </div>

          <button
            type="button"
            [disabled]="loading || !!saving"
            (click)="loadSettings(true)">
            {{ loading ? 'Loading…' : '↻ Refresh' }}
          </button>
        </div>

        @if (error || successMessage) {
          <div class="notice raised" [class.error]="!!error" role="status">
            <strong>{{ error || successMessage }}</strong>

            <button
              type="button"
              aria-label="Dismiss message"
              (click)="clearMessages()">
              ×
            </button>
          </div>
        }

        @if (!settingsLoaded) {
          <div class="notice raised" role="status">
            <div>
              <strong>
                {{ loading ? 'Reading controller settings' : 'Machine settings unavailable' }}
              </strong>

              <p>
                {{ loading
                  ? 'Retrieving the current configuration from FastAPI.'
                  : 'Press Refresh to retry. Saving is disabled until controller values are available.' }}
              </p>
            </div>
          </div>
        }

        <!-- Coffee parameters -->
        <section class="panel raised">
          <div class="heading">
            <div>
              <span class="eyebrow">BREW CONFIGURATION</span>
              <h2>Coffee Parameters</h2>
              <p>Adjust coffee strength and quantity.</p>
            </div>
            <span class="icon" aria-hidden="true">☕</span>
          </div>

          <div class="field-grid">
            @for (field of coffeeFields; track field.key) {
              <div class="field">
                <label [for]="field.key">{{ field.label }}</label>

                <div class="stepper">
                  <button
                    type="button"
                    [disabled]="inputsDisabled"
                    [attr.aria-label]="'Decrease ' + field.label"
                    (click)="adjustCoffee(field.key, -1)">
                    −
                  </button>

                  <input
                    type="number"
                    [id]="field.key"
                    [name]="field.key"
                    min="1"
                    max="100000"
                    step="1"
                    [(ngModel)]="coffee[field.key]"
                    [disabled]="inputsDisabled">

                  <button
                    type="button"
                    [disabled]="inputsDisabled"
                    [attr.aria-label]="'Increase ' + field.label"
                    (click)="adjustCoffee(field.key, 1)">
                    +
                  </button>
                </div>

                <small>{{ field.hint }}</small>
              </div>
            }
          </div>

          <div class="actions">
            <button
              type="button"
              [disabled]="inputsDisabled"
              (click)="cancel('coffee')">
              Cancel
            </button>

            <button
              type="button"
              class="save"
              [disabled]="inputsDisabled"
              (click)="saveCoffee()">
              {{ saving === 'coffee' ? 'Saving…' : '✓ Save Coffee' }}
            </button>
          </div>
        </section>

        <!-- Temperature settings -->
        <section class="panel raised">
          <div class="heading">
            <div>
              <span class="eyebrow">TEMPERATURE CONTROL</span>
              <h2>Temperature Configuration</h2>
              <p>Set minimum and maximum temperatures.</p>
            </div>
            <span class="icon" aria-hidden="true">🌡️</span>
          </div>

          <div class="temperature-grid">
            @for (group of groups; track group.limit) {
              <article class="temperature-box raised">
                <h3>{{ group.icon }} {{ group.title }}</h3>

                <div class="temperature-inputs">
                  @for (key of [group.min, group.max]; track key) {
                    <div class="field">
                      <label [for]="key">
                        {{ key === group.min ? 'Minimum' : 'Maximum' }} (°C)
                      </label>

                      <div class="stepper">
                        <button
                          type="button"
                          [disabled]="inputsDisabled"
                          [attr.aria-label]="
                            'Decrease ' + group.title +
                            (key === group.min ? ' minimum' : ' maximum')
                          "
                          (click)="adjustTemperature(key, group.limit, -1)">
                          −
                        </button>

                        <input
                          type="number"
                          [id]="key"
                          [name]="key"
                          min="0"
                          [max]="limits[group.limit]"
                          step="1"
                          [(ngModel)]="temperature[key]"
                          [disabled]="inputsDisabled">

                        <button
                          type="button"
                          [disabled]="inputsDisabled"
                          [attr.aria-label]="
                            'Increase ' + group.title +
                            (key === group.min ? ' minimum' : ' maximum')
                          "
                          (click)="adjustTemperature(key, group.limit, 1)">
                          +
                        </button>
                      </div>
                    </div>
                  }
                </div>

                <small>
                  Controller maximum: {{ settingsLoaded ? limits[group.limit] + '°C' : '—' }}
                </small>
              </article>
            }
          </div>

          <div class="actions">
            <button
              type="button"
              [disabled]="inputsDisabled"
              (click)="cancel('temperature')">
              Cancel
            </button>

            <button
              type="button"
              class="save"
              [disabled]="inputsDisabled"
              (click)="saveTemperature()">
              {{ saving === 'temperature' ? 'Saving…' : '✓ Save Temperatures' }}
            </button>
          </div>
        </section>

        <!-- Timing -->
        <section class="panel raised">
          <div class="heading">
            <div>
              <span class="eyebrow">BREW TIMING</span>
              <h2>Coffee Timing</h2>
              <p>Adjust coffee preparation timing values.</p>
            </div>
            <span class="icon" aria-hidden="true">⏱️</span>
          </div>

          <div class="field-grid">
            @for (field of timingFields; track field.key) {
              <div class="field">
                <label [for]="field.key">{{ field.label }}</label>

                <div class="stepper">
                  <button
                    type="button"
                    [disabled]="inputsDisabled"
                    [attr.aria-label]="'Decrease ' + field.label"
                    (click)="adjustTiming(field.key, -1)">
                    −
                  </button>

                  <input
                    type="number"
                    [id]="field.key"
                    [name]="field.key"
                    min="0"
                    max="3600"
                    step="0.01"
                    [(ngModel)]="timing[field.key]"
                    [disabled]="inputsDisabled">

                  <button
                    type="button"
                    [disabled]="inputsDisabled"
                    [attr.aria-label]="'Increase ' + field.label"
                    (click)="adjustTiming(field.key, 1)">
                    +
                  </button>
                </div>

                <small>Seconds</small>
              </div>
            }
          </div>

          <div class="actions">
            <button
              type="button"
              [disabled]="inputsDisabled"
              (click)="cancel('timing')">
              Cancel
            </button>

            <button
              type="button"
              class="save"
              [disabled]="inputsDisabled"
              (click)="saveTiming()">
              {{ saving === 'timing' ? 'Saving…' : '✓ Save Timing' }}
            </button>
          </div>
        </section>

        <!-- Live editing summary -->
        <section class="panel raised overview">
          <div class="heading">
            <div>
              <span class="eyebrow">CONFIGURATION OVERVIEW</span>
              <h2>Coffee Settings Summary</h2>
            </div>
            <span class="icon" aria-hidden="true">📋</span>
          </div>

          <h3>☕ Coffee Parameters</h3>

          <div class="summary-grid">
            @for (field of coffeeFields; track field.key) {
              <div class="summary-box raised">
                <small>{{ field.label }}</small>
                <strong>{{ settingsLoaded ? (coffee[field.key] ?? '—') : '—' }}</strong>
              </div>
            }
          </div>

          <h3>🌡️ Temperature Configuration</h3>

          <div class="summary-grid">
            @for (group of groups; track group.limit) {
              <div class="summary-box raised">
                <small>{{ group.title }}</small>

                <strong>
                  @if (settingsLoaded) {
                    {{ temperature[group.min] ?? '—' }} – {{ temperature[group.max] ?? '—' }} °C
                  } @else {
                    —
                  }
                </strong>
              </div>
            }
          </div>

          <h3>⏱️ Timing Configuration</h3>

          <div class="summary-grid">
            @for (field of timingFields; track field.key) {
              <div class="summary-box raised">
                <small>{{ field.label }}</small>

                <strong>
                  {{ settingsLoaded && timing[field.key] != null
                    ? timing[field.key] + ' sec'
                    : '—' }}
                </strong>
              </div>
            }
          </div>

          <p>The summary updates while editing. Save each section to apply its values.</p>
        </section>
      </div>

      <footer class="footer">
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
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    .coffee-page {
      --ink: #20242a;
      --secondary: #48535e;
      --edge: #828c96;
      --line: #cbd2d8;
      --depth:
        0 2px 0 #68727d,
        0 4px 7px rgba(28, 38, 48, .24);

      display: flex;
      flex-direction: column;
      gap: 9px;
      width: 100%;
      height: 100%;
      padding: 9px 12px 8px;
      overflow: hidden;
      background: white;
      color: var(--ink);
      color-scheme: light;
      font: 14px/1.35 "Segoe UI", Arial, sans-serif;
    }

    /* Shared raised surfaces */

    .raised,
    .coffee-page button,
    .coffee-page input {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: white;
      color: var(--ink);
      box-shadow: var(--depth);
    }

    .coffee-page button {
      appearance: none;
      min-height: 60px;
      padding: 6px 14px;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      touch-action: manipulation;
    }

    @media (hover: hover) {
      .coffee-page button:hover:not(:disabled) {
        background: #f5f7f8;
        border-color: #616d78;
      }
    }

    .coffee-page button:active:not(:disabled) {
      transform: translateY(1px);
      box-shadow: 0 1px 0 #68727d, 0 2px 3px rgba(28, 38, 48, .18);
    }

    .coffee-page button:disabled,
    .coffee-page input:disabled {
      opacity: .52;
      cursor: not-allowed;
    }

    .coffee-page button:focus-visible,
    .coffee-page input:focus-visible {
      outline: 3px solid #2565a0;
      outline-offset: 2px;
    }

    /* Header */

    .gemini-header {
      flex: none;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      min-height: 60px;
      padding: 6px 10px;
    }

    .brand,
    .heading,
    .footer,
    .notice,
    .actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .brand {
      min-width: 0;
    }

    .icon {
      flex: none;
      display: grid;
      place-items: center;
      width: 42px;
      height: 42px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: #f5f7f8;
      font-size: 22px;
    }

    .brand .icon {
      background: #f6efe9;
    }

    .coffee-page .brand h1 {
      margin: 0;
      color: #38251c;
      -webkit-text-fill-color: currentColor;
      font-size: 20px;
      letter-spacing: 1.5px;
      line-height: 1.1;
    }

    .brand small {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: .45px;
    }

    .clock {
      text-align: center;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .clock strong {
      display: block;
      color: var(--ink);
      font-size: 19px;
    }

    .clock small {
      display: block;
      font-size: 11px;
    }

    /* Scrollable settings area */

    .coffee-content {
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: 4px 7px 12px;
    }

    .heading,
    .footer,
    .notice {
      justify-content: space-between;
    }

    .heading {
      margin-bottom: 12px;
    }

    .eyebrow {
      display: block;
      color: var(--secondary);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    .coffee-page h2,
    .coffee-page h3 {
      margin: 2px 0;
      color: var(--ink);
      line-height: 1.2;
    }

    .coffee-page h2 { font-size: 18px; }
    .coffee-content > .heading h2 { font-size: 22px; }
    .coffee-page h3 { font-size: 15px; }

    .coffee-page p,
    .coffee-page small {
      color: var(--secondary);
    }

    .coffee-page p {
      margin: 4px 0 0;
      font-size: 13px;
    }

    .notice,
    .panel {
      margin-bottom: 14px;
      padding: 13px;
    }

    .notice { color: #235b3d; }
    .notice.error { color: #982e32; border-color: #ac666a; }
    .notice button { min-width: 60px; font-size: 21px; }

    /* Fields, steppers and temperature cards */

    .field-grid,
    .temperature-grid,
    .temperature-inputs,
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .field {
      display: grid;
      align-content: start;
      gap: 7px;
      min-width: 0;
    }

    .field label {
      font-size: 13px;
      font-weight: 700;
    }

    .stepper {
      display: grid;
      grid-template-columns: 60px minmax(0, 1fr) 60px;
      gap: 6px;
    }

    .coffee-page .stepper button {
      padding: 3px;
      font-size: 24px;
    }

    .coffee-page .stepper input {
      width: 100%;
      min-width: 0;
      min-height: 60px;
      padding: 3px;
      text-align: center;
      appearance: textfield;
      font: 750 16px "Segoe UI", Arial, sans-serif;
      font-variant-numeric: tabular-nums;
    }

    .stepper input::-webkit-inner-spin-button,
    .stepper input::-webkit-outer-spin-button {
      appearance: none;
      margin: 0;
    }

    .temperature-box {
      min-width: 0;
      padding: 12px;
    }

    .temperature-box h3 { margin-bottom: 12px; }
    .temperature-box > small { display: block; margin-top: 10px; }

    .actions {
      justify-content: flex-end;
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid var(--line);
    }

    .coffee-page .save {
      color: #175e39;
      border-color: #61836a;
    }

    /* Summary and footer */

    .overview h3 { margin: 14px 0 8px; }

    .summary-box {
      display: grid;
      gap: 4px;
      min-width: 0;
      padding: 10px 12px;
    }

    .summary-box strong {
      font-size: 16px;
      font-variant-numeric: tabular-nums;
    }

    .overview > p { margin-top: 14px; }

    .footer {
      flex: none;
      border-top: 1px solid var(--line);
      padding-top: 5px;
    }

    .footer button { min-width: 115px; }

    .footer span {
      color: #38251c;
      font-size: 11px;
      font-weight: 750;
      letter-spacing: .8px;
    }

    @media (max-width: 950px) {
      .temperature-inputs { grid-template-columns: 1fr; }
    }

    @media (max-width: 650px) {
      .coffee-page { padding: 6px; }
      .gemini-header { grid-template-columns: 1fr auto; }
      .field-grid, .temperature-grid { grid-template-columns: 1fr; }
      .footer span { display: none; }
    }

    @media (max-width: 420px) {
      .summary-grid { grid-template-columns: 1fr; }
      .brand small { font-size: 8px; }
      .actions { flex-wrap: wrap; }
    }
  `]
})
export class CoffeeSettings implements OnInit {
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

  readonly coffeeFields = [
    {
      key: 'strength_ratio',
      label: 'Coffee Strength',
      hint: 'Strength ratio'
    },
    {
      key: 'total_quantity',
      label: 'Total Quantity',
      hint: 'Total quantity configured by the controller'
    }
  ] as const;

  readonly timingFields = [
    { key: 'coffee_on', label: 'Coffee On Time' },
    { key: 'coffee_milk_on', label: 'Coffee + Milk On Time' }
  ] as const;

  readonly groups = [
    {
      title: 'Gemini / Decoction',
      icon: '☕',
      min: 'gemini_min',
      max: 'gemini_max',
      limit: 'gemini'
    },
    {
      title: 'Hot Water',
      icon: '♨️',
      min: 'hot_water_min',
      max: 'hot_water_max',
      limit: 'hot_water'
    },
    {
      title: 'Warmer',
      icon: '🌡️',
      min: 'warmer_min',
      max: 'warmer_max',
      limit: 'warmer'
    },
    {
      title: 'Milk',
      icon: '🥛',
      min: 'milk_min',
      max: 'milk_max',
      limit: 'milk'
    }
  ] as const;

  loading = false;
  settingsLoaded = false;
  saving: Section | '' = '';
  error = '';
  successMessage = '';

  coffee: CoffeeValues = {
    strength_ratio: 0,
    total_quantity: 0
  };

  timing: TimingValues = {
    coffee_on: 0,
    coffee_milk_on: 0
  };

  temperature: TemperatureSettings = {
    gemini_min: 0,
    gemini_max: 0,
    hot_water_min: 0,
    hot_water_max: 0,
    warmer_min: 0,
    warmer_max: 0,
    milk_min: 0,
    milk_max: 0
  };

  limits: Limits = {
    gemini: 0,
    hot_water: 0,
    warmer: 0,
    milk: 0
  };

  private originalCoffee = { ...this.coffee };
  private originalTemperature = { ...this.temperature };
  private originalTiming = { ...this.timing };

  constructor() {
    const timer = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    void this.loadSettings(false);
  }

  get inputsDisabled(): boolean {
    return this.loading || !this.settingsLoaded || !!this.saving;
  }

  clearMessages(): void {
    this.error = '';
    this.successMessage = '';
  }

  /* Read settings from the controller */

  private checkSettings(data: MachineSettingsResponse): void {
    if (!data?.coffee || !data.temperature || !data.timing || !data.limits?.max_temp) {
      throw new Error('Incomplete settings response from the backend.');
    }

    if (!this.coffeeFields.every(field => Number.isInteger(data.coffee[field.key]))) {
      throw new Error('Invalid coffee settings received from the controller.');
    }

    for (const group of this.groups) {
      const limit = data.limits.max_temp[group.limit];

      if (
        !Number.isInteger(limit) ||
        limit < 0 ||
        !Number.isInteger(data.temperature[group.min]) ||
        !Number.isInteger(data.temperature[group.max])
      ) {
        throw new Error('Invalid temperature settings received from the controller.');
      }
    }

    if (!this.timingFields.every(field => Number.isFinite(data.timing[field.key]))) {
      throw new Error('Invalid timing settings received from the controller.');
    }
  }

  async loadSettings(forceRefresh: boolean): Promise<void> {
    if (this.loading || this.saving) return;

    this.loading = true;
    this.clearMessages();
    this.cdr.markForCheck();

    try {
      const data = forceRefresh
        ? await this.api.refreshMachineSettings()
        : await this.api.getMachineSettings();

      this.checkSettings(data);

      this.coffee = {
        strength_ratio: data.coffee.strength_ratio,
        total_quantity: data.coffee.total_quantity
      };

      this.temperature = { ...data.temperature };

      this.timing = {
        coffee_on: data.timing.coffee_on,
        coffee_milk_on: data.timing.coffee_milk_on
      };

      this.limits = { ...data.limits.max_temp };

      this.originalCoffee = { ...this.coffee };
      this.originalTemperature = { ...this.temperature };
      this.originalTiming = { ...this.timing };
      this.settingsLoaded = true;

      if (forceRefresh) {
        this.successMessage = 'Current machine settings refreshed from the controller.';
      }
    } catch (err) {
      this.error = 'Unable to load settings: ' +
        (err instanceof Error ? err.message : errorMessage(err));
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  /* Touchscreen steppers */

  private nextValue(
    current: number,
    direction: number,
    min: number,
    max: number,
    step: number
  ): number {
    const base = Number.isFinite(current) ? current : min;
    const next = Math.min(max, Math.max(min, base + direction * step));

    return Number(next.toFixed(step === 1 ? 0 : 2));
  }

  adjustCoffee(key: keyof CoffeeValues, direction: number): void {
    if (this.inputsDisabled) return;

    this.coffee[key] = this.nextValue(this.coffee[key], direction, 1, 100000, 1);
  }

  adjustTemperature(
    key: keyof TemperatureSettings,
    limit: keyof Limits,
    direction: number
  ): void {
    if (this.inputsDisabled) return;

    this.temperature[key] = this.nextValue(
      this.temperature[key],
      direction,
      0,
      this.limits[limit],
      1
    );
  }

  adjustTiming(key: keyof TimingValues, direction: number): void {
    if (this.inputsDisabled) return;

    this.timing[key] = this.nextValue(this.timing[key], direction, 0, 3600, 0.01);
  }

  /* Save one section at a time */

  private async persist(
    section: Section,
    update: () => Promise<void>,
    success: string
  ): Promise<void> {
    this.saving = section;
    this.cdr.markForCheck();

    try {
      await update();
      this.successMessage = success;
    } catch (err) {
      this.error = errorMessage(err);
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  async saveCoffee(): Promise<void> {
    if (this.inputsDisabled) return;
    this.clearMessages();

    const valid = this.coffeeFields.every(({ key }) => {
      const value = this.coffee[key];
      return Number.isInteger(value) && value >= 1 && value <= 100000;
    });

    if (!valid) {
      this.error = 'Coffee strength and quantity must be whole numbers between 1 and 100000.';
      return;
    }

    await this.persist('coffee', async () => {
      const result = await this.api.updateCoffeeSettings({ ...this.coffee });

      if (
        !Number.isInteger(result?.strength_ratio) ||
        !Number.isInteger(result?.total_quantity)
      ) {
        throw new Error('Invalid coffee update confirmation.');
      }

      this.coffee = {
        strength_ratio: result.strength_ratio,
        total_quantity: result.total_quantity
      };

      this.originalCoffee = { ...this.coffee };
    }, 'Coffee settings confirmed by the controller.');
  }

  async saveTemperature(): Promise<void> {
    if (this.inputsDisabled) return;
    this.clearMessages();

    for (const group of this.groups) {
      const min = this.temperature[group.min];
      const max = this.temperature[group.max];
      const limit = this.limits[group.limit];

      if (
        !Number.isInteger(min) ||
        !Number.isInteger(max) ||
        min < 0 ||
        max < 0 ||
        min > limit ||
        max > limit
      ) {
        this.error = group.title +
          ': enter whole-number temperatures from 0 to ' + limit + '°C.';
        return;
      }

      if (min > max) {
        this.error = group.title + ': minimum cannot exceed maximum temperature.';
        return;
      }
    }

    await this.persist('temperature', async () => {
      const result = await this.api.updateTemperatureSettings({ ...this.temperature });

      for (const group of this.groups) {
        if (
          !Number.isInteger(result?.[group.min]) ||
          !Number.isInteger(result?.[group.max])
        ) {
          throw new Error('Invalid temperature update confirmation.');
        }
      }

      this.temperature = { ...result };
      this.originalTemperature = { ...result };
    }, 'Temperature settings confirmed by the controller.');
  }

  async saveTiming(): Promise<void> {
    if (this.inputsDisabled) return;
    this.clearMessages();

    for (const field of this.timingFields) {
      const value = this.timing[field.key];

      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > 3600 ||
        Number(value.toFixed(2)) !== value
      ) {
        this.error = field.label +
          ' must be between 0 and 3600 seconds with at most 2 decimal places.';
        return;
      }
    }

    await this.persist('timing', async () => {
      const result = await this.api.updateTimingSettings({ ...this.timing });

      if (
        !Number.isFinite(result?.coffee_on) ||
        !Number.isFinite(result?.coffee_milk_on)
      ) {
        throw new Error('Invalid timing update confirmation.');
      }

      this.timing = {
        coffee_on: result.coffee_on,
        coffee_milk_on: result.coffee_milk_on
      };

      this.originalTiming = { ...this.timing };
    }, 'Coffee timing confirmed by the controller.');
  }

  /* Cancel restores only the selected section. */

  cancel(section: Section): void {
    if (this.inputsDisabled) return;

    switch (section) {
      case 'coffee':
        this.coffee = { ...this.originalCoffee };
        break;

      case 'temperature':
        this.temperature = { ...this.originalTemperature };
        break;

      case 'timing':
        this.timing = { ...this.originalTiming };
        break;
    }

    this.clearMessages();
  }

  back(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}