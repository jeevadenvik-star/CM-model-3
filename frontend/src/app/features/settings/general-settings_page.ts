
import { CommonModule } from '@angular/common';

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

/* ============================================================
   GEMINI AUTOMATIC COFFEE MACHINE
   GENERAL SETTINGS

   Current persistence:
   Kiosk browser localStorage

   BACKEND INTEGRATION STATUS:
   General Settings API not yet implemented.

   IMPORTANT:
   These preferences do not currently modify
   Linux brightness, power management, or
   hardware/controller operating modes.
============================================================ */

interface GeneralValues {
  brightness: number;
  screenTimeout: number;
  temperatureUnit: 'Celsius' | 'Fahrenheit';
  autoStandby: boolean;
  standbyMinutes: number;
}

type NumericField =
  | 'brightness'
  | 'screenTimeout'
  | 'standbyMinutes';

type SettingsSection =
  | 'display'
  | 'preferences'
  | 'power';

const STORAGE_KEY = 'gemini_general_settings_v1';

const DEFAULT_SETTINGS: GeneralValues = {
  brightness: 80,
  screenTimeout: 5,
  temperatureUnit: 'Celsius',
  autoStandby: true,
  standbyMinutes: 30
};

@Component({
  selector: 'app-general-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="general-page">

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

      <!-- SCROLLABLE CONTENT -->
      <div class="general-content">

        <div class="page-heading">

          <div class="heading-left">
            <div class="heading-icon">⚙️</div>

            <div>
              <span class="eyebrow">
                MACHINE CONFIGURATION
              </span>

              <h2>General Settings</h2>

              <p>
                Manage machine preferences and display options
              </p>
            </div>
          </div>

          <button
            class="refresh-btn"
            type="button"
            (click)="refresh()">

            <span class="refresh-icon">↻</span>
            Refresh

          </button>

        </div>

        <!-- MESSAGES -->
        @if (message) {
          <div class="status-message success">

            <span>✓</span>
            <span class="message-text">{{ message }}</span>

            <button
              type="button"
              aria-label="Dismiss message"
              (click)="clearMessages()">
              ×
            </button>

          </div>
        }

        @if (error) {
          <div class="status-message error">

            <span>⚠</span>
            <span class="message-text">{{ error }}</span>

            <button
              type="button"
              aria-label="Dismiss error"
              (click)="clearMessages()">
              ×
            </button>

          </div>
        }

        <section class="settings-content">

          <!-- ===================================
               DISPLAY SETTINGS
          ==================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  DISPLAY CONFIGURATION
                </span>

                <h2>Screen Settings</h2>

                <p>
                  Configure screen brightness and
                  automatic timeout preferences.
                </p>
              </div>

              <div class="card-icon">▣</div>

            </div>

            <div class="field-grid">

              <!-- BRIGHTNESS -->
              <div class="field">

                <div class="label-row">
                  <label for="brightness">
                    Screen Brightness
                  </label>

                  <strong class="brightness-value">
                    {{ values.brightness }}%
                  </strong>
                </div>

                <div class="brightness-panel">

                  <div class="brightness-symbols">
                    <span>☀</span>
                    <span>☀</span>
                  </div>

                  <input
                    id="brightness"
                    class="range-control"
                    type="range"
                    name="brightness"
                    min="10"
                    max="100"
                    step="5"
                    [(ngModel)]="values.brightness"
                    (ngModelChange)="clearMessages()">

                  <div class="range-labels">
                    <span>Low</span>
                    <span>High</span>
                  </div>

                </div>

                <small>
                  Saved as a display preference.
                  Linux brightness control is not connected yet.
                </small>

              </div>

              <!-- SCREEN TIMEOUT -->
              <div class="field">

                <label for="screenTimeout">
                  Screen Timeout
                </label>

                <div class="number-control">

                  <button
                    class="step-btn"
                    type="button"
                    aria-label="Decrease screen timeout"
                    [disabled]="values.screenTimeout <= 0"
                    (click)="adjust('screenTimeout', -1)">
                    −
                  </button>

                  <input
                    id="screenTimeout"
                    type="number"
                    name="screenTimeout"
                    min="0"
                    max="120"
                    step="1"
                    [(ngModel)]="values.screenTimeout"
                    (ngModelChange)="clearMessages()">

                  <button
                    class="step-btn plus"
                    type="button"
                    aria-label="Increase screen timeout"
                    [disabled]="values.screenTimeout >= 120"
                    (click)="adjust('screenTimeout', 1)">
                    +
                  </button>

                  <span class="unit">Min</span>

                </div>

                <small>
                  0 disables the timeout preference.
                  Actual screen timeout is not connected yet.
                </small>

              </div>

            </div>

            <div class="card-actions">

              <button
                class="secondary-btn"
                type="button"
                (click)="cancel('display')">
                Cancel
              </button>

              <button
                class="primary-btn"
                type="button"
                (click)="save('display')">
                ✓ Save Display
              </button>

            </div>

          </section>

          <!-- ===================================
               TEMPERATURE UNIT
          ==================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  MACHINE PREFERENCES
                </span>

                <h2>Regional Preferences</h2>

                <p>
                  Configure the displayed temperature unit.
                </p>
              </div>

              <div class="card-icon">🌡️</div>

            </div>

            <div class="field-grid single-field">

              <div class="field">

                <label for="temperatureUnit">
                  Temperature Unit
                </label>

                <select
                  id="temperatureUnit"
                  name="temperatureUnit"
                  [(ngModel)]="values.temperatureUnit"
                  (ngModelChange)="clearMessages()">

                  <option value="Celsius">
                    Celsius (°C)
                  </option>

                  <option value="Fahrenheit">
                    Fahrenheit (°F)
                  </option>

                </select>

                <small>
                  Temperature-unit preference for the
                  kiosk. Other screens still use their
                  existing units until integration.
                </small>

              </div>

            </div>

            <div class="preference-preview">

              <div class="preview-icon">🌡</div>

              <div>
                <span>SELECTED TEMPERATURE UNIT</span>

                <strong>
                  {{ values.temperatureUnit }}
                  {{
                    values.temperatureUnit === 'Celsius'
                      ? '(°C)'
                      : '(°F)'
                  }}
                </strong>
              </div>

            </div>

            <div class="card-actions">

              <button
                class="secondary-btn"
                type="button"
                (click)="cancel('preferences')">
                Cancel
              </button>

              <button
                class="primary-btn"
                type="button"
                (click)="save('preferences')">
                ✓ Save Preferences
              </button>

            </div>

          </section>

          <!-- ===================================
               POWER MANAGEMENT
          ==================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  POWER CONFIGURATION
                </span>

                <h2>Power Management</h2>

                <p>
                  Configure automatic standby preferences.
                </p>
              </div>

              <div class="card-icon">⏻</div>

            </div>

            <div class="toggle-row">

              <div class="toggle-details">
                <strong>Automatic Standby</strong>

                <small>
                  Enable or disable the standby preference.
                </small>
              </div>

              <div
                class="toggle-status"
                [class.enabled]="values.autoStandby">

                {{ values.autoStandby ? 'ON' : 'OFF' }}

              </div>

              <label class="switch">

                <input
                  type="checkbox"
                  name="autoStandby"
                  [(ngModel)]="values.autoStandby"
                  aria-label="Automatic Standby"
                  (ngModelChange)="clearMessages()">

                <span class="switch-slider"></span>

              </label>

            </div>

            <div
              class="field standby-field"
              [class.disabled-field]="!values.autoStandby">

              <label for="standbyMinutes">
                Standby After
              </label>

              <div class="number-control standby-control">

                <button
                  class="step-btn"
                  type="button"
                  aria-label="Decrease standby time"
                  [disabled]="
                    !values.autoStandby ||
                    values.standbyMinutes <= 1
                  "
                  (click)="adjust('standbyMinutes', -1)">
                  −
                </button>

                <input
                  id="standbyMinutes"
                  type="number"
                  name="standbyMinutes"
                  min="1"
                  max="240"
                  step="1"
                  [(ngModel)]="values.standbyMinutes"
                  [disabled]="!values.autoStandby"
                  (ngModelChange)="clearMessages()">

                <button
                  class="step-btn plus"
                  type="button"
                  aria-label="Increase standby time"
                  [disabled]="
                    !values.autoStandby ||
                    values.standbyMinutes >= 240
                  "
                  (click)="adjust('standbyMinutes', 1)">
                  +
                </button>

                <span class="unit">Min</span>

              </div>

              <small>
                Standby delay preference. Automatic
                hardware standby is not active yet.
              </small>

            </div>

            <div class="card-actions">

              <button
                class="secondary-btn"
                type="button"
                (click)="cancel('power')">
                Cancel
              </button>

              <button
                class="primary-btn"
                type="button"
                (click)="save('power')">
                ✓ Save Power
              </button>

            </div>

          </section>

          <!-- ===================================
               SUMMARY
          ==================================== -->

          <section class="settings-card summary-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  CONFIGURATION OVERVIEW
                </span>

                <h2>General Settings Summary</h2>

                <p>
                  Review your kiosk preferences.
                </p>
              </div>

              <div class="card-icon">📋</div>

            </div>

            <div class="summary-grid">

              <div class="summary-item">

                <span>Screen Brightness</span>

                <strong>
                  {{ values.brightness }}
                  <small>%</small>
                </strong>

              </div>

              <div class="summary-item">

                <span>Screen Timeout</span>

                <strong>
                  {{ values.screenTimeout }}
                  <small>min</small>
                </strong>

              </div>

              <div class="summary-item">

                <span>Temperature Unit</span>

                <strong>
                  {{ values.temperatureUnit }}
                </strong>

              </div>

              <div class="summary-item">

                <span>Automatic Standby</span>

                <strong
                  [class.summary-enabled]="values.autoStandby"
                  [class.summary-disabled]="!values.autoStandby">

                  {{
                    values.autoStandby
                      ? 'Enabled'
                      : 'Disabled'
                  }}

                </strong>

              </div>

              <div class="summary-item">

                <span>Standby Time</span>

                <strong>
                  {{
                    values.autoStandby
                      ? values.standbyMinutes
                      : '—'
                  }}

                  @if (values.autoStandby) {
                    <small>min</small>
                  }
                </strong>

              </div>

            </div>

            <p class="summary-note">
              The summary updates while editing.
              Press Save in each section to store its values.
            </p>

          </section>

          <!-- INFORMATION NOTICE -->
          <div class="info-notice">

            <span class="info-icon">ⓘ</span>

            <span>
              General Settings are currently saved in this
              kiosk browser. Applying brightness and screen
              timeout to Linux, sharing the selected temperature
              unit across pages, and activating automatic standby
              require further integration. Saving these
              preferences does not change the coffee machine
              controller.
            </span>

          </div>

        </section>

      </div>

      <!-- FOOTER -->
      <footer class="menu-footer">

        <button
          class="footer-button"
          type="button"
          (click)="goBack()">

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
       GENERAL SETTINGS
       MADRAS COFFEE GLASS THEME
       1024 x 600 KIOSK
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

    .general-page,
    .general-page *,
    .general-page *::before,
    .general-page *::after {
      box-sizing: border-box;
    }

    .general-page {
      --coffee-dark: #29170f;
      --coffee-deep: #1b100b;
      --coffee-medium: #543322;
      --coffee-light: #805638;
      --coffee-orange: #d58b4d;
      --coffee-gold: #e4a66c;

      --cream: #fff8ef;
      --cream-muted: #d8bda5;
      --muted: #bca58f;
      --green: #55d68b;
      --red: #ff5b50;

      position: relative;
      isolation: isolate;
      width: 100%;
      height: 100%;
      padding: 9px 12px 8px;

      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow: hidden;

      color: var(--cream);
      background: #21150f;
      font-family: "Segoe UI", Arial, sans-serif;
    }

    .general-page::before {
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

    .general-page::after {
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

    .general-page > * {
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
    input:focus-visible,
    select:focus-visible {
      outline: 2px solid #ffd09f;
      outline-offset: 2px;
    }

    /* ============================================
       HEADER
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

      background:
        linear-gradient(145deg,#e4a66c,#a96534);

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
       CONTENT
    ============================================ */

    .general-content {
      flex: 1;
      min-width: 0;
      min-height: 0;

      padding: 2px 3px 12px;

      overflow-x: hidden;
      overflow-y: auto;

      scrollbar-width: thin;
      scrollbar-color: #805638 #21140e;
    }

    .general-content::-webkit-scrollbar {
      width: 7px;
    }

    .general-content::-webkit-scrollbar-thumb {
      background: #805638;
      border-radius: 10px;
    }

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

    .refresh-btn {
      min-height: 44px;
      padding: 0 14px;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      gap: 7px;

      border: 1px solid rgba(228,166,108,.75);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      color: #fff8ef;
      font-size: 11px;
      font-weight: 800;
    }

    .refresh-icon {
      font-size: 21px;
    }

    /* ============================================
       STATUS MESSAGES
    ============================================ */

    .status-message {
      display: flex;
      align-items: center;
      gap: 9px;

      margin-bottom: 12px;
      padding: 11px 14px;

      border-radius: 10px;

      font-size: 11px;
      font-weight: 600;
      backdrop-filter: blur(8px);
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

    .message-text {
      flex: 1;
    }

    .status-message button {
      margin-left: auto;
      border: 0;
      background: transparent;
      color: inherit;
      font-size: 21px;
    }

    /* ============================================
       SETTINGS CARDS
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
      -webkit-backdrop-filter:
        blur(10px) saturate(135%);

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
       FIELDS
    ============================================ */

    .field-grid {
      display: grid;
      grid-template-columns:
        repeat(2,minmax(0,1fr));
      gap: 14px;
    }

    .single-field {
      grid-template-columns: minmax(0,1fr);
      max-width: 480px;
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

    .field label {
      color: #fff8ef;
    }

    .field small {
      color: #e0c8b0;
      font-size: 10px;
      font-weight: 400;
    }

    /* ============================================
       BRIGHTNESS SLIDER
    ============================================ */

    .label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .brightness-value {
      color: #e4a66c;
      font-size: 16px;
      font-weight: 900;
    }

    .brightness-panel {
      padding: 12px 14px;

      border: 1px solid rgba(228,166,108,.38);
      border-radius: 11px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.48),
        rgba(43,27,18,.45)
      );

      backdrop-filter: blur(8px);
    }

    .brightness-symbols {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #e4a66c;
    }

    .brightness-symbols span:first-child {
      font-size: 15px;
      opacity: .6;
    }

    .brightness-symbols span:last-child {
      font-size: 25px;
    }

    .range-control {
      width: 100%;
      height: 25px;
      margin: 8px 0 5px;
      accent-color: #e4a66c;
      cursor: pointer;
    }

    .range-labels {
      display: flex;
      justify-content: space-between;
      color: #e3c8ad;
      font-size: 10px;
      font-weight: 500;
    }

    /* ============================================
       NUMBER STEPPERS
    ============================================ */

    .number-control {
      width: 100%;
      min-width: 0;

      display: grid;
      grid-template-columns:
        48px minmax(0,1fr) 48px 35px;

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

      color: #fff8ef;
      font-size: 26px;
      font-weight: 700;
    }

    .step-btn.plus {
      border-color: #d58b4d;

      background: linear-gradient(
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
    }

    .number-control input {
      width: 100%;
      min-width: 0;
      min-height: 48px;
      padding: 6px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;

      background: rgba(40,24,16,.7);
      color: #fff8ef;

      font-family: inherit;
      font-size: 16px;
      font-weight: 800;
      text-align: center;

      color-scheme: dark;
      appearance: textfield;
      -moz-appearance: textfield;
    }

    .number-control input::-webkit-inner-spin-button,
    .number-control input::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }

    .unit {
      display: flex;
      align-items: center;
      justify-content: center;

      color: #e4a66c;
      font-size: 10px;
      font-weight: 800;
    }

    /* ============================================
       TEMPERATURE SELECT
    ============================================ */

    .field select {
      width: 100%;
      min-height: 48px;
      padding: 7px 12px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;

      background: rgba(40,24,16,.82);
      color: #fff8ef;

      font-family: inherit;
      font-size: 15px;
      font-weight: 700;
      color-scheme: dark;
    }

    .field select option {
      background: #38291f;
      color: #fff8ef;
    }

    /* ============================================
       PREFERENCE PREVIEW
    ============================================ */

    .preference-preview {
      max-width: 480px;
      margin-top: 15px;
      padding: 12px;

      display: flex;
      align-items: center;
      gap: 12px;

      border: 1px solid rgba(228,166,108,.38);
      border-radius: 11px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.48),
        rgba(43,27,18,.45)
      );
    }

    .preview-icon {
      width: 38px;
      height: 38px;
      display: grid;
      place-items: center;
      border-radius: 9px;
      background: rgba(255,255,255,.1);
      color: #e4a66c;
      font-size: 23px;
    }

    .preference-preview span {
      display: block;
      margin-bottom: 5px;
      color: #e3c8ad;
      font-size: 9px;
      font-weight: 800;
    }

    .preference-preview strong {
      color: #fff8ef;
      font-size: 15px;
      font-weight: 800;
    }

    /* ============================================
       STANDBY TOGGLE
    ============================================ */

    .toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;

      padding: 14px;
      margin-bottom: 18px;

      border: 1px solid rgba(228,166,108,.38);
      border-radius: 11px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.48),
        rgba(43,27,18,.45)
      );
    }

    .toggle-details {
      display: flex;
      flex-direction: column;
      gap: 5px;
      flex: 1;
      min-width: 0;
    }

    .toggle-details strong {
      color: #fff8ef;
      font-size: 13px;
      font-weight: 800;
    }

    .toggle-details small {
      color: #e3c8ad;
      font-size: 10px;
    }

    .toggle-status {
      padding: 5px 9px;
      border-radius: 7px;

      background: rgba(255,91,80,.12);
      border: 1px solid rgba(255,91,80,.3);

      color: #ff938c;
      font-size: 10px;
      font-weight: 900;
    }

    .toggle-status.enabled {
      background: rgba(85,214,139,.12);
      border-color: rgba(85,214,139,.3);
      color: #80e7a8;
    }

    .switch {
      position: relative;
      display: inline-block;
      width: 58px;
      height: 32px;
      flex-shrink: 0;
    }

    .switch input {
      position: absolute;
      opacity: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      cursor: pointer;
    }

    .switch-slider {
      position: absolute;
      inset: 0;
      border-radius: 20px;

      background: #65564b;
      transition: .25s;
      pointer-events: none;
    }

    .switch-slider::before {
      content: "";
      position: absolute;
      width: 24px;
      height: 24px;
      left: 4px;
      top: 4px;

      border-radius: 50%;
      background: #f5ece3;
      transition: .25s;
    }

    .switch input:checked + .switch-slider {
      background: #d58b4d;
    }

    .switch input:checked + .switch-slider::before {
      transform: translateX(26px);
      background: #29170f;
    }

    .standby-field {
      max-width: 480px;
    }

    .disabled-field {
      opacity: .45;
    }

    /* ============================================
       ACTION BUTTONS
    ============================================ */

    .card-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      flex-wrap: wrap;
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

      color: #fff8ef;
    }

    .primary-btn {
      border: 1px solid #d58b4d;

      background: linear-gradient(
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
    }

    /* ============================================
       SUMMARY
    ============================================ */

    .summary-grid {
      display: grid;
      grid-template-columns:
        repeat(3,minmax(0,1fr));
      gap: 11px;
    }

    .summary-item {
      min-width: 0;
      min-height: 68px;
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
    }

    .summary-item span {
      color: #e3c8ad;
      font-size: 10px;
    }

    .summary-item strong {
      color: #fff8ef;
      font-size: 15px;
      font-weight: 800;
    }

    .summary-item strong small {
      color: #e4a66c;
      font-size: 10px;
      font-weight: 600;
    }

    .summary-enabled {
      color: #80e7a8 !important;
    }

    .summary-disabled {
      color: #ff938c !important;
    }

    .summary-note {
      margin: 12px 0 0;
      color: #e0c8b0;
      font-size: 10px;
    }

    /* ============================================
       INFORMATION NOTICE
    ============================================ */

    .info-notice {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 13px;

      color: #ffcf8c;
      background: rgba(74,46,27,.66);

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 11px;

      font-size: 11px;
      line-height: 1.5;
    }

    .info-icon {
      font-size: 18px;
      flex-shrink: 0;
    }

    /* ============================================
       FOOTER
    ============================================ */

    .menu-footer {
      min-height: 54px;
      flex-shrink: 0;

      display: flex;
      align-items: center;
      justify-content: space-between;

      padding-top: 9px;
      border-top: 1px solid rgba(228,166,108,.3);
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

      color: #fff8ef;
      font-size: 13px;
      font-weight: 800;
    }

    .footer-icon {
      font-size: 21px;
    }

    .footer-brand {
      color: #e0b894;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1.4px;
    }

    .footer-brand span {
      color: #d58b4d;
    }

    /* ============================================
       RESPONSIVE
    ============================================ */

    @media (max-width: 900px) {
      .summary-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }
    }

    @media (max-width: 650px) {
      .general-page {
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
      }

      .gemini-clock {
        font-size: 12px;
      }

      .gemini-date {
        font-size: 7px;
      }

      .field-grid,
      .summary-grid {
        grid-template-columns: 1fr;
      }

      .page-heading h2 {
        font-size: 17px;
      }

      .settings-card {
        padding: 12px;
      }

      .footer-button {
        min-width: 100px;
        min-height: 43px;
      }

      .footer-brand {
        font-size: 8px;
      }
    }

    @media (max-width: 420px) {
      .number-control {
        grid-template-columns:
          43px minmax(0,1fr) 43px 27px;
        gap: 4px;
      }

      .card-actions button {
        flex: 1;
      }

      .footer-brand {
        display: none;
      }
    }

    @media (max-height: 650px) {
      .general-page {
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

  values: GeneralValues = {
    ...DEFAULT_SETTINGS
  };

  private savedValues: GeneralValues = {
    ...DEFAULT_SETTINGS
  };

  message = '';
  error = '';

  constructor() {
    const clock = setInterval(() => {
      this.currentTime.set(new Date());
    }, 1000);

    this.destroyRef.onDestroy(() => {
      clearInterval(clock);
    });
  }

  ngOnInit(): void {
    this.loadSavedSettings();
  }

  /* ============================================
     STORAGE HELPERS
  ============================================ */

  private readStorage(): GeneralValues {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }

    const parsed: unknown = JSON.parse(raw);

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new Error('Invalid stored settings format.');
    }

    const data = parsed as Partial<GeneralValues>;

    const result: GeneralValues = {
      ...DEFAULT_SETTINGS,
      ...data
    };

    if (!this.validateValues(result)) {
      throw new Error(
        'Stored General Settings contain invalid values.'
      );
    }

    return result;
  }

  private writeStorage(
    settings: GeneralValues
  ): void {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(settings)
    );
  }

  private loadSavedSettings(): void {
    try {
      const saved = this.readStorage();

      this.savedValues = { ...saved };
      this.values = { ...saved };

      this.clearMessages();

    } catch {
      this.savedValues = { ...DEFAULT_SETTINGS };
      this.values = { ...DEFAULT_SETTINGS };

      this.showError(
        'Unable to read saved browser preferences. Default values are displayed.'
      );
    }
  }

  /* ============================================
     VALIDATION
  ============================================ */

  private validInteger(
    value: unknown,
    min: number,
    max: number
  ): value is number {
    return (
      typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= min &&
      value <= max
    );
  }

  private validateValues(
    values: GeneralValues
  ): boolean {
    return (
      this.validInteger(values.brightness, 10, 100) &&
      values.brightness % 5 === 0 &&
      this.validInteger(values.screenTimeout, 0, 120) &&
      (
        values.temperatureUnit === 'Celsius' ||
        values.temperatureUnit === 'Fahrenheit'
      ) &&
      typeof values.autoStandby === 'boolean' &&
      this.validInteger(values.standbyMinutes, 1, 240)
    );
  }

  private validate(
    section: SettingsSection
  ): boolean {
    if (section === 'display') {
      if (
        !this.validInteger(
          this.values.brightness, 10, 100
        ) ||
        this.values.brightness % 5 !== 0
      ) {
        this.showError(
          'Brightness must be between 10 and 100% in steps of 5.'
        );
        return false;
      }

      if (
        !this.validInteger(
          this.values.screenTimeout, 0, 120
        )
      ) {
        this.showError(
          'Screen timeout must be a whole number between 0 and 120 minutes.'
        );
        return false;
      }
    }

    if (section === 'preferences') {
      if (
        this.values.temperatureUnit !== 'Celsius' &&
        this.values.temperatureUnit !== 'Fahrenheit'
      ) {
        this.showError(
          'Select a valid temperature unit.'
        );
        return false;
      }
    }

    if (section === 'power') {
      if (typeof this.values.autoStandby !== 'boolean') {
        this.showError(
          'Select a valid automatic standby mode.'
        );
        return false;
      }

      if (
        !this.validInteger(
          this.values.standbyMinutes, 1, 240
        )
      ) {
        this.showError(
          'Standby time must be a whole number between 1 and 240 minutes.'
        );
        return false;
      }
    }

    return true;
  }

  /* ============================================
     MESSAGES
  ============================================ */

  clearMessages(): void {
    this.message = '';
    this.error = '';
  }

  private showSuccess(text: string): void {
    this.error = '';
    this.message = text;
  }

  private showError(text: string): void {
    this.message = '';
    this.error = text;
  }

  /* ============================================
     STEPPER
  ============================================ */

  adjust(
    field: NumericField,
    direction: number
  ): void {
    if (
      field === 'standbyMinutes' &&
      !this.values.autoStandby
    ) {
      return;
    }

    const limits: Record<
      NumericField,
      { min: number; max: number; step: number }
    > = {
      brightness: {
        min: 10,
        max: 100,
        step: 5
      },
      screenTimeout: {
        min: 0,
        max: 120,
        step: 1
      },
      standbyMinutes: {
        min: 1,
        max: 240,
        step: 1
      }
    };

    const limit = limits[field];
    const current = Number(this.values[field]);

    const safeCurrent = Number.isFinite(current)
      ? current
      : limit.min;

    const next =
      safeCurrent + direction * limit.step;

    const bounded = Math.min(
      limit.max,
      Math.max(limit.min, next)
    );

    this.values = {
      ...this.values,
      [field]: bounded
    };

    this.clearMessages();
  }

  /* ============================================
     SAVE ONE SECTION

     Persists browser preferences, not hardware.
  ============================================ */

  save(section: SettingsSection): void {
    this.clearMessages();

    if (!this.validate(section)) {
      return;
    }

    const updated: GeneralValues = {
      ...this.savedValues
    };

    if (section === 'display') {
      updated.brightness = this.values.brightness;
      updated.screenTimeout = this.values.screenTimeout;
    }

    if (section === 'preferences') {
      updated.temperatureUnit =
        this.values.temperatureUnit;
    }

    if (section === 'power') {
      updated.autoStandby = this.values.autoStandby;
      updated.standbyMinutes = this.values.standbyMinutes;
    }

    try {
      this.writeStorage(updated);
      this.savedValues = { ...updated };

      if (section === 'display') {
        this.showSuccess(
          'Display preferences saved in this kiosk browser.'
        );
      }

      if (section === 'preferences') {
        this.showSuccess(
          'Temperature-unit preference saved in this kiosk browser.'
        );
      }

      if (section === 'power') {
        this.showSuccess(
          'Power preferences saved in this kiosk browser.'
        );
      }

    } catch {
      this.showError(
        'Unable to save preferences in browser storage.'
      );
    }
  }

  /* ============================================
     CANCEL ONE SECTION
  ============================================ */

  cancel(section: SettingsSection): void {
    if (section === 'display') {
      this.values = {
        ...this.values,
        brightness: this.savedValues.brightness,
        screenTimeout: this.savedValues.screenTimeout
      };
    }

    if (section === 'preferences') {
      this.values = {
        ...this.values,
        temperatureUnit:
          this.savedValues.temperatureUnit
      };
    }

    if (section === 'power') {
      this.values = {
        ...this.values,
        autoStandby: this.savedValues.autoStandby,
        standbyMinutes: this.savedValues.standbyMinutes
      };
    }

    this.showSuccess('Unsaved changes cancelled.');
  }

  /* ============================================
     REFRESH FROM BROWSER STORAGE
  ============================================ */

  refresh(): void {
    try {
      const stored = this.readStorage();

      this.savedValues = { ...stored };
      this.values = { ...stored };

      this.showSuccess(
        'General Settings reloaded from kiosk browser storage.'
      );

    } catch {
      this.showError(
        'Unable to refresh the stored preferences.'
      );
    }
  }

  /* ============================================
     NAVIGATION
  ============================================ */

  goBack(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}
