
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { StoreService } from '../../core/store.service';

interface MaintenanceTask {
  id: number;
  name: string;
  description: string;
  lastServiced: string;
  intervalDays: number;
  notes: string;
  enabled: boolean;
}

interface MaintenanceLog {
  date: string;
  task: string;
  notes: string;
}

interface SavedMaintenanceData {
  tasks: MaintenanceTask[];
  history: MaintenanceLog[];
}

interface PaymentSettings {
  upi_enabled: boolean;
}

type DatePart = 'day' | 'month';

@Component({
  selector: 'app-maintenance',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.Default,

  template: `
    <main class="maintenance-page">

      <!-- =====================================
           GEMINI HEADER
      ====================================== -->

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

          <!-- WI-FI -->
          <button
            class="header-action"
            type="button"
            [class.wifi-good]="wifiLevel === 'good'"
            [class.wifi-medium]="wifiLevel === 'medium'"
            [class.wifi-low]="wifiLevel === 'low'"
            (click)="openWifi()">

            <span class="action-icon">📶</span>

            <span class="action-details">
              <strong>WI-FI</strong>
              <small>{{ wifiText }}</small>
            </span>

          </button>

          <!-- SALES LOG -->
          <button
            class="header-action"
            type="button"
            (click)="openSalesLog()">

            <span class="action-icon">📊</span>

            <span class="action-details">
              <strong>SALES LOG</strong>
              <small>Records</small>
            </span>

          </button>

          <!-- LIVE SENSORS -->
          <button
            class="header-action"
            type="button"
            (click)="openLiveSensors()">

            <span class="action-icon">🌡️</span>

            <span class="action-details">
              <strong>LIVE SENSORS</strong>
              <small>Readings</small>
            </span>

          </button>

          <!-- REFRESH -->
          <button
            class="header-refresh"
            type="button"
            aria-label="Refresh maintenance"
            (click)="refresh()">
            ↻
          </button>

        </div>
      </header>

      <!-- =====================================
           SCROLLABLE CONTENT
      ====================================== -->

      <div class="maintenance-content">

        <div class="page-heading">

          <div class="heading-left">

            <div class="heading-icon">🛠️</div>

            <div>
              <span class="eyebrow">MACHINE CONFIGURATION</span>

              <h2>Maintenance Settings</h2>

              <p>
                Manage payment requirements, machine servicing
                and maintenance records
              </p>
            </div>

          </div>

          <span class="page-badge">SERVICE MANAGEMENT</span>

        </div>

        <!-- STATUS MESSAGE -->
        @if (message) {

          <div
            class="status-message"
            [class.error]="messageType === 'error'"
            [class.success]="messageType === 'success'">

            <span class="message-icon">
              {{ messageType === 'error' ? '⚠' : '✓' }}
            </span>

            <span class="message-text">{{ message }}</span>

            <button
              type="button"
              aria-label="Dismiss message"
              (click)="clearMessage()">
              ×
            </button>

          </div>
        }

        <!-- =====================================
             PAYMENT CONFIGURATION
        ====================================== -->

        <section class="settings-card payment-management">

          <div class="card-heading">

            <div>
              <span class="eyebrow">PAYMENT CONFIGURATION</span>

              <h2>Payment Management</h2>

              <p>
                Choose whether customers must pay before
                the machine dispenses a drink.
              </p>
            </div>

            <div class="card-icon">💳</div>

          </div>

          <div class="payment-setting-row">

            <div class="payment-setting-details">

              <strong>Payment Required</strong>

              @if (paymentLoading) {
                <span>Loading current payment setting...</span>
              } @else if (paymentRequired === null) {
                <span>
                  Payment status unavailable.
                  Refresh to try again.
                </span>
              } @else if (paymentRequired) {
                <span>
                  Payment is ON — payment must be completed
                  before dispensing.
                </span>
              } @else {
                <span>
                  Payment is OFF — free dispensing is allowed.
                  Transactions must still be recorded.
                </span>
              }

            </div>

            <label class="switch payment-switch">

              <input
                type="checkbox"
                aria-label="Payment Required"
                [checked]="paymentRequired === true"
                [disabled]="
                  paymentLoading ||
                  paymentSaving ||
                  paymentRequired === null
                "
                (change)="onPaymentToggle(
                  $any($event.target).checked
                )">

              <span class="switch-slider"></span>

            </label>

          </div>

          <div class="payment-status-row">

            <div
              class="payment-status"
              [class.enabled]="paymentRequired === true"
              [class.disabled]="paymentRequired === false">

              @if (paymentLoading) {
                ◷ LOADING PAYMENT STATUS
              } @else if (paymentSaving) {
                ◷ SAVING PAYMENT SETTING
              } @else if (paymentRequired === true) {
                ● PAYMENT ON
              } @else if (paymentRequired === false) {
                ● PAYMENT OFF
              } @else {
                ⚠ PAYMENT STATUS UNKNOWN
              }

            </div>

            <button
              class="outline-btn"
              type="button"
              [disabled]="paymentLoading || paymentSaving"
              (click)="loadPaymentSetting()">

              ↻ Refresh Status
            </button>

          </div>

          <div class="payment-note">
            <span>ⓘ</span>

            <span>
              The backend must enforce payment requirements
              and record both paid and free transactions.
            </span>
          </div>

        </section>

        <!-- =====================================
             MAINTENANCE SUMMARY
        ====================================== -->

        <section class="summary-grid">

          <article class="summary-card">
            <div class="summary-icon">⚙️</div>

            <div>
              <span>TOTAL TASKS</span>
              <strong>{{ tasks.length }}</strong>
            </div>
          </article>

          <article class="summary-card">
            <div class="summary-icon">✓</div>

            <div>
              <span>UP TO DATE</span>
              <strong>{{ upToDateCount }}</strong>
            </div>
          </article>

          <article class="summary-card">
            <div class="summary-icon">⚠</div>

            <div>
              <span>DUE / OVERDUE</span>
              <strong>{{ dueCount }}</strong>
            </div>
          </article>

        </section>

        <!-- =====================================
             MAINTENANCE SCHEDULE
        ====================================== -->

        <section class="settings-card">

          <div class="card-heading">

            <div>
              <span class="eyebrow">SERVICE CONFIGURATION</span>

              <h2>Maintenance Schedule</h2>

              <p>
                Configure service dates, intervals and notes.
              </p>
            </div>

            <div class="card-icon">🛠️</div>

          </div>

          <div class="task-grid">

            @for (task of tasks; track task.id) {

              <article class="task-card">

                <div class="task-heading">

                  <div class="task-title">
                    <h3>{{ task.name }}</h3>
                    <p>{{ task.description }}</p>
                  </div>

                  <span
                    class="status-badge"
                    [class.due]="getTaskStatus(task) === 'DUE'"
                    [class.disabled]="!task.enabled"
                    [class.not-set]="
                      getTaskStatus(task) === 'NOT SET'
                    ">

                    {{ getTaskStatus(task) }}
                  </span>

                </div>

                <!-- SERVICE TRACKING -->
                <div class="tracking-row">

                  <div class="tracking-details">
                    <strong>Track this Service</strong>
                    <small>Include in maintenance monitoring</small>
                  </div>

                  <label class="switch">

                    <input
                      type="checkbox"
                      [attr.aria-label]="'Track ' + task.name"
                      [(ngModel)]="task.enabled"
                      (ngModelChange)="onTaskChanged()">

                    <span class="switch-slider"></span>

                  </label>

                </div>

                <!-- LAST SERVICED -->
                <div class="date-section">

                  <div class="field-label-row">
                    <span class="field-label">Last Serviced</span>
                    <small>Service date</small>
                  </div>

                  @if (editingTaskId !== task.id) {

                    <div class="date-display">

                      <div class="date-value">
                        <span>📅</span>
                        <strong>
                          {{ formatDate(task.lastServiced) }}
                        </strong>
                      </div>

                      <button
                        class="outline-btn"
                        type="button"
                        [disabled]="!task.enabled"
                        (click)="startTaskDateEdit(task)">
                        ✎ Edit Date
                      </button>

                    </div>

                  } @else {

                    <div class="date-editor">

                      <span class="editor-eyebrow">
                        DATE EDIT MODE
                      </span>

                      <div class="editable-date">
                        📅 {{ formatDate(draftTaskDate) }}
                      </div>

                      <div class="date-adjust-row">

                        <span>Day</span>

                        <div class="date-stepper">

                          <button
                            type="button"
                            aria-label="Previous day"
                            [disabled]="
                              !canAdjustDate(
                                draftTaskDate, 'day', -1
                              )
                            "
                            (click)="adjustTaskDate('day', -1)">
                            −
                          </button>

                          <strong>DAY</strong>

                          <button
                            type="button"
                            aria-label="Next day"
                            [disabled]="
                              !canAdjustDate(
                                draftTaskDate, 'day', 1
                              )
                            "
                            (click)="adjustTaskDate('day', 1)">
                            +
                          </button>

                        </div>

                      </div>

                      <div class="date-adjust-row">

                        <span>Month</span>

                        <div class="date-stepper">

                          <button
                            type="button"
                            aria-label="Previous month"
                            [disabled]="
                              !canAdjustDate(
                                draftTaskDate, 'month', -1
                              )
                            "
                            (click)="adjustTaskDate('month', -1)">
                            −
                          </button>

                          <strong>MONTH</strong>

                          <button
                            type="button"
                            aria-label="Next month"
                            [disabled]="
                              !canAdjustDate(
                                draftTaskDate, 'month', 1
                              )
                            "
                            (click)="adjustTaskDate('month', 1)">
                            +
                          </button>

                        </div>

                      </div>

                      <div class="date-actions">

                        <button
                          class="secondary-btn"
                          type="button"
                          (click)="cancelTaskDateEdit()">
                          Cancel
                        </button>

                        <button
                          class="primary-btn"
                          type="button"
                          (click)="saveTaskDate(task)">
                          ✓ Save Date
                        </button>

                      </div>

                    </div>

                  }

                </div>

                <!-- INTERVAL -->
                <div class="field">

                  <span class="field-label">
                    Service Interval
                  </span>

                  <div class="number-control">

                    <button
                      class="step-btn"
                      type="button"
                      [disabled]="
                        !task.enabled ||
                        task.intervalDays <= 1
                      "
                      (click)="adjustInterval(task, -1)">
                      −
                    </button>

                    <input
                      type="number"
                      min="1"
                      max="3650"
                      step="1"
                      [attr.aria-label]="
                        task.name + ' service interval'
                      "
                      [(ngModel)]="task.intervalDays"
                      [disabled]="!task.enabled"
                      (ngModelChange)="onTaskChanged()">

                    <button
                      class="step-btn plus"
                      type="button"
                      [disabled]="
                        !task.enabled ||
                        task.intervalDays >= 3650
                      "
                      (click)="adjustInterval(task, 1)">
                      +
                    </button>

                    <span class="unit">Days</span>

                  </div>

                </div>

                <!-- NOTES -->
                <label class="field">

                  <span class="field-label">
                    Maintenance Notes
                  </span>

                  <input
                    class="text-input"
                    type="text"
                    [(ngModel)]="task.notes"
                    [disabled]="!task.enabled"
                    placeholder="Enter service notes"
                    (ngModelChange)="onTaskChanged()">

                </label>

                <!-- NEXT SERVICE -->
                <div class="next-service">

                  <div>
                    <span>Next Service Date</span>

                    <strong>
                      {{ getNextServiceDate(task) }}
                    </strong>
                  </div>

                  <span class="next-service-icon">📅</span>

                </div>

                <button
                  class="primary-btn complete-btn"
                  type="button"
                  [disabled]="!task.enabled"
                  (click)="markServiced(task)">

                  ✓ Mark as Serviced

                </button>

              </article>

            }

          </div>

        </section>

        <!-- =====================================
             MAINTENANCE HISTORY
        ====================================== -->

        <section class="settings-card">

          <div class="card-heading">

            <div>
              <span class="eyebrow">SERVICE RECORDS</span>

              <h2>Maintenance History</h2>

              <p>
                Record and review completed maintenance.
              </p>
            </div>

            <div class="card-icon">📋</div>

          </div>

          <div class="history-form">

            <!-- SERVICE DATE -->
            <div class="history-date-section">

              <span class="field-label">Service Date</span>

              @if (!editingHistoryDate) {

                <div class="date-display">

                  <div class="date-value">
                    <span>📅</span>

                    <strong>
                      {{ formatDate(newLog.date) }}
                    </strong>
                  </div>

                  <button
                    class="outline-btn"
                    type="button"
                    (click)="startHistoryDateEdit()">

                    ✎ Edit Date
                  </button>

                </div>

              } @else {

                <div class="date-editor">

                  <span class="editor-eyebrow">
                    DATE EDIT MODE
                  </span>

                  <div class="editable-date">
                    📅 {{ formatDate(draftHistoryDate) }}
                  </div>

                  <div class="date-adjust-row">

                    <span>Day</span>

                    <div class="date-stepper">

                      <button
                        type="button"
                        [disabled]="
                          !canAdjustDate(
                            draftHistoryDate, 'day', -1
                          )
                        "
                        (click)="adjustHistoryDate('day', -1)">
                        −
                      </button>

                      <strong>DAY</strong>

                      <button
                        type="button"
                        [disabled]="
                          !canAdjustDate(
                            draftHistoryDate, 'day', 1
                          )
                        "
                        (click)="adjustHistoryDate('day', 1)">
                        +
                      </button>

                    </div>

                  </div>

                  <div class="date-adjust-row">

                    <span>Month</span>

                    <div class="date-stepper">

                      <button
                        type="button"
                        [disabled]="
                          !canAdjustDate(
                            draftHistoryDate, 'month', -1
                          )
                        "
                        (click)="adjustHistoryDate('month', -1)">
                        −
                      </button>

                      <strong>MONTH</strong>

                      <button
                        type="button"
                        [disabled]="
                          !canAdjustDate(
                            draftHistoryDate, 'month', 1
                          )
                        "
                        (click)="adjustHistoryDate('month', 1)">
                        +
                      </button>

                    </div>

                  </div>

                  <div class="date-actions">

                    <button
                      class="secondary-btn"
                      type="button"
                      (click)="cancelHistoryDateEdit()">
                      Cancel
                    </button>

                    <button
                      class="primary-btn"
                      type="button"
                      (click)="saveHistoryDate()">
                      ✓ Save Date
                    </button>

                  </div>

                </div>

              }

            </div>

            <!-- ACTIVITY -->
            <div class="activity-section">

              <span class="field-label">
                Maintenance Activity
              </span>

              <div class="activity-grid">

                @for (task of tasks; track task.id) {

                  <button
                    class="activity-btn"
                    type="button"
                    [class.selected]="
                      newLog.task === task.name
                    "
                    [attr.aria-pressed]="
                      newLog.task === task.name
                    "
                    (click)="selectActivity(task.name)">

                    <span class="activity-check">
                      {{
                        newLog.task === task.name
                          ? '✓'
                          : '+'
                      }}
                    </span>

                    {{ task.name }}
                  </button>

                }

              </div>

            </div>

            <!-- NOTES -->
            <label class="field">

              <span class="field-label">
                Service Notes
              </span>

              <input
                class="text-input"
                type="text"
                [(ngModel)]="newLog.notes"
                placeholder="Describe maintenance performed">

            </label>

            <div class="card-actions">

              <button
                class="primary-btn"
                type="button"
                (click)="addLog()">

                + Add Record
              </button>

            </div>

          </div>

          <div class="history-heading">

            <span class="eyebrow">SAVED HISTORY</span>

            <strong>
              {{ history.length }} RECORDS
            </strong>

          </div>

          @if (history.length > 0) {

            <div class="history-list">

              @for (item of history; track $index) {

                <div class="history-row">

                  <div class="history-icon">✓</div>

                  <div class="history-details">
                    <strong>{{ item.task }}</strong>
                    <p>{{ item.notes }}</p>
                  </div>

                  <span class="history-date">
                    {{ formatDate(item.date) }}
                  </span>

                </div>

              }

            </div>

          } @else {

            <div class="empty-history">

              <div class="empty-icon">📋</div>

              <strong>No maintenance records yet</strong>

              <p>
                Completed service activities will appear here.
              </p>

            </div>

          }

        </section>

      </div>

      <!-- =====================================
           FOOTER
      ====================================== -->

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
       GEMINI MAINTENANCE
       MADRAS COFFEE GLASS THEME
       1024 x 600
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

    .maintenance-page,
    .maintenance-page *,
    .maintenance-page *::before,
    .maintenance-page *::after {
      box-sizing: border-box;
    }

    .maintenance-page {
      --coffee-orange: #d58b4d;
      --coffee-gold: #e4a66c;
      --cream: #fff8ef;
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

      background: #21150f;
      color: var(--cream);

      font-family: "Segoe UI", Arial, sans-serif;
    }

    .maintenance-page::before {
      content: "";
      position: absolute;
      inset: -15px;
      z-index: 0;

      background:
        url('/assets/Coffe_Machine-BG.png')
        center / cover no-repeat;

      filter: blur(2px);
      transform: scale(1.025);
      pointer-events: none;
    }

    .maintenance-page::after {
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

    .maintenance-page > * {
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

      white-space: nowrap;
      text-align: center;
    }

    .gemini-clock {
      color: #fff8ef;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: .5px;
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
      justify-content: flex-end;
      gap: 5px;

      min-width: 0;
      white-space: nowrap;
    }

    .machine-status {
      display: flex;
      align-items: center;
      gap: 5px;

      padding: 6px;

      border: 1px solid rgba(228,166,108,.25);
      border-radius: 8px;

      background: rgba(30,18,12,.4);
      font-size: 8px;
      font-weight: 800;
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

    .header-action,
    .header-refresh {
      height: 42px;
      min-height: 42px;

      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;

      padding: 4px 7px;

      border: 1px solid rgba(228,166,108,.6);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);

      color: #fff8ef;
    }

    .header-action:hover,
    .header-refresh:hover {
      background: rgba(128,86,56,.85);
      border-color: #e4a66c;
    }

    .header-refresh {
      width: 42px;
      flex-shrink: 0;
      font-size: 24px;
    }

    .action-icon {
      font-size: 19px;
      line-height: 1;
    }

    .action-details {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
    }

    .action-details strong {
      color: #fff8ef;
      font-size: 9px;
    }

    .action-details small {
      color: #d8bda5;
      font-size: 8px;
    }

    .wifi-good .action-icon {
      color: #55d68b;
    }

    .wifi-medium .action-icon {
      color: #ffad45;
    }

    .wifi-low .action-icon {
      color: #ff5b50;
    }

    /* ============================================
       CONTENT
    ============================================ */

    .maintenance-content {
      flex: 1;
      min-width: 0;
      min-height: 0;

      padding: 2px 3px 12px;

      overflow-x: hidden;
      overflow-y: auto;

      scrollbar-width: thin;
      scrollbar-color: #805638 transparent;
    }

    .maintenance-content::-webkit-scrollbar {
      width: 7px;
    }

    .maintenance-content::-webkit-scrollbar-thumb {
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

    .heading-icon,
    .card-icon {
      width: 45px;
      height: 45px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 12px;

      background: rgba(128,86,56,.35);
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

    .page-badge {
      padding: 9px 12px;

      border: 1px solid rgba(228,166,108,.5);
      border-radius: 20px;

      background: rgba(84,51,34,.45);

      color: #e5bd99;
      font-size: 9px;
      font-weight: 800;
      white-space: nowrap;
    }

    /* ============================================
       MESSAGE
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

    .message-icon {
      font-size: 15px;
    }

    .status-message button {
      border: 0;
      background: transparent;
      color: inherit;
      font-size: 21px;
    }

    /* ============================================
       GLASS SETTINGS CARDS
    ============================================ */

    .settings-card,
    .summary-card {
      min-width: 0;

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

    .settings-card {
      margin-bottom: 13px;
      padding: 17px;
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

    /* ============================================
       PAYMENT CONTROL
    ============================================ */

    .payment-setting-row {
      min-height: 86px;
      padding: 15px;

      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 15px;

      border: 1px solid rgba(228,166,108,.38);
      border-radius: 12px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.5),
        rgba(43,27,18,.49)
      );
    }

    .payment-setting-details {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .payment-setting-details strong {
      color: #fff8ef;
      font-size: 14px;
      font-weight: 800;
    }

    .payment-setting-details span {
      color: #e3c8ad;
      font-size: 11px;
      line-height: 1.5;
    }

    .payment-status-row {
      margin-top: 12px;

      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .payment-status {
      color: #e4a66c;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: .5px;
    }

    .payment-status.enabled {
      color: #55d68b;
    }

    .payment-status.disabled {
      color: #ffad45;
    }

    .payment-note {
      margin-top: 12px;
      padding: 10px;

      display: flex;
      align-items: flex-start;
      gap: 8px;

      border: 1px solid rgba(228,166,108,.22);
      border-radius: 9px;

      background: rgba(35,21,14,.28);
      color: #dfc3a9;

      font-size: 10px;
      line-height: 1.5;
    }

    /* ============================================
       TOGGLE SWITCH
    ============================================ */

    .switch {
      position: relative;
      width: 54px;
      height: 30px;
      flex-shrink: 0;

      display: inline-block;
    }

    .switch input {
      position: absolute;
      inset: 0;
      z-index: 2;

      width: 100%;
      height: 100%;

      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .switch-slider {
      position: absolute;
      inset: 0;

      border-radius: 20px;
      background: #65564b;

      pointer-events: none;
      transition: .2s;
    }

    .switch-slider::before {
      content: "";

      position: absolute;
      top: 4px;
      left: 4px;

      width: 22px;
      height: 22px;

      border-radius: 50%;
      background: #fff8ef;

      transition: .2s;
    }

    .switch input:checked + .switch-slider {
      background: #d58b4d;
    }

    .switch input:checked + .switch-slider::before {
      transform: translateX(24px);
      background: #29170f;
    }

    .switch input:disabled + .switch-slider {
      opacity: .5;
    }

    .switch input:focus-visible + .switch-slider {
      outline: 2px solid #ffd09f;
      outline-offset: 3px;
    }

    /* ============================================
       SUMMARY
    ============================================ */

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(3,minmax(0,1fr));
      gap: 11px;

      margin-bottom: 13px;
    }

    .summary-card {
      min-height: 78px;
      padding: 12px;

      display: flex;
      align-items: center;
      gap: 12px;
    }

    .summary-icon {
      width: 43px;
      height: 43px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(228,166,108,.3);
      border-radius: 11px;

      background: rgba(255,255,255,.1);
      color: #e4a66c;
      font-size: 21px;
    }

    .summary-card span {
      display: block;
      margin-bottom: 5px;

      color: #e3c8ad;
      font-size: 10px;
      font-weight: 700;
    }

    .summary-card strong {
      color: #fff8ef;
      font-size: 22px;
      font-weight: 900;
    }

    /* ============================================
       TASKS
    ============================================ */

    .task-grid {
      display: grid;
      grid-template-columns: repeat(2,minmax(0,1fr));
      gap: 14px;
    }

    .task-card {
      display: flex;
      flex-direction: column;
      gap: 13px;

      min-width: 0;
      padding: 15px;

      border: 1px solid rgba(228,166,108,.38);
      border-radius: 12px;

      background: linear-gradient(
        135deg,
        rgba(121,73,45,.5),
        rgba(43,27,18,.49)
      );
    }

    .task-heading {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }

    .task-title {
      min-width: 0;
    }

    .task-title h3 {
      margin: 0 0 5px;
      color: #fff8ef;
      font-size: 14px;
      font-weight: 800;
    }

    .task-title p {
      margin: 0;
      color: #e0c8b0;
      font-size: 10px;
      line-height: 1.4;
    }

    .status-badge {
      flex-shrink: 0;
      padding: 6px 9px;

      border-radius: 20px;

      color: #80e7a8;
      background: rgba(108,192,112,.13);

      font-size: 8px;
      font-weight: 800;
    }

    .status-badge.due {
      color: #ffbd68;
      background: rgba(232,176,74,.14);
    }

    .status-badge.disabled,
    .status-badge.not-set {
      color: #d8bda5;
      background: rgba(185,169,153,.12);
    }

    .tracking-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      padding: 11px;

      border: 1px solid rgba(228,166,108,.28);
      border-radius: 10px;

      background: rgba(35,21,14,.4);
    }

    .tracking-details {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .tracking-details strong {
      color: #fff8ef;
      font-size: 11px;
    }

    .tracking-details small {
      color: #e0c8b0;
      font-size: 9px;
    }

    /* ============================================
       FORM FIELDS
    ============================================ */

    .field,
    .date-section,
    .history-date-section,
    .activity-section {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }

    .field-label {
      color: #fff8ef;
      font-size: 11px;
      font-weight: 700;
    }

    .field-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .field-label-row small {
      color: #e0c8b0;
      font-size: 9px;
    }

    .number-control {
      width: 100%;
      min-width: 0;

      display: grid;
      grid-template-columns:
        48px minmax(0,1fr) 48px 35px;

      align-items: stretch;
      gap: 7px;
    }

    .step-btn,
    .date-stepper button {
      min-height: 46px;

      border: 1px solid rgba(228,166,108,.55);
      border-radius: 10px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.74),
        rgba(69,39,24,.72)
      );

      color: #fff8ef;
      font-size: 25px;
      font-weight: 700;
    }

    .step-btn.plus {
      border-color: #d58b4d;
      background: linear-gradient(
        135deg,#e4a66c,#c47a3d
      );
      color: #29170f;
    }

    .number-control input,
    .text-input {
      width: 100%;
      min-width: 0;
      min-height: 48px;

      padding: 8px 12px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;

      outline: none;
      background: rgba(40,24,16,.7);
      color: #fff8ef;

      font-family: inherit;
      font-size: 12px;
      color-scheme: dark;
    }

    .number-control input {
      font-size: 16px;
      font-weight: 800;
      text-align: center;

      appearance: textfield;
      -moz-appearance: textfield;
    }

    .number-control input::-webkit-inner-spin-button,
    .number-control input::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }

    .text-input::placeholder {
      color: #c2a68f;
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
       DATE CONTROLS
    ============================================ */

    .date-display {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;

      min-width: 0;
      padding: 8px 10px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;
      background: rgba(40,24,16,.7);
    }

    .date-value {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .date-value strong {
      color: #fff8ef;
      font-size: 12px;
      font-weight: 800;
      white-space: nowrap;
    }

    .outline-btn,
    .secondary-btn {
      min-height: 42px;
      padding: 0 11px;

      border: 1px solid rgba(228,166,108,.6);
      border-radius: 9px;

      background: linear-gradient(
        135deg,
        rgba(144,86,48,.72),
        rgba(69,39,24,.65)
      );

      color: #fff8ef;
      font-size: 10px;
      font-weight: 800;
      white-space: nowrap;
    }

    .date-editor {
      display: flex;
      flex-direction: column;
      gap: 11px;

      padding: 12px;

      border: 1px solid rgba(228,166,108,.55);
      border-radius: 11px;

      background: linear-gradient(
        145deg,
        rgba(78,46,30,.9),
        rgba(32,19,13,.88)
      );
    }

    .editor-eyebrow {
      color: #e4a66c;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 1px;
    }

    .editable-date {
      min-height: 48px;

      display: flex;
      align-items: center;
      justify-content: center;

      padding: 8px;

      border: 1px solid rgba(228,166,108,.4);
      border-radius: 10px;

      background: rgba(40,24,16,.7);

      color: #fff8ef;
      font-size: 16px;
      font-weight: 900;
    }

    .date-adjust-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      color: #fff8ef;
      font-size: 11px;
      font-weight: 800;
    }

    .date-stepper {
      display: grid;
      grid-template-columns: 46px 66px 46px;
      align-items: center;
      gap: 5px;
    }

    .date-stepper button {
      width: 46px;
    }

    .date-stepper strong {
      color: #e4a66c;
      font-size: 10px;
      text-align: center;
    }

    .date-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 9px;
    }

    /* ============================================
       PRIMARY BUTTON
    ============================================ */

    .primary-btn {
      min-height: 46px;
      padding: 0 18px;

      border: 1px solid #d58b4d;
      border-radius: 10px;

      background: linear-gradient(
        135deg,#e4a66c,#c47a3d
      );

      color: #29170f;
      font-size: 11px;
      font-weight: 800;
    }

    .primary-btn:hover:not(:disabled) {
      filter: brightness(1.1);
    }

    .complete-btn {
      width: 100%;
      margin-top: auto;
    }

    /* ============================================
       NEXT SERVICE
    ============================================ */

    .next-service {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      padding: 12px;

      border: 1px solid rgba(228,166,108,.3);
      border-radius: 10px;

      background: rgba(35,21,14,.4);
    }

    .next-service span {
      display: block;
      color: #e0c8b0;
      font-size: 10px;
    }

    .next-service strong {
      display: block;
      margin-top: 5px;

      color: #e4a66c;
      font-size: 13px;
    }

    .next-service-icon {
      font-size: 20px !important;
    }

    /* ============================================
       HISTORY
    ============================================ */

    .history-form {
      display: flex;
      flex-direction: column;
      gap: 15px;

      padding-bottom: 17px;

      border-bottom:
        1px solid rgba(228,166,108,.25);
    }

    .history-date-section {
      max-width: 480px;
    }

    .activity-grid {
      display: grid;
      grid-template-columns:
        repeat(4,minmax(0,1fr));
      gap: 10px;
    }

    .activity-btn {
      min-height: 48px;
      padding: 9px 10px;

      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 8px;

      border: 1px solid rgba(228,166,108,.43);
      border-radius: 10px;

      background: rgba(84,51,34,.53);
      color: #fff8ef;

      font-size: 10px;
      font-weight: 800;
      text-align: left;
    }

    .activity-btn.selected {
      border-color: #e4a66c;
      background: rgba(183,119,68,.7);
    }

    .activity-check {
      width: 24px;
      height: 24px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border: 1px solid rgba(255,255,255,.2);
      border-radius: 7px;

      background: rgba(0,0,0,.17);
      color: #e4a66c;

      font-size: 16px;
      font-weight: 900;
    }

    .card-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 14px;

      border-top:
        1px solid rgba(228,166,108,.25);
    }

    .history-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;

      margin: 17px 0 10px;
    }

    .history-heading strong {
      color: #e4a66c;
      font-size: 10px;
    }

    .history-list {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }

    .history-row {
      display: flex;
      align-items: center;
      gap: 12px;

      min-width: 0;
      padding: 12px;

      border: 1px solid rgba(228,166,108,.35);
      border-radius: 10px;

      background: rgba(84,51,34,.43);
    }

    .history-icon {
      width: 36px;
      height: 36px;
      flex-shrink: 0;

      display: grid;
      place-items: center;

      border-radius: 10px;

      background: rgba(108,192,112,.13);
      color: #80e7a8;

      font-size: 17px;
    }

    .history-details {
      flex: 1;
      min-width: 0;
    }

    .history-details strong {
      color: #fff8ef;
      font-size: 11px;
    }

    .history-details p {
      margin: 4px 0 0;

      color: #e0c8b0;
      font-size: 10px;
      overflow-wrap: anywhere;
    }

    .history-date {
      color: #e4a66c;

      font-size: 10px;
      font-weight: 700;
      white-space: nowrap;
    }

    .empty-history {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;

      padding: 24px 12px;

      border: 1px solid rgba(228,166,108,.25);
      border-radius: 10px;

      background: rgba(35,21,14,.4);
      text-align: center;
    }

    .empty-icon {
      font-size: 25px;
    }

    .empty-history strong {
      color: #fff8ef;
      font-size: 12px;
    }

    .empty-history p {
      margin: 0;
      color: #e0c8b0;
      font-size: 10px;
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
       RESPONSIVE
    ============================================ */

    @media (max-width: 1100px) {
      .machine-status {
        display: none;
      }
    }

    @media (max-width: 900px) {
      .task-grid {
        grid-template-columns: 1fr;
      }

      .activity-grid {
        grid-template-columns:
          repeat(2,minmax(0,1fr));
      }
    }

    @media (max-width: 650px) {
      .maintenance-page {
        padding: 8px;
        gap: 9px;
      }

      .gemini-header {
        padding: 5px;
        gap: 4px;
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

      .header-action {
        width: 38px;
        padding: 4px;
      }

      .action-details {
        display: none;
      }

      .header-refresh {
        width: 38px;
        height: 38px;
      }

      .page-heading h2 {
        font-size: 17px;
      }

      .page-badge {
        display: none;
      }

      .summary-grid {
        gap: 6px;
      }

      .summary-card {
        padding: 9px 6px;
        gap: 6px;
      }

      .summary-icon {
        width: 30px;
        height: 30px;
        font-size: 15px;
      }

      .summary-card span {
        font-size: 8px;
      }

      .summary-card strong {
        font-size: 18px;
      }

      .settings-card {
        padding: 12px;
      }

      .payment-setting-row {
        padding: 11px;
      }

      .payment-setting-details span {
        font-size: 10px;
      }

      .payment-status-row {
        flex-wrap: wrap;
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
      .summary-grid {
        grid-template-columns: 1fr;
      }

      .number-control {
        grid-template-columns:
          43px minmax(0,1fr) 43px 30px;
        gap: 4px;
      }

      .date-display,
      .history-row {
        flex-wrap: wrap;
      }

      .footer-brand {
        display: none;
      }
    }

    @media (max-height: 650px) {
      .maintenance-page {
        gap: 9px;
      }

      .settings-card {
        padding: 13px;
      }

      .task-card {
        padding: 12px;
        gap: 10px;
      }

      .summary-card {
        min-height: 65px;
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
export class Maintenance implements OnInit, OnDestroy {

  readonly store = inject(StoreService);

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);

  private readonly maintenanceStorageKey =
    'gemini_maintenance_data';

  /* ========================================
     LIVE CLOCK
  ======================================== */

  readonly timeText = signal('');
  readonly dateText = signal('');

  private clockTimer?: ReturnType<typeof setInterval>;
  private openedFromHome = false;
  private destroyed = false;

  /* ========================================
     PAYMENT STATE
  ======================================== */

  paymentRequired: boolean | null = null;
  paymentLoading = true;
  paymentSaving = false;

  /* ========================================
     MESSAGES
  ======================================== */

  message = '';
  messageType: 'success' | 'error' = 'success';

  /* ========================================
     DATE EDITORS
  ======================================== */

  editingTaskId: number | null = null;
  draftTaskDate = '';

  editingHistoryDate = false;
  draftHistoryDate = '';

  /* ========================================
     MAINTENANCE TASKS
  ======================================== */

  tasks: MaintenanceTask[] = [
    {
      id: 1,
      name: 'Cleaning',
      description: 'Routine machine cleaning',
      lastServiced: '',
      intervalDays: 1,
      notes: '',
      enabled: true
    },
    {
      id: 2,
      name: 'Descaling',
      description: 'Remove mineral deposits',
      lastServiced: '',
      intervalDays: 30,
      notes: '',
      enabled: true
    },
    {
      id: 3,
      name: 'Water Filter',
      description: 'Inspect and replace water filter',
      lastServiced: '',
      intervalDays: 90,
      notes: '',
      enabled: true
    },
    {
      id: 4,
      name: 'General Inspection',
      description: 'Inspect machine components',
      lastServiced: '',
      intervalDays: 30,
      notes: '',
      enabled: true
    }
  ];

  history: MaintenanceLog[] = [];

  newLog: MaintenanceLog = {
    date: '',
    task: '',
    notes: ''
  };

  /* ========================================
     WI-FI
  ======================================== */

  get wifiLevel(): string {
    const level = this.store.status()?.wifi?.level;

    return level === 'good' ||
      level === 'medium' ||
      level === 'low'
      ? level
      : 'unknown';
  }

  get wifiText(): string {
    switch (this.wifiLevel) {
      case 'good':
        return 'Excellent';
      case 'medium':
        return 'Average';
      case 'low':
        return 'Weak';
      default:
        return 'No Signal';
    }
  }

  /* ========================================
     INITIALIZATION
  ======================================== */

  ngOnInit(): void {
    this.openedFromHome =
      this.route.snapshot.queryParamMap.get('from') === 'home';

    this.loadMaintenanceData();

    this.newLog.date = this.getToday();

    this.updateClock();

    this.clockTimer = setInterval(() => {
      this.updateClock();
    }, 1000);

    void this.loadPaymentSetting();
  }

  ngOnDestroy(): void {
    this.destroyed = true;

    if (this.clockTimer !== undefined) {
      clearInterval(this.clockTimer);
    }
  }

  private updateClock(): void {
    const now = new Date();

    this.timeText.set(
      now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      })
    );

    this.dateText.set(
      now.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    );
  }

  /* ========================================
     NAVIGATION
  ======================================== */

  openWifi(): void {
    void this.router.navigateByUrl('/wifi');
  }

  openSalesLog(): void {
    void this.router.navigateByUrl('/payment-log');
  }

  openLiveSensors(): void {
    void this.router.navigateByUrl('/settings/live-sensors');
  }

  home(): void {
    void this.router.navigateByUrl('/');
  }

  goBack(): void {
    void this.router.navigateByUrl(
      this.openedFromHome ? '/' : '/settings'
    );
  }

  /* ========================================
     PAYMENT SETTINGS
     BACKEND IS THE SOURCE OF TRUTH
  ======================================== */

  async loadPaymentSetting(): Promise<void> {
    if (this.paymentSaving || this.paymentLoading &&
      this.paymentRequired !== null) {
      return;
    }

    this.paymentLoading = true;

    try {
      const response = await firstValueFrom(
        this.http.get<PaymentSettings>(
          '/api/v1/settings/payment'
        )
      );

      if (typeof response?.upi_enabled !== 'boolean') {
        throw new Error(
          'Unexpected payment settings response'
        );
      }

      if (this.destroyed) {
        return;
      }

      this.paymentRequired = response.upi_enabled;

    } catch (error) {
      console.error('Payment setting load failed', error);

      if (!this.destroyed) {
        this.paymentRequired = null;

        this.showError(
          'Could not read the payment setting. Check the API.'
        );
      }

    } finally {
      if (!this.destroyed) {
        this.paymentLoading = false;
      }
    }
  }

  async onPaymentToggle(enabled: boolean): Promise<void> {
    if (
      this.paymentLoading ||
      this.paymentSaving ||
      this.paymentRequired === null
    ) {
      return;
    }

    const previousValue = this.paymentRequired;

    this.paymentSaving = true;
    this.clearMessage();

    try {
      const response = await firstValueFrom(
        this.http.put<PaymentSettings>(
          '/api/v1/settings/payment',
          { upi_enabled: enabled }
        )
      );

      if (
        typeof response?.upi_enabled !== 'boolean' ||
        response.upi_enabled !== enabled
      ) {
        throw new Error(
          'Backend did not confirm the payment setting'
        );
      }

      if (this.destroyed) {
        return;
      }

      this.paymentRequired = response.upi_enabled;

      this.showSuccess(
        enabled
          ? 'Payment requirement enabled.'
          : 'Payment requirement disabled.'
      );

    } catch (error) {
      console.error('Payment setting save failed', error);

      if (!this.destroyed) {
        this.paymentRequired = previousValue;

        this.showError(
          'Payment setting was not saved. Check the backend.'
        );
      }

    } finally {
      if (!this.destroyed) {
        this.paymentSaving = false;
      }
    }
  }

  /* ========================================
     DATE HELPERS
  ======================================== */

  private getToday(): string {
    const now = new Date();

    const year = now.getFullYear();

    const month = String(now.getMonth() + 1)
      .padStart(2, '0');

    const day = String(now.getDate())
      .padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private dateToUtcDay(
    dateString: string
  ): number | null {
    if (
      !dateString ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dateString)
    ) {
      return null;
    }

    const [year, month, day] =
      dateString.split('-').map(Number);

    const date = new Date(
      Date.UTC(year, month - 1, day)
    );

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }

    return Math.floor(date.getTime() / 86400000);
  }

  private dayToString(dayNumber: number): string {
    const date = new Date(dayNumber * 86400000);

    const year = date.getUTCFullYear();

    const month = String(date.getUTCMonth() + 1)
      .padStart(2, '0');

    const day = String(date.getUTCDate())
      .padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  formatDate(dateString: string): string {
    const dayNumber = this.dateToUtcDay(dateString);

    if (dayNumber === null) {
      return dateString || 'Not set';
    }

    return new Date(dayNumber * 86400000)
      .toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      });
  }

  private isValidServiceDate(
    dateString: string
  ): boolean {
    const selected = this.dateToUtcDay(dateString);
    const today = this.dateToUtcDay(this.getToday());

    return (
      selected !== null &&
      today !== null &&
      selected <= today
    );
  }

  /* ========================================
     DAY / MONTH DATE STEPPERS
  ======================================== */

  private calculateAdjustedDate(
    dateString: string,
    part: DatePart,
    direction: number
  ): string {
    const dayNumber = this.dateToUtcDay(dateString);

    if (dayNumber === null) {
      return this.getToday();
    }

    if (part === 'day') {
      return this.dayToString(dayNumber + direction);
    }

    const date = new Date(dayNumber * 86400000);
    const originalDay = date.getUTCDate();

    const target = new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth() + direction,
        1
      )
    );

    const lastDay = new Date(
      Date.UTC(
        target.getUTCFullYear(),
        target.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    target.setUTCDate(
      Math.min(originalDay, lastDay)
    );

    return this.dayToString(
      Math.floor(target.getTime() / 86400000)
    );
  }

  canAdjustDate(
    dateString: string,
    part: DatePart,
    direction: number
  ): boolean {
    if (this.dateToUtcDay(dateString) === null) {
      return false;
    }

    const adjusted = this.calculateAdjustedDate(
      dateString,
      part,
      direction
    );

    return this.isValidServiceDate(adjusted);
  }

  private adjustDate(
    dateString: string,
    part: DatePart,
    direction: number
  ): string {
    if (!this.canAdjustDate(dateString, part, direction)) {
      return dateString;
    }

    return this.calculateAdjustedDate(
      dateString,
      part,
      direction
    );
  }

  /* ========================================
     TASK DATE EDITING
  ======================================== */

  startTaskDateEdit(task: MaintenanceTask): void {
    if (!task.enabled) {
      return;
    }

    this.clearMessage();

    this.editingTaskId = task.id;

    this.draftTaskDate =
      this.isValidServiceDate(task.lastServiced)
        ? task.lastServiced
        : this.getToday();
  }

  adjustTaskDate(
    part: DatePart,
    direction: number
  ): void {
    this.draftTaskDate = this.adjustDate(
      this.draftTaskDate,
      part,
      direction
    );
  }

  saveTaskDate(task: MaintenanceTask): void {
    if (
      !task.enabled ||
      this.editingTaskId !== task.id
    ) {
      return;
    }

    if (!this.isValidServiceDate(this.draftTaskDate)) {
      this.showError(
        'Choose a valid service date that is not in the future.'
      );
      return;
    }

    const previousDate = task.lastServiced;

    task.lastServiced = this.draftTaskDate;

    if (!this.saveMaintenanceData()) {
      task.lastServiced = previousDate;
      return;
    }

    this.editingTaskId = null;
    this.draftTaskDate = '';

    this.showSuccess(
      task.name + ' service date updated.'
    );
  }

  cancelTaskDateEdit(): void {
    this.editingTaskId = null;
    this.draftTaskDate = '';
    this.clearMessage();
  }

  /* ========================================
     HISTORY DATE EDITING
  ======================================== */

  startHistoryDateEdit(): void {
    this.clearMessage();

    this.editingHistoryDate = true;

    this.draftHistoryDate =
      this.isValidServiceDate(this.newLog.date)
        ? this.newLog.date
        : this.getToday();
  }

  adjustHistoryDate(
    part: DatePart,
    direction: number
  ): void {
    this.draftHistoryDate = this.adjustDate(
      this.draftHistoryDate,
      part,
      direction
    );
  }

  saveHistoryDate(): void {
    if (!this.isValidServiceDate(this.draftHistoryDate)) {
      this.showError(
        'Choose a valid service date that is not in the future.'
      );
      return;
    }

    this.newLog.date = this.draftHistoryDate;

    this.editingHistoryDate = false;
    this.draftHistoryDate = '';

    this.showSuccess(
      'Service date selected. Add a record to save it.'
    );
  }

  cancelHistoryDateEdit(): void {
    this.editingHistoryDate = false;
    this.draftHistoryDate = '';
    this.clearMessage();
  }

  selectActivity(activity: string): void {
    this.newLog.task = activity;
    this.clearMessage();
  }

  /* ========================================
     LOCAL MAINTENANCE STORAGE
  ======================================== */

  private loadMaintenanceData(): void {
    try {
      const saved = localStorage.getItem(
        this.maintenanceStorageKey
      );

      if (!saved) {
        this.tasks = this.tasks.map(task => ({
          ...task,
          lastServiced: task.lastServiced || this.getToday()
        }));

        this.history = [];
        this.saveMaintenanceData();

        return;
      }

      const parsed = JSON.parse(saved) as
        Partial<SavedMaintenanceData>;

      if (Array.isArray(parsed.tasks)) {
        this.tasks = this.tasks.map(defaultTask => {
          const savedTask = parsed.tasks?.find(
            item => item.id === defaultTask.id
          );

          if (!savedTask) {
            return {
              ...defaultTask,
              lastServiced: this.getToday()
            };
          }

          return {
            ...defaultTask,

            lastServiced:
              typeof savedTask.lastServiced === 'string'
                ? savedTask.lastServiced
                : this.getToday(),

            intervalDays:
              Number.isFinite(Number(savedTask.intervalDays))
                ? Math.min(
                  3650,
                  Math.max(
                    1,
                    Number(savedTask.intervalDays)
                  )
                )
                : defaultTask.intervalDays,

            notes:
              typeof savedTask.notes === 'string'
                ? savedTask.notes
                : '',

            enabled:
              typeof savedTask.enabled === 'boolean'
                ? savedTask.enabled
                : true
          };
        });

      } else {
        this.tasks = this.tasks.map(task => ({
          ...task,
          lastServiced: this.getToday()
        }));
      }

      this.history = Array.isArray(parsed.history)
        ? parsed.history.filter(item =>
          item &&
          typeof item.date === 'string' &&
          typeof item.task === 'string' &&
          typeof item.notes === 'string'
        )
        : [];

    } catch {
      this.showError(
        'Saved maintenance data could not be read.'
      );

      this.tasks = this.tasks.map(task => ({
        ...task,
        lastServiced: this.getToday()
      }));

      this.history = [];
    }
  }

  private saveMaintenanceData(): boolean {
    try {
      const data: SavedMaintenanceData = {
        tasks: this.tasks,
        history: this.history
      };

      localStorage.setItem(
        this.maintenanceStorageKey,
        JSON.stringify(data)
      );

      return true;

    } catch {
      this.showError(
        'Could not save maintenance data.'
      );

      return false;
    }
  }

  onTaskChanged(): void {
    this.clearMessage();

    if (
      this.editingTaskId !== null &&
      !this.tasks.find(
        task => task.id === this.editingTaskId
      )?.enabled
    ) {
      this.cancelTaskDateEdit();
    }

    this.saveMaintenanceData();
  }

  /* ========================================
     SUMMARY COUNTS
  ======================================== */

  get upToDateCount(): number {
    return this.tasks.filter(
      task =>
        task.enabled &&
        this.getTaskStatus(task) === 'UP TO DATE'
    ).length;
  }

  get dueCount(): number {
    return this.tasks.filter(
      task =>
        task.enabled &&
        this.getTaskStatus(task) === 'DUE'
    ).length;
  }

  /* ========================================
     TASK STATUS
  ======================================== */

  getTaskStatus(task: MaintenanceTask): string {
    if (!task.enabled) {
      return 'DISABLED';
    }

    const lastDay = this.dateToUtcDay(task.lastServiced);
    const today = this.dateToUtcDay(this.getToday());
    const interval = Number(task.intervalDays);

    if (
      lastDay === null ||
      today === null ||
      !Number.isFinite(interval) ||
      interval < 1
    ) {
      return 'NOT SET';
    }

    return today - lastDay >= interval
      ? 'DUE'
      : 'UP TO DATE';
  }

  getNextServiceDate(task: MaintenanceTask): string {
    const lastDay = this.dateToUtcDay(task.lastServiced);
    const interval = Number(task.intervalDays);

    if (
      !task.enabled ||
      lastDay === null ||
      !Number.isFinite(interval) ||
      interval < 1
    ) {
      return 'Not set';
    }

    return new Date(
      (lastDay + Math.floor(interval)) * 86400000
    ).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    });
  }

  /* ========================================
     SERVICE INTERVAL
  ======================================== */

  adjustInterval(
    task: MaintenanceTask,
    direction: number
  ): void {
    if (!task.enabled) {
      return;
    }

    const current = Number(task.intervalDays);

    task.intervalDays = Number.isFinite(current)
      ? Math.min(
        3650,
        Math.max(1, Math.floor(current) + direction)
      )
      : 1;

    this.onTaskChanged();
  }

  /* ========================================
     MARK SERVICED
  ======================================== */

  markServiced(task: MaintenanceTask): void {
    this.clearMessage();

    if (!task.enabled) {
      return;
    }

    const interval = Number(task.intervalDays);

    if (
      !Number.isFinite(interval) ||
      interval < 1 ||
      interval > 3650
    ) {
      this.showError(
        'Service interval must be between 1 and 3650 days.'
      );
      return;
    }

    const previousDate = task.lastServiced;
    const previousInterval = task.intervalDays;

    task.intervalDays = Math.floor(interval);
    task.lastServiced = this.getToday();

    this.history.unshift({
      date: this.getToday(),
      task: task.name,
      notes:
        task.notes.trim() ||
        'Maintenance marked as completed.'
    });

    if (!this.saveMaintenanceData()) {
      task.lastServiced = previousDate;
      task.intervalDays = previousInterval;
      this.history.shift();

      return;
    }

    if (this.editingTaskId === task.id) {
      this.cancelTaskDateEdit();
    }

    this.showSuccess(
      task.name + ' marked as serviced.'
    );
  }

  /* ========================================
     ADD SERVICE HISTORY
  ======================================== */

  addLog(): void {
    this.clearMessage();

    if (this.editingHistoryDate) {
      this.showError(
        'Save or cancel the date edit first.'
      );
      return;
    }

    if (!this.isValidServiceDate(this.newLog.date)) {
      this.showError(
        'Choose a valid service date.'
      );
      return;
    }

    if (
      !this.newLog.task ||
      !this.newLog.notes.trim()
    ) {
      this.showError(
        'Select an activity and enter service notes.'
      );
      return;
    }

    const entry: MaintenanceLog = {
      date: this.newLog.date,
      task: this.newLog.task,
      notes: this.newLog.notes.trim()
    };

    this.history.unshift(entry);

    if (!this.saveMaintenanceData()) {
      this.history.shift();
      return;
    }

    this.newLog = {
      date: this.getToday(),
      task: '',
      notes: ''
    };

    this.showSuccess(
      'Maintenance record added successfully.'
    );
  }

  /* ========================================
     REFRESH
  ======================================== */

  refresh(): void {
    this.clearMessage();

    this.editingTaskId = null;
    this.draftTaskDate = '';

    this.editingHistoryDate = false;
    this.draftHistoryDate = '';

    this.loadMaintenanceData();

    this.newLog = {
      date: this.getToday(),
      task: '',
      notes: ''
    };

    this.updateClock();

    void this.loadPaymentSetting();

    if (!this.message) {
      this.showSuccess(
        'Maintenance data refreshed.'
      );
    }
  }

  /* ========================================
     MESSAGES
  ======================================== */

  clearMessage(): void {
    this.message = '';
  }

  private showSuccess(text: string): void {
    this.message = text;
    this.messageType = 'success';
  }

  private showError(text: string): void {
    this.message = text;
    this.messageType = 'error';
  }
}
