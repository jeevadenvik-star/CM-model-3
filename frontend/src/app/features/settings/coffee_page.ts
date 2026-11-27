
import { CommonModule } from '@angular/common';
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
  CoffeeSettingsUpdateResponse,
  MachineSettingsResponse,
  TemperatureSettings,
  TimingSettings,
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

interface TemperatureGroup {
  title: string;
  icon: string;
  minKey: keyof TemperatureSettings;
  maxKey: keyof TemperatureSettings;
  limitKey: keyof TemperatureLimits;
}

interface TemperatureLimits {
  gemini: number;
  hot_water: number;
  warmer: number;
  milk: number;
}

type SaveSection = '' | 'coffee' | 'temperature' | 'timing';

@Component({
  selector: 'app-coffee-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="coffee-page">

      <!-- GEMINI HEADER -->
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

      <!-- SCROLLABLE SETTINGS -->
      <div class="coffee-content">

        <!-- PAGE HEADING -->
        <div class="page-heading">

          <div class="heading-left">
            <div class="heading-icon">☕</div>

            <div>
              <span class="eyebrow">
                MACHINE CONFIGURATION
              </span>

              <h2>Coffee Settings</h2>

              <p>
                Configure coffee preparation parameters
              </p>
            </div>
          </div>

          <button
            class="refresh-btn"
            type="button"
            [disabled]="loading || !!saving"
            (click)="refreshSettings()">

            <span class="refresh-icon">↻</span>

            {{ loading ? 'Loading...' : 'Refresh' }}

          </button>

        </div>

        <!-- SUCCESS MESSAGE -->
        @if (successMessage) {
          <div class="status-message success">

            <span>✓</span>

            <span>{{ successMessage }}</span>

            <button
              type="button"
              aria-label="Dismiss message"
              (click)="clearMessages()">
              ×
            </button>

          </div>
        }

        <!-- ERROR MESSAGE -->
        @if (error) {
          <div class="status-message error">

            <span>⚠</span>

            <span>{{ error }}</span>

            <button
              type="button"
              aria-label="Dismiss error"
              (click)="clearMessages()">
              ×
            </button>

          </div>
        }

        <!-- CONTROLLER LOAD STATUS -->
        @if (!settingsLoaded) {
          <div class="loading-panel">

            <span class="loading-icon">
              {{ loading ? '◷' : '⚠' }}
            </span>

            <div>
              <strong>
                {{
                  loading
                    ? 'Reading controller settings'
                    : 'Machine settings unavailable'
                }}
              </strong>

              <p>
                {{
                  loading
                    ? 'Retrieving the current configuration from FastAPI.'
                    : 'Press Refresh to retry. Saving is disabled until controller values are available.'
                }}
              </p>
            </div>

          </div>
        }

        <section class="settings-content">

          <!-- ====================================
               COFFEE PARAMETERS
          ===================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">BREW CONFIGURATION</span>

                <h2>Coffee Parameters</h2>

                <p>Adjust coffee strength and quantity.</p>
              </div>

              <div class="card-icon">☕</div>

            </div>

            <div class="field-grid">

              <!-- STRENGTH -->
              <label class="field">

                <span>Coffee Strength</span>

                <div class="stepper">

                  <button
                    class="step-btn"
                    type="button"
                    aria-label="Decrease coffee strength"
                    [disabled]="inputsDisabled"
                    (click)="adjustCoffee(
                      'strength_ratio', -1, 1, 100000, 1
                    )">
                    −
                  </button>

                  <input
                    type="number"
                    name="strength_ratio"
                    [(ngModel)]="coffee.strength_ratio"
                    min="1"
                    max="100000"
                    step="1"
                    [disabled]="inputsDisabled">

                  <button
                    class="step-btn plus"
                    type="button"
                    aria-label="Increase coffee strength"
                    [disabled]="inputsDisabled"
                    (click)="adjustCoffee(
                      'strength_ratio', 1, 1, 100000, 1
                    )">
                    +
                  </button>

                </div>

                <small>Strength ratio</small>

              </label>

              <!-- TOTAL QUANTITY -->
              <label class="field">

                <span>Total Quantity</span>

                <div class="stepper">

                  <button
                    class="step-btn"
                    type="button"
                    aria-label="Decrease total quantity"
                    [disabled]="inputsDisabled"
                    (click)="adjustCoffee(
                      'total_quantity', -1, 1, 100000, 1
                    )">
                    −
                  </button>

                  <input
                    type="number"
                    name="total_quantity"
                    [(ngModel)]="coffee.total_quantity"
                    min="1"
                    max="100000"
                    step="1"
                    [disabled]="inputsDisabled">

                  <button
                    class="step-btn plus"
                    type="button"
                    aria-label="Increase total quantity"
                    [disabled]="inputsDisabled"
                    (click)="adjustCoffee(
                      'total_quantity', 1, 1, 100000, 1
                    )">
                    +
                  </button>

                </div>

                <small>
                  Total quantity configured by the controller
                </small>

              </label>

            </div>

            <div class="card-actions">

              <button
                class="secondary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="cancelCoffee()">
                Cancel
              </button>

              <button
                class="primary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="saveCoffee()">

                {{
                  saving === 'coffee'
                    ? 'Saving...'
                    : '✓ Save Coffee'
                }}

              </button>

            </div>

          </section>

          <!-- ====================================
               TEMPERATURE CONFIGURATION
          ===================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">TEMPERATURE CONTROL</span>

                <h2>Temperature Configuration</h2>

                <p>
                  Set minimum and maximum temperatures.
                </p>
              </div>

              <div class="card-icon">🌡️</div>

            </div>

            <div class="temperature-grid">

              @for (
                group of temperatureGroups;
                track group.title
              ) {

                <div class="temperature-item">

                  <div class="temperature-title">
                    <span>{{ group.icon }}</span>
                    <h3>{{ group.title }}</h3>
                  </div>

                  <div class="temperature-inputs">

                    <!-- MIN TEMPERATURE -->
                    <label class="field">

                      <span>Minimum (°C)</span>

                      <div class="stepper">

                        <button
                          class="step-btn"
                          type="button"
                          [attr.aria-label]="
                            'Decrease ' +
                            group.title +
                            ' minimum temperature'
                          "
                          [disabled]="inputsDisabled"
                          (click)="adjustTemperature(
                            group.minKey,
                            -1,
                            0,
                            temperatureLimits[group.limitKey],
                            1
                          )">
                          −
                        </button>

                        <input
                          type="number"
                          [name]="group.minKey"
                          [(ngModel)]="
                            temperature[group.minKey]
                          "
                          min="0"
                          [max]="
                            temperatureLimits[group.limitKey]
                          "
                          step="1"
                          [disabled]="inputsDisabled">

                        <button
                          class="step-btn plus"
                          type="button"
                          [attr.aria-label]="
                            'Increase ' +
                            group.title +
                            ' minimum temperature'
                          "
                          [disabled]="inputsDisabled"
                          (click)="adjustTemperature(
                            group.minKey,
                            1,
                            0,
                            temperatureLimits[group.limitKey],
                            1
                          )">
                          +
                        </button>

                      </div>

                    </label>

                    <!-- MAX TEMPERATURE -->
                    <label class="field">

                      <span>Maximum (°C)</span>

                      <div class="stepper">

                        <button
                          class="step-btn"
                          type="button"
                          [attr.aria-label]="
                            'Decrease ' +
                            group.title +
                            ' maximum temperature'
                          "
                          [disabled]="inputsDisabled"
                          (click)="adjustTemperature(
                            group.maxKey,
                            -1,
                            0,
                            temperatureLimits[group.limitKey],
                            1
                          )">
                          −
                        </button>

                        <input
                          type="number"
                          [name]="group.maxKey"
                          [(ngModel)]="
                            temperature[group.maxKey]
                          "
                          min="0"
                          [max]="
                            temperatureLimits[group.limitKey]
                          "
                          step="1"
                          [disabled]="inputsDisabled">

                        <button
                          class="step-btn plus"
                          type="button"
                          [attr.aria-label]="
                            'Increase ' +
                            group.title +
                            ' maximum temperature'
                          "
                          [disabled]="inputsDisabled"
                          (click)="adjustTemperature(
                            group.maxKey,
                            1,
                            0,
                            temperatureLimits[group.limitKey],
                            1
                          )">
                          +
                        </button>

                      </div>

                    </label>

                  </div>

                  <small class="limit-note">
                    Controller maximum:
                    {{ temperatureLimits[group.limitKey] }}°C
                  </small>

                </div>

              }

            </div>

            <div class="card-actions">

              <button
                class="secondary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="cancelTemperature()">
                Cancel
              </button>

              <button
                class="primary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="saveTemperature()">

                {{
                  saving === 'temperature'
                    ? 'Saving...'
                    : '✓ Save Temperatures'
                }}

              </button>

            </div>

          </section>

          <!-- ====================================
               COFFEE TIMING
          ===================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">BREW TIMING</span>

                <h2>Coffee Timing</h2>

                <p>
                  Adjust coffee preparation timing values.
                </p>
              </div>

              <div class="card-icon">⏱️</div>

            </div>

            <div class="field-grid">

              <!-- COFFEE ON TIME -->
              <label class="field">

                <span>Coffee On Time</span>

                <div class="stepper">

                  <button
                    class="step-btn"
                    type="button"
                    aria-label="Decrease coffee on time"
                    [disabled]="inputsDisabled"
                    (click)="adjustTiming(
                      'coffee_on', -1, 0, 3600, 0.01
                    )">
                    −
                  </button>

                  <input
                    type="number"
                    name="coffee_on"
                    [(ngModel)]="timing.coffee_on"
                    min="0"
                    max="3600"
                    step="0.01"
                    [disabled]="inputsDisabled">

                  <button
                    class="step-btn plus"
                    type="button"
                    aria-label="Increase coffee on time"
                    [disabled]="inputsDisabled"
                    (click)="adjustTiming(
                      'coffee_on', 1, 0, 3600, 0.01
                    )">
                    +
                  </button>

                </div>

                <small>Seconds</small>

              </label>

              <!-- COFFEE MILK ON TIME -->
              <label class="field">

                <span>Coffee + Milk On Time</span>

                <div class="stepper">

                  <button
                    class="step-btn"
                    type="button"
                    aria-label="Decrease coffee milk on time"
                    [disabled]="inputsDisabled"
                    (click)="adjustTiming(
                      'coffee_milk_on', -1, 0, 3600, 0.01
                    )">
                    −
                  </button>

                  <input
                    type="number"
                    name="coffee_milk_on"
                    [(ngModel)]="timing.coffee_milk_on"
                    min="0"
                    max="3600"
                    step="0.01"
                    [disabled]="inputsDisabled">

                  <button
                    class="step-btn plus"
                    type="button"
                    aria-label="Increase coffee milk on time"
                    [disabled]="inputsDisabled"
                    (click)="adjustTiming(
                      'coffee_milk_on', 1, 0, 3600, 0.01
                    )">
                    +
                  </button>

                </div>

                <small>Seconds</small>

              </label>

            </div>

            <div class="card-actions">

              <button
                class="secondary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="cancelTiming()">
                Cancel
              </button>

              <button
                class="primary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="saveTiming()">

                {{
                  saving === 'timing'
                    ? 'Saving...'
                    : '✓ Save Timing'
                }}

              </button>

            </div>

          </section>

          <!-- ====================================
               COFFEE SETTINGS SUMMARY
          ===================================== -->

          <section class="settings-card summary-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  CONFIGURATION OVERVIEW
                </span>

                <h2>Coffee Settings Summary</h2>

                <p>
                  Review current configuration values.
                </p>
              </div>

              <div class="card-icon">📋</div>

            </div>

            <!-- COFFEE SUMMARY -->
            <div class="summary-section">

              <h3>☕ Coffee Parameters</h3>

              <div class="summary-grid">

                <div class="summary-item">
                  <span>Coffee Strength</span>
                  <strong>
                    {{ settingsLoaded ? coffee.strength_ratio : '—' }}
                  </strong>
                </div>

                <div class="summary-item">
                  <span>Total Quantity</span>
                  <strong>
                    {{ settingsLoaded ? coffee.total_quantity : '—' }}
                  </strong>
                </div>

              </div>

            </div>

            <!-- TEMPERATURE SUMMARY -->
            <div class="summary-section">

              <h3>🌡️ Temperature Configuration</h3>

              <div class="summary-grid">

                @for (
                  group of temperatureGroups;
                  track group.title
                ) {

                  <div class="summary-item">

                    <span>{{ group.title }}</span>

                    <strong>
                      @if (settingsLoaded) {
                        {{ temperature[group.minKey] }}
                        –
                        {{ temperature[group.maxKey] }}
                        °C
                      } @else {
                        —
                      }
                    </strong>

                  </div>

                }

              </div>

            </div>

            <!-- TIMING SUMMARY -->
            <div class="summary-section">

              <h3>⏱️ Timing Configuration</h3>

              <div class="summary-grid">

                <div class="summary-item">

                  <span>Coffee On Time</span>

                  <strong>
                    {{
                      settingsLoaded
                        ? timing.coffee_on + ' sec'
                        : '—'
                    }}
                  </strong>

                </div>

                <div class="summary-item">

                  <span>Coffee + Milk On Time</span>

                  <strong>
                    {{
                      settingsLoaded
                        ? timing.coffee_milk_on + ' sec'
                        : '—'
                    }}
                  </strong>

                </div>

              </div>

            </div>

            <small class="summary-note">
              The summary updates while editing. Values are
              committed to the controller only after Save
              succeeds.
            </small>

          </section>

        </section>

      </div>

      <!-- FOOTER -->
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
          class="footer-button home-button"
          type="button"
          (click)="home()">

          <span class="footer-icon">⌂</span>
          Home

        </button>

      </footer>

    </main>
  `,

  styles: [`

    /* ============================================
       GEMINI COFFEE SETTINGS
       MADRAS COFFEE GLASS THEME
       1024 x 600 TOUCH DISPLAY
    ============================================ */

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

    .coffee-page {
      --coffee-dark: #29170f;
      --coffee-deep: #1b100b;
      --coffee-medium: #543322;
      --coffee-light: #805638;
      --coffee-orange: #d58b4d;
      --coffee-gold: #e4a66c;

      --cream: #fff8ef;
      --muted: #bca58f;
      --cream-muted: #d8bda5;

      position: relative;
      isolation: isolate;

      width: 100%;
      height: 100%;

      min-width: 0;
      min-height: 0;

      padding: 9px 12px 8px;

      display: flex;
      flex-direction: column;
      gap: 12px;

      overflow: hidden;

      color: var(--cream);
      background: #21150f;

      font-family: "Segoe UI", Arial, sans-serif;
    }

    /* SAME COFFEE BACKGROUND */

    .coffee-page::before {
      content: "";

      position: absolute;
      inset: -15px;
      z-index: 0;

      background-image:
        url('/assets/Coffe_Machine-BG.png');

      background-position: center center;
      background-size: cover;
      background-repeat: no-repeat;

      filter: blur(2px);
      transform: scale(1.025);

      pointer-events: none;
    }

    .coffee-page::after {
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

    .coffee-page > * {
      position: relative;
      z-index: 1;
    }

    button {
      font-family: inherit;
      cursor: pointer;
      touch-action: manipulation;
    }

    button:disabled {
      opacity: .45;
      cursor: not-allowed;
    }

    button:active:not(:disabled) {
      transform: scale(.97);
    }

    button:focus-visible,
    input:focus-visible {
      outline: 2px solid #ffd09f;
      outline-offset: 2px;
    }

    /* ============================================
       GEMINI HEADER
    ============================================ */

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

    /* ============================================
       SCROLLABLE CONTENT
    ============================================ */

    .coffee-content {
      flex: 1;
      min-width: 0;
      min-height: 0;

      padding: 2px 3px 12px;

      overflow-x: hidden;
      overflow-y: auto;

      scrollbar-width: thin;
      scrollbar-color: #805638 #21140e;
    }

    .coffee-content::-webkit-scrollbar {
      width: 7px;
    }

    .coffee-content::-webkit-scrollbar-thumb {
      background: #805638;
      border-radius: 10px;
    }

    /* ============================================
       PAGE HEADING
    ============================================ */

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
      -webkit-backdrop-filter: blur(8px);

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

    .refresh-btn {
      min-height: 44px;
      padding: 0 14px;
      flex-shrink: 0;

      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;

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
      font-size: 11px;
      font-weight: 800;

      box-shadow:
        0 3px 8px rgba(0,0,0,.25);
    }

    .refresh-icon {
      font-size: 21px;
    }

    .refresh-btn:hover:not(:disabled) {
      background: rgba(128,86,56,.85);
    }

    /* ============================================
       STATUS MESSAGES
    ============================================ */

    .status-message,
    .loading-panel {
      display: flex;
      align-items: center;
      gap: 9px;

      margin-bottom: 12px;
      padding: 11px 14px;

      border-radius: 10px;

      font-size: 11px;
      font-weight: 600;

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .status-message > span:nth-child(2) {
      flex: 1;
    }

    .status-message.success {
      color: #a5e3b0;
      background: rgba(35,70,43,.65);
      border: 1px solid rgba(108,192,112,.4);
    }

    .status-message.error {
      color: #ffaaa0;
      background: rgba(80,32,27,.65);
      border: 1px solid rgba(229,96,79,.4);
    }

    .status-message button {
      border: 0;
      background: transparent;
      color: inherit;
      font-size: 21px;
    }

    .loading-panel {
      align-items: flex-start;
      padding: 13px;

      color: #ffddb0;
      background: rgba(85,48,27,.65);
      border: 1px solid rgba(255,173,69,.4);
    }

    .loading-icon {
      font-size: 22px;
      color: #e4a66c;
    }

    .loading-panel strong {
      display: block;
      font-size: 12px;
    }

    .loading-panel p {
      margin: 5px 0 0;
      color: #dfc3a9;
      font-size: 10px;
      line-height: 1.5;
    }

    /* ============================================
       FROSTED GLASS SETTINGS CARDS
    ============================================ */

    .settings-content {
      display: flex;
      flex-direction: column;
      gap: 13px;

      width: 100%;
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
      font-size: 22px;
    }

    /* ============================================
       INPUT FIELDS
    ============================================ */

    .field-grid {
      display: grid;

      grid-template-columns:
        repeat(2,minmax(0,1fr));

      gap: 14px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 8px;

      min-width: 0;

      color: #fff8ef;
      font-size: 11px;
      font-weight: 700;
    }

    .field > span {
      color: #fff8ef;
    }

    .field small {
      color: #e0c8b0;
      font-size: 10px;
      font-weight: 400;
    }

    /* ============================================
       TOUCHSCREEN STEPPERS
    ============================================ */

    .stepper {
      width: 100%;
      min-width: 0;

      display: grid;

      grid-template-columns:
        48px minmax(0,1fr) 48px;

      align-items: stretch;
      gap: 7px;
    }

    .step-btn {
      min-width: 0;
      min-height: 48px;

      border: 1px solid rgba(228,166,108,.55);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.74),
        rgba(69,39,24,.72)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #fff8ef;
      font-size: 26px;
      font-weight: 700;

      user-select: none;
    }

    .step-btn:hover:not(:disabled) {
      background: rgba(128,86,56,.9);
    }

    .step-btn.plus {
      border-color: #d58b4d;

      background: linear-gradient(
        135deg,
        #e4a66c,
        #c47a3d
      );

      color: #29170f;
    }

    .step-btn.plus:hover:not(:disabled) {
      filter: brightness(1.1);
    }

    .stepper input {
      width: 100%;
      min-width: 0;
      min-height: 48px;

      padding: 6px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;
      outline: none;

      background: rgba(40,24,16,.7);
      color: #fff8ef;

      backdrop-filter: blur(7px);
      -webkit-backdrop-filter: blur(7px);

      font-family: inherit;
      font-size: 16px;
      font-weight: 800;
      text-align: center;

      color-scheme: dark;

      appearance: textfield;
      -moz-appearance: textfield;
    }

    .stepper input:focus {
      border-color: #e4a66c;

      box-shadow:
        0 0 0 2px rgba(213,139,77,.2);
    }

    .stepper input::-webkit-inner-spin-button,
    .stepper input::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }

    /* ============================================
       TEMPERATURE CONFIGURATION
    ============================================ */

    .temperature-grid {
      display: grid;

      grid-template-columns:
        repeat(2,minmax(0,1fr));

      gap: 12px;
    }

    .temperature-item {
      min-width: 0;
      padding: 13px;

      border: 1px solid rgba(228,166,108,.38);
      border-radius: 12px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.48),
        rgba(43,27,18,.45)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.07);
    }

    .temperature-title {
      display: flex;
      align-items: center;
      gap: 9px;

      margin-bottom: 13px;
      padding-bottom: 9px;

      border-bottom:
        1px solid rgba(228,166,108,.25);
    }

    .temperature-title span {
      font-size: 19px;
    }

    .temperature-title h3 {
      margin: 0;

      color: #e4a66c;
      font-size: 12px;
      font-weight: 800;
    }

    .temperature-inputs {
      display: grid;

      grid-template-columns:
        repeat(2,minmax(0,1fr));

      gap: 11px;
    }

    .limit-note {
      display: block;
      margin-top: 10px;

      color: #e3c8ad;
      font-size: 10px;
    }

    /* ============================================
       SAVE / CANCEL BUTTONS
    ============================================ */

    .card-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;

      margin-top: 16px;
      padding-top: 14px;

      border-top:
        1px solid rgba(228,166,108,.25);
    }

    .secondary-btn,
    .primary-btn {
      min-height: 46px;
      padding: 0 18px;

      border-radius: 10px;

      font-size: 11px;
      font-weight: 800;
    }

    .secondary-btn {
      border: 1px solid rgba(228,166,108,.6);

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #fff8ef;
    }

    .secondary-btn:hover:not(:disabled) {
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

      box-shadow:
        0 3px 8px rgba(0,0,0,.25);
    }

    .primary-btn:hover:not(:disabled) {
      filter: brightness(1.1);
    }

    /* ============================================
       SETTINGS SUMMARY
    ============================================ */

    .summary-section {
      margin-bottom: 16px;
    }

    .summary-section h3 {
      margin: 0 0 11px;

      color: #e4a66c;
      font-size: 12px;
      font-weight: 800;
    }

    .summary-grid {
      display: grid;

      grid-template-columns:
        repeat(2,minmax(0,1fr));

      gap: 11px;
    }

    .summary-item {
      min-width: 0;
      min-height: 67px;

      padding: 12px;

      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 7px;

      border: 1px solid rgba(228,166,108,.38);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.5),
        rgba(43,27,18,.49)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .summary-item span {
      color: #e3c8ad;
      font-size: 10px;
    }

    .summary-item strong {
      color: #fff8ef;

      font-size: 15px;
      font-weight: 800;

      overflow-wrap: anywhere;
    }

    .summary-note {
      display: block;
      margin-top: 8px;

      color: #e0c8b0;
      font-size: 10px;
    }

    /* ============================================
       FIXED FOOTER
    ============================================ */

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

      border:
        1px solid rgba(228,166,108,.58);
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

    /* ============================================
       RESPONSIVE
    ============================================ */

    @media (max-width: 900px) {
      .temperature-inputs {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 650px) {

      .coffee-page {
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

      .heading-icon {
        width: 37px;
        height: 37px;
      }

      .field-grid,
      .temperature-grid {
        grid-template-columns: 1fr;
      }

      .temperature-inputs {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }

      .settings-card {
        padding: 12px;
      }

      .summary-grid {
        grid-template-columns: 1fr;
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

      .temperature-inputs {
        grid-template-columns: 1fr;
      }

      .card-actions button {
        flex: 1;
      }

      .stepper {
        grid-template-columns:
          45px minmax(0,1fr) 45px;
      }

    }

    @media (max-height: 650px) {

      .coffee-page {
        gap: 9px;
      }

      .settings-card {
        padding: 13px;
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
export class CoffeeSettings implements OnInit {

  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  /* ========================================
     LIVE CLOCK
  ======================================== */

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

  /* ========================================
     PAGE STATE
  ======================================== */

  loading = false;
  settingsLoaded = false;

  saving: SaveSection = '';

  error = '';
  successMessage = '';

  get inputsDisabled(): boolean {
    return (
      this.loading ||
      !this.settingsLoaded ||
      this.saving !== ''
    );
  }

  /* ========================================
     COFFEE STATE
  ======================================== */

  coffee: CoffeeValues = {
    strength_ratio: 0,
    total_quantity: 0
  };

  private originalCoffee: CoffeeValues = {
    strength_ratio: 0,
    total_quantity: 0
  };

  /* ========================================
     TEMPERATURE STATE
  ======================================== */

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

  private originalTemperature: TemperatureSettings = {
    ...this.temperature
  };

  temperatureLimits: TemperatureLimits = {
    gemini: 85,
    hot_water: 80,
    warmer: 95,
    milk: 90
  };

  readonly temperatureGroups: TemperatureGroup[] = [
    {
      title: 'Gemini / Decoction',
      icon: '☕',
      minKey: 'gemini_min',
      maxKey: 'gemini_max',
      limitKey: 'gemini'
    },
    {
      title: 'Hot Water',
      icon: '♨️',
      minKey: 'hot_water_min',
      maxKey: 'hot_water_max',
      limitKey: 'hot_water'
    },
    {
      title: 'Warmer',
      icon: '🌡️',
      minKey: 'warmer_min',
      maxKey: 'warmer_max',
      limitKey: 'warmer'
    },
    {
      title: 'Milk',
      icon: '🥛',
      minKey: 'milk_min',
      maxKey: 'milk_max',
      limitKey: 'milk'
    }
  ];

  /* ========================================
     TIMING STATE
  ======================================== */

  timing: TimingValues = {
    coffee_on: 0,
    coffee_milk_on: 0
  };

  private originalTiming: TimingValues = {
    ...this.timing
  };

  /* ========================================
     LIFECYCLE
  ======================================== */

  constructor() {
    const clock = setInterval(() => {
      this.currentTime.set(new Date());
    }, 1000);

    this.destroyRef.onDestroy(() => {
      clearInterval(clock);
    });
  }

  ngOnInit(): void {
    void this.loadSettings(false);
  }

  /* ========================================
     VALIDATION HELPERS
  ======================================== */

  private validNumber(value: unknown): value is number {
    return (
      typeof value === 'number' &&
      Number.isFinite(value)
    );
  }

  private validInteger(value: unknown): value is number {
    return (
      this.validNumber(value) &&
      Number.isInteger(value)
    );
  }

  private validTime(value: unknown): value is number {
    return (
      this.validNumber(value) &&
      value >= 0 &&
      value <= 3600 &&
      Math.round(value * 100) === value * 100
    );
  }

  private validTemperature(
    value: unknown,
    limit: number
  ): value is number {
    return (
      this.validInteger(value) &&
      value >= 0 &&
      value <= limit
    );
  }

  private assertMachineSettings(
    data: MachineSettingsResponse
  ): void {
    if (
      !data ||
      !data.coffee ||
      !data.temperature ||
      !data.timing ||
      !data.limits?.max_temp
    ) {
      throw new Error(
        'Incomplete settings response from the backend.'
      );
    }

    const c = data.coffee;
    const t = data.temperature;
    const timing = data.timing;

    if (
      !this.validInteger(c.strength_ratio) ||
      !this.validInteger(c.total_quantity)
    ) {
      throw new Error(
        'Invalid coffee values received from the controller.'
      );
    }

    for (const group of this.temperatureGroups) {
      const min = t[group.minKey];
      const max = t[group.maxKey];
      const limit = data.limits.max_temp[group.limitKey];

      if (
        !this.validInteger(min) ||
        !this.validInteger(max) ||
        !this.validInteger(limit) ||
        limit < 0
      ) {
        throw new Error(
          'Invalid temperature data received from the controller.'
        );
      }
    }

    if (
      !this.validNumber(timing.coffee_on) ||
      !this.validNumber(timing.coffee_milk_on)
    ) {
      throw new Error(
        'Invalid timing data received from the controller.'
      );
    }
  }

  /* ========================================
     LOAD SETTINGS FROM BACKEND
  ======================================== */

  async loadSettings(forceRefresh: boolean): Promise<void> {
    if (this.loading || this.saving) {
      return;
    }

    this.loading = true;
    this.clearMessages();
    this.cdr.markForCheck();

    try {
      const data = forceRefresh
        ? await this.api.refreshMachineSettings()
        : await this.api.getMachineSettings();

      this.assertMachineSettings(data);

      this.coffee = {
        strength_ratio: data.coffee.strength_ratio,
        total_quantity: data.coffee.total_quantity
      };

      this.originalCoffee = { ...this.coffee };

      this.temperature = { ...data.temperature };
      this.originalTemperature = { ...this.temperature };

      this.timing = {
        coffee_on: data.timing.coffee_on,
        coffee_milk_on: data.timing.coffee_milk_on
      };

      this.originalTiming = { ...this.timing };

      this.temperatureLimits = {
        ...data.limits.max_temp
      };

      this.settingsLoaded = true;

      if (forceRefresh) {
        this.showSuccess(
          'Current machine settings refreshed from the controller.'
        );
      }

    } catch (err) {
      const detail =
        err instanceof Error &&
          !(err instanceof TypeError)
          ? err.message
          : errorMessage(err);

      this.error =
        'Unable to load settings: ' + detail;

      if (!this.settingsLoaded) {
        this.settingsLoaded = false;
      }

    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  refreshSettings(): void {
    void this.loadSettings(true);
  }

  /* ========================================
     TOUCHSCREEN STEPPER
  ======================================== */

  private changeValue(
    current: number,
    direction: number,
    min: number,
    max: number,
    step: number
  ): number {
    const parsed = Number(current);

    const safeCurrent = Number.isFinite(parsed)
      ? parsed
      : min;

    const precision = Math.max(
      0,
      (step.toString().split('.')[1] || '').length
    );

    const next = safeCurrent + direction * step;

    return Number(
      Math.min(
        max,
        Math.max(min, next)
      ).toFixed(precision)
    );
  }

  adjustCoffee(
    key: keyof CoffeeValues,
    direction: number,
    min: number,
    max: number,
    step: number
  ): void {
    if (this.inputsDisabled) {
      return;
    }

    this.coffee = {
      ...this.coffee,
      [key]: this.changeValue(
        this.coffee[key],
        direction,
        min,
        max,
        step
      )
    };
  }

  adjustTemperature(
    key: keyof TemperatureSettings,
    direction: number,
    min: number,
    max: number,
    step: number
  ): void {
    if (this.inputsDisabled) {
      return;
    }

    this.temperature = {
      ...this.temperature,
      [key]: this.changeValue(
        this.temperature[key],
        direction,
        min,
        max,
        step
      )
    };
  }

  adjustTiming(
    key: keyof TimingValues,
    direction: number,
    min: number,
    max: number,
    step: number
  ): void {
    if (this.inputsDisabled) {
      return;
    }

    this.timing = {
      ...this.timing,
      [key]: this.changeValue(
        this.timing[key],
        direction,
        min,
        max,
        step
      )
    };
  }

  /* ========================================
     MESSAGES
  ======================================== */

  clearMessages(): void {
    this.error = '';
    this.successMessage = '';
  }

  private showSuccess(message: string): void {
    this.error = '';
    this.successMessage = message;
  }

  private showError(message: string): void {
    this.successMessage = '';
    this.error = message;
  }

  /* ========================================
     SAVE COFFEE TO BACKEND
  ======================================== */

  async saveCoffee(): Promise<void> {
    if (this.inputsDisabled) {
      return;
    }

    this.clearMessages();

    const strength = this.coffee.strength_ratio;
    const quantity = this.coffee.total_quantity;

    if (
      !this.validInteger(strength) ||
      !this.validInteger(quantity) ||
      strength < 1 ||
      strength > 100000 ||
      quantity < 1 ||
      quantity > 100000
    ) {
      this.showError(
        'Coffee strength and quantity must be whole numbers between 1 and 100000.'
      );
      return;
    }

    this.saving = 'coffee';
    this.cdr.markForCheck();

    try {
      const result: CoffeeSettingsUpdateResponse =
        await this.api.updateCoffeeSettings({
          strength_ratio: strength,
          total_quantity: quantity
        });

      if (
        !this.validInteger(result?.strength_ratio) ||
        !this.validInteger(result?.total_quantity)
      ) {
        throw new Error(
          'Invalid coffee update confirmation.'
        );
      }

      this.coffee = {
        strength_ratio: result.strength_ratio,
        total_quantity: result.total_quantity
      };

      this.originalCoffee = { ...this.coffee };

      this.showSuccess(
        'Coffee settings confirmed by the controller.'
      );

    } catch (err) {
      this.showError(errorMessage(err));
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  /* ========================================
     SAVE TEMPERATURE TO BACKEND
  ======================================== */

  async saveTemperature(): Promise<void> {
    if (this.inputsDisabled) {
      return;
    }

    this.clearMessages();

    for (const group of this.temperatureGroups) {
      const min = this.temperature[group.minKey];
      const max = this.temperature[group.maxKey];
      const limit = this.temperatureLimits[group.limitKey];

      if (
        !this.validTemperature(min, limit) ||
        !this.validTemperature(max, limit)
      ) {
        this.showError(
          group.title +
          ': enter whole-number temperatures from 0 to ' +
          limit + '°C.'
        );
        return;
      }

      if (min > max) {
        this.showError(
          group.title +
          ': minimum cannot exceed maximum temperature.'
        );
        return;
      }
    }

    const changes: TemperatureSettings = {
      ...this.temperature
    };

    this.saving = 'temperature';
    this.cdr.markForCheck();

    try {
      const result =
        await this.api.updateTemperatureSettings(changes);

      for (const group of this.temperatureGroups) {
        if (
          !this.validInteger(result?.[group.minKey]) ||
          !this.validInteger(result?.[group.maxKey])
        ) {
          throw new Error(
            'Invalid temperature update confirmation.'
          );
        }
      }

      this.temperature = { ...result };
      this.originalTemperature = { ...this.temperature };

      this.showSuccess(
        'Temperature settings confirmed by the controller.'
      );

    } catch (err) {
      this.showError(errorMessage(err));
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  /* ========================================
     SAVE TIMING TO BACKEND
  ======================================== */

  async saveTiming(): Promise<void> {
    if (this.inputsDisabled) {
      return;
    }

    this.clearMessages();

    if (!this.validTime(this.timing.coffee_on)) {
      this.showError(
        'Coffee On Time must be between 0 and 3600 seconds with at most 2 decimal places.'
      );
      return;
    }

    if (!this.validTime(this.timing.coffee_milk_on)) {
      this.showError(
        'Coffee + Milk On Time must be between 0 and 3600 seconds with at most 2 decimal places.'
      );
      return;
    }

    const changes: TimingValues = {
      ...this.timing
    };

    this.saving = 'timing';
    this.cdr.markForCheck();

    try {
      const result: TimingSettings =
        await this.api.updateTimingSettings(changes);

      if (
        !this.validNumber(result?.coffee_on) ||
        !this.validNumber(result?.coffee_milk_on)
      ) {
        throw new Error(
          'Invalid timing update confirmation.'
        );
      }

      this.timing = {
        coffee_on: result.coffee_on,
        coffee_milk_on: result.coffee_milk_on
      };

      this.originalTiming = { ...this.timing };

      this.showSuccess(
        'Coffee timing confirmed by the controller.'
      );

    } catch (err) {
      this.showError(errorMessage(err));
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  /* ========================================
     CANCEL EDITS
  ======================================== */

  cancelCoffee(): void {
    if (this.inputsDisabled) {
      return;
    }

    this.coffee = { ...this.originalCoffee };
    this.clearMessages();
  }

  cancelTemperature(): void {
    if (this.inputsDisabled) {
      return;
    }

    this.temperature = {
      ...this.originalTemperature
    };

    this.clearMessages();
  }

  cancelTiming(): void {
    if (this.inputsDisabled) {
      return;
    }

    this.timing = { ...this.originalTiming };
    this.clearMessages();
  }

  /* ========================================
     NAVIGATION
  ======================================== */

  back(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}
