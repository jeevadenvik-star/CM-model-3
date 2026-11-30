import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal
} from '@angular/core';
import { Router } from '@angular/router';
import { StoreService } from '../../core/store.service';

interface StatReading {
  key: string;
  label: string;
  value: unknown;
}

@Component({
  selector: 'app-stats',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="stats-page">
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

      <div class="stats-content">
        <div class="page-heading">
          <div class="heading-left">
            <span class="icon-tile" aria-hidden="true">📊</span>
            <div>
              <span class="eyebrow">MACHINE MONITORING</span>
              <h2>Machine Statistics</h2>
              <p>Monitor dispensing counts and live temperatures.</p>
            </div>
          </div>

          <span
            class="controller-badge"
            [class.online]="store.controllerOnline()"
            role="status">
            <span class="dot" aria-hidden="true"></span>
            {{ store.controllerOnline()
              ? 'CONTROLLER CONNECTED'
              : 'CONTROLLER DISCONNECTED' }}
          </span>
        </div>

        <section class="overview-grid" aria-label="Statistics overview">
          <article class="overview-card">
            <span class="icon-tile" aria-hidden="true">☕</span>
            <div>
              <span class="metric-label">Recorded Drink Types</span>
              <strong class="metric-value">{{ counts().length }}</strong>
            </div>
          </article>

          <article class="overview-card">
            <span class="icon-tile" aria-hidden="true">📈</span>
            <div>
              <span class="metric-label">Total Dispensing Count</span>
              <strong class="metric-value">{{ totalCount() ?? '—' }}</strong>
            </div>
          </article>

          <article class="overview-card">
            <span class="icon-tile" aria-hidden="true">🌡️</span>
            <div>
              <span class="metric-label">Temperature Readings</span>
              <strong class="metric-value">
                {{ availableTemperatures() }} <small>/ {{ temps().length }}</small>
              </strong>
            </div>
          </article>
        </section>

        <div class="stats-grid">
          <section class="panel" aria-labelledby="counts-title">
            <div class="card-heading">
              <div>
                <span class="eyebrow">DISPENSING MONITORING</span>
                <h3 id="counts-title">Drink Counts</h3>
              </div>
              <span class="icon-tile" aria-hidden="true">☕</span>
            </div>

            @if (counts().length > 0) {
              <dl class="reading-list">
                @for (item of counts(); track item.key) {
                  <div class="reading-row">
                    <dt>
                      <span class="reading-icon" aria-hidden="true">
                        {{ countIcon(item.key) }}
                      </span>
                      <span>{{ item.label }}</span>
                    </dt>
                    <dd>{{ displayValue(item.value) }}</dd>
                  </div>
                }
              </dl>
            } @else {
              <div class="empty-state">
                <strong>No count data available</strong>
                <p>Drink counts will appear when the controller reports them.</p>
              </div>
            }

            <div class="card-bottom">
              <span class="source-label">
                <span
                  class="source-dot"
                  [class.active]="store.controllerOnline()"
                  aria-hidden="true">
                </span>
                Controller data
              </span>
              <button type="button" (click)="resetCounts()">↻ Reset Counts</button>
            </div>
          </section>

          <section class="panel" aria-labelledby="temperatures-title">
            <div class="card-heading">
              <div>
                <span class="eyebrow">THERMAL MONITORING</span>
                <h3 id="temperatures-title">Live Temperatures</h3>
              </div>
              <span class="icon-tile" aria-hidden="true">🌡️</span>
            </div>

            @if (temps().length > 0) {
              <dl class="reading-list">
                @for (item of temps(); track item.key) {
                  <div class="reading-row">
                    <dt>
                      <span class="reading-icon" aria-hidden="true">
                        {{ temperatureIcon(item.key) }}
                      </span>
                      <span>{{ item.label }}</span>
                    </dt>

                    <dd>
                      {{ displayValue(item.value) }}
                      @if (hasValue(item.value)) {
                        <small>°C</small>
                      }
                    </dd>
                  </div>
                }
              </dl>
            } @else {
              <div class="empty-state">
                <strong>No temperature data available</strong>
                <p>Temperatures will appear when the controller sends readings.</p>
              </div>
            }

            <div class="card-bottom">
              <span class="source-label">
                <span
                  class="source-dot"
                  [class.active]="store.controllerOnline()"
                  aria-hidden="true">
                </span>
                Sensor readings
              </span>
              <span class="unit-badge">CELSIUS °C</span>
            </div>
          </section>
        </div>

        <section class="panel action-panel" aria-labelledby="management-title">
          <div class="heading-left">
            <span class="icon-tile" aria-hidden="true">⚙️</span>
            <div>
              <h3 id="management-title">Statistics Management</h3>
              <p>Enter your PIN to reset dispensing counts or open settings.</p>
            </div>
          </div>

          <div class="action-buttons">
            <button type="button" (click)="resetCounts()">↻ Reset Counts</button>
            <button type="button" (click)="openSettings()">⚙ Settings</button>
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

    .stats-page {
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

    .gemini-header, .overview-card, .panel, .reading-row, button {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: #fff;
      color: var(--ink);
      box-shadow: var(--raised);
    }

    h1, h2, h3, p, dl, dt, dd { margin: 0; }

    h1, h2, h3 {
      color: var(--ink);
      font-weight: 800;
      line-height: 1.18;
    }

    h2 { font-size: 23px; }
    h3 { font-size: 19px; }

    p {
      margin-top: 4px;
      color: var(--muted);
      overflow-wrap: anywhere;
    }

    button {
      min-width: 60px;
      min-height: 60px;
      padding: 8px 16px;
      font: inherit;
      font-weight: 750;
      line-height: 1.2;
      cursor: pointer;
      touch-action: manipulation;
    }

    @media (hover: hover) {
      button:hover {
        border-color: #616d78;
        background: var(--soft);
      }
    }

    button:active {
      transform: translateY(1px);
      box-shadow: 0 1px 0 #68727d;
    }

    button:focus-visible {
      outline: 3px solid #2565a0;
      outline-offset: 2px;
    }

    /* Header and clock */

    .gemini-header {
      flex: none;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      min-height: 62px;
      padding: 6px 12px;
    }

    .brand, .heading-left, .overview-card, .reading-row dt {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .icon-tile, .reading-icon {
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
      grid-column: 2;
      text-align: center;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .header-clock strong { font-size: 19px; }
    .header-clock span { color: var(--muted); font-size: 12px; }

    /* Scrollable statistics */

    .stats-content {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      padding: 4px 7px 14px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #8b969f transparent;
    }

    .page-heading, .card-heading, .card-bottom,
    .action-panel, .menu-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }

    .page-heading, .overview-grid, .stats-grid { margin-bottom: 14px; }
    .eyebrow { display: block; margin-bottom: 3px; }

    .controller-badge, .unit-badge {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 9px;
      border: 1px solid var(--line);
      border-radius: 16px;
      font-size: 11px;
      font-weight: 800;
      white-space: nowrap;
    }

    .controller-badge {
      color: #982e32;
      border-color: #e5bebf;
      background: #fff1f1;
    }

    .controller-badge.online {
      color: #175e39;
      border-color: #b4d4bd;
      background: #eef8f1;
    }

    .dot, .source-dot {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
    }

    .overview-grid, .stats-grid {
      display: grid;
      gap: 12px;
    }

    .overview-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }

    .overview-card {
      min-height: 74px;
      padding: 10px 12px;
    }

    .metric-label {
      display: block;
      color: var(--muted);
      font-size: 13px;
    }

    .metric-value {
      display: block;
      font-size: 24px;
      line-height: 1.25;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }

    .metric-value small, .reading-row small {
      color: var(--muted);
      font-size: 13px;
    }

    .panel {
      min-width: 0;
      padding: 14px;
    }

    .stats-grid > .panel {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .reading-list { display: grid; gap: 9px; }

    .reading-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 10px;
      min-height: 60px;
      padding: 8px 10px;
    }

    .reading-icon { width: 36px; height: 36px; font-size: 19px; }
    .reading-row dt { font-weight: 700; overflow-wrap: anywhere; }

    .reading-row dd {
      max-width: 15ch;
      font-size: 21px;
      font-weight: 800;
      text-align: right;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }

    .card-bottom {
      flex-wrap: wrap;
      margin-top: auto;
      padding-top: 12px;
      border-top: 1px solid var(--line);
    }

    .source-label {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      color: var(--muted);
      font-size: 13px;
    }

    .source-dot { background: #a7494d; }
    .source-dot.active { background: #237249; }
    .unit-badge { background: var(--soft); color: var(--muted); }

    .empty-state {
      flex: 1;
      display: grid;
      align-content: center;
      justify-items: center;
      min-height: 115px;
      padding: 14px;
      border: 1px dashed var(--line);
      border-radius: 10px;
      text-align: center;
    }

    .empty-state p { max-width: 32ch; }

    .action-buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      flex: none;
    }

    .menu-footer {
      flex: none;
      padding-top: 5px;
      border-top: 1px solid var(--line);
    }

    .menu-footer button { min-width: 115px; }

    @media (max-width: 850px) {
      .stats-grid { grid-template-columns: 1fr; }
      .action-panel { flex-wrap: wrap; }
    }

    @media (max-width: 650px) {
      .stats-page { padding: 6px; }
      .gemini-header { grid-template-columns: minmax(0, 1fr) auto; }
      .page-heading { flex-wrap: wrap; }
      .overview-grid { grid-template-columns: 1fr; }
      .overview-card { min-height: 62px; }
      .action-buttons { flex: 1 1 100%; }
      .action-buttons button { flex: 1; }
      .menu-footer button { min-width: 95px; }
    }

    @media (max-width: 440px) {
      .page-heading .icon-tile, .menu-footer > span { display: none; }
    }
  `]
})
export class Stats {
  protected readonly store = inject(StoreService);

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

  readonly counts = computed<StatReading[]>(() =>
    Object.entries(this.store.machine()?.counts ?? {}).map(([key, value]) => ({
      key,
      label: this.formatLabel(key),
      value
    }))
  );

  readonly temps = computed<StatReading[]>(() =>
    Object.entries(this.store.machine()?.temps ?? {}).map(([key, value]) => ({
      key,
      label: this.formatLabel(key),
      value
    }))
  );

  readonly totalCount = computed<number | null>(() => {
    let total: number | null = null;

    for (const { value } of this.counts()) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        total = (total ?? 0) + value;
      }
    }

    return total;
  });

  readonly availableTemperatures = computed(() =>
    this.temps().filter(item => this.hasValue(item.value)).length
  );

  constructor() {
    const clock = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(clock));
  }

  protected formatLabel(key: string): string {
    return key
      .replace(/[_-]/g, ' ')
      .replace(/\b\w/g, character => character.toUpperCase());
  }

  protected hasValue(value: unknown): boolean {
    return value !== null &&
      value !== undefined &&
      value !== '' &&
      (typeof value !== 'number' || Number.isFinite(value));
  }

  protected displayValue(value: unknown): string {
    if (!this.hasValue(value)) return '—';

    if (typeof value === 'number') {
      return String(Number(value.toFixed(2)));
    }

    return String(value);
  }

  protected countIcon(key: string): string {
    const label = key.toLowerCase();

    if (label.includes('black')) return '🫘';
    if (label.includes('milk')) return '🥛';
    if (label.includes('water')) return '💧';
    if (label.includes('coffee')) return '☕';

    return '📊';
  }

  protected temperatureIcon(key: string): string {
    const label = key.toLowerCase();

    if (label.includes('milk')) return '🥛';
    if (label.includes('water')) return '💧';
    if (label.includes('warmer')) return '♨️';

    if (label.includes('coffee') ||
      label.includes('gemini') ||
      label.includes('decoction')) {
      return '☕';
    }

    return '🌡️';
  }

  protected resetCounts(): void {
    void this.router.navigateByUrl('/pin/reset-counts');
  }

  protected openSettings(): void {
    void this.router.navigateByUrl('/pin/settings');
  }

  protected back(): void {
    void this.router.navigateByUrl('/settings');
  }

  protected home(): void {
    void this.router.navigateByUrl('/');
  }
}