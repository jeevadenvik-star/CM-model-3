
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

      <!-- GEMINI SHARED HEADER -->
      <header class="gemini-header">

        <div class="gemini-brand">
          <div class="gemini-brand-icon">☕</div>

          <div class="gemini-brand-details">
            <h1>GEMINI</h1>
            <span>AUTOMATIC COFFEE MACHINE</span>
          </div>
        </div>

        <div class="gemini-header-center">
          <div class="gemini-clock">
            {{ timeText() }}
          </div>

          <div class="gemini-date">
            {{ dateText() }}
          </div>
        </div>

        <div class="gemini-header-right"></div>
      </header>

      <!-- SCROLLABLE CONTENT -->
      <div class="sensor-scroll">

        <!-- PAGE HEADING -->
        <div class="page-heading">

          <div class="heading-left">

            <div class="heading-icon">📊</div>

            <div>
              <span class="eyebrow">
                MACHINE MONITORING
              </span>

              <h2>Live Sensor Readings</h2>

              <p>
                Monitor machine parameters and sensor activity
              </p>
            </div>

          </div>

          <div class="connection-status">
            <span class="status-dot"></span>

            <div>
              <span>CONTROLLER STATUS</span>
              <strong>WAITING FOR DATA</strong>
            </div>
          </div>

        </div>

        <!-- SENSOR OVERVIEW HEADING -->
        <div class="section-heading">

          <div>
            <span class="section-eyebrow">
              LIVE PARAMETERS
            </span>

            <h2>Sensor Overview</h2>
          </div>

          <span class="data-badge">
            <span class="small-dot"></span>
            NO LIVE DATA
          </span>

        </div>

        <!-- SENSOR CARDS -->
        <section class="sensor-grid">

          @for (sensor of sensors; track sensor.name) {

            <article class="sensor-card">

              <div class="sensor-top">

                <div class="sensor-icon">
                  {{ sensor.icon }}
                </div>

                <span class="sensor-indicator"></span>

              </div>

              <div class="sensor-name">
                {{ sensor.name }}
              </div>

              <div class="sensor-reading">
                --

                <span>
                  {{ sensor.unit }}
                </span>
              </div>

              <div class="sensor-description">
                {{ sensor.description }}
              </div>

              <div class="sensor-footer">
                <span>AWAITING DATA</span>
                <span class="offline-dot"></span>
              </div>

            </article>

          }

        </section>

        <!-- GRAPH PANEL -->
        <section class="graph-panel">

          <div class="graph-header">

            <div>
              <span class="section-eyebrow">
                PERFORMANCE MONITORING
              </span>

              <h2>Sensor Trend Graph</h2>
            </div>

            <span class="graph-period">
              REAL-TIME
            </span>

          </div>

          <div class="graph-content">

            <!-- Y AXIS -->
            <div class="graph-y-axis">
              <span>100</span>
              <span>75</span>
              <span>50</span>
              <span>25</span>
              <span>0</span>
            </div>

            <!-- EMPTY GRAPH -->
            <div class="graph-area">

              <div class="graph-lines">
                <div></div>
                <div></div>
                <div></div>
                <div></div>
                <div></div>
              </div>

              <div class="graph-empty">

                <div class="graph-empty-icon">
                  📈
                </div>

                <strong>
                  No sensor readings available
                </strong>

                <span>
                  Graph data will appear after
                  live sensor integration
                </span>

              </div>

            </div>

          </div>

          <!-- GRAPH LEGEND -->
          <div class="graph-legend">

            <span>
              <i class="legend-temp"></i>
              Temperature
            </span>

            <span>
              <i class="legend-pressure"></i>
              Pressure
            </span>

            <span>
              <i class="legend-flow"></i>
              Flow Rate
            </span>

          </div>

        </section>

      </div>

      <!-- FIXED BOTTOM FOOTER -->
      <footer class="menu-footer">

        <button
          class="footer-button"
          type="button"
          (click)="back()">

          <span class="footer-icon">←</span>
          Back

        </button>

        <span class="footer-brand">
          GEMINI <span>•</span> COFFEE SYSTEM
        </span>

        <button
          class="footer-button"
          type="button"
          (click)="home()">

          <span class="footer-icon">⌂</span>
          Home

        </button>

      </footer>

    </main>
  `,

  styles: [`

    /* ===========================================
       GEMINI AUTOMATIC COFFEE MACHINE
       LIVE SENSOR READINGS
       MADRAS COFFEE GLASS THEME
       DESIGNED FOR 1024 x 600 TOUCH DISPLAY
    =========================================== */

    :host {
      display: block;
      position: fixed;
      inset: 0;

      width: 100vw;
      height: 100dvh;

      min-width: 0;
      min-height: 0;

      overflow: hidden;
    }

    .sensor-screen,
    .sensor-screen *,
    .sensor-screen *::before,
    .sensor-screen *::after {
      box-sizing: border-box;
    }

    /* ===========================================
       FULL SCREEN WITH COFFEE BACKGROUND
    =========================================== */

    .sensor-screen {
      --coffee-dark: #29170f;
      --coffee-deep: #1b100b;
      --coffee-medium: #543322;
      --coffee-light: #805638;
      --coffee-orange: #d58b4d;
      --coffee-gold: #e4a66c;

      --cream: #fff8ef;
      --cream-muted: #d8bda5;
      --muted: #bca58f;

      position: relative;
      isolation: isolate;

      width: 100%;
      height: 100%;

      min-width: 0;
      min-height: 0;

      display: flex;
      flex-direction: column;
      gap: 12px;

      padding: 9px 12px 8px;

      overflow: hidden;

      color: var(--cream);
      background: #21150f;

      font-family: "Segoe UI", Arial, sans-serif;
    }

    /* COFFEE PHOTOGRAPH */

    .sensor-screen::before {
      content: "";

      position: absolute;
      inset: -15px;
      z-index: 0;

      background-image:
        url('/assets/Coffe_Machine-BG.png?v=2');

      background-position: center center;
      background-size: cover;
      background-repeat: no-repeat;

      filter: blur(2px);
      transform: scale(1.025);

      pointer-events: none;
    }

    /* DARK TRANSLUCENT OVERLAY */

    .sensor-screen::after {
      content: "";

      position: absolute;
      inset: 0;
      z-index: 0;

      background: linear-gradient(
        120deg,
        rgba(25,14,9,.45),
        rgba(36,19,11,.34) 48%,
        rgba(25,14,9,.53)
      );

      pointer-events: none;
    }

    /* FOREGROUND CONTENT */

    .sensor-screen > * {
      position: relative;
      z-index: 1;
    }

    button {
      font-family: inherit;
      cursor: pointer;
      touch-action: manipulation;
    }

    button:active {
      transform: scale(.97);
    }

    button:focus-visible {
      outline: 2px solid #ffd09f;
      outline-offset: 2px;
    }

    /* ===========================================
       SHARED GEMINI HEADER
    =========================================== */

    .gemini-header {
      width: 100%;
      height: 56px;
      min-height: 56px;

      flex-shrink: 0;

      display: grid;

      grid-template-columns:
        minmax(0,1fr)
        auto
        minmax(0,1fr);

      align-items: center;
      gap: 7px;

      padding: 5px 9px;

      border: 1px solid rgba(228,166,108,.53);
      border-radius: 12px;

      background: linear-gradient(
        110deg,
        rgba(96,57,35,.56),
        rgba(37,22,14,.47)
      );

      backdrop-filter: blur(12px) saturate(140%);
      -webkit-backdrop-filter: blur(12px) saturate(140%);

      box-shadow:
        0 4px 18px rgba(0,0,0,.25),
        inset 0 1px 0 rgba(255,255,255,.13);
    }

    /* BRAND */

    .gemini-brand {
      grid-column: 1;
      justify-self: start;

      display: flex;
      align-items: center;
      gap: 10px;

      min-width: 0;
    }

    .gemini-brand-icon {
      width: 38px;
      height: 38px;

      flex-shrink: 0;

      display: grid;
      place-items: center;

      border-radius: 10px;

      background: linear-gradient(
        145deg,
        #e4a66c,
        #a96534
      );

      font-size: 21px;

      box-shadow:
        inset 0 1px 2px rgba(255,255,255,.3),
        0 3px 7px rgba(0,0,0,.3);
    }

    .gemini-brand-details {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .gemini-brand-details h1 {
      margin: 0;

      color: #fff8ef;

      font-size: 17px;
      font-weight: 900;
      letter-spacing: 1.6px;
      line-height: 1;
    }

    .gemini-brand-details span {
      color: #d8bda5;

      font-size: 7px;
      font-weight: 700;
      letter-spacing: 1px;

      white-space: nowrap;
    }

    /* CENTER CLOCK */

    .gemini-header-center {
      grid-column: 2;
      justify-self: center;

      display: flex;
      flex-direction: column;

      align-items: center;
      justify-content: center;

      gap: 3px;

      min-width: 0;

      text-align: center;
      white-space: nowrap;
    }

    .gemini-clock {
      color: #fff8ef;

      font-size: 16px;
      font-weight: 800;
      letter-spacing: .5px;
      line-height: 1.1;

      font-variant-numeric: tabular-nums;
    }

    .gemini-date {
      color: #bca58f;

      font-size: 8px;
      font-weight: 600;
    }

    .gemini-header-right {
      grid-column: 3;
      min-width: 0;
    }

    /* ===========================================
       SCROLLABLE CONTENT
    =========================================== */

    .sensor-scroll {
      flex: 1;

      min-height: 0;
      min-width: 0;

      display: flex;
      flex-direction: column;

      gap: 13px;

      overflow-x: hidden;
      overflow-y: auto;

      padding: 2px 3px 12px;

      scrollbar-width: thin;
      scrollbar-color: #805638 #21140e;
    }

    .sensor-scroll::-webkit-scrollbar {
      width: 7px;
    }

    .sensor-scroll::-webkit-scrollbar-thumb {
      background: #805638;
      border-radius: 10px;
    }

    /* ===========================================
       PAGE HEADING
    =========================================== */

    .page-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;

      gap: 12px;

      margin: 3px 0 0;

      flex-shrink: 0;
    }

    .heading-left {
      display: flex;
      align-items: center;

      gap: 12px;
      min-width: 0;
    }

    .heading-icon {
      width: 45px;
      height: 45px;

      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.53);
      border-radius: 12px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      font-size: 22px;
    }

    .eyebrow,
    .section-eyebrow {
      display: block;
      margin-bottom: 5px;

      color: #e4a66c;

      font-size: 9px;
      font-weight: 800;
      letter-spacing: 1.4px;
    }

    .page-heading h2 {
      margin: 0 0 4px;

      color: #fff8ef;

      font-size: 21px;
      font-weight: 800;
    }

    .page-heading p {
      margin: 0;

      color: #dfc3a9;
      font-size: 11px;
    }

    /* ===========================================
       CONTROLLER STATUS
    =========================================== */

    .connection-status {
      display: flex;
      align-items: center;

      gap: 9px;

      flex-shrink: 0;

      padding: 9px 13px;

      border: 1px solid rgba(228,166,108,.48);
      border-radius: 11px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.56),
        rgba(43,27,18,.52)
      );

      backdrop-filter: blur(9px);
      -webkit-backdrop-filter: blur(9px);

      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.07);
    }

    .connection-status > div {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .connection-status div span {
      color: #e3c8ad;

      font-size: 8px;
      font-weight: 700;
      letter-spacing: .7px;
    }

    .connection-status strong {
      color: #e4a66c;

      font-size: 10px;
      font-weight: 800;
    }

    .status-dot {
      width: 9px;
      height: 9px;

      flex-shrink: 0;

      border-radius: 50%;
      background: #e4a66c;
    }

    /* ===========================================
       SENSOR SECTION HEADING
    =========================================== */

    .section-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;

      gap: 12px;

      flex-shrink: 0;
    }

    .section-heading h2 {
      margin: 0;

      color: #fff8ef;

      font-size: 17px;
      font-weight: 800;
    }

    .data-badge {
      display: flex;
      align-items: center;

      gap: 7px;

      padding: 8px 12px;

      border: 1px solid rgba(228,166,108,.48);
      border-radius: 20px;

      background: rgba(84,51,34,.45);

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #e5bd99;

      font-size: 9px;
      font-weight: 800;

      white-space: nowrap;
    }

    .small-dot {
      width: 7px;
      height: 7px;

      border-radius: 50%;
      background: #e6a65d;
    }

    /* ===========================================
       SENSOR GRID
    =========================================== */

    .sensor-grid {
      display: grid;

      grid-template-columns:
        repeat(4,minmax(0,1fr));

      gap: 12px;

      flex-shrink: 0;
    }

    /* GLASS SENSOR CARD */

    .sensor-card {
      min-width: 0;
      min-height: 155px;

      padding: 13px;

      display: flex;
      flex-direction: column;

      gap: 7px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 14px;

      background: linear-gradient(
        145deg,
        rgba(101,60,38,.62),
        rgba(38,22,15,.54)
      );

      backdrop-filter: blur(10px) saturate(135%);
      -webkit-backdrop-filter: blur(10px) saturate(135%);

      box-shadow:
        0 5px 16px rgba(0,0,0,.27),
        inset 0 1px 0 rgba(255,255,255,.09);
    }

    .sensor-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .sensor-icon {
      width: 37px;
      height: 37px;

      display: grid;
      place-items: center;

      border: 1px solid rgba(255,255,255,.2);
      border-radius: 10px;

      background: rgba(255,255,255,.12);

      font-size: 20px;
    }

    .sensor-indicator {
      width: 8px;
      height: 8px;

      border-radius: 50%;
      background: #e6a65d;
    }

    .sensor-name {
      color: #e5c6a9;

      font-size: 12px;
      font-weight: 700;
    }

    .sensor-reading {
      color: #fff8ef;

      font-size: 26px;
      font-weight: 800;
      line-height: 1;
    }

    .sensor-reading span {
      color: #d8bda5;

      font-size: 11px;
      font-weight: 600;
    }

    .sensor-description {
      color: #e0c8b0;

      font-size: 10px;
      line-height: 1.3;
    }

    .sensor-footer {
      margin-top: auto;
      padding-top: 9px;

      display: flex;
      align-items: center;
      justify-content: space-between;

      border-top:
        1px solid rgba(228,166,108,.25);

      color: #e0c8b0;

      font-size: 9px;
      font-weight: 800;
      letter-spacing: .5px;
    }

    .offline-dot {
      width: 7px;
      height: 7px;

      border-radius: 50%;
      background: #e6a65d;
    }

    /* ===========================================
       FROSTED GRAPH PANEL
    =========================================== */

    .graph-panel {
      flex: 1;
      min-height: 190px;

      padding: 15px;

      display: flex;
      flex-direction: column;

      gap: 12px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 14px;

      background: linear-gradient(
        145deg,
        rgba(101,60,38,.62),
        rgba(38,22,15,.54)
      );

      backdrop-filter: blur(10px) saturate(135%);
      -webkit-backdrop-filter: blur(10px) saturate(135%);

      box-shadow:
        0 5px 16px rgba(0,0,0,.27),
        inset 0 1px 0 rgba(255,255,255,.09);
    }

    .graph-header {
      display: flex;
      align-items: center;
      justify-content: space-between;

      gap: 12px;

      flex-shrink: 0;
    }

    .graph-header h2 {
      margin: 0;

      color: #fff8ef;

      font-size: 16px;
      font-weight: 800;
    }

    .graph-period {
      padding: 7px 12px;

      border: 1px solid rgba(228,166,108,.48);
      border-radius: 20px;

      background: rgba(84,51,34,.42);

      color: #e5bd99;

      font-size: 9px;
      font-weight: 800;
    }

    .graph-content {
      flex: 1;
      min-height: 95px;

      display: flex;
      gap: 10px;
    }

    .graph-y-axis {
      width: 25px;

      flex-shrink: 0;

      display: flex;
      flex-direction: column;
      justify-content: space-between;

      color: #e0c8b0;
      font-size: 9px;
    }

    .graph-area {
      position: relative;

      flex: 1;
      min-width: 0;
    }

    .graph-lines {
      position: absolute;
      inset: 0;

      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .graph-lines div {
      border-top:
        1px dashed rgba(255,255,255,.19);
    }

    .graph-empty {
      position: absolute;
      inset: 0;

      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;

      gap: 6px;

      text-align: center;
    }

    .graph-empty-icon {
      font-size: 25px;
      opacity: .85;
    }

    .graph-empty strong {
      color: #f4d6b7;
      font-size: 12px;
    }

    .graph-empty span {
      color: #e0c8b0;
      font-size: 10px;
    }

    /* ===========================================
       GRAPH LEGEND
    =========================================== */

    .graph-legend {
      display: flex;
      align-items: center;
      justify-content: center;

      flex-wrap: wrap;

      gap: 22px;

      flex-shrink: 0;

      color: #e0c8b0;
      font-size: 10px;
    }

    .graph-legend span {
      display: flex;
      align-items: center;
      gap: 7px;
    }

    .graph-legend i {
      width: 9px;
      height: 9px;

      display: inline-block;
      border-radius: 50%;
    }

    .legend-temp {
      background: #e5a66c;
    }

    .legend-pressure {
      background: #65b5d6;
    }

    .legend-flow {
      background: #75c99b;
    }

    /* ===========================================
       FROSTED FOOTER
    =========================================== */

    .menu-footer {
      min-height: 54px;
      flex-shrink: 0;

      display: flex;
      align-items: center;
      justify-content: space-between;

      padding-top: 9px;

      border-top:
        1px solid rgba(228,166,108,.3);
    }

    .footer-button {
      min-width: 135px;
      min-height: 48px;
      padding: 0 17px;

      display: flex;
      align-items: center;
      justify-content: center;

      gap: 9px;

      border: 1px solid rgba(228,166,108,.58);
      border-radius: 12px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #fff8ef;

      font-size: 13px;
      font-weight: 800;

      box-shadow:
        0 3px 8px rgba(0,0,0,.2);
    }

    .footer-button:hover {
      border-color: #e4a66c;
      background: rgba(128,86,56,.85);
    }

    .footer-icon {
      font-size: 21px;
    }

    .footer-brand {
      color: #e0b894;

      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1.4px;

      text-shadow:
        0 1px 3px rgba(0,0,0,.6);
    }

    .footer-brand span {
      color: #d58b4d;
    }

    /* ===========================================
       RESPONSIVE LAYOUT
    =========================================== */

    @media (max-width: 850px) {

      .sensor-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }

      .sensor-card {
        min-height: 140px;
      }
    }

    @media (max-width: 650px) {

      .sensor-screen {
        padding: 8px;
        gap: 9px;
      }

      .gemini-header {
        gap: 4px;
        padding: 5px;
      }

      .gemini-brand {
        gap: 5px;
      }

      .gemini-brand-icon {
        width: 32px;
        height: 32px;
      }

      .gemini-brand-details h1 {
        font-size: 13px;
      }

      .gemini-brand-details span {
        font-size: 5px;
        letter-spacing: .5px;
      }

      .gemini-clock {
        font-size: 12px;
      }

      .gemini-date {
        font-size: 7px;
      }

      .page-heading h2 {
        font-size: 17px;
      }

      .page-heading p {
        font-size: 9px;
      }

      .heading-icon {
        width: 37px;
        height: 37px;
      }

      .connection-status {
        padding: 7px;
      }

      .connection-status strong {
        font-size: 8px;
      }

      .graph-legend {
        gap: 10px;
      }

      .footer-button {
        min-width: 100px;
        min-height: 43px;
      }

      .footer-brand {
        font-size: 8px;
        letter-spacing: .8px;
      }
    }

    @media (max-width: 420px) {

      .page-heading {
        flex-wrap: wrap;
      }

      .connection-status {
        width: 100%;
      }

      .sensor-grid {
        grid-template-columns: 1fr;
      }

      .footer-brand {
        display: none;
      }
    }

    @media (max-height: 650px) {

      .sensor-screen {
        gap: 9px;
      }

      .sensor-scroll {
        gap: 9px;
      }

      .sensor-card {
        min-height: 125px;
      }

      .graph-panel {
        padding: 11px;
        min-height: 170px;
      }

      .menu-footer {
        min-height: 48px;
      }

      .footer-button {
        min-height: 40px;
      }
    }

  `]
})
export class LiveSensors {

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /* LIVE CLOCK */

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

  constructor() {
    const clock = setInterval(() => {
      this.currentTime.set(new Date());
    }, 1000);

    this.destroyRef.onDestroy(() => {
      clearInterval(clock);
    });
  }

  /* SENSOR DEFINITIONS */

  readonly sensors: Sensor[] = [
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

  /* NAVIGATION */

  back(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}
