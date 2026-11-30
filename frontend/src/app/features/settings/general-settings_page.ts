import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

type TemperatureUnit = 'Celsius' | 'Fahrenheit';
type SettingsSection = 'display' | 'preferences' | 'power';
type MinutesField = 'screenTimeout' | 'standbyMinutes';

interface GeneralValues {
  brightness: number;
  screenTimeout: number;
  temperatureUnit: TemperatureUnit;
  autoStandby: boolean;
  standbyMinutes: number;
}

// A number input can be empty while the operator is editing it.
interface GeneralDraft extends Omit<GeneralValues, MinutesField> {
  screenTimeout: number | null;
  standbyMinutes: number | null;
}

const STORAGE_KEY = 'gemini_general_settings_v1';

const DEFAULT_SETTINGS: GeneralValues = {
  brightness: 80,
  screenTimeout: 5,
  temperatureUnit: 'Celsius',
  autoStandby: true,
  standbyMinutes: 30
};

function wholeNumberInRange(
  value: unknown,
  min: number,
  max: number
): value is number {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max;
}

function validBrightness(value: unknown): value is number {
  return wholeNumberInRange(value, 10, 100) && value % 5 === 0;
}

function validUnit(value: unknown): value is TemperatureUnit {
  return value === 'Celsius' || value === 'Fahrenheit';
}

@Component({
  selector: 'app-general-settings',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="general-page">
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

      <div class="general-content">
        <div class="page-heading">
          <div class="heading-left">
            <span class="icon-tile" aria-hidden="true">⚙️</span>
            <div>
              <span class="eyebrow">MACHINE CONFIGURATION</span>
              <h2>General Settings</h2>
              <p>Manage display, temperature unit and standby preferences.</p>
            </div>
          </div>

          <button type="button" (click)="refresh()">↻ Refresh</button>
        </div>

        @if (message || error) {
          <div
            class="notice"
            [class.success]="!!message"
            [class.error]="!!error"
            [attr.role]="error ? 'alert' : 'status'">
            <span aria-hidden="true">{{ error ? '⚠' : '✓' }}</span>
            <span class="notice-text">{{ error || message }}</span>
            <button
              class="dismiss"
              type="button"
              aria-label="Dismiss message"
              (click)="clearMessages()">
              ×
            </button>
          </div>
        }

        <section class="settings-card" aria-labelledby="display-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">DISPLAY CONFIGURATION</span>
              <h2 id="display-title">Screen Settings</h2>
            </div>
            <span class="icon-tile" aria-hidden="true">▣</span>
          </div>

          <div class="field-grid">
            <div class="field">
              <div class="label-row">
                <label for="brightness">Screen Brightness</label>
                <strong>{{ values.brightness }}%</strong>
              </div>

              <div class="brightness-panel">
                <input
                  id="brightness"
                  name="brightness"
                  type="range"
                  min="10"
                  max="100"
                  step="5"
                  [attr.aria-valuetext]="values.brightness + ' percent'"
                  [(ngModel)]="values.brightness"
                  (ngModelChange)="clearMessages()">

                <div class="range-labels" aria-hidden="true">
                  <span>10% · Low</span>
                  <span>100% · High</span>
                </div>
              </div>
            </div>

            <div class="field">
              <label for="screen-timeout">Screen Timeout</label>

              <div class="stepper">
                <button
                  type="button"
                  aria-label="Decrease screen timeout"
                  [disabled]="(values.screenTimeout ?? 0) <= 0"
                  (click)="adjust('screenTimeout', -1)">
                  −
                </button>

                <input
                  id="screen-timeout"
                  name="screenTimeout"
                  type="number"
                  inputmode="numeric"
                  min="0"
                  max="120"
                  step="1"
                  aria-describedby="timeout-hint"
                  [(ngModel)]="values.screenTimeout"
                  (ngModelChange)="clearMessages()">

                <button
                  type="button"
                  aria-label="Increase screen timeout"
                  [disabled]="(values.screenTimeout ?? 0) >= 120"
                  (click)="adjust('screenTimeout', 1)">
                  +
                </button>

                <span class="unit">min</span>
              </div>

              <small id="timeout-hint">0 turns the timeout preference off.</small>
            </div>
          </div>

          <div class="card-actions">
            <button type="button" (click)="cancel('display')">Cancel</button>
            <button class="save-button" type="button" (click)="save('display')">
              ✓ Save Display
            </button>
          </div>
        </section>

        <section class="settings-card" aria-labelledby="regional-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">MACHINE PREFERENCES</span>
              <h2 id="regional-title">Regional Preferences</h2>
            </div>
            <span class="icon-tile" aria-hidden="true">🌡️</span>
          </div>

          <div class="field-grid">
            <div class="field">
              <label for="temperature-unit">Temperature Unit</label>
              <select
                id="temperature-unit"
                name="temperatureUnit"
                [(ngModel)]="values.temperatureUnit"
                (ngModelChange)="clearMessages()">
                <option value="Celsius">Celsius (°C)</option>
                <option value="Fahrenheit">Fahrenheit (°F)</option>
              </select>
            </div>

            <div class="reading unit-preview">
              <span>Selected temperature unit</span>
              <strong>
                {{ values.temperatureUnit }}
                {{ values.temperatureUnit === 'Celsius' ? '(°C)' : '(°F)' }}
              </strong>
            </div>
          </div>

          <div class="card-actions">
            <button type="button" (click)="cancel('preferences')">Cancel</button>
            <button class="save-button" type="button" (click)="save('preferences')">
              ✓ Save Preferences
            </button>
          </div>
        </section>

        <section class="settings-card" aria-labelledby="power-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">POWER CONFIGURATION</span>
              <h2 id="power-title">Power Management</h2>
            </div>
            <span class="icon-tile" aria-hidden="true">⏻</span>
          </div>

          <div class="field-grid">
            <div class="standby-row">
              <label for="standby-switch">Automatic Standby</label>
              <span class="state" [class.enabled]="values.autoStandby">
                {{ values.autoStandby ? 'ON' : 'OFF' }}
              </span>

              <span class="switch">
                <input
                  id="standby-switch"
                  name="autoStandby"
                  type="checkbox"
                  role="switch"
                  [(ngModel)]="values.autoStandby"
                  (ngModelChange)="onStandbyChange($event)">
                <span class="switch-track" aria-hidden="true"></span>
              </span>
            </div>

            <div class="field">
              <label for="standby-minutes">Standby After</label>
              <div class="stepper">
                <button
                  type="button"
                  aria-label="Decrease standby delay"
                  [disabled]="!values.autoStandby || (values.standbyMinutes ?? 1) <= 1"
                  (click)="adjust('standbyMinutes', -1)">
                  −
                </button>

                <input
                  id="standby-minutes"
                  name="standbyMinutes"
                  type="number"
                  inputmode="numeric"
                  min="1"
                  max="240"
                  step="1"
                  [disabled]="!values.autoStandby"
                  aria-describedby="standby-hint"
                  [(ngModel)]="values.standbyMinutes"
                  (ngModelChange)="clearMessages()">

                <button
                  type="button"
                  aria-label="Increase standby delay"
                  [disabled]="!values.autoStandby || (values.standbyMinutes ?? 0) >= 240"
                  (click)="adjust('standbyMinutes', 1)">
                  +
                </button>

                <span class="unit">min</span>
              </div>

              <small id="standby-hint">
                {{ values.autoStandby
                  ? 'Choose a delay from 1 to 240 minutes.'
                  : 'Turn on Automatic Standby to edit the delay.' }}
              </small>
            </div>
          </div>

          <div class="card-actions">
            <button type="button" (click)="cancel('power')">Cancel</button>
            <button class="save-button" type="button" (click)="save('power')">
              ✓ Save Power
            </button>
          </div>
        </section>

        <section class="settings-card" aria-labelledby="summary-title">
          <div class="card-heading">
            <div>
              <span class="eyebrow">CONFIGURATION OVERVIEW</span>
              <h2 id="summary-title">General Settings Summary</h2>
              <p>These values update as you edit. Use Save in each section to keep them.</p>
            </div>
            <span class="icon-tile" aria-hidden="true">📋</span>
          </div>

          <div class="summary-grid">
            <div class="reading">
              <span>Screen Brightness</span>
              <strong>{{ values.brightness }}%</strong>
            </div>

            <div class="reading">
              <span>Screen Timeout</span>
              <strong>
                @if (values.screenTimeout === null) {
                  —
                } @else if (values.screenTimeout === 0) {
                  Off
                } @else {
                  {{ values.screenTimeout }} min
                }
              </strong>
            </div>

            <div class="reading">
              <span>Temperature Unit</span>
              <strong>{{ values.temperatureUnit }}</strong>
            </div>

            <div class="reading">
              <span>Automatic Standby</span>
              <strong [class.enabled-text]="values.autoStandby">
                {{ values.autoStandby ? 'Enabled' : 'Disabled' }}
              </strong>
            </div>

            <div class="reading">
              <span>Standby Time</span>
              <strong>
                @if (values.autoStandby && values.standbyMinutes !== null) {
                  {{ values.standbyMinutes }} min
                } @else {
                  —
                }
              </strong>
            </div>
          </div>
        </section>

        <aside class="info-note">
          <strong>Saved on this kiosk</strong>
          <p>
            This page stores preferences in the kiosk browser. Applying brightness,
            screen timeout and standby to the device, or using the temperature unit
            on other screens, requires additional integration.
          </p>
        </aside>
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

    .general-page {
      --ink: #20242a;
      --muted: #46515c;
      --edge: #828c96;
      --line: #c8cfd5;
      --soft: #f5f7f8;
      --green: #175e39;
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

    .gemini-header, .settings-card, .reading, .notice, .info-note,
    .brightness-panel, .standby-row, button, select, input[type=number] {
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

    p, small, .unit, .reading > span { color: var(--muted); }
    p { margin-top: 4px; }
    small, .unit { font-size: 13px; }

    button, select, input {
      font: inherit;
    }

    button, select, input[type=number] {
      min-height: 60px;
    }

    button {
      min-width: 60px;
      padding: 8px 16px;
      font-weight: 750;
      cursor: pointer;
      touch-action: manipulation;
    }

    button:disabled, input:disabled {
      color: #59636d;
      border-color: #adb5bd;
      background: var(--soft);
      box-shadow: none;
      cursor: not-allowed;
    }

    @media (hover: hover) {
      button:hover:not(:disabled) {
        border-color: #616d78;
        background: var(--soft);
      }
    }

    button:active:not(:disabled) {
      transform: translateY(1px);
      box-shadow: 0 1px 0 #68727d;
    }

    button:focus-visible, input:focus-visible, select:focus-visible,
    .switch input:focus-visible + .switch-track {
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

    .general-content {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      padding: 4px 7px 14px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #8b969f transparent;
    }

    .page-heading, .card-heading, .label-row, .menu-footer,
    .range-labels, .standby-row {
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

    .settings-card, .notice, .info-note {
      min-width: 0;
      margin-bottom: 14px;
      padding: 14px;
    }

    .notice {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .notice-text { flex: 1; }
    .notice.success { border-color: #679478; color: var(--green); }
    .notice.error { border-color: #b56b6e; color: #982e32; }
    .dismiss { padding: 4px; font-size: 22px; }

    .field-grid, .summary-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
      gap: 14px;
    }

    .field, .reading {
      display: grid;
      gap: 8px;
      min-width: 0;
    }

    label { font-weight: 750; }

    .brightness-panel { padding: 0 14px 8px; }

    input[type=range] {
      display: block;
      width: 100%;
      height: 60px;
      margin: 0;
      accent-color: #2565a0;
      cursor: pointer;
    }

    .range-labels { color: var(--muted); font-size: 12px; }
    .label-row strong { font-variant-numeric: tabular-nums; }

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

    select {
      width: 100%;
      padding: 8px 12px;
      font-weight: 700;
    }

    .unit-preview { align-self: end; }
    .standby-row { padding: 7px 12px; }
    .standby-row label { flex: 1; }

    .state {
      padding: 4px 8px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--soft);
      color: var(--muted);
      font-size: 12px;
      font-weight: 800;
    }

    .state.enabled {
      color: var(--green);
      border-color: #b4d4bd;
      background: #eef8f1;
    }

    .switch {
      position: relative;
      display: block;
      flex: 0 0 60px;
      height: 60px;
    }

    .switch input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .switch-track {
      position: absolute;
      inset: 15px 3px;
      border-radius: 20px;
      background: #68727c;
      pointer-events: none;
    }

    .switch-track::before {
      content: "";
      position: absolute;
      top: 4px;
      left: 4px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: white;
    }

    .switch input:checked + .switch-track { background: var(--green); }
    .switch input:checked + .switch-track::before { transform: translateX(24px); }

    .card-actions {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid var(--line);
    }

    .save-button { color: var(--green); border-color: #52715f; }

    .summary-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      align-items: stretch;
    }

    .reading {
      align-content: center;
      min-height: 68px;
      padding: 10px 12px;
      gap: 4px;
    }

    .reading strong { font-size: 17px; font-variant-numeric: tabular-nums; }
    .enabled-text { color: var(--green); }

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
      .general-page { padding: 6px; }
      .gemini-header { grid-template-columns: minmax(0, 1fr) auto; }
      .page-heading { flex-wrap: wrap; }
      .heading-left > .icon-tile, .menu-footer > span { display: none; }
      .summary-grid { grid-template-columns: 1fr; }
      .menu-footer button { min-width: 95px; }
    }
  `]
})
export class GeneralSettings implements OnInit {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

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

  values: GeneralDraft = { ...DEFAULT_SETTINGS };
  private savedValues: GeneralValues = { ...DEFAULT_SETTINGS };

  message = '';
  error = '';

  constructor() {
    const clock = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(clock));
  }

  ngOnInit(): void {
    this.loadSavedSettings(false);
  }

  refresh(): void {
    this.loadSavedSettings(true);
  }

  clearMessages(): void {
    this.message = '';
    this.error = '';
  }

  private readStorage(): GeneralValues {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { ...DEFAULT_SETTINGS };

    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid settings format.');
    }

    // Older records can omit fields added in later versions.
    const data = { ...DEFAULT_SETTINGS, ...parsed };

    if (
      !validBrightness(data.brightness) ||
      !wholeNumberInRange(data.screenTimeout, 0, 120) ||
      !validUnit(data.temperatureUnit) ||
      typeof data.autoStandby !== 'boolean' ||
      !wholeNumberInRange(data.standbyMinutes, 1, 240)
    ) {
      throw new Error('Invalid saved preference.');
    }

    return data;
  }

  private loadSavedSettings(isRefresh: boolean): void {
    this.clearMessages();

    try {
      const stored = this.readStorage();
      this.savedValues = stored;
      this.values = { ...stored };

      if (isRefresh) {
        this.message = 'Preferences reloaded from this kiosk browser.';
      }
    } catch {
      // Initial state already contains defaults. A failed refresh preserves edits.
      this.error = isRefresh
        ? 'Could not refresh browser preferences. Your current edits are still displayed.'
        : 'Could not read browser preferences. Default values are displayed.';
    }
  }

  adjust(field: MinutesField, direction: -1 | 1): void {
    if (field === 'standbyMinutes' && !this.values.autoStandby) return;

    const min = field === 'screenTimeout' ? 0 : 1;
    const max = field === 'screenTimeout' ? 120 : 240;
    const current = this.values[field];
    const next = current === null ? min : Math.round(current) + direction;

    this.values[field] = Math.min(max, Math.max(min, next));
    this.clearMessages();
  }

  onStandbyChange(enabled: boolean): void {
    // A cleared delay should not prevent saving the switch in its off position.
    if (!enabled && !wholeNumberInRange(this.values.standbyMinutes, 1, 240)) {
      this.values.standbyMinutes = this.savedValues.standbyMinutes;
    }
    this.clearMessages();
  }

  save(section: SettingsSection): void {
    this.clearMessages();

    const updated = { ...this.savedValues };
    let confirmation: string;

    switch (section) {
      case 'display': {
        const { brightness, screenTimeout } = this.values;

        if (!validBrightness(brightness)) {
          this.error = 'Choose a brightness from 10% to 100% in steps of 5%.';
          return;
        }

        if (!wholeNumberInRange(screenTimeout, 0, 120)) {
          this.error = 'Screen timeout must be a whole number from 0 to 120 minutes.';
          return;
        }

        updated.brightness = brightness;
        updated.screenTimeout = screenTimeout;
        confirmation = 'Display preferences saved on this kiosk.';
        break;
      }

      case 'preferences': {
        const unit = this.values.temperatureUnit;
        if (!validUnit(unit)) {
          this.error = 'Choose Celsius or Fahrenheit.';
          return;
        }

        updated.temperatureUnit = unit;
        confirmation = 'Temperature-unit preference saved on this kiosk.';
        break;
      }

      case 'power': {
        const { autoStandby, standbyMinutes } = this.values;

        if (!wholeNumberInRange(standbyMinutes, 1, 240)) {
          this.error = 'Standby delay must be a whole number from 1 to 240 minutes.';
          return;
        }

        updated.autoStandby = autoStandby;
        updated.standbyMinutes = standbyMinutes;
        confirmation = 'Power preferences saved on this kiosk.';
        break;
      }
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      this.savedValues = updated;
      this.message = confirmation;
    } catch {
      this.error = 'Could not save to browser storage. Your edits are still displayed.';
    }
  }

  cancel(section: SettingsSection): void {
    this.clearMessages();

    switch (section) {
      case 'display':
        this.values.brightness = this.savedValues.brightness;
        this.values.screenTimeout = this.savedValues.screenTimeout;
        break;

      case 'preferences':
        this.values.temperatureUnit = this.savedValues.temperatureUnit;
        break;

      case 'power':
        this.values.autoStandby = this.savedValues.autoStandby;
        this.values.standbyMinutes = this.savedValues.standbyMinutes;
        break;
    }

    this.message = 'Restored the saved values for this section.';
  }

  goBack(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}