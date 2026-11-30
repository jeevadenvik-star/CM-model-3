import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal
} from '@angular/core';

import { Router } from '@angular/router';
import { StoreService } from '../../core/store.service';

interface Item {
  label: string;
  path: string;
}

@Component({
  selector: 'app-menu',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <section class="menu-screen" aria-labelledby="menu-title">

      <!-- Header -->
      <header class="gemini-header">
        <div class="gemini-brand">
          <div class="gemini-brand-icon" aria-hidden="true">☕</div>

          <div class="gemini-brand-details">
            <h1>GEMINI</h1>
            <span>AUTOMATIC COFFEE MACHINE</span>
          </div>
        </div>

        <div class="gemini-header-center">
          <div class="gemini-clock">{{ timeText() }}</div>
          <div class="gemini-date">{{ dateText() }}</div>
        </div>

        <div class="gemini-header-right">
          <div
            class="gemini-machine-status"
            [class.status-online]="store.controllerOnline()"
            [class.status-offline]="!store.controllerOnline()">
            <span class="gemini-status-dot" aria-hidden="true"></span>
            {{ store.controllerOnline() ? 'CONNECTED' : 'DISCONNECTED' }}
          </div>

          <button
            class="header-button gemini-wifi-button"
            type="button"
            [class.wifi-low]="wifiLevel() === 'low'"
            [class.wifi-medium]="wifiLevel() === 'medium'"
            [class.wifi-good]="wifiLevel() === 'good'"
            (click)="openWifi()">

            <svg
              class="gemini-wifi-icon"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true">
              <path
                d="M2 8.5C7.5 3.5 16.5 3.5 22 8.5
                   M5.5 12C9 8.8 15 8.8 18.5 12
                   M9 15.5C10.7 14 13.3 14 15 15.5"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"/>
              <circle cx="12" cy="19" r="1.5" fill="currentColor"/>
            </svg>

            <span class="header-button-details">
              <strong>WI-FI</strong>
              <small>{{ wifiText() }}</small>
            </span>

            <span class="gemini-wifi-indicator" aria-hidden="true"></span>
          </button>

          <button
            class="header-button gemini-maintenance-button"
            type="button"
            (click)="openMaintenance()">
            <span class="gemini-maintenance-icon" aria-hidden="true">🛠</span>
            <span class="header-button-details">
              <strong>MAINTENANCE</strong>
              <small>Operator access</small>
            </span>
          </button>
        </div>
      </header>

      <!-- Menu -->
      <main class="menu-content">
        <div class="section-heading">
          <div class="section-title">
            <span class="section-eyebrow">CONFIGURATION</span>
            <h2 id="menu-title">{{ title() }}</h2>
          </div>

          <div class="section-heading-right">
            <div class="sensor-update" aria-live="polite">
              <span class="sensor-update-icon" aria-hidden="true">◷</span>

              <div class="sensor-update-details">
                <span class="sensor-update-label">LAST SENSOR UPDATE</span>
                <strong class="sensor-update-time">{{ lastSensorChangeText() }}</strong>
              </div>

              <span
                class="sensor-update-dot"
                [class.active]="lastSensorChange() !== null"
                aria-hidden="true">
              </span>
            </div>

            <span class="item-count">
              {{ menuItems().length }} {{ menuItems().length === 1 ? 'OPTION' : 'OPTIONS' }}
            </span>
          </div>
        </div>

        <div class="menu-grid">
          @for (item of menuItems(); track item.path) {
            <button
              class="menu-card"
              type="button"
              (click)="go(item.path)">

              <span class="card-icon" aria-hidden="true">
                {{ iconFor(item.label) }}
              </span>

              <span class="card-details">
                <strong>{{ item.label }}</strong>
                <span>{{ descriptionFor(item.label) }}</span>
              </span>

              <span class="card-arrow" aria-hidden="true">›</span>
            </button>
          }
        </div>
      </main>

      <!-- Footer -->
      <footer class="menu-footer">
        <button class="footer-button" type="button" (click)="go(back())">
          <span class="footer-icon" aria-hidden="true">←</span>
          Back
        </button>

        <span class="footer-brand">GEMINI • COFFEE SYSTEM</span>

        <button class="footer-button" type="button" (click)="home()">
          <span class="footer-icon" aria-hidden="true">⌂</span>
          Home
        </button>
      </footer>

    </section>
  `,

  styles: [`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      overflow: hidden;
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    .menu-screen {
      --ink: #20242a;
      --secondary-ink: #48535e;
      --brand-ink: #38251c;
      --surface: #ffffff;
      --soft-surface: #f5f7f8;
      --edge: #828c96;
      --lower-edge: #68727d;
      --line: #cbd2d8;
      --green: #17633c;
      --amber: #865a08;
      --red: #a13235;
      --focus: #2565a0;

      --raised-shadow:
        0 2px 0 var(--lower-edge),
        0 4px 7px rgba(28, 38, 48, .24);

      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      padding: 9px 12px 8px;
      overflow: hidden;
      background: var(--surface);
      color: var(--ink);
      color-scheme: light;
      font: 14px/1.35 "Segoe UI", Arial, sans-serif;
    }

    /* Shared white surfaces and raised edges */

    .gemini-header,
    .menu-screen button,
    .sensor-update,
    .item-count {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--raised-shadow);
    }

    .menu-screen button {
      appearance: none;
      min-height: 60px;
      font-family: inherit;
      cursor: pointer;
      touch-action: manipulation;
    }

    @media (hover: hover) {
      .menu-screen button:hover {
        border-color: #616d78;
        background: var(--soft-surface);
      }
    }

    .menu-screen button:active {
      transform: translateY(1px);
      box-shadow:
        0 1px 0 var(--lower-edge),
        0 2px 3px rgba(28, 38, 48, .18);
    }

    .menu-screen button:focus-visible {
      outline: 3px solid var(--focus);
      outline-offset: 2px;
    }

    /* Header */

    .gemini-header {
      flex: none;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 8px;
      padding: 5px 8px 8px;
    }

    .gemini-brand,
    .gemini-header-right,
    .header-button,
    .footer-button,
    .section-heading-right,
    .sensor-update {
      display: flex;
      align-items: center;
    }

    .gemini-brand {
      justify-self: start;
      gap: 9px;
      min-width: 0;
    }

    .gemini-brand-icon,
    .card-icon {
      display: grid;
      place-items: center;
      flex: none;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--soft-surface);
      line-height: 1;
    }

    .gemini-brand-icon {
      width: 42px;
      height: 42px;
      background: #f6efe9;
      border-color: #dfd2c7;
      font-size: 23px;
    }

    .gemini-brand-details,
    .gemini-header-center,
    .header-button-details,
    .sensor-update-details,
    .card-details {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .gemini-brand-details {
      gap: 3px;
    }

    .menu-screen .gemini-brand-details h1 {
      margin: 0;
      color: var(--brand-ink);
      -webkit-text-fill-color: currentColor;
      text-shadow: none;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 1.5px;
      line-height: 1;
    }

    .gemini-brand-details > span {
      color: var(--secondary-ink);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: .45px;
    }

    .gemini-header-center {
      align-items: center;
      justify-self: center;
      gap: 3px;
      text-align: center;
      white-space: nowrap;
    }

    .gemini-clock {
      color: var(--ink);
      font-size: 19px;
      font-weight: 750;
      font-variant-numeric: tabular-nums;
      line-height: 1.1;
    }

    .gemini-date {
      color: var(--secondary-ink);
      font-size: 11px;
    }

    .gemini-header-right {
      justify-self: end;
      justify-content: flex-end;
      gap: 7px;
    }

    .gemini-machine-status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border: 1px solid var(--line);
      border-radius: 20px;
      font-size: 10px;
      font-weight: 800;
      white-space: nowrap;
    }

    .status-online {
      color: var(--green);
      background: #eef8f1;
      border-color: #b5d4bf;
    }

    .status-offline {
      color: var(--red);
      background: #fff1f1;
      border-color: #e3bec0;
    }

    .gemini-status-dot,
    .gemini-wifi-indicator,
    .sensor-update-dot {
      display: block;
      flex: none;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
    }

    .header-button {
      justify-content: center;
      gap: 6px;
      flex: none;
      width: 120px;
      padding: 5px;
    }

    .header-button-details {
      align-items: flex-start;
      gap: 3px;
      text-align: left;
      white-space: nowrap;
    }

    .header-button-details strong {
      color: var(--ink);
      font-size: 11px;
      font-weight: 800;
    }

    .header-button-details small {
      color: var(--secondary-ink);
      font-size: 11px;
      font-weight: 500;
    }

    .gemini-maintenance-icon {
      font-size: 20px;
      line-height: 1;
    }

    .gemini-wifi-button { --signal-color: #68727c; }
    .gemini-wifi-button.wifi-good { --signal-color: var(--green); }
    .gemini-wifi-button.wifi-medium { --signal-color: var(--amber); }
    .gemini-wifi-button.wifi-low { --signal-color: var(--red); }

    .gemini-wifi-icon {
      flex: none;
      width: 22px;
      height: 22px;
      color: var(--signal-color);
    }

    .gemini-wifi-indicator {
      color: var(--signal-color);
    }

    /* Section heading */

    .menu-content {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .section-heading {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 2px 5px;
    }

    .section-title {
      min-width: 0;
    }

    .section-eyebrow,
    .sensor-update-label {
      display: block;
      color: var(--secondary-ink);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    .menu-screen .section-heading h2 {
      margin: 3px 0 0;
      color: var(--ink);
      font-size: 22px;
      font-weight: 800;
      line-height: 1.15;
    }

    .section-heading-right {
      justify-content: flex-end;
      gap: 9px;
    }

    .sensor-update {
      gap: 8px;
      min-height: 42px;
      padding: 5px 10px;
    }

    .sensor-update-icon {
      color: var(--brand-ink);
      font-size: 21px;
    }

    .sensor-update-details {
      gap: 1px;
    }

    .sensor-update-label {
      font-size: 9px;
      letter-spacing: .65px;
    }

    .sensor-update-time {
      color: var(--ink);
      font-size: 12px;
      font-weight: 750;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .sensor-update-dot { color: #727c86; }
    .sensor-update-dot.active { color: var(--green); }

    .item-count {
      padding: 7px 11px;
      color: var(--secondary-ink);
      font-size: 11px;
      font-weight: 750;
      white-space: nowrap;
    }

    /* Three-column kiosk menu */

    .menu-grid {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-auto-rows: minmax(85px, 1fr);
      gap: 11px;
      align-content: stretch;

      /* Space for the lower shadow and keyboard focus outline. */
      padding: 4px 6px 8px;
      overflow-x: hidden;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #8c97a1 transparent;
    }

    .menu-screen .menu-card {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-width: 0;
      min-height: 85px;
      padding: 10px 12px;
      text-align: left;
      border-radius: 14px;
    }

    .card-icon {
      width: 45px;
      height: 45px;
      font-size: 24px;
    }

    .card-details {
      flex: 1;
      gap: 4px;
    }

    .card-details strong {
      color: var(--ink);
      font-size: 15px;
      font-weight: 750;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }

    .card-details > span {
      color: var(--secondary-ink);
      font-size: 12px;
      font-weight: 500;
      line-height: 1.3;
      overflow-wrap: anywhere;
    }

    .card-arrow {
      flex: none;
      color: #6c5546;
      font-size: 27px;
      line-height: 1;
    }

    /* Footer */

    .menu-footer {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 5px 3px 0;
      border-top: 1px solid var(--line);
    }

    .footer-button {
      justify-content: center;
      gap: 8px;
      min-width: 120px;
      padding: 5px 15px;
      font-size: 14px;
      font-weight: 750;
    }

    .footer-icon {
      font-size: 20px;
      line-height: 1;
    }

    .footer-brand {
      color: var(--brand-ink);
      font-size: 11px;
      font-weight: 750;
      letter-spacing: .8px;
    }

    /* Narrow displays */

    @media (max-width: 850px) {
      .gemini-header {
        grid-template-columns: minmax(0, 1fr) auto auto;
      }

      .menu-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 700px) {
      .gemini-header {
        grid-template-columns: minmax(0, 1fr) auto;
      }

      .gemini-header-right {
        grid-column: 1 / -1;
        justify-self: stretch;
      }

      .section-heading {
        flex-wrap: wrap;
      }

      .section-heading-right {
        flex-wrap: wrap;
      }
    }

    @media (max-width: 500px) {
      .menu-screen {
        padding: 6px;
        gap: 7px;
      }

      .menu-grid {
        grid-template-columns: 1fr;
        grid-auto-rows: minmax(85px, auto);
        align-content: start;
      }

      .gemini-header-right {
        flex-wrap: wrap;
      }

      .header-button {
        flex: 1;
        width: auto;
      }

      .section-heading-right {
        width: 100%;
        justify-content: space-between;
      }

      .footer-brand {
        display: none;
      }

      .footer-button {
        min-width: 100px;
      }
    }
  `]
})
export class Menu {
  /* Inputs supplied by the route */
  readonly title = input.required<string>();
  readonly items = input.required<Item[]>();
  readonly back = input.required<string>();

  readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly currentTime = signal(new Date());
  readonly lastSensorChange = signal<Date | null>(null);

  private previousTemperatureSnapshot: string | null = null;

  /* Keep the order supplied by the route. Replace the live sensor entry
     with Machine Statistics if the menu does not already include it. */
  readonly menuItems = computed<Item[]>(() => {
    const original = this.items();

    const hasStatistics = original.some(item => {
      const label = item.label.toLowerCase();

      return item.path === '/stats' ||
        label.includes('statistic') ||
        label === 'stats';
    });

    let statisticsInserted = hasStatistics;
    const result: Item[] = [];

    for (const item of original) {
      const label = item.label.toLowerCase();

      const isSensorEntry =
        label.includes('sensor') ||
        label.includes('live parameter') ||
        label.includes('live reading');

      if (!isSensorEntry) {
        result.push(item);
        continue;
      }

      if (!statisticsInserted) {
        result.push({
          label: 'Machine Statistics',
          path: '/stats'
        });

        statisticsInserted = true;
      }
    }

    return result;
  });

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

  readonly lastSensorChangeText = computed(() => {
    const timestamp = this.lastSensorChange();

    if (!timestamp) return 'Waiting for data';

    return timestamp.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  });

  readonly wifiLevel = computed(() => {
    const level = this.store.status()?.wifi?.level;

    return level === 'good' || level === 'medium' || level === 'low'
      ? level
      : 'unknown';
  });

  readonly wifiText = computed(() => {
    switch (this.wifiLevel()) {
      case 'good': return 'Excellent';
      case 'medium': return 'Average';
      case 'low': return 'Weak';
      default: return 'No Signal';
    }
  });

  constructor() {
    const clockTimer = setInterval(() => {
      this.currentTime.set(new Date());
    }, 1000);

    this.destroyRef.onDestroy(() => {
      clearInterval(clockTimer);
    });

    effect(() => {
      const temperatures = this.store.machine()?.temps;

      if (temperatures == null || typeof temperatures !== 'object') {
        return;
      }

      const snapshot = JSON.stringify(temperatures);

      if (
        snapshot === '{}' ||
        snapshot === '[]' ||
        snapshot === this.previousTemperatureSnapshot
      ) {
        return;
      }

      this.previousTemperatureSnapshot = snapshot;
      this.lastSensorChange.set(new Date());
    });
  }

  /* Navigation */

  protected go(path: string): void {
    void this.router.navigateByUrl(path);
  }

  protected home(): void {
    this.go('/');
  }

  protected openWifi(): void {
    this.go('/wifi');
  }

  protected openMaintenance(): void {
    this.go('/maintenance');
  }

  /* Card icons and descriptions */

  protected iconFor(label: string): string {
    const value = label.toLowerCase();

    if (value.includes('statistic') || value === 'stats') return '📊';
    if (value.includes('wi-fi') || value.includes('wifi')) return '📶';
    if (value.includes('coffee')) return '☕';
    if (value.includes('milk')) return '🥛';
    if (value.includes('water')) return '💧';
    if (value.includes('factory')) return '⚙️';
    if (value.includes('maintenance')) return '🛠️';
    if (value.includes('general')) return '🔧';
    if (value.includes('sensor') || value.includes('live')) return '🌡️';
    if (value.includes('time')) return '🕒';
    if (value.includes('temp')) return '🌡️';
    if (value.includes('alarm')) return '🚨';
    if (value.includes('recipe')) return '📋';

    return '⚙️';
  }

  protected descriptionFor(label: string): string {
    const value = label.toLowerCase();

    if (value.includes('statistic') || value === 'stats') {
      return 'Dispensing counts and temperatures';
    }

    if (value.includes('sensor') || value.includes('live')) {
      return 'Monitor live machine readings';
    }

    if (value.includes('maintenance')) return 'Service and maintenance';
    if (value.includes('factory')) return 'Machine-level controls';
    if (value.includes('general')) return 'Display and system options';

    if (value.includes('wi-fi') || value.includes('wifi')) {
      return 'Network connection';
    }

    return 'Configure settings';
  }
}