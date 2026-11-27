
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
  BlackCoffeeSettings as BackendBlackCoffeeSettings,
  MachineSettingsResponse,
  errorMessage
} from '../../core/api.service';

/* =========================================================
   GEMINI AUTOMATIC COFFEE MACHINE
   BLACK COFFEE SETTINGS

   Backend integration:
   GET  /api/v1/settings
   POST /api/v1/settings/refresh
   PUT  /api/v1/settings/timing
   PUT  /api/v1/settings/coffee

   Only controller-supported settings are editable.
========================================================= */

interface BlackCoffeeTiming {
  black_coffee_on: number;
  black_hot_water_on: number;
}

type TimingKey = keyof BlackCoffeeTiming;

interface TimingField {
  key: TimingKey;
  label: string;
  description: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

interface TimingGroup {
  title: string;
  eyebrow: string;
  description: string;
  icon: string;
  fields: TimingField[];
}

interface ReadOnlyField {
  label: string;
  description: string;
  key: keyof BackendBlackCoffeeSettings;
  unit: string;
}

@Component({
  selector: 'app-black-coffee-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="black-coffee-page">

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

          <div class="gemini-clock">
            {{ timeText() }}
          </div>

          <div class="gemini-date">
            {{ dateText() }}
          </div>

        </div>

        <div class="gemini-header-right"></div>

      </header>

      <!-- SCROLLABLE PAGE -->
      <div class="black-coffee-content">

        <!-- PAGE TITLE -->
        <div class="page-heading">

          <div class="heading-left">

            <div class="heading-icon">☕</div>

            <div>
              <span class="eyebrow">
                MACHINE CONFIGURATION
              </span>

              <h2>Black Coffee Settings</h2>

              <p>
                Configure black coffee preparation parameters
              </p>
            </div>

          </div>

          <button
            class="refresh-btn"
            type="button"
            [disabled]="loading || saving"
            (click)="refreshSettings()">

            <span class="refresh-icon">↻</span>

            {{ loading ? 'Loading...' : 'Refresh' }}

          </button>

        </div>

        <!-- SUCCESS MESSAGE -->
        @if (successMessage) {

          <div class="status-message success">

            <span class="message-icon">✓</span>

            <span class="message-text">
              {{ successMessage }}
            </span>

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

            <span class="message-icon">⚠</span>

            <span class="message-text">
              {{ error }}
            </span>

            <button
              type="button"
              aria-label="Dismiss error"
              (click)="clearMessages()">
              ×
            </button>

          </div>

        }

        <!-- CONTROLLER STATUS -->
        @if (!settingsLoaded) {

          <div class="loading-panel">

            <span class="loading-symbol">
              {{ loading ? '◷' : '⚠' }}
            </span>

            <div>

              <strong>
                {{
                  loading
                    ? 'Reading machine configuration'
                    : 'Controller settings unavailable'
                }}
              </strong>

              <p>
                {{
                  loading
                    ? 'Retrieving black coffee parameters from FastAPI.'
                    : 'Press Refresh to retry. Editing is disabled until the machine settings are available.'
                }}
              </p>

            </div>

          </div>

        }

        <section class="settings-content">

          <!-- =======================================
               CONTROLLER REPORTED PARAMETERS
          ======================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>

                <span class="eyebrow">
                  CONTROLLER CONFIGURATION
                </span>

                <h2>Black Coffee Parameters</h2>

                <p>
                  Current preparation values reported by the machine.
                </p>

              </div>

              <div class="card-icon">☕</div>

            </div>

            <div class="field-grid">

              @for (field of readOnlyFields; track field.key) {

                <div class="field">

                  <span class="field-label">
                    {{ field.label }}
                  </span>

                  <div class="number-control read-only-control">

                    <div class="read-only-value">

                      <strong>
                        {{
                          settingsLoaded
                            ? controllerValues[field.key]
                            : '—'
                        }}
                      </strong>

                      <span class="read-only-unit">
                        {{ field.unit }}
                      </span>

                    </div>

                    <span class="read-only-badge">
                      READ ONLY
                    </span>

                  </div>

                  <small>
                    {{ field.description }}
                  </small>

                </div>

              }

            </div>

            <div class="information-note">

              <span class="information-icon">ⓘ</span>

              <span>
                These values are received from the machine
                controller. Their update commands have not yet
                been verified, so editing is disabled.
              </span>

            </div>

          </section>

          <!-- =======================================
               BACKEND SUPPORTED TIMING SETTINGS
          ======================================== -->

          @for (group of settingGroups; track group.title) {

            <section class="settings-card">

              <div class="card-heading">

                <div>

                  <span class="eyebrow">
                    {{ group.eyebrow }}
                  </span>

                  <h2>{{ group.title }}</h2>

                  <p>
                    {{ group.description }}
                  </p>

                </div>

                <div class="card-icon">
                  {{ group.icon }}
                </div>

              </div>

              <div class="field-grid">

                @for (field of group.fields; track field.key) {

                  <label class="field">

                    <span class="field-label">
                      {{ field.label }}
                    </span>

                    <div class="number-control">

                      <button
                        class="step-btn"
                        type="button"
                        [attr.aria-label]="
                          'Decrease ' + field.label
                        "
                        [disabled]="
                          inputsDisabled ||
                          timing[field.key] <= field.min
                        "
                        (click)="adjust(field.key, -1)">
                        −
                      </button>

                      <input
                        type="number"
                        [name]="field.key"
                        [(ngModel)]="timing[field.key]"
                        [min]="field.min"
                        [max]="field.max"
                        [step]="field.step"
                        [disabled]="inputsDisabled"
                        [attr.aria-label]="field.label"
                        (ngModelChange)="clearMessages()">

                      <button
                        class="step-btn plus"
                        type="button"
                        [attr.aria-label]="
                          'Increase ' + field.label
                        "
                        [disabled]="
                          inputsDisabled ||
                          timing[field.key] >= field.max
                        "
                        (click)="adjust(field.key, 1)">
                        +
                      </button>

                      <span class="unit">
                        {{ field.unit }}
                      </span>

                    </div>

                    <small>
                      {{ field.description }}
                    </small>

                  </label>

                }

              </div>

            </section>

          }

          <!-- =======================================
               DECOCTION STRENGTH
          ======================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>

                <span class="eyebrow">
                  BREW CONFIGURATION
                </span>

                <h2>Decoction Strength</h2>

                <p>
                  Adjust the coffee decoction strength ratio.
                </p>

              </div>

              <div class="card-icon">☕</div>

            </div>

            <div class="field-grid">

              <label class="field">

                <span class="field-label">
                  Decoction Strength
                </span>

                <div class="number-control">

                  <button
                    class="step-btn"
                    type="button"
                    aria-label="Decrease decoction strength"
                    [disabled]="
                      inputsDisabled ||
                      decoctionStrength <= 1
                    "
                    (click)="adjustStrength(-1)">
                    −
                  </button>

                  <input
                    type="number"
                    name="decoction_strength"
                    [(ngModel)]="decoctionStrength"
                    min="1"
                    max="100000"
                    step="1"
                    [disabled]="inputsDisabled"
                    aria-label="Decoction Strength"
                    (ngModelChange)="clearMessages()">

                  <button
                    class="step-btn plus"
                    type="button"
                    aria-label="Increase decoction strength"
                    [disabled]="
                      inputsDisabled ||
                      decoctionStrength >= 100000
                    "
                    (click)="adjustStrength(1)">
                    +
                  </button>

                  <span class="unit">
                    ratio
                  </span>

                </div>

                <small>
                  Decoction strength ratio (1 to 100000)
                </small>

              </label>

            </div>

          </section>

          <!-- =======================================
               SUMMARY
          ======================================== -->

          <section class="settings-card summary-card">

            <div class="card-heading">

              <div>

                <span class="eyebrow">
                  CONFIGURATION OVERVIEW
                </span>

                <h2>Black Coffee Summary</h2>

                <p>
                  Review the configuration before saving.
                </p>

              </div>

              <div class="card-icon">📋</div>

            </div>

            <div class="summary-grid">

              <div class="summary-item">

                <span>Black Coffee On Time</span>

                <strong>
                  {{
                    settingsLoaded
                      ? timing.black_coffee_on + ' sec'
                      : '—'
                  }}
                </strong>

              </div>

              <div class="summary-item">

                <span>Black Hot Water On Time</span>

                <strong>
                  {{
                    settingsLoaded
                      ? timing.black_hot_water_on + ' sec'
                      : '—'
                  }}
                </strong>

              </div>

              <div class="summary-item">

                <span>Controller Coffee On Time</span>

                <strong>
                  {{
                    settingsLoaded
                      ? controllerValues.coffee_on_time + ' sec'
                      : '—'
                  }}
                </strong>

              </div>

              <div class="summary-item">

                <span>Controller Hot Water On Time</span>

                <strong>
                  {{
                    settingsLoaded
                      ? controllerValues.hot_water_on_time + ' sec'
                      : '—'
                  }}
                </strong>

              </div>

              <div class="summary-item">

                <span>Water Delay Time</span>

                <strong>
                  {{
                    settingsLoaded
                      ? controllerValues.water_delay_time + ' sec'
                      : '—'
                  }}
                </strong>

              </div>

              <div class="summary-item">

                <span>Decoction Strength</span>

                <strong>
                  {{
                    settingsLoaded
                      ? decoctionStrength
                      : '—'
                  }}
                </strong>

              </div>

              <div class="summary-item">

                <span>Motor Revolution Ratio</span>

                <strong>
                  {{
                    settingsLoaded
                      ? controllerValues.rev_ratio
                      : '—'
                  }}
                </strong>

              </div>

            </div>

            <p class="summary-note">
              Timing values update while editing. Save sends the
              updated values to FastAPI and waits for the
              controller acknowledgment.
            </p>

            <!-- ACTIONS -->
            <div class="card-actions">

              <button
                class="secondary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="cancel()">

                Cancel

              </button>

              <button
                class="secondary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="resetToSaved()">

                ↻ Revert Edits

              </button>

              <button
                class="primary-btn"
                type="button"
                [disabled]="inputsDisabled"
                (click)="save()">

                {{
                  saving
                    ? 'Saving...'
                    : '✓ Save Black Coffee'
                }}

              </button>

            </div>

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

    /* ==========================================
       GEMINI BLACK COFFEE
       MADRAS COFFEE GLASS THEME
       1024 x 600 TOUCHSCREEN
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
       FULL-SCREEN BACKGROUND
    ========================================== */

    .black-coffee-page {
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
      --amber: #ffad45;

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

      background: #21150f;
      color: var(--cream);

      font-family:
        "Segoe UI",
        Arial,
        sans-serif;
    }

    /* SAME BACKGROUND AS HOME */

    .black-coffee-page::before {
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

    /* MADRAS BROWN OVERLAY */

    .black-coffee-page::after {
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

    .black-coffee-page > * {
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

    /* ==========================================
       FROSTED GEMINI HEADER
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

    /* ==========================================
       SCROLLABLE CONTENT
    ========================================== */

    .black-coffee-content {
      flex: 1;
      min-width: 0;
      min-height: 0;

      padding: 2px 3px 12px;

      overflow-x: hidden;
      overflow-y: auto;

      scrollbar-width: thin;
      scrollbar-color: #805638 #21140e;
    }

    .black-coffee-content::-webkit-scrollbar {
      width: 7px;
    }

    .black-coffee-content::-webkit-scrollbar-thumb {
      background: #805638;
      border-radius: 10px;
    }

    /* ==========================================
       PAGE HEADING
    ========================================== */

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

    /* REFRESH */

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

      box-shadow: 0 3px 8px rgba(0,0,0,.25);
    }

    .refresh-btn:hover:not(:disabled) {
      background: rgba(128,86,56,.85);
    }

    .refresh-icon {
      font-size: 21px;
      line-height: 1;
    }

    /* ==========================================
       STATUS MESSAGES
    ========================================== */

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

    .message-icon {
      flex-shrink: 0;
      font-size: 15px;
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

    .loading-panel {
      align-items: flex-start;

      background: rgba(82,49,27,.68);
      border: 1px solid rgba(228,166,108,.5);

      color: #ffddb0;
    }

    .loading-symbol {
      font-size: 22px;
      color: #e4a66c;
    }

    .loading-panel strong {
      display: block;
      font-size: 12px;
    }

    .loading-panel p {
      margin: 5px 0 0;
      color: #e3c8ad;
      font-size: 10px;
      line-height: 1.5;
    }

    /* ==========================================
       FROSTED SETTINGS CARDS
    ========================================== */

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

    /* ==========================================
       FIELD GRID
    ========================================== */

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

    .field-label {
      color: #fff8ef;
    }

    .field small {
      color: #e0c8b0;
      font-size: 10px;
      font-weight: 400;
    }

    /* ==========================================
       TOUCHSCREEN NUMBER STEPPERS
    ========================================== */

    .number-control {
      width: 100%;
      min-width: 0;

      display: grid;

      grid-template-columns:
        48px
        minmax(0,1fr)
        48px
        35px;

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
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
    }

    .step-btn.plus:hover:not(:disabled) {
      filter: brightness(1.1);
    }

    .number-control input {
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

    .number-control input:focus {
      border-color: #e4a66c;

      box-shadow:
        0 0 0 2px rgba(213,139,77,.2);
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
      white-space: nowrap;
    }

    /* ==========================================
       READ-ONLY CONTROLLER VALUES
    ========================================== */

    .read-only-control {
      grid-template-columns: minmax(0,1fr) auto;
      gap: 10px;
    }

    .read-only-value {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      min-height: 48px;
      padding: 0 13px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;

      background: rgba(40,24,16,.7);

      color: #fff8ef;
    }

    .read-only-value strong {
      font-size: 16px;
      font-weight: 800;
    }

    .read-only-unit {
      font-size: 10px;
      color: #e4a66c;
      font-weight: 800;
    }

    .read-only-badge {
      align-self: center;

      padding: 8px;
      border: 1px solid rgba(228,166,108,.35);
      border-radius: 8px;

      color: #e0c8b0;
      background: rgba(40,24,16,.45);

      font-size: 9px;
      font-weight: 800;
      white-space: nowrap;
    }

    .information-note {
      display: flex;
      align-items: flex-start;
      gap: 9px;

      margin-top: 16px;
      padding: 12px;

      border: 1px solid rgba(228,166,108,.35);
      border-radius: 10px;

      background: rgba(40,24,16,.45);

      color: #e3c8ad;
      font-size: 10px;
      line-height: 1.5;
    }

    .information-icon {
      color: #e4a66c;
      font-size: 17px;
    }

    /* ==========================================
       SUMMARY
    ========================================== */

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
      margin: 12px 0 0;

      color: #e0c8b0;
      font-size: 10px;
    }

    /* ==========================================
       ACTION BUTTONS
    ========================================== */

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
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;

      box-shadow:
        0 3px 8px rgba(0,0,0,.25);
    }

    .primary-btn:hover:not(:disabled) {
      filter: brightness(1.1);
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

    /* ==========================================
       FOCUS STATES
    ========================================== */

    button:focus-visible,
    input:focus-visible {
      outline: 2px solid #ffd09f;
      outline-offset: 2px;
    }

    /* ==========================================
       RESPONSIVE
    ========================================== */

    @media (max-width: 900px) {

      .summary-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }

    }

    @media (max-width: 650px) {

      .black-coffee-page {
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

      .field-grid {
        grid-template-columns: 1fr;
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

      .number-control {
        grid-template-columns:
          43px minmax(0,1fr) 43px 27px;
        gap: 4px;
      }

      .read-only-control {
        grid-template-columns: minmax(0,1fr);
      }

      .number-control input {
        font-size: 14px;
      }

      .step-btn {
        min-height: 45px;
      }

      .card-actions button {
        flex: 1;
      }

    }

    @media (max-height: 650px) {

      .black-coffee-page {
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
export class BlackCoffeeSettings implements OnInit {

  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  /* ==========================================
     LIVE HEADER CLOCK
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

  /* ==========================================
     PAGE STATE
  ========================================== */

  loading = false;
  saving = false;
  settingsLoaded = false;

  error = '';
  successMessage = '';

  get inputsDisabled(): boolean {
    return (
      this.loading ||
      this.saving ||
      !this.settingsLoaded
    );
  }

  /* ==========================================
     EDITABLE TIMING VALUES
  ========================================== */

  timing: BlackCoffeeTiming = {
    black_coffee_on: 0,
    black_hot_water_on: 0
  };

  private savedTiming: BlackCoffeeTiming = {
    ...this.timing
  };

  decoctionStrength = 0;
  private savedDecoctionStrength = 0;

  /* ==========================================
     READ-ONLY CONTROLLER VALUES
  ========================================== */

  controllerValues: BackendBlackCoffeeSettings = {
    coffee_on_time: 0,
    hot_water_on_time: 0,
    water_delay_time: 0,
    rev_ratio: 0
  };

  readonly readOnlyFields: ReadOnlyField[] = [
    {
      key: 'coffee_on_time',
      label: 'Coffee On Time',
      description:
        'Preparation timing reported in the settings snapshot',
      unit: 'sec'
    },
    {
      key: 'hot_water_on_time',
      label: 'Hot Water On Time',
      description:
        'Hot water timing reported in the settings snapshot',
      unit: 'sec'
    },
    {
      key: 'water_delay_time',
      label: 'Water Delay Time',
      description:
        'Black coffee water delay reported by the controller',
      unit: 'sec'
    },
    {
      key: 'rev_ratio',
      label: 'Motor Revolution Ratio',
      description:
        'Current black coffee revolution ratio',
      unit: 'ratio'
    }
  ];

  /* ==========================================
     EDITABLE FIELD GROUP
  ========================================== */

  readonly settingGroups: TimingGroup[] = [
    {
      eyebrow: 'PREPARATION CONTROL',
      title: 'Black Coffee Timing',
      description:
        'Configure supported black coffee timing parameters.',
      icon: '⏱️',

      fields: [
        {
          key: 'black_coffee_on',
          label: 'Black Coffee On Time',
          description:
            'Black coffee dispensing time · 0.01-second increments',
          unit: 'sec',
          min: 0,
          max: 3600,
          step: 0.01
        },
        {
          key: 'black_hot_water_on',
          label: 'Black Hot Water On Time',
          description:
            'Hot water dispensing time for black coffee',
          unit: 'sec',
          min: 0,
          max: 3600,
          step: 0.01
        }
      ]
    }
  ];

  private readonly timingLimits: Record<
    TimingKey,
    { min: number; max: number; step: number }
  > = {
      black_coffee_on: {
        min: 0,
        max: 3600,
        step: 0.01
      },
      black_hot_water_on: {
        min: 0,
        max: 3600,
        step: 0.01
      }
    };

  /* ==========================================
     LIFECYCLE
  ========================================== */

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

  /* ==========================================
     VALIDATION
  ========================================== */

  private validNumber(value: unknown): value is number {
    return (
      typeof value === 'number' &&
      Number.isFinite(value)
    );
  }

  private validInteger(value: unknown): value is number {
    return (
      typeof value === 'number' &&
      Number.isInteger(value)
    );
  }

  private validTiming(value: unknown): value is number {
    if (!this.validNumber(value)) {
      return false;
    }

    if (value < 0 || value > 3600) {
      return false;
    }

    return Math.abs(
      value * 100 - Math.round(value * 100)
    ) < 0.000001;
  }

  private validateResponse(
    data: MachineSettingsResponse
  ): void {
    if (
      !data ||
      !data.black_coffee ||
      !data.coffee ||
      !data.timing
    ) {
      throw new Error(
        'Incomplete Black Coffee settings response.'
      );
    }

    if (!this.validInteger(data.coffee.strength_ratio)) {
      throw new Error(
        'Invalid decoction strength value received.'
      );
    }

    const current = data.black_coffee;

    for (const field of this.readOnlyFields) {
      if (!this.validNumber(current[field.key])) {
        throw new Error(
          'Invalid controller value for ' + field.label + '.'
        );
      }
    }

    if (
      !this.validNumber(data.timing.black_coffee_on) ||
      !this.validNumber(data.timing.black_hot_water_on)
    ) {
      throw new Error(
        'Invalid Black Coffee timing values received.'
      );
    }
  }

  private readableError(err: unknown): string {
    if (err instanceof Error && err.name !== 'HttpErrorResponse') {
      return err.message;
    }

    return errorMessage(err);
  }

  /* ==========================================
     LOAD FROM FASTAPI
  ========================================== */

  async loadSettings(forceRefresh: boolean): Promise<void> {
    if (this.loading || this.saving) {
      return;
    }

    this.loading = true;
    this.clearMessages();
    this.cdr.markForCheck();

    try {
      let data: MachineSettingsResponse;

      if (forceRefresh) {
        data = await this.api.refreshMachineSettings();
      } else {
        try {
          data = await this.api.getMachineSettings();
        } catch (err) {
          // A 503 can mean that the controller settings
          // have not been requested yet.
          // Request a controller refresh in that case.
          const code =
            typeof err === 'object' &&
              err !== null &&
              'status' in err
              ? (err as { status?: number }).status
              : undefined;

          if (code !== 503) {
            throw err;
          }

          data = await this.api.refreshMachineSettings();
        }
      }

      this.validateResponse(data);

      this.timing = {
        black_coffee_on: data.timing.black_coffee_on,
        black_hot_water_on: data.timing.black_hot_water_on
      };

      this.savedTiming = { ...this.timing };

      this.decoctionStrength = data.coffee.strength_ratio;
      this.savedDecoctionStrength = data.coffee.strength_ratio;

      this.controllerValues = {
        ...data.black_coffee
      };

      this.settingsLoaded = true;

      if (forceRefresh) {
        this.showSuccess(
          'Black Coffee settings refreshed from the controller.'
        );
      }

    } catch (err) {
      this.showError(
        'Unable to load Black Coffee settings: ' +
        this.readableError(err)
      );

    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  /* ==========================================
     TOUCHSCREEN STEPPER
  ========================================== */

  adjust(
    field: TimingKey,
    direction: number
  ): void {
    if (this.inputsDisabled) {
      return;
    }

    const limit = this.timingLimits[field];

    const current = Number(this.timing[field]);

    const safeCurrent = Number.isFinite(current)
      ? current
      : limit.min;

    const next = safeCurrent + direction * limit.step;

    const clamped = Math.min(
      limit.max,
      Math.max(limit.min, next)
    );

    this.timing = {
      ...this.timing,
      [field]: Number(clamped.toFixed(2))
    };

    this.clearMessages();
  }

  adjustStrength(direction: number): void {
    if (this.inputsDisabled) {
      return;
    }

    const current = Number(this.decoctionStrength);
    const safeCurrent = Number.isFinite(current) ? Math.round(current) : 1;
    const next = safeCurrent + direction;

    this.decoctionStrength = Math.min(100000, Math.max(1, next));
    this.clearMessages();
  }

  /* ==========================================
     MESSAGES
  ========================================== */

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

  /* ==========================================
     SAVE TO FASTAPI
  ========================================== */

  async save(): Promise<void> {
    if (this.inputsDisabled) {
      return;
    }

    this.clearMessages();

    if (!this.validTiming(this.timing.black_coffee_on)) {
      this.showError(
        'Black Coffee On Time must be between 0 and 3600 seconds with at most 2 decimal places.'
      );
      return;
    }

    if (!this.validTiming(this.timing.black_hot_water_on)) {
      this.showError(
        'Black Hot Water On Time must be between 0 and 3600 seconds with at most 2 decimal places.'
      );
      return;
    }

    const strength = this.decoctionStrength;

    if (
      !this.validInteger(strength) ||
      strength < 1 ||
      strength > 100000
    ) {
      this.showError(
        'Decoction strength must be a whole number between 1 and 100000.'
      );
      return;
    }

    const changes: BlackCoffeeTiming = {
      ...this.timing
    };

    this.saving = true;
    this.cdr.markForCheck();

    try {
      const result =
        await this.api.updateTimingSettings(changes);

      if (
        !this.validTiming(result?.black_coffee_on) ||
        !this.validTiming(result?.black_hot_water_on)
      ) {
        throw new Error(
          'Invalid timing confirmation received from the controller.'
        );
      }

      this.timing = {
        black_coffee_on: result.black_coffee_on,
        black_hot_water_on: result.black_hot_water_on
      };

      this.savedTiming = { ...this.timing };

      if (strength !== this.savedDecoctionStrength) {
        const coffeeResult =
          await this.api.updateCoffeeSettings({
            strength_ratio: strength
          });

        if (!this.validInteger(coffeeResult?.strength_ratio)) {
          throw new Error(
            'Invalid decoction strength confirmation received from the controller.'
          );
        }

        this.decoctionStrength = coffeeResult.strength_ratio;
        this.savedDecoctionStrength = coffeeResult.strength_ratio;
      }

      this.showSuccess(
        'Black Coffee settings confirmed by the controller.'
      );

    } catch (err) {
      this.showError(this.readableError(err));

    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  /* ==========================================
     CANCEL / REVERT
  ========================================== */

  cancel(): void {
    if (this.inputsDisabled) {
      return;
    }

    this.timing = { ...this.savedTiming };
    this.decoctionStrength = this.savedDecoctionStrength;
    this.clearMessages();
  }

  resetToSaved(): void {
    if (this.inputsDisabled) {
      return;
    }

    this.timing = { ...this.savedTiming };
    this.decoctionStrength = this.savedDecoctionStrength;

    this.showSuccess(
      'Unsaved edits reverted to the last confirmed values.'
    );
  }

  /* ==========================================
     REFRESH CONTROLLER
  ========================================== */

  refreshSettings(): void {
    void this.loadSettings(true);
  }

  /* ==========================================
     NAVIGATION
  ========================================== */

  back(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}
