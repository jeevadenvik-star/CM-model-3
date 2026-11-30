import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal
} from '@angular/core';
import { Router } from '@angular/router';

interface Sensor {
  name: string;
  icon: string;
  unit: string;
  description: string;
}

@Component({
  selector: 'app-live-sensors',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="sensor-screen">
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

      <div class="sensor-content">
        <div class="page-heading">
          <div class="heading-left">
            <span class="icon-tile" aria-hidden="true">📊</span>

            <div>
              <span class="eyebrow">MACHINE MONITORING</span>
              <h2>Live Sensor Readings</h2>
              <p>Monitor machine parameters and sensor activity.</p>
            </div>
          </div>

          <div class="controller-status">
            <span class="status-dot" aria-hidden="true"></span>
            <div>
              <span class="status-label">CONTROLLER STATUS</span>
              <strong>Waiting for data</strong>
            </div>
          </div>
        </div>

        <section aria-labelledby="overview-title">
          <div class="section-heading">
            <h3 id="overview-title">Sensor Overview</h3>
            <span class="data-badge">No live data</span>
          </div>

          <div class="sensor-grid">
            @for (sensor of sensors; track sensor.name) {
              <article class="sensor-card">
                <div class="card-heading">
                  <span class="icon-tile sensor-icon" aria-hidden="true">
                    {{ sensor.icon }}
                  </span>
                  <h4>{{ sensor.name }}</h4>
                </div>

                <div class="sensor-reading">
                  <strong aria-hidden="true">—</strong>
                  <span class="unit">{{ sensor.unit }}</span>
                </div>

                <p>{{ sensor.description }}</p>

                <div class="sensor-footer">
                  <span class="status-dot" aria-hidden="true"></span>
                  Awaiting data
                </div>
              </article>
            }
          </div>
        </section>

        <section class="graph-panel" aria-labelledby="graph-title">
          <div class="graph-header">
            <h3 id="graph-title">Sensor Trend Graph</h3>
          </div>

          <div class="graph-content">
            <div class="graph-axis" aria-hidden="true">
              @for (tick of graphTicks; track tick) {
                <span>{{ tick }}</span>
              }
            </div>

            <div class="graph-area">
              <div class="graph-lines" aria-hidden="true">
                @for (tick of graphTicks; track tick) {
                  <span></span>
                }
              </div>

              <div class="graph-empty">
                <strong>No sensor readings available</strong>
                <p>Trend history will appear here once the sensor feed is connected.</p>
              </div>
            </div>
          </div>

          <ul class="graph-legend" aria-label="Trend series">
            <li><span class="legend-dot temperature"></span>Temperature</li>
            <li><span class="legend-dot pressure"></span>Pressure</li>
            <li><span class="legend-dot flow"></span>Flow Rate</li>
          </ul>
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

    .sensor-screen {
      --ink: #20242a;
      --muted: #46515c;
      --edge: #828c96;
      --line: #c8cfd5;
      --soft: #f5f7f8;
      --waiting: #805000;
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

    .gemini-header, .controller-status, .sensor-card,
    .graph-panel, .menu-footer button {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: #fff;
      color: var(--ink);
      box-shadow: var(--raised);
    }

    h1, h2, h3, h4, p, ul {
      margin: 0;
    }

    h1, h2, h3, h4 {
      color: var(--ink);
      font-weight: 800;
      line-height: 1.18;
    }

    h2 { font-size: 23px; }
    h3 { font-size: 19px; }
    h4 { font-size: 15px; }

    p {
      color: var(--muted);
      font-size: 13px;
      overflow-wrap: anywhere;
    }

    /* Fixed header */

    .gemini-header {
      flex: none;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      min-height: 62px;
      padding: 6px 12px;
    }

    .brand, .heading-left, .card-heading {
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

    .brand-details > span, .eyebrow, .status-label, .menu-footer > span {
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

    /* Scrollable readings */

    .sensor-content {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      padding: 4px 7px 12px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #8b969f transparent;
    }

    .page-heading, .section-heading, .menu-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .page-heading { margin-bottom: 14px; }
    .section-heading { margin-bottom: 10px; }
    .page-heading p { margin-top: 4px; }

    .eyebrow {
      display: block;
      margin-bottom: 3px;
    }

    .controller-status {
      flex: none;
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 7px 12px;
    }

    .controller-status > div {
      display: grid;
      gap: 2px;
    }

    .controller-status strong {
      color: var(--waiting);
      font-size: 14px;
    }

    .status-dot, .legend-dot {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }

    .status-dot { background: #a46b18; }

    .data-badge {
      padding: 4px 9px;
      border: 1px solid #dac398;
      border-radius: 16px;
      background: #fff7e7;
      color: var(--waiting);
      font-size: 12px;
      font-weight: 750;
      white-space: nowrap;
    }

    .sensor-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }

    .sensor-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
      padding: 12px;
    }

    .sensor-icon {
      width: 36px;
      height: 36px;
      font-size: 19px;
    }

    .sensor-reading {
      display: flex;
      align-items: baseline;
      gap: 6px;
      font-variant-numeric: tabular-nums;
    }

    .sensor-reading strong {
      font-size: 28px;
      line-height: 1;
    }

    .unit {
      color: var(--muted);
      font-size: 14px;
      font-weight: 650;
    }

    .sensor-footer {
      display: flex;
      align-items: center;
      gap: 7px;
      margin-top: auto;
      padding-top: 7px;
      border-top: 1px solid var(--line);
      color: var(--waiting);
      font-size: 12px;
      font-weight: 700;
    }

    /* Trend graph empty state */

    .graph-panel {
      margin-top: 14px;
      padding: 13px;
    }

    .graph-header { margin-bottom: 10px; }

    .graph-content {
      display: grid;
      grid-template-columns: 28px minmax(0, 1fr);
      gap: 8px;
      min-height: 105px;
    }

    .graph-axis, .graph-lines {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .graph-axis {
      color: var(--muted);
      font-size: 11px;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    .graph-area {
      position: relative;
      display: grid;
      place-items: center;
      min-width: 0;
      padding: 10px;
      border-left: 1px solid var(--line);
    }

    .graph-lines {
      position: absolute;
      inset: 7px 0;
      pointer-events: none;
    }

    .graph-lines span { border-top: 1px dashed var(--line); }

    .graph-empty {
      position: relative;
      max-width: 100%;
      padding: 6px 12px;
      background: #fff;
      text-align: center;
    }

    .graph-empty p { margin-top: 3px; }

    .graph-legend {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      gap: 6px 20px;
      margin-top: 9px;
      padding: 0;
      list-style: none;
      color: var(--muted);
      font-size: 12px;
    }

    .graph-legend li {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .temperature { background: #a45320; }
    .pressure { background: #286a9d; }
    .flow { background: #27774c; }

    /* Fixed navigation */

    .menu-footer {
      flex: none;
      padding-top: 5px;
      border-top: 1px solid var(--line);
    }

    .menu-footer button {
      min-width: 115px;
      min-height: 60px;
      padding: 8px 16px;
      font: inherit;
      font-weight: 750;
      cursor: pointer;
      touch-action: manipulation;
    }

    @media (hover: hover) {
      .menu-footer button:hover {
        border-color: #616d78;
        background: var(--soft);
      }
    }

    .menu-footer button:active {
      transform: translateY(1px);
      box-shadow: 0 1px 0 #68727d;
    }

    .menu-footer button:focus-visible {
      outline: 3px solid #2565a0;
      outline-offset: 2px;
    }

    @media (max-width: 850px) {
      .sensor-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 600px) {
      .sensor-screen { padding: 6px; }
      .gemini-header { grid-template-columns: minmax(0, 1fr) auto; }
      .page-heading { flex-wrap: wrap; }
      .heading-left > .icon-tile { display: none; }
      .menu-footer button { min-width: 95px; }
    }

    @media (max-width: 440px) {
      .sensor-grid { grid-template-columns: 1fr; }
      .menu-footer > span { display: none; }
    }
  `]
})
export class LiveSensors {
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

  readonly graphTicks = [100, 75, 50, 25, 0];

  readonly sensors: readonly Sensor[] = [
    {
      name: 'Boiler Temperature',
      icon: '🌡️',
      unit: '°C',
      description: 'Boiler temperature reading'
    },
    {
      name: 'Water Level',
      icon: '💧',
      unit: '%',
      description: 'Water tank level'
    },
    {
      name: 'Pump Pressure',
      icon: '⚙️',
      unit: 'bar',
      description: 'Water pump pressure'
    },
    {
      name: 'Flow Rate',
      icon: '📊',
      unit: 'ml/s',
      description: 'Water flow measurement'
    }
  ];

  constructor() {
    const clock = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(clock));
  }

  back(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}