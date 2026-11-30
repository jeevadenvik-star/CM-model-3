import { HttpErrorResponse } from '@angular/common/http';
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
  type HotWaterSettings as ControllerHotWater,
  type MachineSettingsResponse
} from '../../core/api.service';

type TemperatureField = 'temperature_min' | 'temperature_max';
type HotWaterField = TemperatureField | 'dispensing_time';
type HotWaterSection = 'temperature' | 'timing';

// Angular's number input produces null when the operator clears the field.
type HotWaterDraft = Record<HotWaterField, number | null>;

const MAX_CONTROLLER_LIMIT = 80;
const MAX_DURATION = 3600;

function validTemperature(value: unknown, limit: number): value is number {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= limit;
}

function validDuration(value: unknown): value is number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_DURATION &&
    Math.round(value * 100) / 100 === value;
}

@Component({
  selector: 'app-hot-water-settings',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="hot-water-page">
      <header class="gemini-header">
        <div class="brand">
          <span class="icon-tile brand-icon" aria-hidden="true">☕</span>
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
            <span class="icon-tile" aria-hidden="true">💧</span>
            <div>
              <span class="eyebrow">MACHINE CONFIGURATION</span>
              <h2>Hot Water Configuration</h2>
              <p>Set the water temperature range and dispensing time.</p>
            </div>
          </div>

          <button
            type="button"
            [disabled]="loading || saving !== ''"
            (click)="refresh()">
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
              class="dismiss"
              type="button"
              aria-label="Dismiss message"
              (click)="clearMessages()">
              ×
            </button>
          </div>
        }

        @if (!settingsLoaded) {
          <div class="loading-panel" role="status">
            {{ loading
              ? 'Reading hot water settings from the controller…'
              : 'Machine settings unavailable. Press Refresh to retry.' }}
          </div>
        }

        <section class="settings-card" aria-labelledby="quantity-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">WATER CONFIGURATION</span>
              <h2 id="quantity-title">Water Quantity</h2>
              <p>Readings from the latest controller snapshot.</p>
            </div>
            <span class="icon-tile" aria-hidden="true">💧</span>
          </div>

          <div class="reading-grid">
            <div class="reading">
              <span>Water Quantity</span>
              <strong>Not available</strong>
            </div>

            <div class="reading">
              <span>Controller Water On Time</span>
              <strong>{{ displayValue(controllerWater?.on_time, 'sec') }}</strong>
            </div>

            <div class="reading">
              <span>Controller Water Delay</span>
              <strong>{{ displayValue(controllerWater?.delay_time, 'sec') }}</strong>
            </div>
          </div>

          <p class="note">
            The controller reports water timing in seconds. Displaying a quantity
            in millilitres requires a calibrated volume reading.
          </p>
        </section>

        <section class="settings-card" aria-labelledby="temperature-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">TEMPERATURE CONTROL</span>
              <h2 id="temperature-title">Water Temperature</h2>
            </div>
            <span class="icon-tile" aria-hidden="true">🌡️</span>
          </div>

          <div class="field-grid">
            @for (field of temperatureFields; track field.key) {
              <div class="field">
                <label [attr.for]="field.key">{{ field.label }}</label>

                <div class="stepper">
                  <button
                    type="button"
                    [attr.aria-label]="'Decrease ' + field.label"
                    [disabled]="inputsDisabled || (values[field.key] ?? 0) <= 0"
                    (click)="adjust(field.key, -1)">
                    −
                  </button>

                  <input
                    type="number"
                    inputmode="numeric"
                    min="0"
                    [attr.max]="temperatureLimit"
                    step="1"
                    placeholder="—"
                    [id]="field.key"
                    [name]="field.key"
                    aria-describedby="temperature-hint"
                    [disabled]="inputsDisabled"
                    [(ngModel)]="values[field.key]"
                    (ngModelChange)="clearMessages()">

                  <button
                    type="button"
                    [attr.aria-label]="'Increase ' + field.label"
                    [disabled]="inputsDisabled ||
                      (values[field.key] ?? 0) >= (temperatureLimit ?? 0)"
                    (click)="adjust(field.key, 1)">
                    +
                  </button>

                  <span class="unit">°C</span>
                </div>
              </div>
            }
          </div>

          <p id="temperature-hint" class="note">
            @if (temperatureLimit !== null) {
              Controller maximum {{ temperatureLimit }} °C.
              The minimum must be less than or equal to the maximum.
            } @else {
              The temperature limit appears when the controller settings load.
            }
          </p>

          <div class="card-actions">
            <button
              type="button"
              [disabled]="inputsDisabled"
              (click)="cancel('temperature')">
              Cancel
            </button>

            <button
              class="save-button"
              type="button"
              [disabled]="inputsDisabled"
              (click)="saveTemperature()">
              {{ saving === 'temperature' ? 'Saving…' : '✓ Save Temperature' }}
            </button>
          </div>
        </section>

        <section class="settings-card" aria-labelledby="timing-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">DISPENSING CONTROL</span>
              <h2 id="timing-title">Dispensing Time</h2>
            </div>
            <span class="icon-tile" aria-hidden="true">⏱️</span>
          </div>

          <div class="field single-field">
            <label for="dispensing-time">Dispensing Duration</label>

            <div class="stepper">
              <button
                type="button"
                aria-label="Decrease dispensing duration"
                [disabled]="inputsDisabled || (values.dispensing_time ?? 0) <= 0"
                (click)="adjust('dispensing_time', -1)">
                −
              </button>

              <input
                id="dispensing-time"
                name="dispensing_time"
                type="number"
                inputmode="decimal"
                min="0"
                [max]="maxDuration"
                step="0.01"
                placeholder="—"
                aria-describedby="duration-hint"
                [disabled]="inputsDisabled"
                [(ngModel)]="values.dispensing_time"
                (ngModelChange)="clearMessages()">

              <button
                type="button"
                aria-label="Increase dispensing duration"
                [disabled]="inputsDisabled ||
                  (values.dispensing_time ?? 0) >= maxDuration"
                (click)="adjust('dispensing_time', 1)">
                +
              </button>

              <span class="unit">sec</span>
            </div>

            <small id="duration-hint">
              Choose 0 to {{ maxDuration }} seconds in 0.01-second increments.
            </small>
          </div>

          <div class="card-actions">
            <button
              type="button"
              [disabled]="inputsDisabled"
              (click)="cancel('timing')">
              Cancel
            </button>

            <button
              class="save-button"
              type="button"
              [disabled]="inputsDisabled"
              (click)="saveTiming()">
              {{ saving === 'timing' ? 'Saving…' : '✓ Save Timing' }}
            </button>
          </div>
        </section>

        <section class="settings-card" aria-labelledby="summary-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">CONFIGURATION OVERVIEW</span>
              <h2 id="summary-title">Hot Water Settings Summary</h2>
              <p>Review your edits here. Save each section to apply its values.</p>
            </div>
            <span class="icon-tile" aria-hidden="true">📋</span>
          </div>

          <div class="reading-grid">
            <div class="reading">
              <span>Water Quantity</span>
              <strong>Not available</strong>
            </div>

            @for (field of temperatureFields; track field.key) {
              <div class="reading">
                <span>{{ field.label }}</span>
                <strong>{{ displayValue(values[field.key], '°C') }}</strong>
              </div>
            }

            <div class="reading">
              <span>Dispensing Time</span>
              <strong>{{ displayValue(values.dispensing_time, 'sec') }}</strong>
            </div>

            <div class="reading">
              <span>Controller Water Delay</span>
              <strong>{{ displayValue(controllerWater?.delay_time, 'sec') }}</strong>
            </div>
          </div>
        </section>
      </div>

      <footer class="menu-footer">
        <button type="button" (click)="goBack()">← Back</button>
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

    .hot-water-page {
      --ink: #20242a;
      --muted: #46515c;
      --edge: #828c96;
      --line: #c8cfd5;
      --soft: #f5f7f8;
      --raised: 0 2px 0 #68727d, 0 4px 7px rgba(28, 38, 48, .24);

      display: flex;
      flex-direction: column;
      gap: 9px;
      width: 100%;
      height: 100%;
      min-height: 0;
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

    h1, h2, p { margin: 0; }

    h1, h2 {
      font-weight: 800;
      line-height: 1.18;
    }

    p, small, .unit, .reading > span {
      color: var(--muted);
    }

    p { margin-top: 4px; }
    small, .unit { font-size: 13px; }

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
        background: var(--soft);
        border-color: #616d78;
      }
    }

    button:active:not(:disabled) {
      transform: translateY(1px);
      box-shadow: 0 1px 0 #68727d;
    }

    button:disabled, input:disabled {
      color: #59636d;
      border-color: #adb5bd;
      background: var(--soft);
      box-shadow: none;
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

    .brand, .heading-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .icon-tile {
      display: grid;
      flex: none;
      place-items: center;
      width: 42px;
      height: 42px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--soft);
      font-size: 22px;
      line-height: 1;
    }

    .brand-icon { background: #f6efe9; }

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
      min-width: 0;
      min-height: 0;
      padding: 4px 7px 14px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #8b969f transparent;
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
      min-width: 0;
      margin-bottom: 14px;
      padding: 14px;
    }

    .notice {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .notice-text { flex: 1; overflow-wrap: anywhere; }
    .notice.success { border-color: #679478; color: #175e39; }
    .notice.error { border-color: #b56b6e; color: #982e32; }
    .dismiss { padding: 4px; font-size: 22px; }

    .field-grid, .reading-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    .reading-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }

    .field, .reading {
      display: grid;
      gap: 8px;
      min-width: 0;
    }

    .field label { font-weight: 750; }
    .single-field { max-width: 480px; }

    .reading {
      align-content: center;
      gap: 4px;
      min-height: 68px;
      padding: 10px 12px;
    }

    .reading strong {
      font-size: 17px;
      font-variant-numeric: tabular-nums;
    }

    .stepper {
      display: grid;
      grid-template-columns: 60px minmax(0, 1fr) 60px auto;
      align-items: center;
      gap: 7px;
    }

    .stepper button {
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

    .note { margin-top: 14px; }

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
      .reading-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 540px) {
      .hot-water-page { padding: 6px; }
      .gemini-header { grid-template-columns: minmax(0, 1fr) auto; }
      .page-heading { flex-wrap: wrap; }
      .heading-left > .icon-tile, .menu-footer > span { display: none; }
      .reading-grid { grid-template-columns: 1fr; }
      .menu-footer button { min-width: 95px; }
    }
  `]
})
export class HotWaterSettings implements OnInit {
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

  readonly temperatureFields: ReadonlyArray<{
    key: TemperatureField;
    label: string;
  }> = [
      { key: 'temperature_min', label: 'Minimum Temperature' },
      { key: 'temperature_max', label: 'Maximum Temperature' }
    ];

  readonly maxDuration = MAX_DURATION;

  values: HotWaterDraft = {
    temperature_min: null,
    temperature_max: null,
    dispensing_time: null
  };

  private savedValues: HotWaterDraft = { ...this.values };

  controllerWater: ControllerHotWater | null = null;
  temperatureLimit: number | null = null;

  loading = false;
  saving: '' | HotWaterSection = '';
  error = '';
  successMessage = '';

  get settingsLoaded(): boolean {
    return this.temperatureLimit !== null;
  }

  get inputsDisabled(): boolean {
    return this.loading || this.saving !== '' || !this.settingsLoaded;
  }

  constructor() {
    const clock = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(clock));
  }

  ngOnInit(): void {
    void this.loadSettings(false);
  }

  refresh(): void {
    void this.loadSettings(true);
  }

  clearMessages(): void {
    this.error = '';
    this.successMessage = '';
  }

  displayValue(value: number | null | undefined, unit: string): string {
    return value == null ? '—' : `${value} ${unit}`;
  }

  private readableError(err: unknown): string {
    if (err instanceof HttpErrorResponse) return errorMessage(err);
    if (err instanceof Error) return err.message;
    return errorMessage(err);
  }

  private async readSettings(forceRefresh: boolean): Promise<MachineSettingsResponse> {
    if (forceRefresh) {
      return this.api.refreshMachineSettings();
    }

    try {
      return await this.api.getMachineSettings();
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 503) {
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

      if (!data?.hot_water || !data.temperature || !data.timing ||
        !data.limits?.max_temp) {
        throw new Error('Incomplete hot water settings response.');
      }

      const limit = data.limits.max_temp.hot_water;
      const min = data.temperature.hot_water_min;
      const max = data.temperature.hot_water_max;
      const duration = data.timing.hot_water_on;

      if (!validTemperature(limit, MAX_CONTROLLER_LIMIT)) {
        throw new Error('Invalid hot water temperature limit received.');
      }

      if (!Number.isFinite(data.hot_water.on_time) ||
        !Number.isFinite(data.hot_water.delay_time)) {
        throw new Error('Invalid hot water controller readings.');
      }

      if (!Number.isFinite(min) || !Number.isFinite(max) ||
        !Number.isFinite(duration)) {
        throw new Error('Invalid hot water configuration received.');
      }

      this.temperatureLimit = limit;
      this.controllerWater = { ...data.hot_water };

      this.savedValues = {
        temperature_min: min,
        temperature_max: max,
        dispensing_time: duration
      };
      this.values = { ...this.savedValues };

      if (forceRefresh) {
        this.successMessage = 'Hot water settings refreshed from the controller.';
      }
    } catch (err) {
      this.error = 'Could not load hot water settings. ' + this.readableError(err);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  adjust(field: HotWaterField, direction: -1 | 1): void {
    if (this.inputsDisabled || this.temperatureLimit === null) return;

    const isDuration = field === 'dispensing_time';
    const scale = isDuration ? 100 : 1;
    const maximum = isDuration ? MAX_DURATION : this.temperatureLimit;
    const current = this.values[field] ?? 0;

    const next = Math.round(current * scale) + direction;
    const bounded = Math.min(maximum * scale, Math.max(0, next));

    this.values[field] = bounded / scale;
    this.clearMessages();
  }

  async saveTemperature(): Promise<void> {
    const limit = this.temperatureLimit;
    if (this.inputsDisabled || limit === null) return;

    this.clearMessages();

    const min = this.values.temperature_min;
    const max = this.values.temperature_max;

    if (!validTemperature(min, limit) || !validTemperature(max, limit)) {
      this.error = `Enter whole-number temperatures from 0 to ${limit} °C.`;
      return;
    }

    if (min > max) {
      this.error = 'Minimum temperature cannot exceed maximum temperature.';
      return;
    }

    this.saving = 'temperature';
    this.cdr.markForCheck();

    try {
      const result = await this.api.updateTemperatureSettings({
        hot_water_min: min,
        hot_water_max: max
      });

      if (!validTemperature(result?.hot_water_min, limit) ||
        !validTemperature(result?.hot_water_max, limit) ||
        result.hot_water_min > result.hot_water_max) {
        throw new Error('Invalid temperature confirmation. Refresh to read the controller settings.');
      }

      this.savedValues.temperature_min = result.hot_water_min;
      this.savedValues.temperature_max = result.hot_water_max;
      this.values.temperature_min = result.hot_water_min;
      this.values.temperature_max = result.hot_water_max;

      this.successMessage = 'Hot water temperature settings confirmed by the controller.';
    } catch (err) {
      this.error = this.readableError(err);
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  async saveTiming(): Promise<void> {
    if (this.inputsDisabled) return;

    this.clearMessages();
    const duration = this.values.dispensing_time;

    if (!validDuration(duration)) {
      this.error = 'Enter a dispensing time from 0 to 3600 seconds with up to two decimal places.';
      return;
    }

    this.saving = 'timing';
    this.cdr.markForCheck();

    try {
      const result = await this.api.updateTimingSettings({
        hot_water_on: duration
      });

      if (!validDuration(result?.hot_water_on)) {
        throw new Error('Invalid timing confirmation. Refresh to read the controller settings.');
      }

      this.savedValues.dispensing_time = result.hot_water_on;
      this.values.dispensing_time = result.hot_water_on;

      this.successMessage = 'Hot water dispensing time confirmed by the controller.';
    } catch (err) {
      this.error = this.readableError(err);
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  cancel(section: HotWaterSection): void {
    if (this.inputsDisabled) return;

    if (section === 'temperature') {
      this.values.temperature_min = this.savedValues.temperature_min;
      this.values.temperature_max = this.savedValues.temperature_max;
    } else {
      this.values.dispensing_time = this.savedValues.dispensing_time;
    }

    this.clearMessages();
  }

  goBack(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}