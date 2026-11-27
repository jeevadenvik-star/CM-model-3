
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
    <section class="menu-screen">

      <!-- GEMINI SHARED HEADER -->
      <header class="gemini-header">

        <!-- BRAND -->
        <div class="gemini-brand">

          <div class="gemini-brand-icon">☕</div>

          <div class="gemini-brand-details">
            <h1>GEMINI</h1>
            <span>AUTOMATIC COFFEE MACHINE</span>
          </div>

        </div>

        <!-- CENTER CLOCK -->
        <div class="gemini-header-center">
          <div class="gemini-clock">
            {{ timeText() }}
          </div>

          <div class="gemini-date">
            {{ dateText() }}
          </div>
        </div>

        <!-- HEADER ACTIONS -->
        <div class="gemini-header-right">

          <!-- CONTROLLER STATUS -->
          <div
            class="gemini-machine-status"
            [class.status-online]="store.controllerOnline()"
            [class.status-offline]="!store.controllerOnline()">

            <span class="gemini-status-dot"></span>

            {{
              store.controllerOnline()
                ? 'CONNECTED'
                : 'DISCONNECTED'
            }}

          </div>

          <!-- WI-FI -->
          <button
            class="gemini-wifi-button"
            [class.wifi-low]="wifiLevel() === 'low'"
            [class.wifi-medium]="wifiLevel() === 'medium'"
            [class.wifi-good]="wifiLevel() === 'good'"
            [class.wifi-unknown]="wifiLevel() === 'unknown'"
            type="button"
            (click)="openWifi()">

            <svg
              class="gemini-wifi-icon"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true">

              <path
                d="M2 8.5C7.5 3.5 16.5 3.5 22 8.5"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round" />

              <path
                d="M5.5 12C9 8.8 15 8.8 18.5 12"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round" />

              <path
                d="M9 15.5C10.7 14 13.3 14 15 15.5"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round" />

              <circle
                cx="12"
                cy="19"
                r="1.5"
                fill="currentColor" />

            </svg>

            <span class="gemini-wifi-details">

              <strong>WI-FI</strong>

              <small>
                {{
                  wifiLevel() === 'good' ? 'Excellent' :
                  wifiLevel() === 'medium' ? 'Average' :
                  wifiLevel() === 'low' ? 'Weak' :
                  'No Signal'
                }}
              </small>

            </span>

            <span class="gemini-wifi-indicator"></span>

          </button>

          <!-- MAINTENANCE -->
          <button
            class="gemini-maintenance-button"
            type="button"
            (click)="openMaintenance()">

            <span class="gemini-maintenance-icon">
              🛠
            </span>

            <span class="maintenance-details">
              <strong>MAINTENANCE</strong>
              <small>Operator access</small>
            </span>

          </button>

        </div>

      </header>

      <!-- MENU CONTENT -->
      <main class="menu-content">

        <!-- SECTION HEADING -->
        <div class="section-heading">

          <div>

            <span class="section-eyebrow">
              CONFIGURATION
            </span>

            <h2>{{ title() }}</h2>

          </div>

          <div class="section-heading-right">

            <!-- SENSOR UPDATE INDICATOR -->
            <div
              class="sensor-update"
              [class.has-data]="lastSensorChange() !== null"
              aria-live="polite">

              <span class="sensor-update-icon">
                ◷
              </span>

              <div class="sensor-update-details">

                <span class="sensor-update-label">
                  LAST SENSOR UPDATE
                </span>

                <strong class="sensor-update-time">
                  {{ lastSensorChangeText() }}
                </strong>

              </div>

              <span
                class="sensor-update-dot"
                [class.active]="lastSensorChange() !== null">
              </span>

            </div>

            <!-- OPTIONS COUNT -->
            <span class="item-count">
              {{ menuItems().length }} OPTIONS
            </span>

          </div>

        </div>

        <!-- SETTINGS CARDS -->
        <div class="menu-grid">

          @for (item of menuItems(); track item.path) {

            <button
              class="menu-card"
              type="button"
              (click)="go(item.path)">

              <div class="card-icon">
                {{ iconFor(item.label) }}
              </div>

              <div class="card-details">

                <strong>
                  {{ item.label }}
                </strong>

                <span>
                  {{ descriptionFor(item.label) }}
                </span>

              </div>

              <span class="card-arrow">›</span>

            </button>

          }

        </div>

      </main>

      <!-- FOOTER -->
      <footer class="menu-footer">

        <button
          class="footer-button"
          type="button"
          (click)="go(back())">

          <span class="footer-icon">←</span>
          Back

        </button>

        <span class="footer-brand">
          GEMINI <span>•</span> COFFEE SYSTEM
        </span>

        <button
          class="footer-button home-button"
          type="button"
          (click)="home()">

          <span class="footer-icon">⌂</span>
          Home

        </button>

      </footer>

    </section>
  `,

  styles: [`

    /* ==========================================
       GEMINI SETTINGS MENU
       MADRAS COFFEE GLASS THEME
       1024 x 600 KIOSK
    ========================================== */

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

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    /* ==========================================
       MAIN SCREEN
    ========================================== */

    .menu-screen {
      --coffee-dark: #29170f;
      --coffee-deep: #1b100b;
      --coffee-medium: #543322;
      --coffee-light: #805638;
      --coffee-orange: #d58b4d;
      --coffee-gold: #e4a66c;

      --cream: #fff8ef;
      --muted: #bca58f;

      position: relative;
      isolation: isolate;

      width: 100%;
      height: 100%;

      min-width: 0;
      min-height: 0;

      padding: 9px 12px 8px;

      display: flex;
      flex-direction: column;
      gap: 13px;

      overflow: hidden;

      color: var(--cream);
      background: #21150f;

      font-family: "Segoe UI", Arial, sans-serif;
    }

    /* COFFEE PHOTO */

    .menu-screen::before {
      content: "";

      position: absolute;
      inset: -15px;
      z-index: 0;

      background-image:
        url('/assets/Coffe_Machine-BG.png');

      background-position: center;
      background-size: cover;
      background-repeat: no-repeat;

      filter: blur(2px);
      transform: scale(1.025);

      pointer-events: none;
    }

    /* BROWN PHOTO TINT */

    .menu-screen::after {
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

    .menu-screen > * {
      position: relative;
      z-index: 1;
    }

    button {
      font-family: inherit;
      touch-action: manipulation;
    }

    button:focus-visible {
      outline: 2px solid #f1c18e;
      outline-offset: 3px;
    }

    /* ==========================================
       SHARED HEADER
    ========================================== */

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

      font-size: 21px;

      background: linear-gradient(
        145deg,
        #e4a66c,
        #a96534
      );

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

    /* HEADER RIGHT */

    .gemini-header-right {
      grid-column: 3;
      justify-self: end;

      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 5px;

      flex-shrink: 0;
      flex-wrap: nowrap;

      min-width: 0;
    }

    /* STATUS */

    .gemini-machine-status {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;

      padding: 6px 7px;

      border-radius: 8px;

      font-size: 8px;
      font-weight: 800;
      letter-spacing: .4px;

      white-space: nowrap;

      background: rgba(17,11,7,.47);
      border: 1px solid rgba(255,255,255,.15);

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .status-online {
      color: #80e7a8;
    }

    .status-offline {
      color: #ff938c;
    }

    .gemini-status-dot {
      width: 7px;
      height: 7px;
      flex-shrink: 0;

      border-radius: 50%;
      background: currentColor;
    }

    .status-online .gemini-status-dot {
      box-shadow: 0 0 7px #55d68b;
    }

    .status-offline .gemini-status-dot {
      box-shadow: 0 0 7px #ff5b50;
    }

    /* ==========================================
       HEADER BUTTONS
    ========================================== */

    .gemini-wifi-button,
    .gemini-maintenance-button {
      min-height: 44px;
      height: 44px;

      padding: 5px 8px;

      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;

      border: 1px solid rgba(228,166,108,.75);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #fff8ef;

      font-size: 10px;
      font-weight: 700;
      white-space: nowrap;

      cursor: pointer;

      box-shadow: 0 3px 8px rgba(0,0,0,.3);

      transition:
        background .2s ease,
        border-color .2s ease,
        transform .2s ease;
    }

    .gemini-wifi-button:hover,
    .gemini-maintenance-button:hover {
      background: linear-gradient(
        135deg,
        rgba(173,108,62,.85),
        rgba(96,55,34,.78)
      );

      border-color: #e4a66c;
    }

    .gemini-wifi-button:active,
    .gemini-maintenance-button:active {
      transform: scale(.97);
    }

    /* WI-FI ICON */

    .gemini-wifi-icon {
      width: 21px;
      height: 21px;

      display: block;
      flex-shrink: 0;
    }

    .gemini-wifi-details,
    .maintenance-details {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;

      text-align: left;
    }

    .gemini-wifi-details strong,
    .maintenance-details strong {
      color: #fff8ef;

      font-size: 10px;
      font-weight: 800;
    }

    .gemini-wifi-details small,
    .maintenance-details small {
      color: #d8bda5;

      font-size: 9px;
      font-weight: 500;
    }

    .wifi-good .gemini-wifi-icon {
      color: #55d68b;
    }

    .wifi-medium .gemini-wifi-icon {
      color: #ffad45;
    }

    .wifi-low .gemini-wifi-icon {
      color: #ff5b50;
    }

    .wifi-unknown .gemini-wifi-icon {
      color: #aaa;
    }

    .gemini-wifi-indicator {
      width: 7px;
      height: 7px;
      flex-shrink: 0;

      border-radius: 50%;
      background: #aaa;
    }

    .wifi-good .gemini-wifi-indicator {
      background: #55d68b;
      box-shadow: 0 0 6px #55d68b;
    }

    .wifi-medium .gemini-wifi-indicator {
      background: #ffad45;
    }

    .wifi-low .gemini-wifi-indicator {
      background: #ff5b50;
    }

    .gemini-maintenance-icon {
      font-size: 19px;
      flex-shrink: 0;
    }

    /* ==========================================
       MENU CONTENT
    ========================================== */

    .menu-content {
      flex: 1;

      min-height: 0;
      min-width: 0;

      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .section-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;

      flex-shrink: 0;
    }

    .section-eyebrow {
      color: #d58b4d;

      font-size: 10px;
      font-weight: 850;
      letter-spacing: 1.5px;
    }

    .section-heading h2 {
      margin: 4px 0 0;

      color: #fff6eb;

      font-size: 21px;
      font-weight: 800;
    }

    .section-heading-right {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 9px;

      flex-wrap: nowrap;
    }

    /* ==========================================
       SENSOR UPDATE INDICATOR
    ========================================== */

    .sensor-update {
      min-height: 39px;
      padding: 5px 12px;

      display: inline-flex;
      align-items: center;
      gap: 8px;

      border: 1px solid rgba(228,166,108,.45);
      border-radius: 10px;

      background: rgba(84,51,34,.48);

      backdrop-filter: blur(9px);
      -webkit-backdrop-filter: blur(9px);

      color: #d8bda5;

      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.07);
    }

    .sensor-update-icon {
      color: #e4a66c;
      font-size: 19px;
      line-height: 1;
    }

    .sensor-update-details {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .sensor-update-label {
      color: #e5cab0;

      font-size: 8px;
      font-weight: 800;
      letter-spacing: .6px;

      white-space: nowrap;
    }

    .sensor-update-time {
      color: #fff8ef;

      font-size: 12px;
      font-weight: 800;

      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .sensor-update-dot {
      width: 7px;
      height: 7px;
      flex-shrink: 0;

      border-radius: 50%;
      background: #bca58f;
    }

    .sensor-update-dot.active {
      background: #55d68b;

      box-shadow:
        0 0 6px rgba(85,214,139,.6);
    }

    /* OPTIONS BADGE */

    .item-count {
      padding: 8px 14px;

      border: 1px solid rgba(228,166,108,.48);
      border-radius: 20px;

      background: rgba(84,51,34,.42);

      backdrop-filter: blur(9px);
      -webkit-backdrop-filter: blur(9px);

      color: #e5bd99;

      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
      white-space: nowrap;
    }

    /* ==========================================
       SETTINGS GRID
    ========================================== */

    .menu-grid {
      flex: 1;

      min-height: 0;
      min-width: 0;
      width: 100%;

      display: grid;

      grid-template-columns:
        repeat(3,minmax(0,1fr));

      grid-auto-rows: minmax(85px,1fr);

      gap: 13px;
      align-content: stretch;

      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #805638 transparent;
    }

    /* ==========================================
       SETTINGS CARDS
    ========================================== */

    .menu-card {
      width: 100%;
      min-width: 0;
      min-height: 85px;

      padding: 12px 15px;

      display: flex;
      align-items: center;
      gap: 12px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 14px;

      background: linear-gradient(
        145deg,
        rgba(101,60,38,.59),
        rgba(38,22,15,.49)
      );

      backdrop-filter: blur(9px) saturate(135%);
      -webkit-backdrop-filter: blur(9px) saturate(135%);

      color: #fff8ef;
      text-align: left;

      cursor: pointer;

      box-shadow:
        0 5px 16px rgba(0,0,0,.27),
        inset 0 1px 0 rgba(255,255,255,.09);

      transition:
        transform .2s ease,
        background .2s ease,
        border-color .2s ease;
    }

    .menu-card:hover {
      background: linear-gradient(
        145deg,
        rgba(130,79,49,.73),
        rgba(60,35,22,.64)
      );

      border-color: rgba(228,166,108,.8);
    }

    .menu-card:active {
      transform: scale(.97);
    }

    .card-icon {
      width: 49px;
      height: 49px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(255,255,255,.2);
      border-radius: 13px;

      background: rgba(255,255,255,.12);

      font-size: 25px;
    }

    .card-details {
      flex: 1;
      min-width: 0;

      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .card-details strong {
      overflow: hidden;

      color: #fff8ef;

      font-size: 14px;
      font-weight: 800;

      text-overflow: ellipsis;
      white-space: nowrap;

      text-shadow:
        0 1px 3px rgba(0,0,0,.4);
    }

    .card-details span {
      overflow: hidden;

      color: #e3c8ad;
      font-size: 11px;

      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .card-arrow {
      flex-shrink: 0;

      color: #e4b68b;

      font-size: 29px;
      font-weight: 400;
    }

    /* ==========================================
       FOOTER
    ========================================== */

    .menu-footer {
      min-height: 54px;
      flex-shrink: 0;

      display: flex;
      align-items: center;
      justify-content: space-between;

      border-top:
        1px solid rgba(228,166,108,.3);

      padding-top: 9px;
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
      cursor: pointer;

      box-shadow:
        0 3px 8px rgba(0,0,0,.2);
    }

    .footer-button:hover {
      border-color: #e4a66c;

      background: linear-gradient(
        135deg,
        rgba(173,108,62,.85),
        rgba(96,55,34,.78)
      );
    }

    .footer-button:active {
      transform: scale(.96);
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

    /* ==========================================
       RESPONSIVE
    ========================================== */

    @media (max-width:1100px) {

      .menu-screen {
        gap: 10px;
      }

      .menu-grid {
        gap: 12px;
      }

    }

    @media (max-width:850px) {

      .menu-screen {
        padding: 10px;
        gap: 10px;
      }

      .gemini-header {
        gap: 5px;
      }

      .gemini-header-right {
        gap: 4px;
      }

      .gemini-machine-status {
        display: none;
      }

      .menu-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));

        grid-auto-rows: minmax(85px,1fr);
      }

      .menu-card {
        padding: 9px;
      }

      .card-icon {
        width: 42px;
        height: 42px;
      }

      .card-details strong {
        font-size: 12px;
      }

      .sensor-update {
        padding: 5px 8px;
      }

      .sensor-update-label {
        font-size: 7px;
      }

    }

    @media (max-width:600px) {

      .section-heading {
        align-items: flex-start;
        flex-wrap: wrap;
      }

      .section-heading-right {
        width: 100%;
        justify-content: space-between;
      }

      .gemini-brand-details span {
        display: none;
      }

      .gemini-wifi-details small,
      .maintenance-details small {
        display: none;
      }

    }

    @media (max-height:650px) {

      .menu-screen {
        padding-top: 9px;
        gap: 9px;
      }

      .menu-grid {
        gap: 9px;
      }

      .menu-card {
        min-height: 75px;
      }

      .menu-footer {
        min-height: 48px;
      }

    }

  `]
})
export class Menu {

  /* ==========================================
     INPUTS PROVIDED BY ROUTES
  ========================================== */

  readonly title = input.required<string>();
  readonly items = input.required<Item[]>();
  readonly back = input.required<string>();

  readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /* ==========================================
     MENU ITEMS
     REPLACE LIVE SENSOR CARD WITH STATS
  ========================================== */

  readonly menuItems = computed<Item[]>(() => {

    const originalItems = this.items();

    const statisticsItem: Item = {
      label: 'Machine Statistics',
      path: '/stats'
    };

    const hasStatistics = originalItems.some(item =>
      item.path === '/stats' ||
      item.label.toLowerCase().includes('statistic') ||
      item.label.toLowerCase() === 'stats'
    );

    let statisticsInserted = hasStatistics;

    const updated: Item[] = [];

    for (const item of originalItems) {

      const label = item.label.toLowerCase();

      const isLiveSensor =
        label.includes('sensor') ||
        label.includes('live parameter') ||
        label.includes('live reading');

      if (isLiveSensor) {

        if (!statisticsInserted) {
          updated.push(statisticsItem);
          statisticsInserted = true;
        }

        continue;
      }

      updated.push(item);
    }

    return updated;

  });

  /* ==========================================
     LIVE CLOCK
  ========================================== */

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

    const timer = setInterval(() => {
      this.currentTime.set(new Date());
    }, 1000);

    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
    });

  }

  /* ==========================================
     LAST OBSERVED SENSOR CHANGE
  ========================================== */

  readonly lastSensorChange = signal<Date | null>(null);

  readonly lastSensorChangeText = computed(() => {

    const timestamp = this.lastSensorChange();

    if (!timestamp) {
      return 'Waiting for data';
    }

    return timestamp.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });

  });

  private previousTemperatureSnapshot: string | null = null;

  private readonly monitorSensorChanges = effect(() => {

    const temperatures = this.store.machine()?.temps;

    if (
      temperatures == null ||
      typeof temperatures !== 'object'
    ) {
      return;
    }

    const snapshot = JSON.stringify(temperatures);

    if (snapshot === '{}' || snapshot === '[]') {
      return;
    }

    if (snapshot !== this.previousTemperatureSnapshot) {

      this.previousTemperatureSnapshot = snapshot;

      this.lastSensorChange.set(new Date());

    }

  });

  /* ==========================================
     WI-FI STATUS
  ========================================== */

  readonly wifiLevel = computed(() => {

    const level = this.store.status()?.wifi?.level;

    return level === 'good' ||
      level === 'medium' ||
      level === 'low'
      ? level
      : 'unknown';

  });

  /* ==========================================
     NAVIGATION
  ========================================== */

  protected go(path: string): void {
    void this.router.navigateByUrl(path);
  }

  protected home(): void {
    void this.router.navigateByUrl('/');
  }

  protected openWifi(): void {
    void this.router.navigateByUrl('/wifi');
  }

  protected openMaintenance(): void {
    void this.router.navigateByUrl('/maintenance');
  }

  /* ==========================================
     SETTINGS ICONS
  ========================================== */

  protected iconFor(label: string): string {

    const value = label.toLowerCase();

    if (
      value.includes('statistic') ||
      value === 'stats'
    ) {
      return '📊';
    }

    if (
      value.includes('wi-fi') ||
      value.includes('wifi')
    ) {
      return '📶';
    }

    if (value.includes('black coffee')) {
      return '☕';
    }

    if (value.includes('coffee')) {
      return '☕';
    }

    if (value.includes('milk')) {
      return '🥛';
    }

    if (value.includes('water')) {
      return '💧';
    }

    if (value.includes('factory')) {
      return '⚙️';
    }

    if (value.includes('maintenance')) {
      return '🛠️';
    }

    if (value.includes('general')) {
      return '🔧';
    }

    if (
      value.includes('sensor') ||
      value.includes('live')
    ) {
      return '🌡️';
    }

    if (value.includes('time')) {
      return '🕒';
    }

    if (value.includes('temp')) {
      return '🌡️';
    }

    if (value.includes('alarm')) {
      return '🚨';
    }

    if (value.includes('recipe')) {
      return '📋';
    }

    return '⚙️';

  }

  /* ==========================================
     SETTINGS DESCRIPTIONS
  ========================================== */

  protected descriptionFor(label: string): string {

    const value = label.toLowerCase();

    if (
      value.includes('statistic') ||
      value === 'stats'
    ) {
      return 'Dispensing counts and temperatures';
    }

    if (
      value.includes('sensor') ||
      value.includes('live')
    ) {
      return 'Monitor live machine readings';
    }

    if (value.includes('maintenance')) {
      return 'Service and maintenance';
    }

    if (value.includes('factory')) {
      return 'Machine-level controls';
    }

    if (value.includes('general')) {
      return 'Display and system options';
    }

    if (
      value.includes('wi-fi') ||
      value.includes('wifi')
    ) {
      return 'Network connection';
    }

    return 'Configure settings';

  }

}
