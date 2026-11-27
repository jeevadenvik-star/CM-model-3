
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
import { HttpErrorResponse } from '@angular/common/http';

import {
  ApiService,
  MachineSettingsResponse,
  MilkSettings as BackendMilkSettings,
  errorMessage
} from '../../core/api.service';

/* =========================================================
   GEMINI AUTOMATIC COFFEE MACHINE
   MILK SETTINGS — FASTAPI INTEGRATION

   GET  /api/v1/settings
   POST /api/v1/settings/refresh
   PUT  /api/v1/settings/temperature
   PUT  /api/v1/settings/timing

   Supported editable controller fields:
     milk_min
     milk_max
     milk_on
     coffee_milk_on

   Read-only controller snapshot:
     milk.on_time
     milk.delay_time
     milk.rev_ratio

   No verified milk_quantity update endpoint exists.
========================================================= */

interface MilkValues {
  temperature_min: number;
  temperature_max: number;
  milk_on_time: number;
  coffee_milk_on_time: number;
}

type MilkField = keyof MilkValues;
type SaveSection = 'temperature' | 'timing';

interface MilkFieldDefinition {
  key: MilkField;
  label: string;
  description: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

interface MilkSection {
  id: SaveSection;
  eyebrow: string;
  title: string;
  description: string;
  icon: string;
  fields: MilkFieldDefinition[];
}

@Component({
  selector: 'app-milk-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="milk-page">

      <!-- ====================================
           GEMINI HEADER
      ===================================== -->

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

      <!-- ====================================
           SCROLLABLE CONTENT
      ===================================== -->

      <div class="milk-content">

        <!-- PAGE HEADING -->

        <div class="page-heading">

          <div class="heading-left">

            <div class="heading-icon">🥛</div>

            <div>
              <span class="eyebrow">
                MACHINE CONFIGURATION
              </span>

              <h2>Milk Configuration</h2>

              <p>
                Configure milk dispensing parameters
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

        <!-- ====================================
             MESSAGES
        ===================================== -->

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

        @if (!settingsLoaded) {

          <div class="loading-panel">

            <span class="loading-icon">
              {{ loading ? '◷' : '⚠' }}
            </span>

            <div>

              <strong>
                {{
                  loading
                    ? 'Reading milk configuration'
                    : 'Controller settings unavailable'
                }}
              </strong>

              <p>
                {{
                  loading
                    ? 'Retrieving current milk settings from FastAPI.'
                    : 'Press Refresh to retry. Editing is disabled until machine settings are loaded.'
                }}
              </p>

            </div>

          </div>

        }

        <!-- ====================================
             CONFIGURATION CARDS
        ===================================== -->

        <section class="settings-content">

          <!-- ====================================
               MILK CONTROLLER CONFIGURATION

               Read-only because there is no
               confirmed milk quantity API.
          ===================================== -->

          <section class="settings-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  MILK CONFIGURATION
                </span>

                <h2>Milk Quantity &amp; Controller Data</h2>

                <p>
                  Review milk preparation parameters.
                </p>
              </div>

              <div class="card-icon">🥛</div>

            </div>

            <div class="field-grid">

              <div class="field">

                <span class="field-label">
                  Milk Quantity
                </span>

                <div class="readonly-control">

                  <strong>Not available</strong>

                  <span class="readonly-badge">
                    UNSUPPORTED
                  </span>

                </div>

                <small>
                  A milk quantity value in ml is not
                  available from the current backend API.
                </small>

              </div>

              <div class="field">

                <span class="field-label">
                  Milk Motor Ratio
                </span>

                <div class="readonly-control">

                  <strong>
                    {{
                      settingsLoaded
                        ? controllerMilk.rev_ratio
                        : '—'
                    }}
                  </strong>

                  <span class="readonly-badge">
                    READ ONLY
                  </span>

                </div>

                <small>
                  Current motor revolution ratio
                  reported by the controller.
                </small>

              </div>

              <div class="field">

                <span class="field-label">
                  Controller Milk On Time
                </span>

                <div class="readonly-control">

                  <strong>
                    {{
                      settingsLoaded
                        ? controllerMilk.on_time
                        : '—'
                    }}
                  </strong>

                  <span class="readonly-unit">
                    sec
                  </span>

                </div>

                <small>
                  Milk on-time value from the
                  controller settings snapshot.
                </small>

              </div>

              <div class="field">

                <span class="field-label">
                  Milk Delay Time
                </span>

                <div class="readonly-control">

                  <strong>
                    {{
                      settingsLoaded
                        ? controllerMilk.delay_time
                        : '—'
                    }}
                  </strong>

                  <span class="readonly-unit">
                    sec
                  </span>

                </div>

                <small>
                  Controller-reported milk delay time.
                </small>

              </div>

            </div>

            <div class="information-note">

              <span class="information-icon">ⓘ</span>

              <span>
                Milk quantity and these controller
                snapshot parameters cannot currently
                be edited through the verified API.
                Temperature and dispensing time below
                can be saved to the machine.
              </span>

            </div>

          </section>

          <!-- ====================================
               TEMPERATURE AND TIMING
          ===================================== -->

          @for (section of sections; track section.id) {

            <section class="settings-card">

              <div class="card-heading">

                <div>
                  <span class="eyebrow">
                    {{ section.eyebrow }}
                  </span>

                  <h2>{{ section.title }}</h2>

                  <p>{{ section.description }}</p>
                </div>

                <div class="card-icon">
                  {{ section.icon }}
                </div>

              </div>

              <div
                class="field-grid"
                [class.single-field]="
                  section.fields.length === 1
                ">

                @for (
                  field of section.fields;
                  track field.key
                ) {

                  <label class="field">

                    <span class="field-label">
                      {{ field.label }}
                    </span>

                    <div class="number-control">

                      <!-- MINUS -->

                      <button
                        class="step-btn minus-btn"
                        type="button"
                        [attr.aria-label]="
                          'Decrease ' + field.label
                        "
                        [disabled]="
                          inputsDisabled ||
                          milk[field.key] <= field.min
                        "
                        (click)="adjust(field.key, -1)">
                        −
                      </button>

                      <!-- VALUE -->

                      <input
                        type="number"
                        [name]="field.key"
                        [(ngModel)]="milk[field.key]"
                        [min]="field.min"
                        [max]="field.max"
                        [step]="field.step"
                        [disabled]="inputsDisabled"
                        [attr.aria-label]="field.label"
                        (ngModelChange)="clearMessages()">

                      <!-- PLUS -->

                      <button
                        class="step-btn plus-btn"
                        type="button"
                        [attr.aria-label]="
                          'Increase ' + field.label
                        "
                        [disabled]="
                          inputsDisabled ||
                          milk[field.key] >= field.max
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

              <!-- SAVE / CANCEL -->

              <div class="card-actions">

                <button
                  class="secondary-btn"
                  type="button"
                  [disabled]="inputsDisabled"
                  (click)="cancelSection(section.id)">
                  Cancel
                </button>

                <button
                  class="primary-btn"
                  type="button"
                  [disabled]="inputsDisabled"
                  (click)="saveSection(section.id)">

                  {{
                    saving === section.id
                      ? 'Saving...'
                      : section.id === 'temperature'
                        ? '✓ Save Temperature'
                        : '✓ Save Timing'
                  }}

                </button>

              </div>

            </section>

          }

          <!-- ====================================
               MILK SUMMARY
          ===================================== -->

          <section class="settings-card summary-card">

            <div class="card-heading">

              <div>
                <span class="eyebrow">
                  CONFIGURATION OVERVIEW
                </span>

                <h2>Milk Settings Summary</h2>

                <p>
                  Review the current milk configuration values.
                </p>
              </div>

              <div class="card-icon">📋</div>

            </div>

            <div class="summary-grid">

              <div class="summary-item">

                <span>Milk Quantity</span>

                <strong>
                  Not available
                </strong>

              </div>

              <div class="summary-item">

                <span>Minimum Temperature</span>

                <strong>
                  {{
                    settingsLoaded
                      ? milk.temperature_min
                      : '—'
                  }}
                  <small>°C</small>
                </strong>

              </div>

              <div class="summary-item">

                <span>Maximum Temperature</span>

                <strong>
                  {{
                    settingsLoaded
                      ? milk.temperature_max
                      : '—'
                  }}
                  <small>°C</small>
                </strong>

              </div>

              <div class="summary-item">

                <span>Milk On Time</span>

                <strong>
                  {{
                    settingsLoaded
                      ? milk.milk_on_time
                      : '—'
                  }}
                  <small>sec</small>
                </strong>

              </div>

              <div class="summary-item">

                <span>Coffee + Milk On Time</span>

                <strong>
                  {{
                    settingsLoaded
                      ? milk.coffee_milk_on_time
                      : '—'
                  }}
                  <small>sec</small>
                </strong>

              </div>

              <div class="summary-item">

                <span>Milk Motor Ratio</span>

                <strong>
                  {{
                    settingsLoaded
                      ? controllerMilk.rev_ratio
                      : '—'
                  }}
                </strong>

              </div>

            </div>

            <p class="summary-note">
              The summary updates while editing.
              Changes are sent to FastAPI only when
              Save succeeds.
            </p>

          </section>

        </section>

      </div>

      <!-- ====================================
           FIXED FOOTER
      ===================================== -->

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

    /* =========================================
       MILK CONFIGURATION
       MADRAS COFFEE GLASS THEME
       1024 x 600 TOUCHSCREEN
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

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    /* =========================================
       BACKGROUND
    ========================================= */

    .milk-page {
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
      min-width: 0;
      min-height: 0;

      padding: 9px 12px 8px;

      display: flex;
      flex-direction: column;
      gap: 12px;

      overflow: hidden;

      background: #21150f;
      color: var(--cream);

      font-family: "Segoe UI", Arial, sans-serif;
    }

    .milk-page::before {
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

    .milk-page::after {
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

    .milk-page > * {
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

    /* =========================================
       HEADER
    ========================================= */

    .gemini-header {
      width: 100%;
      height: 56px;
      min-height: 56px;
      flex-shrink: 0;

      display: grid;
      grid-template-columns:
        minmax(0,1fr) auto minmax(0,1fr);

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

    /* =========================================
       SCROLLABLE CONTENT
    ========================================= */

    .milk-content {
      flex: 1;
      min-width: 0;
      min-height: 0;

      padding: 2px 3px 12px;

      overflow-x: hidden;
      overflow-y: auto;

      scrollbar-width: thin;
      scrollbar-color: #805638 #21140e;
    }

    .milk-content::-webkit-scrollbar {
      width: 7px;
    }

    .milk-content::-webkit-scrollbar-thumb {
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

      box-shadow: 0 3px 8px rgba(0,0,0,.25);
    }

    .refresh-btn:hover:not(:disabled) {
      background: rgba(128,86,56,.85);
    }

    .refresh-icon {
      font-size: 21px;
      line-height: 1;
    }

    /* =========================================
       MESSAGES
    ========================================= */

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

    /* =========================================
       FROSTED SETTINGS CARDS
    ========================================= */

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

    /* =========================================
       FIELDS
    ========================================= */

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

    .field-label {
      color: #fff8ef;
    }

    .field small {
      color: #e0c8b0;
      font-size: 10px;
      font-weight: 400;
    }

    /* =========================================
       TOUCHSCREEN STEPPERS
    ========================================= */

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

    .step-btn.plus-btn {
      border-color: #d58b4d;

      background: linear-gradient(
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
    }

    .step-btn.plus-btn:hover:not(:disabled) {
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

    /* =========================================
       READ-ONLY CONTROLLER VALUES
    ========================================= */

    .readonly-control {
      min-height: 48px;
      padding: 0 13px;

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

      background: rgba(228,166,108,.12);
      border: 1px solid rgba(228,166,108,.32);

      color: #e4a66c;
      font-size: 9px;
      font-weight: 800;
      white-space: nowrap;
    }

    .readonly-unit {
      color: #e4a66c;
      font-size: 10px;
      font-weight: 800;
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

    /* =========================================
       SAVE / CANCEL
    ========================================= */

    .card-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 10px;

      margin-top: 16px;
      padding-top: 14px;

      border-top: 1px solid rgba(228,166,108,.25);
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

      box-shadow: 0 3px 8px rgba(0,0,0,.25);
    }

    .primary-btn:hover:not(:disabled) {
      filter: brightness(1.1);
    }

    /* =========================================
       SUMMARY
    ========================================= */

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
      overflow-wrap: anywhere;
    }

    .summary-item strong small {
      color: #e4a66c;
      font-size: 10px;
      font-weight: 600;
    }

    .summary-note {
      margin: 12px 0 0;
      color: #e0c8b0;
      font-size: 10px;
    }

    /* =========================================
       FOOTER
    ========================================= */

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

      text-shadow: 0 1px 3px rgba(0,0,0,.6);
    }

    .footer-brand span {
      color: #d58b4d;
    }

    /* =========================================
       RESPONSIVE
    ========================================= */

    @media (max-width: 900px) {
      .summary-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }
    }

    @media (max-width: 650px) {
      .milk-page {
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
      .milk-page {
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
export class MilkSettings implements OnInit {

  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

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

  /* =========================================
     PAGE STATE
  ========================================= */

  loading = false;
  settingsLoaded = false;

  saving: '' | SaveSection = '';

  error = '';
  successMessage = '';

  get inputsDisabled(): boolean {
    return (
      this.loading ||
      !this.settingsLoaded ||
      this.saving !== ''
    );
  }

  /* =========================================
     EDITABLE VALUES
  ========================================= */

  milk: MilkValues = {
    temperature_min: 0,
    temperature_max: 0,
    milk_on_time: 0,
    coffee_milk_on_time: 0
  };

  private originalMilk: MilkValues = {
    ...this.milk
  };

  /* =========================================
     READ-ONLY CONTROLLER SETTINGS
  ========================================= */

  controllerMilk: BackendMilkSettings = {
    on_time: 0,
    delay_time: 0,
    rev_ratio: 0
  };

  /* =========================================
     TEMPERATURE LIMIT

     Placeholder for initial rendering only.
     Replaced by backend limits.max_temp.milk
     after settings are loaded.
  ========================================= */

  milkTemperatureLimit = 90;

  /* =========================================
     CONFIGURATION SECTIONS
  ========================================= */

  readonly sections: MilkSection[] = [
    {
      id: 'temperature',
      eyebrow: 'TEMPERATURE CONTROL',
      title: 'Milk Temperature',
      description:
        'Configure the minimum and maximum milk temperatures.',
      icon: '🌡️',

      fields: [
        {
          key: 'temperature_min',
          label: 'Minimum Temperature',
          description: 'Minimum configured temperature',
          unit: '°C',
          min: 0,
          max: 90,
          step: 1
        },
        {
          key: 'temperature_max',
          label: 'Maximum Temperature',
          description: 'Maximum configured temperature',
          unit: '°C',
          min: 0,
          max: 90,
          step: 1
        }
      ]
    },
    {
      id: 'timing',
      eyebrow: 'DISPENSING CONTROL',
      title: 'Milk Timing',
      description:
        'Configure dispensing and combined preparation times.',
      icon: '⏱️',

      fields: [
        {
          key: 'milk_on_time',
          label: 'Milk On Time',
          description: 'Milk dispensing time',
          unit: 'sec',
          min: 0,
          max: 3600,
          step: 0.01
        },
        {
          key: 'coffee_milk_on_time',
          label: 'Coffee + Milk On Time',
          description:
            'Combined coffee and milk preparation time',
          unit: 'sec',
          min: 0,
          max: 3600,
          step: 0.01
        }
      ]
    }
  ];

  /* =========================================
     LIFECYCLE
  ========================================= */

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

  /* =========================================
     HELPERS
  ========================================= */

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
      value <= this.milkTemperatureLimit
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

  /* =========================================
     VALIDATE SETTINGS RESPONSE
  ========================================= */

  private validateResponse(
    data: MachineSettingsResponse
  ): void {

    if (
      !data ||
      !data.milk ||
      !data.temperature ||
      !data.timing ||
      !data.limits?.max_temp
    ) {
      throw new Error(
        'Incomplete milk settings response from FastAPI.'
      );
    }

    const controller = data.milk;

    if (
      !this.validNumber(controller.on_time) ||
      !this.validNumber(controller.delay_time) ||
      !this.validNumber(controller.rev_ratio)
    ) {
      throw new Error(
        'Invalid milk controller snapshot received.'
      );
    }

    const limit = data.limits.max_temp.milk;

    if (
      !this.validNumber(limit) ||
      !Number.isInteger(limit) ||
      limit < 0
    ) {
      throw new Error(
        'Invalid milk temperature limit received.'
      );
    }

    const min = data.temperature.milk_min;
    const max = data.temperature.milk_max;

    if (
      !this.validNumber(min) ||
      !this.validNumber(max) ||
      !Number.isInteger(min) ||
      !Number.isInteger(max)
    ) {
      throw new Error(
        'Invalid milk temperature values received.'
      );
    }

    if (
      !this.validNumber(data.timing.milk_on) ||
      !this.validNumber(data.timing.coffee_milk_on)
    ) {
      throw new Error(
        'Invalid milk timing values received.'
      );
    }
  }

  /* =========================================
     LOAD FROM BACKEND
  ========================================= */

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

          // The machine may not have supplied its
          // initial settings snapshot yet.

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

      this.milkTemperatureLimit =
        data.limits.max_temp.milk;

      // Keep the touchscreen field bounds aligned
      // with controller-provided limits.

      for (const section of this.sections) {
        if (section.id === 'temperature') {
          for (const field of section.fields) {
            field.max = this.milkTemperatureLimit;
          }
        }
      }

      this.milk = {
        temperature_min: data.temperature.milk_min,
        temperature_max: data.temperature.milk_max,
        milk_on_time: data.timing.milk_on,
        coffee_milk_on_time: data.timing.coffee_milk_on
      };

      this.originalMilk = { ...this.milk };

      this.controllerMilk = {
        ...data.milk
      };

      this.settingsLoaded = true;

      if (forceRefresh) {
        this.showSuccess(
          'Milk settings refreshed from the machine controller.'
        );
      }

    } catch (err) {

      this.showError(
        'Unable to load Milk settings: ' +
        this.readableError(err)
      );

    } finally {

      this.loading = false;
      this.cdr.markForCheck();

    }
  }

  /* =========================================
     STEPPER
  ========================================= */

  adjust(
    field: MilkField,
    direction: number
  ): void {

    if (this.inputsDisabled) {
      return;
    }

    const definition = this.sections
      .flatMap(section => section.fields)
      .find(item => item.key === field);

    if (!definition) {
      return;
    }

    const current = Number(this.milk[field]);

    const safeCurrent = Number.isFinite(current)
      ? current
      : definition.min;

    const next =
      safeCurrent + definition.step * direction;

    const bounded = Math.min(
      definition.max,
      Math.max(definition.min, next)
    );

    const precision =
      definition.step === 0.01 ? 2 : 0;

    this.milk = {
      ...this.milk,
      [field]: Number(bounded.toFixed(precision))
    };

    this.clearMessages();
  }

  /* =========================================
     SAVE BY SECTION
  ========================================= */

  saveSection(section: SaveSection): void {
    if (section === 'temperature') {
      void this.saveTemperature();
    } else if (section === 'timing') {
      void this.saveTiming();
    }
  }

  /* =========================================
     CANCEL BY SECTION
  ========================================= */

  cancelSection(section: SaveSection): void {
    if (this.inputsDisabled) {
      return;
    }

    if (section === 'temperature') {
      this.cancelTemperature();
    } else {
      this.cancelTiming();
    }
  }

  /* =========================================
     SAVE TEMPERATURE TO FASTAPI
  ========================================= */

  async saveTemperature(): Promise<void> {

    if (this.inputsDisabled) {
      return;
    }

    this.clearMessages();

    const min = this.milk.temperature_min;
    const max = this.milk.temperature_max;

    if (
      !this.validTemperature(min) ||
      !this.validTemperature(max)
    ) {
      this.showError(
        'Milk temperature must be a whole number between 0 and ' +
        this.milkTemperatureLimit +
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
          milk_min: min,
          milk_max: max
        });

      if (
        !this.validNumber(result?.milk_min) ||
        !this.validNumber(result?.milk_max)
      ) {
        throw new Error(
          'Invalid milk temperature confirmation.'
        );
      }

      this.milk = {
        ...this.milk,
        temperature_min: result.milk_min,
        temperature_max: result.milk_max
      };

      this.originalMilk = {
        ...this.originalMilk,
        temperature_min: result.milk_min,
        temperature_max: result.milk_max
      };

      this.showSuccess(
        'Milk temperature settings confirmed by the controller.'
      );

    } catch (err) {

      this.showError(this.readableError(err));

    } finally {

      this.saving = '';
      this.cdr.markForCheck();

    }
  }

  /* =========================================
     SAVE TIMING TO FASTAPI
  ========================================= */

  async saveTiming(): Promise<void> {

    if (this.inputsDisabled) {
      return;
    }

    this.clearMessages();

    const milkTime = this.milk.milk_on_time;

    const coffeeMilkTime =
      this.milk.coffee_milk_on_time;

    if (!this.validTiming(milkTime)) {
      this.showError(
        'Milk On Time must be between 0 and 3600 seconds with at most two decimal places.'
      );
      return;
    }

    if (!this.validTiming(coffeeMilkTime)) {
      this.showError(
        'Coffee + Milk On Time must be between 0 and 3600 seconds with at most two decimal places.'
      );
      return;
    }

    this.saving = 'timing';
    this.cdr.markForCheck();

    try {

      const result =
        await this.api.updateTimingSettings({
          milk_on: milkTime,
          coffee_milk_on: coffeeMilkTime
        });

      if (
        !this.validNumber(result?.milk_on) ||
        !this.validNumber(result?.coffee_milk_on)
      ) {
        throw new Error(
          'Invalid milk timing confirmation.'
        );
      }

      this.milk = {
        ...this.milk,
        milk_on_time: result.milk_on,
        coffee_milk_on_time: result.coffee_milk_on
      };

      this.originalMilk = {
        ...this.originalMilk,
        milk_on_time: result.milk_on,
        coffee_milk_on_time: result.coffee_milk_on
      };

      this.showSuccess(
        'Milk timing settings confirmed by the controller.'
      );

    } catch (err) {

      this.showError(this.readableError(err));

    } finally {

      this.saving = '';
      this.cdr.markForCheck();

    }
  }

  /* =========================================
     CANCEL TEMPERATURE
  ========================================= */

  cancelTemperature(): void {

    this.milk = {
      ...this.milk,
      temperature_min:
        this.originalMilk.temperature_min,
      temperature_max:
        this.originalMilk.temperature_max
    };

    this.clearMessages();
  }

  /* =========================================
     CANCEL TIMING
  ========================================= */

  cancelTiming(): void {

    this.milk = {
      ...this.milk,
      milk_on_time:
        this.originalMilk.milk_on_time,
      coffee_milk_on_time:
        this.originalMilk.coffee_milk_on_time
    };

    this.clearMessages();
  }

  /* =========================================
     CONTROLLER REFRESH
  ========================================= */

  refreshSettings(): void {
    void this.loadSettings(true);
  }

  /* =========================================
     NAVIGATION
  ========================================= */

  back(): void {
    void this.router.navigateByUrl('/settings');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }
}
