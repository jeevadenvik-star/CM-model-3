
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal
} from '@angular/core';

import { CommonModule } from '@angular/common';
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
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="stats-page">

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
          <div class="gemini-clock">{{ timeText() }}</div>
          <div class="gemini-date">{{ dateText() }}</div>
        </div>

        <div class="gemini-header-right"></div>

      </header>

      <!-- SCROLLABLE CONTENT -->
      <div class="stats-content">

        <!-- PAGE HEADING -->
        <div class="page-heading">

          <div class="heading-left">

            <div class="heading-icon">📊</div>

            <div>
              <span class="eyebrow">
                MACHINE MONITORING
              </span>

              <h2>Machine Statistics</h2>

              <p>
                Monitor dispensing counts and live temperatures
              </p>
            </div>

          </div>

          <div
            class="controller-badge"
            [class.online]="store.controllerOnline()"
            [class.offline]="!store.controllerOnline()">

            <span class="controller-dot"></span>

            {{ store.controllerOnline()
              ? 'CONTROLLER CONNECTED'
              : 'CONTROLLER DISCONNECTED' }}
          </div>

        </div>

        <!-- OVERVIEW -->
        <section class="overview-grid">

          <article class="overview-card">

            <div class="overview-icon">☕</div>

            <div>
              <span>Recorded Drink Types</span>

              <strong>
                {{ counts().length }}
              </strong>
            </div>

          </article>

          <article class="overview-card">

            <div class="overview-icon">📈</div>

            <div>
              <span>Total Dispensing Count</span>

              <strong>
                {{ totalCount() === null
                  ? '--'
                  : totalCount() }}
              </strong>
            </div>

          </article>

          <article class="overview-card">

            <div class="overview-icon">🌡️</div>

            <div>
              <span>Temperature Readings</span>

              <strong>
                {{ availableTemperatures() }}
                <small>/ {{ temps().length }}</small>
              </strong>
            </div>

          </article>

        </section>

        <!-- MAIN STATISTICS -->
        <section class="stats-grid">

          <!-- DISPENSING COUNTS -->
          <article class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  DISPENSING MONITORING
                </span>

                <h2>Drink Counts</h2>

                <p>
                  Counts reported by the machine controller
                </p>
              </div>

              <div class="card-icon">☕</div>

            </div>

            @if (counts().length > 0) {

              <div class="reading-list">

                @for (item of counts(); track item.key) {

                  <div class="reading-item">

                    <div class="reading-left">

                      <div class="reading-icon">
                        {{ countIcon(item.key) }}
                      </div>

                      <div>
                        <strong>
                          {{ item.label }}
                        </strong>

                        <span>
                          Dispensing count
                        </span>
                      </div>

                    </div>

                    <div class="reading-value">
                      {{ displayValue(item.value) }}
                    </div>

                  </div>

                }

              </div>

            } @else {

              <div class="empty-state">

                <div class="empty-icon">📊</div>

                <strong>No count data available</strong>

                <p>
                  Drink counts will appear when the
                  controller reports them.
                </p>

              </div>

            }

            <div class="card-bottom">

              <span>
                <span
                  class="small-dot"
                  [class.active]="store.controllerOnline()">
                </span>

                Controller data
              </span>

              <button
                class="secondary-btn"
                type="button"
                (click)="resetCounts()">

                ↻ Reset Counts
              </button>

            </div>

          </article>

          <!-- LIVE TEMPERATURES -->
          <article class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  THERMAL MONITORING
                </span>

                <h2>Live Temperatures</h2>

                <p>
                  Temperature readings reported by the machine
                </p>
              </div>

              <div class="card-icon">🌡️</div>

            </div>

            @if (temps().length > 0) {

              <div class="reading-list">

                @for (item of temps(); track item.key) {

                  <div class="reading-item">

                    <div class="reading-left">

                      <div class="reading-icon">
                        {{ temperatureIcon(item.key) }}
                      </div>

                      <div>
                        <strong>
                          {{ item.label }}
                        </strong>

                        <span>
                          Temperature sensor
                        </span>
                      </div>

                    </div>

                    <div class="reading-value temperature-value">

                      {{ displayValue(item.value) }}

                      @if (hasValue(item.value)) {
                        <small>°C</small>
                      }

                    </div>

                  </div>

                }

              </div>

            } @else {

              <div class="empty-state">

                <div class="empty-icon">🌡️</div>

                <strong>No temperature data available</strong>

                <p>
                  Live temperatures will appear when
                  the controller sends readings.
                </p>

              </div>

            }

            <div class="card-bottom">

              <span>
                <span
                  class="small-dot"
                  [class.active]="store.controllerOnline()">
                </span>

                Live sensor readings
              </span>

              <span class="unit-badge">
                CELSIUS °C
              </span>

            </div>

          </article>

        </section>

        <!-- ACTION PANEL -->
        <section class="settings-card action-card">

          <div class="action-info">

            <div class="action-icon">⚙️</div>

            <div>
              <span class="eyebrow">SYSTEM CONTROLS</span>

              <h2>Statistics Management</h2>

              <p>
                Access settings or the protected
                counter reset screen.
              </p>
            </div>

          </div>

          <div class="action-buttons">

            <button
              class="secondary-btn"
              type="button"
              (click)="resetCounts()">

              ↻ Reset Counts
            </button>

            <button
              class="primary-btn"
              type="button"
              (click)="openSettings()">

              ⚙ Settings
            </button>

          </div>

        </section>

      </div>

      <!-- SHARED FOOTER -->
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

    /* =========================================
       GEMINI MACHINE STATISTICS
       MADRAS COFFEE GLASS THEME
       1024 x 600 DISPLAY
    ========================================= */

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

    .stats-page,
    .stats-page *,
    .stats-page *::before,
    .stats-page *::after {
      box-sizing: border-box;
    }

    /* MAIN BACKGROUND */

    .stats-page {
      --coffee-orange: #d58b4d;
      --coffee-gold: #e4a66c;
      --cream: #fff8ef;
      --muted: #e0c8b0;

      position: relative;
      isolation: isolate;

      width: 100%;
      height: 100%;

      padding: 9px 12px 8px;

      display: flex;
      flex-direction: column;
      gap: 12px;

      overflow: hidden;

      background: #21150f;
      color: var(--cream);

      font-family: "Segoe UI", Arial, sans-serif;
    }

    /* SAME COFFEE PHOTOGRAPH */

    .stats-page::before {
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

    /* PHOTO OVERLAY */

    .stats-page::after {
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

    .stats-page > * {
      position: relative;
      z-index: 1;
    }

    button {
      font-family: inherit;
      cursor: pointer;
      touch-action: manipulation;
    }

    button:active:not(:disabled) {
      transform: scale(.97);
    }

    button:focus-visible {
      outline: 2px solid #ffd09f;
      outline-offset: 2px;
    }

    /* =========================================
       SHARED GLASS HEADER
    ========================================= */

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
        145deg,#e4a66c,#a96534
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

    /* CLOCK */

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

    /* =========================================
       SCROLLABLE CONTENT
    ========================================= */

    .stats-content {
      flex: 1;
      min-width: 0;
      min-height: 0;

      overflow-x: hidden;
      overflow-y: auto;

      padding: 2px 3px 12px;

      scrollbar-width: thin;
      scrollbar-color: #805638 transparent;
    }

    .stats-content::-webkit-scrollbar {
      width: 7px;
    }

    .stats-content::-webkit-scrollbar-thumb {
      background: #805638;
      border-radius: 10px;
    }

    /* =========================================
       PAGE HEADING
    ========================================= */

    .page-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;

      margin: 4px 0 15px;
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
      font-size: 22px;
    }

    .eyebrow {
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

    /* CONTROLLER STATUS */

    .controller-badge {
      display: flex;
      align-items: center;
      gap: 7px;

      padding: 10px 12px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 20px;

      background: rgba(84,51,34,.45);
      backdrop-filter: blur(8px);

      font-size: 9px;
      font-weight: 800;
      white-space: nowrap;
    }

    .controller-badge.online {
      color: #80e7a8;
    }

    .controller-badge.offline {
      color: #ff938c;
    }

    .controller-dot {
      width: 8px;
      height: 8px;

      border-radius: 50%;
      background: currentColor;

      box-shadow: 0 0 7px currentColor;
    }

    /* =========================================
       SUMMARY CARDS
    ========================================= */

    .overview-grid {
      display: grid;
      grid-template-columns: repeat(3,minmax(0,1fr));
      gap: 12px;

      margin-bottom: 13px;
    }

    .overview-card {
      min-height: 85px;
      min-width: 0;
      padding: 13px;

      display: flex;
      align-items: center;
      gap: 12px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 13px;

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

    .overview-icon {
      width: 45px;
      height: 45px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.32);
      border-radius: 11px;

      background: rgba(255,255,255,.1);
      font-size: 21px;
    }

    .overview-card span {
      display: block;
      margin-bottom: 5px;

      color: #e3c8ad;
      font-size: 10px;
    }

    .overview-card strong {
      color: #fff8ef;

      font-size: 24px;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
    }

    .overview-card strong small {
      color: #d8bda5;
      font-size: 12px;
    }

    /* =========================================
       MAIN STATISTICS GRID
    ========================================= */

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 13px;

      margin-bottom: 13px;
      align-items: stretch;
    }

    .settings-card {
      min-width: 0;
      padding: 17px;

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

    .stats-grid > .settings-card {
      display: flex;
      flex-direction: column;
      min-height: 260px;
    }

    .card-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;

      margin-bottom: 15px;
    }

    .card-heading h2 {
      margin: 0 0 5px;

      color: #fff8ef;
      font-size: 17px;
      font-weight: 800;
    }

    .card-heading p {
      margin: 0;

      color: #e3c8ad;
      font-size: 10px;
    }

    .card-icon {
      width: 45px;
      height: 45px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.32);
      border-radius: 12px;

      background: rgba(255,255,255,.1);
      font-size: 21px;
    }

    /* =========================================
       LIVE READING ROWS
    ========================================= */

    .reading-list {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }

    .reading-item {
      min-height: 69px;
      padding: 11px;

      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;

      border: 1px solid rgba(228,166,108,.35);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.5),
        rgba(43,27,18,.49)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .reading-left {
      display: flex;
      align-items: center;
      gap: 10px;

      min-width: 0;
    }

    .reading-icon {
      width: 39px;
      height: 39px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.28);
      border-radius: 10px;

      background: rgba(255,255,255,.08);
      font-size: 19px;
    }

    .reading-left strong {
      display: block;

      color: #fff8ef;
      font-size: 12px;
      font-weight: 800;

      overflow-wrap: anywhere;
    }

    .reading-left span {
      display: block;
      margin-top: 5px;

      color: #d8bda5;
      font-size: 10px;
    }

    .reading-value {
      flex-shrink: 0;

      color: #fff8ef;

      font-size: 22px;
      font-weight: 900;
      font-variant-numeric: tabular-nums;

      text-align: right;
    }

    .temperature-value {
      color: #e4a66c;
    }

    .temperature-value small {
      margin-left: 3px;

      color: #d8bda5;
      font-size: 11px;
    }

    /* =========================================
       CARD FOOTERS
    ========================================= */

    .card-bottom {
      margin-top: auto;
      padding-top: 14px;

      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;

      color: #e0c8b0;
      font-size: 10px;

      border-top:
        1px solid rgba(228,166,108,.25);
    }

    .card-bottom > span:first-child {
      display: inline-flex;
      align-items: center;
      gap: 7px;
    }

    .small-dot {
      width: 7px;
      height: 7px;

      border-radius: 50%;
      background: #ff938c;
    }

    .small-dot.active {
      background: #55d68b;
      box-shadow: 0 0 6px #55d68b;
    }

    .unit-badge {
      padding: 7px 10px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 20px;

      color: #e4a66c;

      font-size: 9px;
      font-weight: 900;
    }

    /* =========================================
       EMPTY STATES
    ========================================= */

    .empty-state {
      flex: 1;
      min-height: 145px;

      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 9px;

      padding: 16px;
      text-align: center;
    }

    .empty-icon {
      width: 47px;
      height: 47px;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.3);
      border-radius: 12px;

      background: rgba(255,255,255,.09);
      font-size: 23px;
    }

    .empty-state strong {
      color: #fff8ef;
      font-size: 12px;
    }

    .empty-state p {
      max-width: 270px;
      margin: 0;

      color: #d8bda5;
      font-size: 10px;
      line-height: 1.5;
    }

    /* =========================================
       ACTION CARD
    ========================================= */

    .action-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 15px;
    }

    .action-info {
      display: flex;
      align-items: center;
      gap: 12px;

      min-width: 0;
    }

    .action-icon {
      width: 45px;
      height: 45px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.32);
      border-radius: 12px;

      background: rgba(255,255,255,.1);
      font-size: 22px;
    }

    .action-info h2 {
      margin: 0 0 5px;

      color: #fff8ef;
      font-size: 16px;
    }

    .action-info p {
      margin: 0;

      color: #e3c8ad;
      font-size: 10px;
      line-height: 1.5;
    }

    .action-buttons {
      display: flex;
      align-items: center;
      gap: 9px;

      flex-shrink: 0;
    }

    /* BUTTONS */

    .secondary-btn,
    .primary-btn {
      min-height: 44px;
      padding: 0 15px;

      border-radius: 10px;

      font-size: 11px;
      font-weight: 800;
      white-space: nowrap;
    }

    .secondary-btn {
      border: 1px solid rgba(228,166,108,.6);

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      color: #fff8ef;

      backdrop-filter: blur(8px);
    }

    .secondary-btn:hover {
      background: rgba(128,86,56,.85);
    }

    .primary-btn {
      border: 1px solid #d58b4d;

      background: linear-gradient(
        135deg,
        #e4a66c,
        #c47a3d
      );

      color: #29170f;
    }

    .primary-btn:hover {
      filter: brightness(1.1);
    }

    /* =========================================
       FIXED FOOTER
    ========================================= */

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

      box-shadow: 0 3px 8px rgba(0,0,0,.2);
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

    /* =========================================
       RESPONSIVE
    ========================================= */

    @media (max-width: 850px) {

      .stats-grid {
        grid-template-columns: 1fr;
      }

      .overview-grid {
        gap: 8px;
      }
    }

    @media (max-width: 650px) {

      .stats-page {
        padding: 8px;
        gap: 9px;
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

      .controller-badge {
        display: none;
      }

      .overview-grid {
        grid-template-columns: 1fr;
      }

      .settings-card {
        padding: 12px;
      }

      .action-card {
        flex-direction: column;
        align-items: stretch;
      }

      .action-buttons {
        justify-content: stretch;
      }

      .action-buttons button {
        flex: 1;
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

    @media (max-height: 650px) {

      .stats-page {
        gap: 9px;
      }

      .overview-card {
        min-height: 70px;
      }

      .settings-card {
        padding: 13px;
      }

      .reading-item {
        min-height: 60px;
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
export class Stats {

  protected readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /* =========================================
     LIVE CLOCK
  ========================================= */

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

  /* =========================================
     LIVE CONTROLLER DATA
  ========================================= */

  readonly counts = computed<StatReading[]>(() => {
    const data = this.store.machine()?.counts ?? {};

    return Object.entries(data).map(([key, value]) => ({
      key,
      label: this.formatLabel(key),
      value
    }));
  });

  readonly temps = computed<StatReading[]>(() => {
    const data = this.store.machine()?.temps ?? {};

    return Object.entries(data).map(([key, value]) => ({
      key,
      label: this.formatLabel(key),
      value
    }));
  });

  /* =========================================
     SUMMARY CALCULATIONS
  ========================================= */

  readonly totalCount = computed<number | null>(() => {
    const readings = this.counts();

    if (readings.length === 0) {
      return null;
    }

    const values = readings
      .map(item => item.value)
      .filter((value): value is number =>
        typeof value === 'number' &&
        Number.isFinite(value)
      );

    if (values.length === 0) {
      return null;
    }

    return values.reduce((sum, value) => sum + value, 0);
  });

  readonly availableTemperatures = computed(() =>
    this.temps().filter(item => this.hasValue(item.value)).length
  );

  /* =========================================
     DISPLAY HELPERS
  ========================================= */

  protected formatLabel(key: string): string {
    return key
      .replace(/_/g, ' ')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, character => character.toUpperCase());
  }

  protected hasValue(value: unknown): boolean {
    return value !== null &&
      value !== undefined &&
      value !== '' &&
      (typeof value !== 'number' || Number.isFinite(value));
  }

  protected displayValue(value: unknown): string {
    if (!this.hasValue(value)) {
      return '--';
    }

    if (typeof value === 'number') {
      return String(Number(value.toFixed(2)));
    }

    return String(value);
  }

  protected countIcon(key: string): string {
    const label = key.toLowerCase();

    if (label.includes('black')) {
      return '🫘';
    }

    if (label.includes('milk')) {
      return '🥛';
    }

    if (label.includes('water')) {
      return '💧';
    }

    if (label.includes('coffee')) {
      return '☕';
    }

    return '📊';
  }

  protected temperatureIcon(key: string): string {
    const label = key.toLowerCase();

    if (label.includes('milk')) {
      return '🥛';
    }

    if (label.includes('water')) {
      return '💧';
    }

    if (label.includes('warmer')) {
      return '♨️';
    }

    if (
      label.includes('coffee') ||
      label.includes('gemini') ||
      label.includes('decoction')
    ) {
      return '☕';
    }

    return '🌡️';
  }

  /* =========================================
     NAVIGATION
  ========================================= */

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
