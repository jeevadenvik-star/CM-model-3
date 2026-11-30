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
  type MachineSettingsResponse,
  type MilkSettings as ControllerMilk
} from '../../core/api.service';

type MilkSectionId = 'temperature' | 'timing';

type MilkField =
  | 'temperature_min'
  | 'temperature_max'
  | 'milk_on_time'
  | 'coffee_milk_on_time';

// A cleared number input has a null draft value.
type MilkDraft = Record<MilkField, number | null>;

interface MilkSection {
  id: MilkSectionId;
  title: string;
  icon: string;
  unit: string;
  step: number;
  saveLabel: string;
  fields: ReadonlyArray<{
    key: MilkField;
    label: string;
  }>;
}

const MAX_TIME_SECONDS = 3600;

function validTemperature(value: unknown, limit: number): value is number {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= limit;
}

function validTime(value: unknown): value is number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_TIME_SECONDS &&
    Math.round(value * 100) / 100 === value;
}

@Component({
  selector: 'app-milk-settings',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="milk-page">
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
            <span class="icon-tile" aria-hidden="true">🥛</span>
            <div>
              <span class="eyebrow">MACHINE CONFIGURATION</span>
              <h2>Milk Configuration</h2>
              <p>Set the milk temperature range and dispensing times.</p>
            </div>
          </div>

          <button
            type="button"
            [disabled]="loading || saving !== ''"
            (click)="refreshSettings()">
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
            {{ loading
              ? 'Reading milk settings from the controller…'
              : 'Controller settings unavailable. Press Refresh to retry.' }}
          </div>
        }

        <section class="settings-card" aria-labelledby="snapshot-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">MILK CONFIGURATION</span>
              <h2 id="snapshot-title">Milk Quantity &amp; Controller Data</h2>
              <p>Read-only values from the latest settings snapshot.</p>
            </div>
            <span class="icon-tile" aria-hidden="true">🥛</span>
          </div>

          <div class="snapshot-grid">
            <div class="reading">
              <span>Milk Quantity</span>
              <strong>Not available</strong>
            </div>

            <div class="reading">
              <span>Milk Motor Ratio</span>
              <strong>{{ displayValue(controllerMilk?.rev_ratio) }}</strong>
            </div>

            <div class="reading">
              <span>Controller Milk On Time</span>
              <strong>{{ displayValue(controllerMilk?.on_time, 'sec') }}</strong>
            </div>

            <div class="reading">
              <span>Milk Delay Time</span>
              <strong>{{ displayValue(controllerMilk?.delay_time, 'sec') }}</strong>
            </div>
          </div>

          <p class="note">
            The current API reports milk timing and motor ratio. A quantity
            in millilitres requires a verified volume reading or calibration.
          </p>
        </section>

        @for (section of sections; track section.id) {
          <section class="settings-card" [attr.aria-labelledby]="section.id + '-title'">
            <div class="card-heading">
              <div>
                <h2 [id]="section.id + '-title'">{{ section.title }}</h2>
                <p [id]="section.id + '-hint'">
                  @if (section.id === 'temperature') {
                    @if (temperatureLimit !== null) {
                      Choose whole degrees from 0 to {{ temperatureLimit }} °C.
                      The minimum must be less than or equal to the maximum.
                    } @else {
                      The temperature limit appears when the settings load.
                    }
                  } @else {
                    Choose 0 to {{ maxTime }} seconds in 0.01-second increments.
                  }
                </p>
              </div>
              <span class="icon-tile" aria-hidden="true">{{ section.icon }}</span>
            </div>

            <div class="field-grid">
              @for (field of section.fields; track field.key) {
                <div class="field">
                  <label [attr.for]="field.key">{{ field.label }}</label>

                  <div class="stepper">
                    <button
                      type="button"
                      [attr.aria-label]="'Decrease ' + field.label"
                      [disabled]="inputsDisabled || (milk[field.key] ?? 0) <= 0"
                      (click)="adjust(field.key, section, -1)">
                      −
                    </button>

                    <input
                      type="number"
                      min="0"
                      placeholder="—"
                      [id]="field.key"
                      [name]="field.key"
                      [attr.inputmode]="section.id === 'timing' ? 'decimal' : 'numeric'"
                      [attr.max]="section.id === 'temperature' ? temperatureLimit : maxTime"
                      [step]="section.step"
                      [attr.aria-describedby]="section.id + '-hint'"
                      [disabled]="inputsDisabled"
                      [(ngModel)]="milk[field.key]"
                      (ngModelChange)="clearMessages()">

                    <button
                      type="button"
                      [attr.aria-label]="'Increase ' + field.label"
                      [disabled]="inputsDisabled ||
                        (milk[field.key] ?? 0) >= maximumFor(section.id)"
                      (click)="adjust(field.key, section, 1)">
                      +
                    </button>

                    <span class="unit">{{ section.unit }}</span>
                  </div>
                </div>
              }
            </div>

            <div class="card-actions">
              <button
                type="button"
                [disabled]="inputsDisabled"
                (click)="cancelSection(section)">
                Cancel
              </button>

              <button
                class="save-button"
                type="button"
                [disabled]="inputsDisabled"
                (click)="saveSection(section.id)">
                {{ saving === section.id ? 'Saving…' : section.saveLabel }}
              </button>
            </div>
          </section>
        }

        <section class="settings-card" aria-labelledby="summary-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">CONFIGURATION OVERVIEW</span>
              <h2 id="summary-title">Milk Settings Summary</h2>
              <p>Review your edits here. Use Save in each section to apply them.</p>
            </div>
            <span class="icon-tile" aria-hidden="true">📋</span>
          </div>

          <div class="summary-grid">
            <div class="reading">
              <span>Milk Quantity</span>
              <strong>Not available</strong>
            </div>

            @for (section of sections; track section.id) {
              @for (field of section.fields; track field.key) {
                <div class="reading">
                  <span>{{ field.label }}</span>
                  <strong>{{ displayValue(milk[field.key], section.unit) }}</strong>
                </div>
              }
            }

            <div class="reading">
              <span>Milk Motor Ratio</span>
              <strong>{{ displayValue(controllerMilk?.rev_ratio) }}</strong>
            </div>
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

    .milk-page {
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

    p {
      margin-top: 4px;
      color: var(--muted);
      overflow-wrap: anywhere;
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
      flex: none;
      display: grid;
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

    .brand-details > span, .eyebrow, .menu-footer > span {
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
      align-items: center;
      justify-content: space-between;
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
    .notice.success { color: #175e39; border-color: #679478; }
    .notice.error { color: #982e32; border-color: #b56b6e; }
    .dismiss-button { padding: 4px; font-size: 22px; }

    .field-grid, .snapshot-grid, .summary-grid {
      display: grid;
      gap: 14px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .snapshot-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .summary-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }

    .field, .reading {
      display: grid;
      gap: 8px;
      min-width: 0;
    }

    .field label { font-weight: 750; }

    .reading {
      align-content: center;
      gap: 4px;
      min-height: 68px;
      padding: 10px 12px;
    }

    .reading > span, .unit { color: var(--muted); }

    .reading strong {
      font-size: 17px;
      font-variant-numeric: tabular-nums;
    }

    .unit { font-size: 13px; }
    .note { margin-top: 14px; }

    .stepper {
      display: grid;
      grid-template-columns: 60px minmax(0, 1fr) 60px auto;
      gap: 7px;
      align-items: center;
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

    .card-actions {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid var(--line);
    }

    .save-button { color: #175e39; border-color: #52715f; }

    .menu-footer {
      flex: none;
      padding-top: 5px;
      border-top: 1px solid var(--line);
    }

    .menu-footer button { min-width: 115px; }

    @media (max-width: 800px) {
      .snapshot-grid, .summary-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 680px) {
      .field-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 540px) {
      .milk-page { padding: 6px; }
      .gemini-header { grid-template-columns: minmax(0, 1fr) auto; }
      .page-heading { flex-wrap: wrap; }
      .heading-left > .icon-tile, .menu-footer > span { display: none; }
      .snapshot-grid, .summary-grid { grid-template-columns: 1fr; }
      .menu-footer button { min-width: 95px; }
    }
  `]
})
export class MilkSettings implements OnInit {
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

  readonly maxTime = MAX_TIME_SECONDS;

  readonly sections: readonly MilkSection[] = [
    {
      id: 'temperature',
      title: 'Milk Temperature',
      icon: '🌡️',
      unit: '°C',
      step: 1,
      saveLabel: '✓ Save Temperature',
      fields: [
        { key: 'temperature_min', label: 'Minimum Temperature' },
        { key: 'temperature_max', label: 'Maximum Temperature' }
      ]
    },
    {
      id: 'timing',
      title: 'Milk Timing',
      icon: '⏱️',
      unit: 'sec',
      step: 0.01,
      saveLabel: '✓ Save Timing',
      fields: [
        { key: 'milk_on_time', label: 'Milk On Time' },
        { key: 'coffee_milk_on_time', label: 'Coffee + Milk On Time' }
      ]
    }
  ];

  milk: MilkDraft = {
    temperature_min: null,
    temperature_max: null,
    milk_on_time: null,
    coffee_milk_on_time: null
  };

  private savedMilk: MilkDraft = { ...this.milk };

  controllerMilk: ControllerMilk | null = null;
  temperatureLimit: number | null = null;
  loading = false;
  saving: MilkSectionId | '' = '';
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

  refreshSettings(): void {
    void this.loadSettings(true);
  }

  clearMessages(): void {
    this.error = '';
    this.successMessage = '';
  }

  displayValue(value: number | null | undefined, unit = ''): string {
    if (value == null) return '—';
    return unit ? `${value} ${unit}` : String(value);
  }

  maximumFor(section: MilkSectionId): number {
    return section === 'timing' ? MAX_TIME_SECONDS : (this.temperatureLimit ?? 0);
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

      if (!data?.milk || !data.temperature || !data.timing || !data.limits?.max_temp) {
        throw new Error('Incomplete milk settings response.');
      }

      const snapshot = data.milk;
      const limit = data.limits.max_temp.milk;
      const min = data.temperature.milk_min;
      const max = data.temperature.milk_max;
      const milkTime = data.timing.milk_on;
      const coffeeMilkTime = data.timing.coffee_milk_on;

      if (!Number.isFinite(snapshot.on_time) ||
        !Number.isFinite(snapshot.delay_time) ||
        !Number.isFinite(snapshot.rev_ratio)) {
        throw new Error('Invalid milk controller readings.');
      }

      if (!Number.isInteger(limit) || limit < 0) {
        throw new Error('Invalid milk temperature limit received.');
      }

      if (!Number.isInteger(min) || !Number.isInteger(max)) {
        throw new Error('Invalid milk temperature values received.');
      }

      if (!Number.isFinite(milkTime) || !Number.isFinite(coffeeMilkTime)) {
        throw new Error('Invalid milk timing values received.');
      }

      this.controllerMilk = { ...snapshot };
      this.temperatureLimit = limit;

      this.savedMilk = {
        temperature_min: min,
        temperature_max: max,
        milk_on_time: milkTime,
        coffee_milk_on_time: coffeeMilkTime
      };
      this.milk = { ...this.savedMilk };

      if (forceRefresh) {
        this.successMessage = 'Milk settings refreshed from the controller.';
      }
    } catch (err) {
      this.error = 'Could not load milk settings. ' + this.readableError(err);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  adjust(field: MilkField, section: MilkSection, direction: -1 | 1): void {
    if (this.inputsDisabled) return;

    const scale = section.step === 1 ? 1 : 100;
    const maximum = this.maximumFor(section.id);
    const current = this.milk[field] ?? 0;
    const next = Math.round(current * scale) + direction;

    this.milk[field] = Math.min(maximum * scale, Math.max(0, next)) / scale;
    this.clearMessages();
  }

  cancelSection(section: MilkSection): void {
    if (this.inputsDisabled) return;

    for (const field of section.fields) {
      this.milk[field.key] = this.savedMilk[field.key];
    }

    this.clearMessages();
  }

  async saveSection(section: MilkSectionId): Promise<void> {
    if (this.inputsDisabled || this.temperatureLimit === null) return;

    this.clearMessages();
    this.saving = section;
    this.cdr.markForCheck();

    try {
      if (section === 'temperature') {
        await this.saveTemperature(this.temperatureLimit);
      } else {
        await this.saveTiming();
      }
    } catch (err) {
      this.error = this.readableError(err);
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  private async saveTemperature(limit: number): Promise<void> {
    const min = this.milk.temperature_min;
    const max = this.milk.temperature_max;

    if (!validTemperature(min, limit) || !validTemperature(max, limit)) {
      this.error = `Enter whole-number milk temperatures from 0 to ${limit} °C.`;
      return;
    }

    if (min > max) {
      this.error = 'Minimum temperature cannot exceed maximum temperature.';
      return;
    }

    const result = await this.api.updateTemperatureSettings({
      milk_min: min,
      milk_max: max
    });

    if (!validTemperature(result?.milk_min, limit) ||
      !validTemperature(result?.milk_max, limit) ||
      result.milk_min > result.milk_max) {
      throw new Error('Invalid temperature confirmation. Press Refresh to read the controller settings.');
    }

    this.savedMilk.temperature_min = result.milk_min;
    this.savedMilk.temperature_max = result.milk_max;
    this.milk.temperature_min = result.milk_min;
    this.milk.temperature_max = result.milk_max;

    this.successMessage = 'Milk temperature settings confirmed by the controller.';
  }

  private async saveTiming(): Promise<void> {
    const milkTime = this.milk.milk_on_time;
    const coffeeMilkTime = this.milk.coffee_milk_on_time;

    if (!validTime(milkTime)) {
      this.error = 'Milk On Time must be from 0 to 3600 seconds with up to two decimal places.';
      return;
    }

    if (!validTime(coffeeMilkTime)) {
      this.error = 'Coffee + Milk On Time must be from 0 to 3600 seconds with up to two decimal places.';
      return;
    }

    const result = await this.api.updateTimingSettings({
      milk_on: milkTime,
      coffee_milk_on: coffeeMilkTime
    });

    if (!validTime(result?.milk_on) || !validTime(result?.coffee_milk_on)) {
      throw new Error('Invalid timing confirmation. Press Refresh to read the controller settings.');
    }

    this.savedMilk.milk_on_time = result.milk_on;
    this.savedMilk.coffee_milk_on_time = result.coffee_milk_on;
    this.milk.milk_on_time = result.milk_on;
    this.milk.coffee_milk_on_time = result.coffee_milk_on;

    this.successMessage = 'Milk timing settings confirmed by the controller.';
  }

  back(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}