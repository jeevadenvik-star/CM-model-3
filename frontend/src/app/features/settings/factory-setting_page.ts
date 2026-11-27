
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

type FactorySectionId =
  | 'coffee'
  | 'black_coffee'
  | 'milk'
  | 'hot_water'
  | 'temperature'
  | 'timing'
  | 'general'
  | 'all';

interface FactorySection {
  id: FactorySectionId;
  icon: string;
  title: string;
  description: string;
  details: string[];
}

@Component({
  selector: 'app-factory-reset',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <main class="factory-page">

      <!-- ======================================
           GEMINI HEADER
      ======================================= -->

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

        <div class="gemini-header-right">

          <div
            class="machine-status"
            [class.online]="store.controllerOnline()"
            [class.offline]="!store.controllerOnline()">

            <span class="status-dot"></span>

            {{
              store.controllerOnline()
                ? 'CONNECTED'
                : 'DISCONNECTED'
            }}

          </div>

          <span class="factory-header-label">
            <span>🏭</span>
            FACTORY CONTROL
          </span>

        </div>

      </header>

      <!-- ======================================
           MAIN SCROLLABLE CONTENT
      ======================================= -->

      <div class="factory-content">

        <!-- PAGE TITLE -->

        <div class="page-heading">

          <div class="heading-left">

            <div class="heading-icon">🏭</div>

            <div>

              <span class="eyebrow">
                SYSTEM CONFIGURATION
              </span>

              <h2>Factory Settings</h2>

              <p>
                Restore individual machine configurations
                to their verified factory defaults.
              </p>

            </div>

          </div>

          <span class="page-badge">
            {{ sections.length }} SECTIONS
          </span>

        </div>

        <!-- ======================================
             BACKEND INTEGRATION STATUS
        ======================================= -->

        <section class="connection-panel">

          <div class="connection-icon">🔒</div>

          <div class="connection-details">

            <strong>
              Factory Reset Protection
            </strong>

            <p>
              Reset controls are currently in preview mode.
              Factory values and reset endpoints must be
              verified before changes can be applied.
            </p>

          </div>

          <span class="integration-badge">
            BACKEND PENDING
          </span>

        </section>

        <!-- ======================================
             SECTION HEADING
        ======================================= -->

        <div class="section-title">

          <div>
            <span class="eyebrow">
              INDIVIDUAL RESTORATION
            </span>

            <h3>Restore Factory Defaults</h3>
          </div>

          <span class="section-hint">
            Select a category to review
          </span>

        </div>

        <!-- ======================================
             RESTORE CARDS
        ======================================= -->

        <section class="reset-grid">

          @for (section of sections; track section.id) {

            <article class="reset-card">

              <div class="reset-card-top">

                <div class="reset-icon">
                  {{ section.icon }}
                </div>

                <span class="card-status">
                  NOT CONNECTED
                </span>

              </div>

              <div class="reset-card-content">

                <h3>{{ section.title }}</h3>

                <p>{{ section.description }}</p>

                <div class="parameter-tags">

                  @for (
                    detail of section.details;
                    track detail
                  ) {

                    <span class="parameter-tag">
                      {{ detail }}
                    </span>

                  }

                </div>

              </div>

              <button
                class="restore-button"
                type="button"
                [attr.aria-label]="
                  'Review factory reset for ' +
                  section.title
                "
                (click)="openConfirmation(section)">

                <span>↻</span>
                Review Reset

              </button>

            </article>

          }

        </section>

        <!-- ======================================
             RESTORE ALL
        ======================================= -->

        <section class="restore-all-panel">

          <div class="restore-all-info">

            <div class="restore-all-icon">⚠</div>

            <div>

              <span class="eyebrow">
                COMPLETE RESTORATION
              </span>

              <h3>Restore All Factory Settings</h3>

              <p>
                Restore every supported configuration
                category together, once backend integration
                is complete.
              </p>

            </div>

          </div>

          <button
            class="restore-all-button"
            type="button"
            (click)="openRestoreAllConfirmation()">

            ↻ Review Full Reset

          </button>

        </section>

        <!-- ======================================
             INFORMATION PANEL
        ======================================= -->

        <section class="information-panel">

          <div class="information-heading">

            <span class="information-icon">ⓘ</span>

            <strong>
              Factory Reset Information
            </strong>

          </div>

          <div class="information-grid">

            <div class="information-item">
              <span class="information-dot"></span>

              <span>
                Each configuration category can be
                restored independently.
              </span>
            </div>

            <div class="information-item">
              <span class="information-dot"></span>

              <span>
                Factory defaults will come from the
                backend, not hardcoded frontend values.
              </span>
            </div>

            <div class="information-item">
              <span class="information-dot"></span>

              <span>
                Sales records and maintenance history
                should remain unchanged.
              </span>
            </div>

            <div class="information-item">
              <span class="information-dot"></span>

              <span>
                Controller settings must be validated
                before a reset is completed.
              </span>
            </div>

          </div>

        </section>

      </div>

      <!-- ======================================
           FOOTER
      ======================================= -->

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

      <!-- ======================================
           CONFIRMATION PREVIEW MODAL
      ======================================= -->

      @if (selectedSection(); as section) {

        <div
          class="modal-backdrop"
          role="presentation"
          (click)="closeConfirmation()">

          <section
            class="confirmation-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-dialog-title"
            (click)="$event.stopPropagation()">

            <div class="modal-heading">

              <div class="modal-icon">
                {{ section.icon }}
              </div>

              <div>

                <span class="eyebrow">
                  FACTORY RESTORATION
                </span>

                <h2 id="reset-dialog-title">
                  {{ section.title }}
                </h2>

              </div>

              <button
                class="modal-close"
                type="button"
                aria-label="Close confirmation"
                (click)="closeConfirmation()">
                ×
              </button>

            </div>

            <p class="modal-description">
              {{
                section.id === 'all'
                  ? 'This action will eventually restore all supported machine configuration categories.'
                  : 'This action will eventually restore the selected configuration category.'
              }}
            </p>

            <div class="modal-details">

              <strong>
                Settings to be restored
              </strong>

              @for (
                detail of section.details;
                track detail
              ) {

                <div class="modal-detail">
                  <span>✓</span>
                  {{ detail }}
                </div>

              }

            </div>

            <div class="modal-warning">

              <span>⚠</span>

              <p>
                Actual restoration is disabled until
                verified factory values and backend
                reset endpoints are connected.
                No settings have been changed.
              </p>

            </div>

            <div class="modal-actions">

              <button
                class="secondary-button"
                type="button"
                (click)="closeConfirmation()">

                Close

              </button>

              <button
                class="confirm-button"
                type="button"
                disabled>

                🔒 Reset Unavailable

              </button>

            </div>

          </section>

        </div>

      }

    </main>
  `,

  styles: [`

    /* ============================================
       GEMINI FACTORY SETTINGS
       MADRAS COFFEE FROSTED GLASS
       1024 X 600 TOUCHSCREEN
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

    .factory-page,
    .factory-page *,
    .factory-page *::before,
    .factory-page *::after {
      box-sizing: border-box;
    }

    .factory-page {
      --coffee-dark: #29170f;
      --coffee-medium: #543322;
      --coffee-orange: #d58b4d;
      --coffee-gold: #e4a66c;
      --cream: #fff8ef;
      --muted: #d8bda5;

      position: relative;
      isolation: isolate;

      width: 100%;
      height: 100%;

      min-width: 0;
      min-height: 0;

      padding: 9px 12px 8px;

      display: flex;
      flex-direction: column;
      gap: 11px;

      overflow: hidden;

      background: #21150f;
      color: var(--cream);

      font-family: "Segoe UI", Arial, sans-serif;
    }

    /* COFFEE PHOTO */

    .factory-page::before {
      content: "";

      position: absolute;
      inset: -15px;
      z-index: 0;

      background-image:
        url('/assets/Coffe_Machine-BG.png');

      background-size: cover;
      background-position: center;
      background-repeat: no-repeat;

      filter: blur(2px);
      transform: scale(1.025);

      pointer-events: none;
    }

    /* BROWN PHOTO TINT */

    .factory-page::after {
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

    .factory-page > :not(.modal-backdrop) {
      position: relative;
      z-index: 1;
    }

    button {
      font-family: inherit;
      cursor: pointer;
      touch-action: manipulation;
    }

    button:active:not(:disabled) {
      transform: scale(.98);
    }

    button:focus-visible {
      outline: 2px solid #ffd09f;
      outline-offset: 3px;
    }

    /* ============================================
       SHARED GEMINI HEADER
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
      justify-self: end;

      display: flex;
      align-items: center;
      gap: 8px;

      min-width: 0;
    }

    .machine-status {
      display: inline-flex;
      align-items: center;
      gap: 6px;

      padding: 6px 8px;

      border: 1px solid rgba(228,166,108,.3);
      border-radius: 8px;

      background: rgba(17,11,7,.47);

      font-size: 9px;
      font-weight: 800;

      white-space: nowrap;
    }

    .machine-status.online {
      color: #80e7a8;
    }

    .machine-status.offline {
      color: #ff938c;
    }

    .status-dot {
      width: 7px;
      height: 7px;
      flex-shrink: 0;

      border-radius: 50%;
      background: currentColor;
    }

    .factory-header-label {
      display: flex;
      align-items: center;
      gap: 7px;

      padding: 9px 11px;

      border: 1px solid rgba(228,166,108,.5);
      border-radius: 10px;

      background: rgba(84,51,34,.5);

      color: #fff8ef;

      font-size: 10px;
      font-weight: 800;
      white-space: nowrap;
    }

    /* ============================================
       SCROLLABLE CONTENT
    ============================================ */

    .factory-content {
      flex: 1;
      min-height: 0;
      min-width: 0;

      padding: 2px 3px 14px;

      overflow-x: hidden;
      overflow-y: auto;

      scrollbar-width: thin;
      scrollbar-color: #805638 transparent;
    }

    .factory-content::-webkit-scrollbar {
      width: 7px;
    }

    .factory-content::-webkit-scrollbar-thumb {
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

      margin: 4px 0 13px;
    }

    .heading-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .heading-icon {
      width: 46px;
      height: 46px;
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

      font-size: 22px;
    }

    .eyebrow {
      display: block;
      margin-bottom: 5px;

      color: #e4a66c;

      font-size: 9px;
      font-weight: 800;
      letter-spacing: 1.3px;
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
      line-height: 1.4;
    }

    .page-badge {
      padding: 9px 13px;

      border: 1px solid rgba(228,166,108,.5);
      border-radius: 20px;

      background: rgba(84,51,34,.45);

      color: #e5bd99;
      font-size: 10px;
      font-weight: 800;

      white-space: nowrap;
    }

    /* ============================================
       CONNECTION PANEL
    ============================================ */

    .connection-panel {
      display: flex;
      align-items: center;
      gap: 12px;

      padding: 12px 14px;
      margin-bottom: 15px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 12px;

      background: linear-gradient(
        120deg,
        rgba(101,60,38,.67),
        rgba(38,22,15,.59)
      );

      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
    }

    .connection-icon {
      width: 42px;
      height: 42px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.35);
      border-radius: 10px;

      background: rgba(255,255,255,.09);
      font-size: 20px;
    }

    .connection-details {
      flex: 1;
      min-width: 0;
    }

    .connection-details strong {
      color: #fff8ef;
      font-size: 12px;
      font-weight: 800;
    }

    .connection-details p {
      margin: 5px 0 0;

      color: #e3c8ad;
      font-size: 10px;
      line-height: 1.5;
    }

    .integration-badge {
      flex-shrink: 0;

      padding: 7px 10px;

      border: 1px solid rgba(255,173,69,.5);
      border-radius: 20px;

      background: rgba(85,48,27,.4);
      color: #ffcc88;

      font-size: 9px;
      font-weight: 900;

      white-space: nowrap;
    }

    /* ============================================
       SECTION HEADING
    ============================================ */

    .section-title {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 10px;

      margin-bottom: 12px;
    }

    .section-title h3 {
      margin: 0;

      color: #fff8ef;

      font-size: 17px;
      font-weight: 800;
    }

    .section-hint {
      color: #dfc3a9;
      font-size: 10px;
    }

    /* ============================================
       RESTORE CARD GRID
    ============================================ */

    .reset-grid {
      display: grid;

      grid-template-columns:
        repeat(4,minmax(0,1fr));

      gap: 12px;
      margin-bottom: 14px;
    }

    .reset-card {
      min-width: 0;
      min-height: 205px;

      padding: 13px;

      display: flex;
      flex-direction: column;
      gap: 11px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 14px;

      background: linear-gradient(
        145deg,
        rgba(101,60,38,.64),
        rgba(38,22,15,.54)
      );

      backdrop-filter: blur(10px) saturate(135%);
      -webkit-backdrop-filter: blur(10px) saturate(135%);

      box-shadow:
        0 5px 16px rgba(0,0,0,.27),
        inset 0 1px 0 rgba(255,255,255,.09);
    }

    .reset-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .reset-icon {
      width: 43px;
      height: 43px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(255,255,255,.2);
      border-radius: 11px;

      background: rgba(255,255,255,.1);
      font-size: 22px;
    }

    .card-status {
      color: #e4b68b;

      font-size: 8px;
      font-weight: 800;
      white-space: nowrap;
    }

    .reset-card-content {
      flex: 1;
      min-width: 0;
    }

    .reset-card-content h3 {
      margin: 0 0 7px;

      color: #fff8ef;
      font-size: 14px;
      font-weight: 800;
    }

    .reset-card-content p {
      margin: 0 0 10px;

      color: #e3c8ad;
      font-size: 10px;
      line-height: 1.5;
    }

    .parameter-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .parameter-tag {
      padding: 5px 7px;

      border: 1px solid rgba(228,166,108,.25);
      border-radius: 7px;

      background: rgba(30,18,12,.3);

      color: #e9c5a1;
      font-size: 9px;
    }

    .restore-button {
      width: 100%;
      min-height: 43px;

      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;

      border: 1px solid rgba(228,166,108,.65);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.75),
        rgba(69,39,24,.73)
      );

      color: #fff8ef;

      font-size: 11px;
      font-weight: 800;
    }

    .restore-button:hover {
      border-color: #e4a66c;
      background: rgba(128,86,56,.85);
    }

    /* ============================================
       RESTORE ALL PANEL
    ============================================ */

    .restore-all-panel {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;

      padding: 16px;
      margin-bottom: 13px;

      border: 1px solid rgba(255,173,69,.53);
      border-radius: 14px;

      background: linear-gradient(
        120deg,
        rgba(112,64,34,.76),
        rgba(43,25,16,.68)
      );

      backdrop-filter: blur(10px);
    }

    .restore-all-info {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .restore-all-icon {
      width: 47px;
      height: 47px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(255,173,69,.6);
      border-radius: 11px;

      background: rgba(255,173,69,.12);
      color: #ffcc88;

      font-size: 24px;
    }

    .restore-all-info h3 {
      margin: 0 0 5px;
      color: #fff8ef;
      font-size: 16px;
    }

    .restore-all-info p {
      margin: 0;

      color: #e3c8ad;
      font-size: 10px;
      line-height: 1.5;
    }

    .restore-all-button {
      min-height: 46px;
      flex-shrink: 0;

      padding: 0 17px;

      border: 1px solid #e4a66c;
      border-radius: 10px;

      background: linear-gradient(
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
      font-size: 11px;
      font-weight: 900;
    }

    /* ============================================
       INFORMATION PANEL
    ============================================ */

    .information-panel {
      padding: 14px 16px;

      border: 1px solid rgba(228,166,108,.33);
      border-radius: 12px;

      background: rgba(38,22,15,.53);
      backdrop-filter: blur(8px);
    }

    .information-heading {
      display: flex;
      align-items: center;
      gap: 8px;

      margin-bottom: 12px;
    }

    .information-icon {
      color: #e4a66c;
      font-size: 19px;
    }

    .information-heading strong {
      color: #fff8ef;
      font-size: 12px;
    }

    .information-grid {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 10px 15px;
    }

    .information-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;

      color: #e3c8ad;
      font-size: 10px;
      line-height: 1.5;
    }

    .information-dot {
      width: 6px;
      height: 6px;
      flex-shrink: 0;

      margin-top: 5px;
      border-radius: 50%;

      background: #e4a66c;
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

      backdrop-filter: blur(8px);

      color: #fff8ef;
      font-size: 13px;
      font-weight: 800;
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
    }

    .footer-brand span {
      color: #d58b4d;
    }

    /* ============================================
       CONFIRMATION MODAL
    ============================================ */

    .modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;

      width: 100vw;
      height: 100dvh;

      display: flex;
      align-items: center;
      justify-content: center;

      padding: 12px;

      background: rgba(12,8,5,.78);

      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
    }

    .confirmation-modal {
      width: min(475px,100%);
      max-height: calc(100dvh - 24px);

      padding: 20px;

      overflow-y: auto;

      border: 1px solid rgba(228,166,108,.65);
      border-radius: 16px;

      background: linear-gradient(
        145deg,
        rgba(101,60,38,.98),
        rgba(38,22,15,.98)
      );

      color: #fff8ef;

      box-shadow: 0 20px 55px rgba(0,0,0,.55);
    }

    .modal-heading {
      display: flex;
      align-items: center;
      gap: 11px;

      margin-bottom: 12px;
    }

    .modal-icon {
      width: 43px;
      height: 43px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;

      background: rgba(255,255,255,.1);
      font-size: 23px;
    }

    .modal-heading h2 {
      margin: 0;
      color: #fff8ef;
      font-size: 17px;
    }

    .modal-close {
      width: 37px;
      height: 37px;

      margin-left: auto;

      border: 1px solid rgba(228,166,108,.45);
      border-radius: 9px;

      background: rgba(40,24,16,.65);

      color: #fff8ef;
      font-size: 22px;
    }

    .modal-description {
      margin: 0 0 13px;

      color: #e3c8ad;
      font-size: 11px;
      line-height: 1.6;
    }

    .modal-details {
      display: flex;
      flex-direction: column;
      gap: 8px;

      padding: 12px;

      border: 1px solid rgba(228,166,108,.3);
      border-radius: 10px;

      background: rgba(30,18,12,.43);
    }

    .modal-details > strong {
      margin-bottom: 4px;

      color: #fff8ef;
      font-size: 12px;
    }

    .modal-detail {
      display: flex;
      align-items: center;
      gap: 8px;

      color: #e3c8ad;
      font-size: 11px;
    }

    .modal-detail span {
      color: #e4a66c;
      font-weight: 900;
    }

    .modal-warning {
      display: flex;
      align-items: flex-start;
      gap: 10px;

      margin-top: 12px;
      padding: 11px;

      border: 1px solid rgba(255,173,69,.4);
      border-radius: 10px;

      background: rgba(85,48,27,.45);
    }

    .modal-warning > span {
      color: #ffcc88;
      font-size: 17px;
    }

    .modal-warning p {
      margin: 0;

      color: #ffddb0;
      font-size: 10px;
      line-height: 1.6;
    }

    .modal-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;

      margin-top: 16px;
    }

    .secondary-button,
    .confirm-button {
      min-height: 44px;
      padding: 0 9px;

      border-radius: 9px;

      font-size: 11px;
      font-weight: 800;
    }

    .secondary-button {
      border: 1px solid rgba(228,166,108,.55);

      background: rgba(40,24,16,.7);
      color: #fff8ef;
    }

    .confirm-button {
      border: 1px solid rgba(228,166,108,.5);

      background: rgba(128,86,56,.5);
      color: #d8bda5;
    }

    .confirm-button:disabled {
      cursor: not-allowed;
      opacity: .7;
    }

    /* ============================================
       RESPONSIVE
    ============================================ */

    @media (max-width: 1100px) {

      .reset-grid {
        grid-template-columns:
          repeat(4,minmax(0,1fr));
        gap: 10px;
      }

      .machine-status {
        display: none;
      }

      .reset-card {
        padding: 11px;
      }

    }

    @media (max-width: 850px) {

      .reset-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }

      .information-grid {
        grid-template-columns: 1fr;
      }

    }

    @media (max-width: 600px) {

      .factory-page {
        padding: 8px;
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
        display: none;
      }

      .gemini-clock {
        font-size: 12px;
      }

      .gemini-date {
        font-size: 7px;
      }

      .factory-header-label {
        padding: 7px;
        font-size: 9px;
      }

      .page-heading h2 {
        font-size: 17px;
      }

      .page-badge,
      .section-hint,
      .integration-badge {
        display: none;
      }

      .connection-panel {
        align-items: flex-start;
      }

      .restore-all-panel {
        flex-direction: column;
        align-items: stretch;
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

      .reset-grid {
        grid-template-columns: 1fr;
      }

      .footer-brand {
        display: none;
      }

    }

    @media (max-height: 650px) {

      .factory-page {
        gap: 9px;
      }

      .reset-card {
        min-height: 185px;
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
export class FactoryReset {

  protected readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /* ========================================
     LIVE CLOCK
  ======================================== */

  readonly currentTime = signal(new Date());

  readonly timeText = computed(() =>
    this.currentTime().toLocaleTimeString(
      'en-IN',
      {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      }
    )
  );

  readonly dateText = computed(() =>
    this.currentTime().toLocaleDateString(
      'en-IN',
      {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }
    )
  );

  /* ========================================
     FACTORY RESET CATEGORIES

     These are UI categories only.
     No factory values are invented here.
  ======================================== */

  readonly sections: FactorySection[] = [

    {
      id: 'coffee',
      icon: '☕',
      title: 'Coffee Settings',
      description:
        'Restore standard coffee preparation parameters.',
      details: [
        'Coffee quantity',
        'Strength ratio',
        'Preparation settings'
      ]
    },

    {
      id: 'black_coffee',
      icon: '🫘',
      title: 'Black Coffee',
      description:
        'Restore black coffee preparation parameters.',
      details: [
        'Decoction strength',
        'Coffee quantity',
        'Brewing settings'
      ]
    },

    {
      id: 'milk',
      icon: '🥛',
      title: 'Milk Settings',
      description:
        'Restore milk preparation configuration.',
      details: [
        'Milk quantity',
        'Milk temperature',
        'Milk timing'
      ]
    },

    {
      id: 'hot_water',
      icon: '💧',
      title: 'Hot Water',
      description:
        'Restore hot-water preparation configuration.',
      details: [
        'Water quantity',
        'Water temperature',
        'Dispensing duration'
      ]
    },

    {
      id: 'temperature',
      icon: '🌡️',
      title: 'Temperature',
      description:
        'Restore machine temperature configuration.',
      details: [
        'Minimum limits',
        'Maximum limits',
        'Thermal parameters'
      ]
    },

    {
      id: 'timing',
      icon: '⏱️',
      title: 'Timing Settings',
      description:
        'Restore machine dispensing time settings.',
      details: [
        'Coffee timing',
        'Milk timing',
        'Water timing'
      ]
    },

    {
      id: 'general',
      icon: '⚙️',
      title: 'General Settings',
      description:
        'Restore general display and system preferences.',
      details: [
        'Display brightness',
        'Screen timeout',
        'Standby configuration'
      ]
    }

  ];

  /* ========================================
     RESTORE ALL DESCRIPTION
  ======================================== */

  readonly restoreAllSection: FactorySection = {
    id: 'all',
    icon: '🏭',
    title: 'Restore All Factory Settings',
    description:
      'Restore every supported machine configuration.',
    details: [
      'Coffee and Black Coffee',
      'Milk and Hot Water',
      'Temperature limits',
      'Timing configuration',
      'General system settings'
    ]
  };

  /* ========================================
     CONFIRMATION MODAL
  ======================================== */

  readonly selectedSection =
    signal<FactorySection | null>(null);

  constructor() {
    const clock = setInterval(() => {
      this.currentTime.set(new Date());
    }, 1000);

    this.destroyRef.onDestroy(() => {
      clearInterval(clock);
    });
  }

  /* ========================================
     OPEN CATEGORY PREVIEW
  ======================================== */

  protected openConfirmation(
    section: FactorySection
  ): void {
    this.selectedSection.set(section);
  }

  /* ========================================
     OPEN RESTORE ALL PREVIEW
  ======================================== */

  protected openRestoreAllConfirmation(): void {
    this.selectedSection.set(this.restoreAllSection);
  }

  /* ========================================
     CLOSE MODAL
  ======================================== */

  protected closeConfirmation(): void {
    this.selectedSection.set(null);
  }

  /* ========================================
     NAVIGATION
  ======================================== */

  protected back(): void {
    void this.router.navigateByUrl('/settings');
  }

  protected home(): void {
    void this.router.navigateByUrl('/');
  }

}
