
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';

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
  HotWaterSettings as BackendHotWaterSettings,
  MachineSettingsResponse,
  errorMessage
} from '../../core/api.service';

/* =========================================================
   GEMINI AUTOMATIC COFFEE MACHINE
   HOT WATER SETTINGS — FASTAPI INTEGRATION

   GET  /api/v1/settings
   POST /api/v1/settings/refresh
   PUT  /api/v1/settings/temperature
   PUT  /api/v1/settings/timing

   Editable:
      hot_water_min
      hot_water_max
      hot_water_on

   Read-only:
      hot_water.on_time
      hot_water.delay_time

   Water quantity in ml has no verified backend field.
========================================================= */

interface HotWaterValues {
  temperature_min: number;
  temperature_max: number;
  dispensing_time: number;
}

type HotWaterField = keyof HotWaterValues;
type HotWaterSection = 'temperature' | 'timing';

@Component({
  selector: 'app-hot-water-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="hot-water-page">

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
      <div class="hot-water-content">

        <!-- PAGE HEADING -->
        <div class="page-heading">

          <div class="heading-left">
            <div class="heading-icon">💧</div>

            <div>
              <span class="eyebrow">
                MACHINE CONFIGURATION
              </span>

              <h2>Hot Water Configuration</h2>

              <p>
                Configure hot water dispensing parameters
              </p>
            </div>
          </div>

          <button
            class="refresh-btn"
            type="button"
            [disabled]="loading || !!saving"
            (click)="refresh()">

            <span class="refresh-icon">↻</span>
            {{ loading ? 'Loading...' : 'Refresh' }}

          </button>
        </div>

        <!-- STATUS MESSAGES -->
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

        @if (!settingsLoaded) {
          <div class="status-message loading-message">
            <span>{{ loading ? '◷' : '⚠' }}</span>

            <span>
              {{
                loading
                  ? 'Reading hot water settings from the controller...'
                  : 'Machine settings unavailable. Press Refresh to retry.'
              }}
            </span>
          </div>
        }

        <section class="settings-content">

          <!-- WATER QUANTITY / CONTROLLER INFO -->
          <section class="settings-card">

            <div class="card-heading">
              <div>
                <span class="eyebrow">
                  WATER CONFIGURATION
                </span>

                <h2>Water Quantity</h2>

                <p>
                  Current controller configuration for hot water.
                </p>
              </div>

              <div class="card-icon">💧</div>
            </div>

            <div class="field-grid">

              <div class="field">

                <span>Water Quantity</span>

                <div class="readonly-control">
                  <strong>Not available</strong>
                  <span class="readonly-badge">
                    UNSUPPORTED
                  </span>
                </div>

                <small>
                  The current controller API does not provide
                  a calibrated water quantity in ml.
                </small>

              </div>

              <div class="field">

                <span>Controller Water On Time</span>

                <div class="readonly-control">

                  <strong>
                    {{
                      settingsLoaded
                        ? controllerWater.on_time
                        : '—'
                    }}
                  </strong>

                  <span class="unit">sec</span>

                </div>

                <small>
                  Water on-time reported by the controller.
                </small>

              </div>

              <div class="field">

                <span>Controller Water Delay</span>

                <div class="readonly-control">

                  <strong>
                    {{
                      settingsLoaded
                        ? controllerWater.delay_time
                        : '—'
                    }}
                  </strong>

                  <span class="unit">sec</span>

                </div>

                <small>
                  Water delay reported by the controller.
                </small>

              </div>

            </div>

            <div class="information-note">
              <span>ⓘ</span>

              <span>
                Quantity control in millilitres requires
                controller support or verified calibration.
                The temperature and dispensing-time
                settings below are connected to FastAPI.
              </span>
            </div>

          </section>

          <!-- WATER TEMPERATURE -->
          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  TEMPERATURE CONTROL
                </span>

                <h2>Water Temperature</h2>

                <p>
                  Configure minimum and maximum temperatures.
                </p>
              </div>

              <div class="card-icon">🌡️</div>

            </div>

            <div class="field-grid">

              <!-- MINIMUM -->
              <label class="field">

                <span>Minimum Temperature</span>

                <div class="number-control">

                  <button
                    type="button"
                    class="step-btn"
                    aria-label="Decrease minimum temperature"
                    [disabled]="inputsDisabled"
                    (click)="adjust('temperature_min', -1)">
                    −
                  </button>

                  <input
                    type="number"
                    name="temperature_min"
                    [(ngModel)]="values.temperature_min"
                    min="0"
                    [max]="temperatureLimit"
                    step="1"
                    [disabled]="inputsDisabled"
                    (ngModelChange)="clearMessages()">

                  <button
                    type="button"
                    class="step-btn plus"
                    aria-label="Increase minimum temperature"
                    [disabled]="inputsDisabled"
                    (click)="adjust('temperature_min', 1)">
                    +
                  </button>

                  <span class="unit">°C</span>

                </div>

              </label>

              <!-- MAXIMUM -->
              <label class="field">

                <span>Maximum Temperature</span>

                <div class="number-control">

                  <button
                    type="button"
                    class="step-btn"
                    aria-label="Decrease maximum temperature"
                    [disabled]="inputsDisabled"
                    (click)="adjust('temperature_max', -1)">
                    −
                  </button>

                  <input
                    type="number"
                    name="temperature_max"
                    [(ngModel)]="values.temperature_max"
                    min="0"
                    [max]="temperatureLimit"
                    step="1"
                    [disabled]="inputsDisabled"
                    (ngModelChange)="clearMessages()">

                  <button
                    type="button"
                    class="step-btn plus"
                    aria-label="Increase maximum temperature"
                    [disabled]="inputsDisabled"
                    (click)="adjust('temperature_max', 1)">
                    +
                  </button>

                  <span class="unit">°C</span>

                </div>

              </label>

            </div>

            <p class="limit-note">
              Controller maximum: {{ temperatureLimit }}°C.
              Minimum cannot exceed maximum.
            </p>

            <div class="card-actions">

              <button
                type="button"
                class="secondary-btn"
                [disabled]="inputsDisabled"
                (click)="cancel('temperature')">
                Cancel
              </button>

              <button
                type="button"
                class="primary-btn"
                [disabled]="inputsDisabled"
                (click)="save('temperature')">

                {{
                  saving === 'temperature'
                    ? 'Saving...'
                    : '✓ Save Temperature'
                }}

              </button>

            </div>

          </section>

          <!-- DISPENSING TIME -->
          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  DISPENSING CONTROL
                </span>

                <h2>Dispensing Time</h2>

                <p>
                  Configure hot water dispensing duration.
                </p>
              </div>

              <div class="card-icon">⏱️</div>

            </div>

            <div class="field-grid single-field">

              <label class="field">

                <span>Dispensing Duration</span>

                <div class="number-control">

                  <button
                    type="button"
                    class="step-btn"
                    aria-label="Decrease dispensing duration"
                    [disabled]="inputsDisabled"
                    (click)="adjust('dispensing_time', -1)">
                    −
                  </button>

                  <input
                    type="number"
                    name="dispensing_time"
                    [(ngModel)]="values.dispensing_time"
                    min="0"
                    max="3600"
                    step="0.01"
                    [disabled]="inputsDisabled"
                    (ngModelChange)="clearMessages()">

                  <button
                    type="button"
                    class="step-btn plus"
                    aria-label="Increase dispensing duration"
                    [disabled]="inputsDisabled"
                    (click)="adjust('dispensing_time', 1)">
                    +
                  </button>

                  <span class="unit">sec</span>

                </div>

                <small>
                  Configured dispensing duration.
                </small>

              </label>

            </div>

            <div class="card-actions">

              <button
                type="button"
                class="secondary-btn"
                [disabled]="inputsDisabled"
                (click)="cancel('timing')">
                Cancel
              </button>

              <button
                type="button"
                class="primary-btn"
                [disabled]="inputsDisabled"
                (click)="save('timing')">

                {{
                  saving === 'timing'
                    ? 'Saving...'
                    : '✓ Save Timing'
                }}

              </button>

            </div>

          </section>

          <!-- SUMMARY -->
          <section class="settings-card summary-card">

            <div class="card-heading">
              <div>
                <span class="eyebrow">
                  CONFIGURATION OVERVIEW
                </span>

                <h2>Hot Water Settings Summary</h2>

                <p>
                  Review current values before saving.
                </p>
              </div>

              <div class="card-icon">📋</div>
            </div>

            <div class="summary-grid">

              <div class="summary-item">
                <span>Water Quantity</span>
                <strong>Not available</strong>
              </div>

              <div class="summary-item">
                <span>Minimum Temperature</span>

                <strong>
                  {{
                    settingsLoaded
                      ? values.temperature_min + ' °C'
                      : '—'
                  }}
                </strong>
              </div>

              <div class="summary-item">
                <span>Maximum Temperature</span>

                <strong>
                  {{
                    settingsLoaded
                      ? values.temperature_max + ' °C'
                      : '—'
                  }}
                </strong>
              </div>

              <div class="summary-item">
                <span>Dispensing Time</span>

                <strong>
                  {{
                    settingsLoaded
                      ? values.dispensing_time + ' sec'
                      : '—'
                  }}
                </strong>
              </div>

              <div class="summary-item">
                <span>Controller Water Delay</span>

                <strong>
                  {{
                    settingsLoaded
                      ? controllerWater.delay_time + ' sec'
                      : '—'
                  }}
                </strong>
              </div>

            </div>

            <p class="summary-note">
              The summary updates while editing.
              Values are committed only after FastAPI
              confirms the save request.
            </p>

          </section>

        </section>

      </div>

      <!-- FIXED FOOTER -->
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

    /* ============================================
       GEMINI HOT WATER SETTINGS
       MADRAS COFFEE GLASS THEME
       DESIGNED FOR 1024 x 600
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

    .hot-water-page,
    .hot-water-page *,
    .hot-water-page *::before,
    .hot-water-page *::after {
      box-sizing: border-box;
    }

    .hot-water-page {
      --cream: #fff8ef;
      --muted: #bca58f;
      --accent: #d58b4d;
      --gold: #e4a66c;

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

    /* MADRAS COFFEE BACKGROUND */

    .hot-water-page::before {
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

    .hot-water-page::after {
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

    .hot-water-page > * {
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
       FROSTED HEADER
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

    .gemini-brand-details h1 {
      margin: 0;

      color: #fff8ef;
      font-size: 17px;
      font-weight: 900;
      letter-spacing: 1.6px;
      line-height: 1;
    }

    .gemini-brand-details span {
      display: block;
      margin-top: 3px;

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
       SCROLLABLE CONTENT
    ============================================ */

    .hot-water-content {
      flex: 1;
      min-width: 0;
      min-height: 0;

      overflow-x: hidden;
      overflow-y: auto;

      padding: 2px 3px 12px;

      scrollbar-width: thin;
      scrollbar-color: #805638 #21140e;
    }

    .hot-water-content::-webkit-scrollbar {
      width: 7px;
    }

    .hot-water-content::-webkit-scrollbar-track {
      background: transparent;
    }

    .hot-water-content::-webkit-scrollbar-thumb {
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

    .refresh-icon {
      font-size: 21px;
      line-height: 1;
    }

    .refresh-btn:hover:not(:disabled) {
      background: rgba(128,86,56,.85);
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
      -webkit-backdrop-filter: blur(8px);
    }

    .status-message span:nth-child(2) {
      flex: 1;
    }

    .status-message button {
      border: 0;
      background: transparent;
      color: inherit;
      font-size: 21px;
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

    .status-message.loading-message {
      color: #ffddb0;
      background: rgba(85,48,27,.65);
      border: 1px solid rgba(255,173,69,.4);
    }

    /* ============================================
       GLASS SETTINGS CARDS
    ============================================ */

    .settings-content {
      display: flex;
      flex-direction: column;
      gap: 13px;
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

    .field > span {
      color: #fff8ef;
    }

    .field small {
      color: #e0c8b0;
      font-size: 10px;
      font-weight: 400;
    }

    /* ============================================
       TOUCHSCREEN CONTROLS
    ============================================ */

    .number-control {
      display: grid;
      grid-template-columns:
        48px minmax(0,1fr) 48px 35px;
      gap: 7px;

      align-items: stretch;
      min-width: 0;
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

    /* ============================================
       READ-ONLY CONTROLLER DATA
    ============================================ */

    .readonly-control {
      min-height: 48px;
      padding: 0 12px;

      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;

      background: rgba(40,24,16,.7);
      color: #fff8ef;
    }

    .readonly-control strong {
      font-size: 16px;
      font-weight: 800;
    }

    .readonly-badge {
      padding: 7px;
      border-radius: 8px;

      border: 1px solid rgba(228,166,108,.32);
      background: rgba(228,166,108,.12);

      color: #e4a66c;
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

    .information-note > span:first-child {
      color: #e4a66c;
      font-size: 17px;
    }

    .limit-note,
    .summary-note {
      margin: 12px 0 0;
      color: #e0c8b0;
      font-size: 10px;
    }

    /* ============================================
       SAVE AND CANCEL
    ============================================ */

    .card-actions {
      display: flex;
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
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
    }

    .primary-btn:hover:not(:disabled) {
      filter: brightness(1.1);
    }

    /* ============================================
       SUMMARY
    ============================================ */

    .summary-grid {
      display: grid;
      grid-template-columns:
        repeat(4,minmax(0,1fr));
      gap: 11px;
    }

    .summary-item {
      min-width: 0;
      min-height: 68px;
      padding: 12px;

      border: 1px solid rgba(228,166,108,.38);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.5),
        rgba(43,27,18,.49)
      );
    }

    .summary-item span {
      display: block;
      margin-bottom: 7px;

      color: #e3c8ad;
      font-size: 10px;
    }

    .summary-item strong {
      color: #fff8ef;
      font-size: 15px;
      font-weight: 800;
      overflow-wrap: anywhere;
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
    }

    .footer-button:hover:not(:disabled) {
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
      .summary-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }
    }

    @media (max-width: 650px) {
      .hot-water-page {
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

      .field-grid,
      .summary-grid {
        grid-template-columns: 1fr;
      }

      .page-heading h2 {
        font-size: 17px;
      }

      .heading-icon {
        width: 37px;
        height: 37px;
      }

      .settings-card {
        padding: 12px;
      }

      .footer-button {
        min-width: 95px;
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
      .hot-water-page {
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
export class HotWaterSettings implements OnInit {

  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  /* ============================================
     CLOCK
  ============================================ */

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

  /* ============================================
     PAGE STATE
  ============================================ */

  loading = false;
  settingsLoaded = false;

  saving: '' | HotWaterSection = '';

  error = '';
  successMessage = '';

  get inputsDisabled(): boolean {
    return (
      this.loading ||
      this.saving !== '' ||
      !this.settingsLoaded
    );
  }

  /* ============================================
     EDITABLE SETTINGS

     Initial zeros are display placeholders.
     They are never saved before backend load.
  ============================================ */

  values: HotWaterValues = {
    temperature_min: 0,
    temperature_max: 0,
    dispensing_time: 0
  };

  private originalValues: HotWaterValues = {
    ...this.values
  };

  /* ============================================
     CONTROLLER SNAPSHOT
  ============================================ */

  controllerWater: BackendHotWaterSettings = {
    on_time: 0,
    delay_time: 0
  };

  /* ============================================
     TEMPERATURE LIMIT

     Updated from GET /settings:
       limits.max_temp.hot_water
  ============================================ */

  temperatureLimit = 80;

  /* ============================================
     LIFECYCLE
  ============================================ */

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

  /* ============================================
     VALIDATION HELPERS
  ============================================ */

  private validNumber(value: unknown): value is number {
    return (
      typeof value === 'number' &&
      Number.isFinite(value)
    );
  }

  private validTemperature(value: unknown): value is number {
    return (
      this.validNumber(value) &&
      Number.isInteger(value) &&
      value >= 0 &&
      value <= this.temperatureLimit
    );
  }

  private validTiming(value: unknown): value is number {
    return (
      this.validNumber(value) &&
      value >= 0 &&
      value <= 3600 &&
      Math.abs(
        value * 100 - Math.round(value * 100)
      ) < 0.000001
    );
  }

  private readableError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      return errorMessage(err);
    }

    if (err instanceof Error) {
      return err.message;
    }

    return errorMessage(err);
  }

  /* ============================================
     MESSAGES
  ============================================ */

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

  /* ============================================
     RESPONSE VALIDATION
  ============================================ */

  private validateResponse(
    data: MachineSettingsResponse
  ): void {
    if (
      !data ||
      !data.hot_water ||
      !data.temperature ||
      !data.timing ||
      !data.limits?.max_temp
    ) {
      throw new Error(
        'Incomplete hot water settings response.'
      );
    }

    if (
      !this.validNumber(data.hot_water.on_time) ||
      !this.validNumber(data.hot_water.delay_time)
    ) {
      throw new Error(
        'Invalid hot water controller values.'
      );
    }

    const limit = data.limits.max_temp.hot_water;

    if (
      !this.validNumber(limit) ||
      !Number.isInteger(limit) ||
      limit < 0 ||
      limit > 80
    ) {
      throw new Error(
        'Invalid hot water temperature limit.'
      );
    }

    if (
      !this.validNumber(data.temperature.hot_water_min) ||
      !this.validNumber(data.temperature.hot_water_max)
    ) {
      throw new Error(
        'Invalid hot water temperature values.'
      );
    }

    if (
      !this.validNumber(data.timing.hot_water_on)
    ) {
      throw new Error(
        'Invalid dispensing time received.'
      );
    }
  }

  /* ============================================
     LOAD FROM FASTAPI
  ============================================ */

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
          if (
            err instanceof HttpErrorResponse &&
            err.status === 503
          ) {
            data = await this.api.refreshMachineSettings();
          } else {
            throw err;
          }
        }
      }

      this.validateResponse(data);

      this.temperatureLimit =
        data.limits.max_temp.hot_water;

      this.values = {
        temperature_min:
          data.temperature.hot_water_min,
        temperature_max:
          data.temperature.hot_water_max,
        dispensing_time:
          data.timing.hot_water_on
      };

      this.originalValues = { ...this.values };

      this.controllerWater = {
        ...data.hot_water
      };

      this.settingsLoaded = true;

      if (forceRefresh) {
        this.showSuccess(
          'Hot water settings refreshed from the controller.'
        );
      }

    } catch (err) {
      this.showError(
        'Unable to load Hot Water settings: ' +
        this.readableError(err)
      );
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  /* ============================================
     STEPPER CONTROL
  ============================================ */

  adjust(
    field: HotWaterField,
    direction: number
  ): void {

    if (this.inputsDisabled) {
      return;
    }

    const limits: Record<
      HotWaterField,
      { min: number; max: number; step: number }
    > = {
      temperature_min: {
        min: 0,
        max: this.temperatureLimit,
        step: 1
      },
      temperature_max: {
        min: 0,
        max: this.temperatureLimit,
        step: 1
      },
      dispensing_time: {
        min: 0,
        max: 3600,
        step: 0.01
      }
    };

    const limit = limits[field];

    const current = Number(this.values[field]);

    const safeValue = Number.isFinite(current)
      ? current
      : limit.min;

    const next = safeValue + direction * limit.step;

    const bounded = Math.min(
      limit.max,
      Math.max(limit.min, next)
    );

    const precision =
      field === 'dispensing_time' ? 2 : 0;

    this.values = {
      ...this.values,
      [field]: Number(bounded.toFixed(precision))
    };

    this.clearMessages();
  }

  /* ============================================
     SAVE SECTION
  ============================================ */

  save(section: HotWaterSection): void {
    if (section === 'temperature') {
      void this.saveTemperature();
    } else {
      void this.saveTiming();
    }
  }

  /* ============================================
     SAVE TEMPERATURE
  ============================================ */

  private async saveTemperature(): Promise<void> {

    if (this.inputsDisabled) {
      return;
    }

    this.clearMessages();

    const min = this.values.temperature_min;
    const max = this.values.temperature_max;

    if (
      !this.validTemperature(min) ||
      !this.validTemperature(max)
    ) {
      this.showError(
        'Water temperature must be a whole number between 0 and ' +
        this.temperatureLimit +
        '°C.'
      );
      return;
    }

    if (min > max) {
      this.showError(
        'Minimum temperature cannot exceed maximum temperature.'
      );
      return;
    }

    this.saving = 'temperature';
    this.cdr.markForCheck();

    try {

      const result =
        await this.api.updateTemperatureSettings({
          hot_water_min: min,
          hot_water_max: max
        });

      if (
        !this.validTemperature(result?.hot_water_min) ||
        !this.validTemperature(result?.hot_water_max)
      ) {
        throw new Error(
          'Invalid temperature confirmation received.'
        );
      }

      this.values = {
        ...this.values,
        temperature_min: result.hot_water_min,
        temperature_max: result.hot_water_max
      };

      this.originalValues = {
        ...this.originalValues,
        temperature_min: result.hot_water_min,
        temperature_max: result.hot_water_max
      };

      this.showSuccess(
        'Hot water temperature settings confirmed by the controller.'
      );

    } catch (err) {
      this.showError(this.readableError(err));
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  /* ============================================
     SAVE DISPENSING TIME
  ============================================ */

  private async saveTiming(): Promise<void> {

    if (this.inputsDisabled) {
      return;
    }

    this.clearMessages();

    const duration = this.values.dispensing_time;

    if (!this.validTiming(duration)) {
      this.showError(
        'Dispensing time must be between 0 and 3600 seconds with at most 2 decimal places.'
      );
      return;
    }

    this.saving = 'timing';
    this.cdr.markForCheck();

    try {

      const result =
        await this.api.updateTimingSettings({
          hot_water_on: duration
        });

      if (!this.validTiming(result?.hot_water_on)) {
        throw new Error(
          'Invalid timing confirmation received.'
        );
      }

      this.values = {
        ...this.values,
        dispensing_time: result.hot_water_on
      };

      this.originalValues = {
        ...this.originalValues,
        dispensing_time: result.hot_water_on
      };

      this.showSuccess(
        'Hot water dispensing time confirmed by the controller.'
      );

    } catch (err) {
      this.showError(this.readableError(err));
    } finally {
      this.saving = '';
      this.cdr.markForCheck();
    }
  }

  /* ============================================
     CANCEL SECTION
  ============================================ */

  cancel(section: HotWaterSection): void {

    if (this.inputsDisabled) {
      return;
    }

    if (section === 'temperature') {

      this.values = {
        ...this.values,
        temperature_min:
          this.originalValues.temperature_min,
        temperature_max:
          this.originalValues.temperature_max
      };

    } else {

      this.values = {
        ...this.values,
        dispensing_time:
          this.originalValues.dispensing_time
      };

    }

    this.clearMessages();
  }

  /* ============================================
     REFRESH FROM CONTROLLER
  ============================================ */

  refresh(): void {
    void this.loadSettings(true);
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
