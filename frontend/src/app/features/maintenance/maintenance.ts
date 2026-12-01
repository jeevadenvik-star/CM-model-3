import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../../core/auth.service';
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

type DrinkKey = 'coffee' | 'black_coffee' | 'milk' | 'hot_water';
type PriceDraft = Record<DrinkKey, number | null>;

interface PaymentSettings {
  prices: Record<DrinkKey, number>;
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

      <!-- Header -->
      <header class="gemini-header">
        <div class="gemini-brand">
          <div class="gemini-brand-icon" aria-hidden="true">☕</div>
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
            {{ store.controllerOnline() ? 'CONNECTED' : 'DISCONNECTED' }}
          </div>

          <button
            class="header-action"
            type="button"
            [class.wifi-good]="wifiLevel === 'good'"
            [class.wifi-medium]="wifiLevel === 'medium'"
            [class.wifi-low]="wifiLevel === 'low'"
            (click)="openWifi()">
            <span class="action-icon" aria-hidden="true">📶</span>
            <span class="action-details">
              <strong>WI-FI</strong>
              <small>{{ wifiText }}</small>
            </span>
          </button>

          <button class="header-action" type="button" (click)="openSalesLog()">
            <span class="action-icon" aria-hidden="true">📊</span>
            <span class="action-details">
              <strong>SALES LOG</strong>
              <small>Records</small>
            </span>
          </button>

          <button class="header-action" type="button" (click)="openLiveSensors()">
            <span class="action-icon" aria-hidden="true">🌡️</span>
            <span class="action-details">
              <strong>LIVE SENSORS</strong>
              <small>Readings</small>
            </span>
          </button>

          <button
            class="header-refresh"
            type="button"
            aria-label="Refresh maintenance"
            (click)="refresh()">
            ↻
          </button>
        </div>
      </header>

      <!-- Scrollable content -->
      <div class="maintenance-content">
        <div class="page-heading">
          <div class="heading-left">
            <div class="heading-icon" aria-hidden="true">🛠️</div>
            <div>
              <span class="eyebrow">MACHINE CONFIGURATION</span>
              <h2>Maintenance Settings</h2>
              <p>Manage payment requirements, machine servicing and maintenance records.</p>
            </div>
          </div>
          <span class="page-badge">SERVICE MANAGEMENT</span>
        </div>

        @if (message) {
          <div
            class="status-message"
            role="status"
            [class.error]="messageType === 'error'"
            [class.success]="messageType === 'success'">
            <span class="message-icon">{{ messageType === 'error' ? '⚠' : '✓' }}</span>
            <span class="message-text">{{ message }}</span>
            <button type="button" aria-label="Dismiss message" (click)="clearMessage()">×</button>
          </div>
        }

        <!-- Payment configuration -->
        <section class="settings-card payment-management">
          <div class="card-heading">
            <div>
              <span class="eyebrow">PAYMENT CONFIGURATION</span>
              <h2>Payment Management</h2>
              <p>Choose whether customers must pay before the machine dispenses a drink.</p>
            </div>
            <div class="card-icon" aria-hidden="true">💳</div>
          </div>

          <div class="payment-setting-row">
            <div class="payment-setting-details">
              <strong>Payment Required</strong>

              @if (paymentLoading) {
                <span>Loading current payment setting...</span>
              } @else if (paymentLocked) {
                <span>Enter the payment PIN to view or change this setting.</span>
              } @else if (paymentRequired === null) {
                <span>Payment status unavailable. Refresh to try again.</span>
              } @else if (paymentRequired) {
                <span>Payment is ON — payment must be completed before dispensing.</span>
              } @else {
                <span>
                  Payment is OFF — free dispensing is allowed.
                  Transactions must still be recorded.
                </span>
              }
            </div>

            <label class="switch">
              <input
                #paymentInput
                type="checkbox"
                aria-label="Payment required"
                [checked]="paymentRequired === true"
                [disabled]="paymentLoading || paymentSaving || paymentRequired === null"
                (change)="onPaymentToggle(paymentInput)">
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
              (click)="paymentLocked ? unlockPayment() : loadPaymentSetting()">
              {{ paymentLocked ? 'Unlock with Payment PIN' : 'Refresh Status' }}
            </button>
          </div>

          @if (!paymentLocked && paymentRequired !== null) {
            <fieldset class="drink-prices" [disabled]="paymentLoading || paymentSaving">
              <legend>Drink prices in rupees</legend>
              <div class="prices-grid">
                @for (drink of drinks; track drink.key) {
                  <div class="field">
                    <label class="field-label" [for]="'price-' + drink.key">{{ drink.name }}</label>
                    <div class="price-stepper">
                      <button type="button" [attr.aria-label]="'Decrease ' + drink.name + ' price'"
                        [disabled]="(prices[drink.key] ?? 0) <= 1" (click)="stepPrice(drink.key, -1)">−</button>
                      <input class="text-input" type="number" min="1" max="9999" step="1" inputmode="numeric"
                        [id]="'price-' + drink.key" [(ngModel)]="prices[drink.key]" placeholder="₹">
                      <button type="button" [attr.aria-label]="'Increase ' + drink.name + ' price'"
                        [disabled]="(prices[drink.key] ?? 0) >= 9999" (click)="stepPrice(drink.key, 1)">+</button>
                    </div>
                  </div>
                }
              </div>
              <button type="button" (click)="savePrices()">Save prices</button>
            </fieldset>
          }
          <div class="payment-note">
            <span aria-hidden="true">ⓘ</span>
            <span>
              The backend must enforce payment requirements and record both paid and free transactions.
            </span>
          </div>
        </section>

        <!-- Summary -->
        <section class="summary-grid" aria-label="Maintenance summary">
          <article class="summary-card">
            <div class="summary-icon" aria-hidden="true">⚙️</div>
            <div><span>TOTAL TASKS</span><strong>{{ tasks.length }}</strong></div>
          </article>

          <article class="summary-card">
            <div class="summary-icon" aria-hidden="true">✓</div>
            <div><span>UP TO DATE</span><strong>{{ upToDateCount }}</strong></div>
          </article>

          <article class="summary-card">
            <div class="summary-icon" aria-hidden="true">⚠</div>
            <div><span>DUE / OVERDUE</span><strong>{{ dueCount }}</strong></div>
          </article>
        </section>

        <!-- Maintenance schedule -->
        <section class="settings-card">
          <div class="card-heading">
            <div>
              <span class="eyebrow">SERVICE CONFIGURATION</span>
              <h2>Maintenance Schedule</h2>
              <p>Configure service dates, intervals and notes.</p>
            </div>
            <div class="card-icon" aria-hidden="true">🛠️</div>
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
                    [class.not-set]="getTaskStatus(task) === 'NOT SET'">
                    {{ getTaskStatus(task) }}
                  </span>
                </div>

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

                <div class="date-section">
                  <div class="field-label-row">
                    <span class="field-label">Last Serviced</span>
                    <small>Service date</small>
                  </div>

                  @if (editingTaskId !== task.id) {
                    <div class="date-display">
                      <div class="date-value">
                        <span aria-hidden="true">📅</span>
                        <strong>{{ formatDate(task.lastServiced) }}</strong>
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
                      <span class="editor-eyebrow">DATE EDIT MODE</span>
                      <div class="editable-date">📅 {{ formatDate(draftTaskDate) }}</div>

                      @for (part of dateParts; track part) {
                        <div class="date-adjust-row">
                          <span>{{ part === 'day' ? 'Day' : 'Month' }}</span>

                          <div class="date-stepper">
                            <button
                              type="button"
                              [attr.aria-label]="'Previous ' + part"
                              [disabled]="!canAdjustDate(draftTaskDate, part, -1)"
                              (click)="adjustTaskDate(part, -1)">
                              −
                            </button>

                            <strong>{{ part === 'day' ? 'DAY' : 'MONTH' }}</strong>

                            <button
                              type="button"
                              [attr.aria-label]="'Next ' + part"
                              [disabled]="!canAdjustDate(draftTaskDate, part, 1)"
                              (click)="adjustTaskDate(part, 1)">
                              +
                            </button>
                          </div>
                        </div>
                      }

                      <div class="date-actions">
                        <button type="button" (click)="cancelTaskDateEdit()">Cancel</button>
                        <button type="button" (click)="saveTaskDate(task)">✓ Save Date</button>
                      </div>
                    </div>
                  }
                </div>

                <div class="field">
                  <span class="field-label">Service Interval</span>
                  <div class="number-control">
                    <button
                      class="step-btn"
                      type="button"
                      [attr.aria-label]="'Decrease interval for ' + task.name"
                      [disabled]="!task.enabled || task.intervalDays <= 1"
                      (click)="adjustInterval(task, -1)">
                      −
                    </button>

                    <input
                      #intervalInput
                      type="number"
                      min="1"
                      max="3650"
                      step="1"
                      [attr.aria-label]="task.name + ' service interval in days'"
                      [value]="task.intervalDays"
                      [disabled]="!task.enabled"
                      (change)="editInterval(task, intervalInput)">

                    <button
                      class="step-btn"
                      type="button"
                      [attr.aria-label]="'Increase interval for ' + task.name"
                      [disabled]="!task.enabled || task.intervalDays >= 3650"
                      (click)="adjustInterval(task, 1)">
                      +
                    </button>

                    <span class="unit">Days</span>
                  </div>
                </div>

                <label class="field">
                  <span class="field-label">Maintenance Notes</span>
                  <input
                    class="text-input"
                    type="text"
                    placeholder="Enter service notes"
                    [disabled]="!task.enabled"
                    [(ngModel)]="task.notes"
                    (ngModelChange)="onTaskChanged()">
                </label>

                <div class="next-service">
                  <div>
                    <span>Next Service Date</span>
                    <strong>{{ getNextServiceDate(task) }}</strong>
                  </div>
                  <span class="next-service-icon" aria-hidden="true">📅</span>
                </div>

                <button
                  class="complete-btn"
                  type="button"
                  [disabled]="!task.enabled"
                  (click)="markServiced(task)">
                  ✓ Mark as Serviced
                </button>
              </article>
            }
          </div>
        </section>

        <!-- Maintenance history -->
        <section class="settings-card">
          <div class="card-heading">
            <div>
              <span class="eyebrow">SERVICE RECORDS</span>
              <h2>Maintenance History</h2>
              <p>Record and review completed maintenance.</p>
            </div>
            <div class="card-icon" aria-hidden="true">📋</div>
          </div>

          <div class="history-form">
            <div class="history-date-section">
              <span class="field-label">Service Date</span>

              @if (!editingHistoryDate) {
                <div class="date-display">
                  <div class="date-value">
                    <span aria-hidden="true">📅</span>
                    <strong>{{ formatDate(newLog.date) }}</strong>
                  </div>

                  <button type="button" (click)="startHistoryDateEdit()">✎ Edit Date</button>
                </div>
              } @else {
                <div class="date-editor">
                  <span class="editor-eyebrow">DATE EDIT MODE</span>
                  <div class="editable-date">📅 {{ formatDate(draftHistoryDate) }}</div>

                  @for (part of dateParts; track part) {
                    <div class="date-adjust-row">
                      <span>{{ part === 'day' ? 'Day' : 'Month' }}</span>

                      <div class="date-stepper">
                        <button
                          type="button"
                          [attr.aria-label]="'Previous ' + part"
                          [disabled]="!canAdjustDate(draftHistoryDate, part, -1)"
                          (click)="adjustHistoryDate(part, -1)">
                          −
                        </button>

                        <strong>{{ part === 'day' ? 'DAY' : 'MONTH' }}</strong>

                        <button
                          type="button"
                          [attr.aria-label]="'Next ' + part"
                          [disabled]="!canAdjustDate(draftHistoryDate, part, 1)"
                          (click)="adjustHistoryDate(part, 1)">
                          +
                        </button>
                      </div>
                    </div>
                  }

                  <div class="date-actions">
                    <button type="button" (click)="cancelHistoryDateEdit()">Cancel</button>
                    <button type="button" (click)="saveHistoryDate()">✓ Save Date</button>
                  </div>
                </div>
              }
            </div>

            <div class="activity-section">
              <span class="field-label">Maintenance Activity</span>

              <div class="activity-grid">
                @for (task of tasks; track task.id) {
                  <button
                    class="activity-btn"
                    type="button"
                    [class.selected]="newLog.task === task.name"
                    [attr.aria-pressed]="newLog.task === task.name"
                    (click)="selectActivity(task.name)">
                    <span class="activity-check">
                      {{ newLog.task === task.name ? '✓' : '+' }}
                    </span>
                    {{ task.name }}
                  </button>
                }
              </div>
            </div>

            <label class="field">
              <span class="field-label">Service Notes</span>
              <input
                class="text-input"
                type="text"
                placeholder="Describe maintenance performed"
                [(ngModel)]="newLog.notes">
            </label>

            <div class="card-actions">
              <button type="button" (click)="addLog()">+ Add Record</button>
            </div>
          </div>

          <div class="history-heading">
            <span class="eyebrow">SAVED HISTORY</span>
            <strong>{{ history.length }} RECORDS</strong>
          </div>

          @if (history.length > 0) {
            <div class="history-list">
              @for (item of history; track $index) {
                <div class="history-row">
                  <div class="history-icon" aria-hidden="true">✓</div>

                  <div class="history-details">
                    <strong>{{ item.task }}</strong>
                    <p>{{ item.notes }}</p>
                  </div>

                  <span class="history-date">{{ formatDate(item.date) }}</span>
                </div>
              }
            </div>
          } @else {
            <div class="empty-history">
              <div class="empty-icon" aria-hidden="true">📋</div>
              <strong>No maintenance records yet</strong>
              <p>Completed service activities will appear here.</p>
            </div>
          }
        </section>
      </div>

      <footer class="menu-footer">
        <button class="footer-button" type="button" (click)="goBack()">
          <span class="footer-icon">←</span> Back
        </button>

        <span class="footer-brand">GEMINI • COFFEE SYSTEM</span>

        <button class="footer-button" type="button" (click)="home()">
          <span class="footer-icon">⌂</span> Home
        </button>
      </footer>

    </main>
  `,

  styles: [`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      overflow: hidden;
    }

    .maintenance-page,
    .maintenance-page *,
    .maintenance-page *::before,
    .maintenance-page *::after {
      box-sizing: border-box;
    }

    .maintenance-page {
      --ink: #20242a;
      --muted-ink: #46515c;
      --brand-ink: #38251c;
      --surface: #fff;
      --soft-surface: #f5f7f8;
      --edge: #828c96;
      --lower-edge: #68727d;
      --line: #c8cfd5;
      --good: #175e39;
      --warning: #805000;
      --error: #982e32;
      --focus: #2565a0;
      --raised-shadow:
        0 2px 0 var(--lower-edge),
        0 4px 7px rgba(28, 38, 48, .24);

      display: flex;
      flex-direction: column;
      gap: 9px;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      padding: 9px 12px 8px;
      overflow: hidden;
      background: var(--surface);
      color: var(--ink);
      color-scheme: light;
      font: 14px/1.35 "Segoe UI", Arial, sans-serif;
    }

    /* White panels and raised edges */
    .gemini-header,
    .settings-card,
    .summary-card,
    .task-card,
    .payment-setting-row,
    .payment-note,
    .tracking-row,
    .date-display,
    .date-editor,
    .editable-date,
    .next-service,
    .history-row,
    .empty-history,
    .status-message,
    .text-input,
    .number-control input,
    .maintenance-page button {
      border: 2px solid var(--edge);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--raised-shadow);
    }

    .maintenance-page h1,
    .maintenance-page h2,
    .maintenance-page h3 {
      margin: 0;
      color: var(--ink);
      font-weight: 800;
      line-height: 1.15;
    }

    .maintenance-page p {
      margin: 4px 0 0;
      color: var(--muted-ink);
      font-size: 13px;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }

    .maintenance-page small {
      color: var(--muted-ink);
    }

    .maintenance-page button {
      appearance: none;
      min-height: 60px;
      padding: 6px 12px;
      font: 700 13px/1.2 "Segoe UI", Arial, sans-serif;
      cursor: pointer;
      touch-action: manipulation;
    }

    @media (hover: hover) {
      .maintenance-page button:hover:not(:disabled) {
        border-color: #616d78;
        background: var(--soft-surface);
      }
    }

    .maintenance-page button:active:not(:disabled) {
      transform: translateY(1px);
      box-shadow: 0 1px 0 var(--lower-edge), 0 2px 3px rgba(28,38,48,.18);
    }

    .maintenance-page button:disabled,
    .maintenance-page input:disabled {
      opacity: .52;
      cursor: not-allowed;
    }

    .maintenance-page button:focus-visible,
    .maintenance-page input:focus-visible,
    .switch input:focus-visible + .switch-slider {
      outline: 3px solid var(--focus);
      outline-offset: 2px;
    }

    /* Header */
    .gemini-header {
      flex: none;
      display: grid;
      grid-template-columns: minmax(0,1fr) auto minmax(0,1fr);
      align-items: center;
      gap: 8px;
      padding: 5px 8px 8px;
    }

    .gemini-brand,
    .gemini-header-right,
    .header-action,
    .header-refresh,
    .heading-left,
    .footer-button,
    .date-value {
      display: flex;
      align-items: center;
    }

    .gemini-brand, .heading-left {
      gap: 10px;
      min-width: 0;
    }

    .gemini-brand-icon,
    .heading-icon,
    .card-icon,
    .summary-icon,
    .history-icon {
      flex: none;
      display: grid;
      place-items: center;
      width: 42px;
      height: 42px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--soft-surface);
      color: var(--brand-ink);
      font-size: 22px;
      line-height: 1;
    }

    .gemini-brand-icon { background: #f6efe9; }

    .gemini-brand-details,
    .gemini-header-center,
    .action-details,
    .payment-setting-details,
    .tracking-details {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .maintenance-page .gemini-brand-details h1 {
      color: var(--brand-ink);
      -webkit-text-fill-color: currentColor;
      font-size: 20px;
      letter-spacing: 1.5px;
    }

    .gemini-brand-details span {
      color: var(--muted-ink);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: .45px;
    }

    .gemini-header-center {
      align-items: center;
      text-align: center;
      white-space: nowrap;
    }

    .gemini-clock {
      font-size: 19px;
      font-weight: 750;
      font-variant-numeric: tabular-nums;
    }

    .gemini-date {
      color: var(--muted-ink);
      font-size: 11px;
    }

    .gemini-header-right {
      justify-self: end;
      gap: 7px;
    }

    .machine-status,
    .page-badge,
    .status-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      flex: none;
      padding: 5px 8px;
      border: 1px solid var(--line);
      border-radius: 20px;
      font-size: 10px;
      font-weight: 800;
      white-space: nowrap;
    }

    .machine-status.online,
    .status-badge {
      color: var(--good);
      border-color: #b4d4bd;
      background: #eef8f1;
    }

    .machine-status.offline {
      color: var(--error);
      border-color: #e5bebf;
      background: #fff1f1;
    }

    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
    }

    .maintenance-page .header-action {
      justify-content: center;
      gap: 5px;
      min-width: 86px;
      padding: 5px 7px;
    }

    .maintenance-page .header-refresh {
      justify-content: center;
      width: 60px;
      padding: 4px;
      font-size: 25px;
    }

    .action-icon { font-size: 19px; }
    .action-details { align-items: flex-start; text-align: left; white-space: nowrap; }
    .action-details strong, .action-details small { font-size: 11px; }
    .action-details small { font-weight: 500; }
    .wifi-good .action-details small { color: var(--good); }
    .wifi-medium .action-details small { color: var(--warning); }
    .wifi-low .action-details small { color: var(--error); }

    /* Content */
    .maintenance-content {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      padding: 4px 7px 14px;
      overflow-x: hidden;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: #8b969f transparent;
    }

    .page-heading,
    .card-heading,
    .payment-setting-row,
    .payment-status-row,
    .task-heading,
    .tracking-row,
    .field-label-row,
    .date-display,
    .date-adjust-row,
    .next-service,
    .history-heading,
    .menu-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .page-heading { margin: 2px 0 14px; }
    .page-heading h2 { font-size: 22px; }
    .card-heading h2 { font-size: 18px; }
    .task-title h3 { font-size: 16px; }

    .eyebrow,
    .editor-eyebrow {
      display: block;
      margin-bottom: 3px;
      color: var(--muted-ink);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
    }

    .page-badge {
      background: var(--soft-surface);
      color: var(--muted-ink);
    }

    .settings-card {
      min-width: 0;
      margin-bottom: 14px;
      padding: 14px;
    }

    .card-heading { margin-bottom: 13px; }

    .payment-setting-row,
    .tracking-row,
    .date-display,
    .next-service,
    .history-row {
      min-width: 0;
      padding: 9px 12px;
    }

    .payment-setting-details strong { font-size: 15px; }

    .payment-setting-details span,
    .tracking-details small {
      color: var(--muted-ink);
      font-size: 13px;
    }

    .payment-status-row { margin: 12px 0; }
    .payment-status { color: var(--muted-ink); font-size: 12px; font-weight: 800; }
    .payment-status.enabled { color: var(--good); }
    .payment-status.disabled { color: var(--warning); }

    .payment-note, .status-message {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 9px 12px;
      font-size: 12px;
    }

    .status-message { margin-bottom: 13px; }
    .status-message.success { color: var(--good); border-color: #679478; }
    .status-message.error { color: var(--error); border-color: #b56b6e; }
    .message-text { flex: 1; }
    .message-icon { font-size: 18px; }
    .maintenance-page .status-message button { width: 60px; font-size: 22px; }

    .drink-prices { min-width: 0; margin: 12px 0; padding: 12px; border: 1px solid var(--line); border-radius: 12px; }
    .drink-prices legend { font-weight: 700; }
    .prices-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); gap: 12px; margin-bottom: 12px; }
    .price-stepper { display: grid; grid-template-columns: 60px minmax(0,1fr) 60px; gap: 5px; }
    .price-stepper input { text-align: center; }

    /* Toggle switches */
    .switch {
      position: relative;
      display: inline-block;
      flex: 0 0 60px;
      width: 60px;
      height: 60px;
    }

    .switch input {
      position: absolute;
      inset: 0;
      z-index: 1;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .switch-slider {
      position: absolute;
      inset: 15px 3px;
      border-radius: 20px;
      background: #68727c;
      pointer-events: none;
    }

    .switch-slider::before {
      content: "";
      position: absolute;
      top: 4px;
      left: 4px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: white;
    }

    .switch input:checked + .switch-slider { background: #19643d; }
    .switch input:checked + .switch-slider::before { transform: translateX(24px); }
    .switch input:disabled + .switch-slider { opacity: .5; }

    /* Summary and schedule */
    .summary-grid, .task-grid, .activity-grid, .date-actions {
      display: grid;
      gap: 12px;
    }

    .summary-grid {
      grid-template-columns: repeat(3, minmax(0,1fr));
      margin-bottom: 14px;
    }

    .summary-card {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      min-height: 70px;
      padding: 10px 12px;
    }

    .summary-card span {
      display: block;
      color: var(--muted-ink);
      font-size: 11px;
      font-weight: 750;
    }

    .summary-card strong {
      display: block;
      font-size: 23px;
      font-variant-numeric: tabular-nums;
    }

    .task-grid { grid-template-columns: repeat(2, minmax(0,1fr)); }

    .task-card,
    .date-editor,
    .history-form,
    .history-list,
    .field,
    .date-section,
    .history-date-section,
    .activity-section {
      display: flex;
      flex-direction: column;
      min-width: 0;
      gap: 8px;
    }

    .task-card, .date-editor { gap: 12px; padding: 12px; }
    .task-heading { align-items: flex-start; }
    .task-title { min-width: 0; }

    .status-badge.due {
      color: var(--warning);
      border-color: #d9bb81;
      background: #fff4dc;
    }

    .status-badge.disabled, .status-badge.not-set {
      color: var(--muted-ink);
      border-color: var(--line);
      background: #f1f3f5;
    }

    /* Form controls */
    .field-label, .date-adjust-row > span {
      color: var(--ink);
      font-size: 13px;
      font-weight: 700;
    }

    .field-label-row small, .unit { color: var(--muted-ink); font-size: 12px; }

    .number-control {
      display: grid;
      grid-template-columns: 60px minmax(0,1fr) 60px auto;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }

    .number-control input, .text-input {
      width: 100%;
      min-width: 0;
      min-height: 60px;
      padding: 8px 12px;
      font: inherit;
      color-scheme: light;
    }

    .number-control input {
      appearance: textfield;
      text-align: center;
      font-size: 17px;
      font-weight: 750;
    }

    .number-control input::-webkit-inner-spin-button,
    .number-control input::-webkit-outer-spin-button {
      appearance: none;
      margin: 0;
    }

    .text-input::placeholder { color: #626d77; opacity: 1; }

    .maintenance-page .step-btn,
    .maintenance-page .date-stepper button {
      width: 60px;
      padding: 4px;
      font-size: 24px;
    }

    .date-value { gap: 7px; min-width: 0; }

    .date-value strong, .editable-date {
      font-variant-numeric: tabular-nums;
    }

    .editable-date {
      padding: 12px;
      text-align: center;
      font-size: 16px;
      font-weight: 750;
    }

    .date-stepper {
      display: grid;
      grid-template-columns: 60px 50px 60px;
      align-items: center;
      gap: 5px;
      text-align: center;
    }

    .date-stepper strong { color: var(--muted-ink); font-size: 11px; }
    .date-actions { grid-template-columns: 1fr 1fr; }
    .complete-btn { width: 100%; margin-top: auto; }
    .next-service span, .next-service strong { display: block; }
    .next-service strong { margin-top: 3px; color: var(--brand-ink); }
    .next-service-icon { font-size: 20px; }

    /* Service history */
    .history-form {
      gap: 14px;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--line);
    }

    .history-date-section { width: 100%; max-width: 480px; }
    .activity-grid { grid-template-columns: repeat(4, minmax(0,1fr)); }

    .maintenance-page .activity-btn {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      text-align: left;
    }

    .activity-check {
      display: grid;
      place-items: center;
      flex: 0 0 24px;
      height: 24px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--soft-surface);
      color: var(--muted-ink);
      font-size: 16px;
    }

    .maintenance-page .activity-btn.selected {
      border-color: var(--good);
      background: #f1f9f3;
    }

    .activity-btn.selected .activity-check {
      border-color: var(--good);
      background: var(--good);
      color: white;
    }

    .card-actions { display: flex; justify-content: flex-end; }
    .history-heading { margin: 16px 0 10px; font-size: 12px; }
    .history-row { display: flex; align-items: center; gap: 10px; }
    .history-details { flex: 1; min-width: 0; }
    .history-date { color: var(--muted-ink); font-size: 12px; white-space: nowrap; }

    .history-icon {
      width: 36px;
      height: 36px;
      color: var(--good);
      background: #eef8f1;
    }

    .empty-history { padding: 18px 12px; text-align: center; }
    .empty-icon { margin-bottom: 5px; font-size: 23px; }

    /* Footer */
    .menu-footer {
      flex: none;
      padding-top: 5px;
      border-top: 1px solid var(--line);
    }

    .footer-button { justify-content: center; gap: 8px; min-width: 115px; }
    .footer-icon { font-size: 20px; }

    .footer-brand {
      color: var(--brand-ink);
      font-size: 11px;
      font-weight: 750;
      letter-spacing: .8px;
    }

    @media (max-width: 1100px) {
      .gemini-header {
        grid-template-columns: minmax(0,1fr) auto auto;
        column-gap: 14px;
      }
    }

    @media (max-width: 900px) {
      .task-grid { grid-template-columns: 1fr; }
      .activity-grid { grid-template-columns: repeat(2, minmax(0,1fr)); }
    }

    @media (max-width: 800px) {
      .gemini-header { grid-template-columns: minmax(0,1fr) auto; }
      .gemini-header-right {
        grid-column: 1 / -1;
        justify-self: stretch;
        flex-wrap: wrap;
      }
      .header-action { flex: 1; }
    }

    @media (max-width: 600px) {
      .maintenance-page { padding: 6px; }
      .page-badge, .footer-brand { display: none; }
      .summary-card {
        flex-direction: column;
        align-items: flex-start;
        gap: 5px;
        padding: 8px;
      }
      .summary-icon { width: 32px; height: 32px; font-size: 17px; }
      .payment-status-row, .date-display, .history-row { flex-wrap: wrap; }
    }

    @media (max-width: 440px) {
      .gemini-header-right .machine-status { flex-basis: 100%; }
      .maintenance-page .header-action {
        flex-direction: column;
        min-width: 0;
        padding: 4px;
      }
      .action-details small { display: none; }
      .activity-grid { grid-template-columns: 1fr; }
      .task-heading, .date-adjust-row { flex-wrap: wrap; }
    }
  `]
})
export class Maintenance implements OnInit, OnDestroy {
  readonly store = inject(StoreService);
  readonly timeText = signal('');
  readonly dateText = signal('');
  readonly dateParts: DatePart[] = ['day', 'month'];

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly maintenanceStorageKey = 'gemini_maintenance_data';
  private readonly auth = inject(AuthService);
  paymentLocked = true;
  private readonly paymentUrl = '/api/v1/settings/payment';

  private clockTimer?: ReturnType<typeof setInterval>;
  private openedFromHome = false;
  private destroyed = false;

  readonly drinks: { key: DrinkKey; name: string }[] = [
    { key: 'coffee', name: 'Coffee' }, { key: 'black_coffee', name: 'Black Coffee' },
    { key: 'milk', name: 'Milk' }, { key: 'hot_water', name: 'Hot Water' }
  ];
  prices: PriceDraft = { coffee: null, black_coffee: null, milk: null, hot_water: null };
  paymentRequired: boolean | null = null;
  paymentLoading = false;
  paymentSaving = false;

  message = '';
  messageType: 'success' | 'error' = 'success';

  editingTaskId: number | null = null;
  draftTaskDate = '';
  editingHistoryDate = false;
  draftHistoryDate = '';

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
  newLog: MaintenanceLog = { date: '', task: '', notes: '' };

  ngOnInit(): void {
    this.openedFromHome = this.route.snapshot.queryParamMap.get('from') === 'home';

    this.loadMaintenanceData();
    this.newLog.date = this.getToday();

    this.updateClock();
    this.clockTimer = setInterval(() => this.updateClock(), 1000);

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

    this.timeText.set(now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }));

    this.dateText.set(now.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }));
  }

  get wifiLevel(): string {
    const level = this.store.status()?.wifi?.level;

    return level === 'good' || level === 'medium' || level === 'low'
      ? level
      : 'unknown';
  }

  get wifiText(): string {
    switch (this.wifiLevel) {
      case 'good': return 'Excellent';
      case 'medium': return 'Average';
      case 'low': return 'Weak';
      default: return 'No Signal';
    }
  }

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
    void this.router.navigateByUrl(this.openedFromHome ? '/' : '/settings');
  }

  /* Payment settings */

  unlockPayment(): void {
    void this.router.navigate(['/pin/payment'], { queryParams: { returnUrl: this.router.url } });
  }

  private handlePaymentAuthError(error: unknown): boolean {
    if (!(error instanceof HttpErrorResponse) || ![401, 403].includes(error.status)) return false;
    this.paymentRequired = null;
    this.paymentLocked = true;
    this.showError('Enter the payment PIN to unlock this setting.');
    return true;
  }

  async loadPaymentSetting(): Promise<void> {
    if (this.paymentLoading || this.paymentSaving) return;

    this.paymentLocked = this.auth.scope() !== 'payment';
    if (this.paymentLocked) {
      this.paymentRequired = null;
      return;
    }
    this.paymentLoading = true;

    try {
      const response = await firstValueFrom(
        this.http.get<PaymentSettings>(this.paymentUrl)
      );

      if (typeof response?.upi_enabled !== 'boolean') {
        throw new Error('Unexpected payment settings response');
      }

      if (!this.destroyed) {
        this.paymentRequired = response.upi_enabled;
        this.readPrices(response);
      }
    } catch (error) {
      console.error('Payment setting load failed', error);

      if (!this.destroyed) {
        this.paymentRequired = null;
        if (this.handlePaymentAuthError(error)) return;
        this.showError('Could not read the payment setting. Check the API.');
      }
    } finally {
      if (!this.destroyed) this.paymentLoading = false;
    }
  }

  private readPrices(response: PaymentSettings): void {
    for (const { key } of this.drinks) {
      const price = response.prices[key];
      this.prices[key] = price > 0 ? price : null;
    }
  }

  stepPrice(key: DrinkKey, step: number): void {
    this.prices[key] = Math.min(9999, Math.max(1, (this.prices[key] ?? 0) + step));
  }

  async savePrices(): Promise<void> {
    if (this.paymentLocked || this.paymentRequired === null || this.paymentLoading || this.paymentSaving) return;
    for (const { key, name } of this.drinks) {
      const value = this.prices[key];
      if (value === null || !Number.isInteger(value) || value < 1 || value > 9999) {
        this.showError('Enter a whole-rupee price from ₹1 to ₹9,999 for ' + name + '.');
        return;
      }
    }
    this.clearMessage();
    this.paymentSaving = true;
    try {
      const result = await firstValueFrom(this.http.put<PaymentSettings>(this.paymentUrl, { prices: this.prices }));
      if (this.destroyed) return;
      this.readPrices(result);
      this.paymentRequired = result.upi_enabled;
      this.showSuccess('Drink prices saved.');
    } catch (error) {
      if (this.destroyed || this.handlePaymentAuthError(error)) return;
      this.showError('Could not save drink prices. Refresh Status to check the saved values.');
    } finally {
      if (!this.destroyed) this.paymentSaving = false;
    }
  }

  async onPaymentToggle(input: HTMLInputElement): Promise<void> {
    const enabled = input.checked;

    // Show the confirmed value until the backend accepts the change.
    input.checked = this.paymentRequired === true;

    if (this.paymentLoading || this.paymentSaving || this.paymentRequired === null) {
      return;
    }

    this.paymentSaving = true;
    this.clearMessage();

    try {
      const response = await firstValueFrom(
        this.http.put<PaymentSettings>(this.paymentUrl, { upi_enabled: enabled })
      );

      if (response?.upi_enabled !== enabled) {
        throw new Error('Backend did not confirm the payment setting');
      }

      if (!this.destroyed) {
        this.paymentRequired = response.upi_enabled;
        this.showSuccess(
          enabled ? 'Payment requirement enabled.' : 'Payment requirement disabled.'
        );
      }
    } catch (error) {
      console.error('Payment setting save failed', error);

      if (!this.destroyed) {
        if (this.handlePaymentAuthError(error)) return;
        const detail = error instanceof HttpErrorResponse ? error.error?.error?.message : null;
        this.showError(typeof detail === 'string' ? detail : 'Payment change was not confirmed. Refresh Status to check.');
      }
    } finally {
      if (!this.destroyed) this.paymentSaving = false;
    }
  }

  /* Dates */

  private getToday(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return [year, month, day].join('-');
  }

  private dateToUtcDay(value: string): number | null {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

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
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');

    return [year, month, day].join('-');
  }

  formatDate(value: string): string {
    const day = this.dateToUtcDay(value);
    if (day === null) return value || 'Not set';

    return new Date(day * 86400000).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    });
  }

  private isValidServiceDate(value: string): boolean {
    const selected = this.dateToUtcDay(value);
    const today = this.dateToUtcDay(this.getToday());

    return selected !== null && today !== null && selected <= today;
  }

  private calculateAdjustedDate(value: string, part: DatePart, direction: number): string {
    const dayNumber = this.dateToUtcDay(value);
    if (dayNumber === null) return this.getToday();

    if (part === 'day') return this.dayToString(dayNumber + direction);

    const date = new Date(dayNumber * 86400000);
    const target = new Date(Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + direction,
      1
    ));

    const lastDay = new Date(Date.UTC(
      target.getUTCFullYear(),
      target.getUTCMonth() + 1,
      0
    )).getUTCDate();

    target.setUTCDate(Math.min(date.getUTCDate(), lastDay));

    return this.dayToString(Math.floor(target.getTime() / 86400000));
  }

  canAdjustDate(value: string, part: DatePart, direction: number): boolean {
    if (this.dateToUtcDay(value) === null) return false;
    return this.isValidServiceDate(this.calculateAdjustedDate(value, part, direction));
  }

  private adjustDate(value: string, part: DatePart, direction: number): string {
    if (!this.canAdjustDate(value, part, direction)) return value;
    return this.calculateAdjustedDate(value, part, direction);
  }

  /* Task date editor */

  startTaskDateEdit(task: MaintenanceTask): void {
    if (!task.enabled) return;

    this.clearMessage();
    this.editingTaskId = task.id;
    this.draftTaskDate = this.isValidServiceDate(task.lastServiced)
      ? task.lastServiced
      : this.getToday();
  }

  adjustTaskDate(part: DatePart, direction: number): void {
    this.draftTaskDate = this.adjustDate(this.draftTaskDate, part, direction);
  }

  saveTaskDate(task: MaintenanceTask): void {
    if (!task.enabled || this.editingTaskId !== task.id) return;

    if (!this.isValidServiceDate(this.draftTaskDate)) {
      this.showError('Choose a valid service date that is not in the future.');
      return;
    }

    const previous = task.lastServiced;
    task.lastServiced = this.draftTaskDate;

    if (!this.saveMaintenanceData()) {
      task.lastServiced = previous;
      return;
    }

    this.editingTaskId = null;
    this.draftTaskDate = '';
    this.showSuccess(task.name + ' service date updated.');
  }

  cancelTaskDateEdit(): void {
    this.editingTaskId = null;
    this.draftTaskDate = '';
    this.clearMessage();
  }

  /* History date editor */

  startHistoryDateEdit(): void {
    this.clearMessage();
    this.editingHistoryDate = true;
    this.draftHistoryDate = this.isValidServiceDate(this.newLog.date)
      ? this.newLog.date
      : this.getToday();
  }

  adjustHistoryDate(part: DatePart, direction: number): void {
    this.draftHistoryDate = this.adjustDate(this.draftHistoryDate, part, direction);
  }

  saveHistoryDate(): void {
    if (!this.isValidServiceDate(this.draftHistoryDate)) {
      this.showError('Choose a valid service date that is not in the future.');
      return;
    }

    this.newLog.date = this.draftHistoryDate;
    this.editingHistoryDate = false;
    this.draftHistoryDate = '';
    this.showSuccess('Service date selected. Add a record to save it.');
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

  /* Local maintenance data */

  private loadMaintenanceData(): void {
    try {
      const raw = localStorage.getItem(this.maintenanceStorageKey);
      const today = this.getToday();

      if (raw === null) {
        this.tasks = this.tasks.map(task => ({
          ...task,
          lastServiced: task.lastServiced || today
        }));

        this.history = [];
        this.saveMaintenanceData();
        return;
      }

      const data = JSON.parse(raw) as Partial<SavedMaintenanceData>;
      const savedTasks = Array.isArray(data?.tasks) ? data.tasks : [];

      this.tasks = this.tasks.map(task => {
        const saved = savedTasks.find(item => item?.id === task.id);

        if (!saved) return { ...task, lastServiced: today };

        const interval = Number(saved.intervalDays);
        const savedDate = typeof saved.lastServiced === 'string'
          ? saved.lastServiced.replace(/\s+/g, '')
          : today;

        return {
          ...task,
          lastServiced: savedDate,
          intervalDays: Number.isFinite(interval)
            ? Math.min(3650, Math.max(1, Math.floor(interval)))
            : task.intervalDays,
          notes: typeof saved.notes === 'string' ? saved.notes : '',
          enabled: typeof saved.enabled === 'boolean' ? saved.enabled : true
        };
      });

      this.history = Array.isArray(data?.history)
        ? data.history
          .filter(item =>
            item &&
            typeof item.date === 'string' &&
            typeof item.task === 'string' &&
            typeof item.notes === 'string'
          )
          .map(item => ({ ...item, date: item.date.replace(/\s+/g, '') }))
        : [];
    } catch {
      this.showError('Saved maintenance data could not be read.');
    }
  }

  private saveMaintenanceData(): boolean {
    try {
      const data: SavedMaintenanceData = {
        tasks: this.tasks,
        history: this.history
      };

      localStorage.setItem(this.maintenanceStorageKey, JSON.stringify(data));
      return true;
    } catch {
      this.showError('Could not save maintenance data.');
      return false;
    }
  }

  onTaskChanged(): void {
    this.clearMessage();

    if (
      this.editingTaskId !== null &&
      !this.tasks.find(task => task.id === this.editingTaskId)?.enabled
    ) {
      this.cancelTaskDateEdit();
    }

    this.saveMaintenanceData();
  }

  /* Summary and intervals */

  get upToDateCount(): number {
    return this.tasks.filter(task => this.getTaskStatus(task) === 'UP TO DATE').length;
  }

  get dueCount(): number {
    return this.tasks.filter(task => this.getTaskStatus(task) === 'DUE').length;
  }

  getTaskStatus(task: MaintenanceTask): string {
    if (!task.enabled) return 'DISABLED';

    const lastDay = this.dateToUtcDay(task.lastServiced);
    const today = this.dateToUtcDay(this.getToday());
    const interval = Number(task.intervalDays);

    if (lastDay === null || today === null || !Number.isFinite(interval) || interval < 1) {
      return 'NOT SET';
    }

    return today - lastDay >= interval ? 'DUE' : 'UP TO DATE';
  }

  getNextServiceDate(task: MaintenanceTask): string {
    const lastDay = this.dateToUtcDay(task.lastServiced);
    const interval = Number(task.intervalDays);

    if (!task.enabled || lastDay === null || !Number.isFinite(interval) || interval < 1) {
      return 'Not set';
    }

    return this.formatDate(this.dayToString(lastDay + Math.floor(interval)));
  }

  private setIntervalDays(task: MaintenanceTask, days: number): void {
    if (!task.enabled) return;

    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      this.showError('Service interval must be a whole number between 1 and 3650 days.');
      return;
    }

    const previous = task.intervalDays;
    this.clearMessage();
    task.intervalDays = days;

    if (!this.saveMaintenanceData()) task.intervalDays = previous;
  }

  adjustInterval(task: MaintenanceTask, direction: number): void {
    this.setIntervalDays(task, task.intervalDays + direction);
  }

  editInterval(task: MaintenanceTask, input: HTMLInputElement): void {
    this.setIntervalDays(task, input.valueAsNumber);
    input.value = String(task.intervalDays);
  }

  /* Service records */

  markServiced(task: MaintenanceTask): void {
    this.clearMessage();
    if (!task.enabled) return;

    if (
      !Number.isInteger(task.intervalDays) ||
      task.intervalDays < 1 ||
      task.intervalDays > 3650
    ) {
      this.showError('Service interval must be between 1 and 3650 days.');
      return;
    }

    const previousDate = task.lastServiced;
    task.lastServiced = this.getToday();

    this.history.unshift({
      date: task.lastServiced,
      task: task.name,
      notes: task.notes.trim() || 'Maintenance marked as completed.'
    });

    if (!this.saveMaintenanceData()) {
      task.lastServiced = previousDate;
      this.history.shift();
      return;
    }

    if (this.editingTaskId === task.id) this.cancelTaskDateEdit();
    this.showSuccess(task.name + ' marked as serviced.');
  }

  addLog(): void {
    this.clearMessage();

    if (this.editingHistoryDate) {
      this.showError('Save or cancel the date edit first.');
      return;
    }

    if (!this.isValidServiceDate(this.newLog.date)) {
      this.showError('Choose a valid service date.');
      return;
    }

    if (!this.newLog.task || !this.newLog.notes.trim()) {
      this.showError('Select an activity and enter service notes.');
      return;
    }

    this.history.unshift({
      date: this.newLog.date,
      task: this.newLog.task,
      notes: this.newLog.notes.trim()
    });

    if (!this.saveMaintenanceData()) {
      this.history.shift();
      return;
    }

    this.newLog = { date: this.getToday(), task: '', notes: '' };
    this.showSuccess('Maintenance record added successfully.');
  }

  refresh(): void {
    this.clearMessage();
    this.editingTaskId = null;
    this.draftTaskDate = '';
    this.editingHistoryDate = false;
    this.draftHistoryDate = '';

    this.loadMaintenanceData();
    this.newLog = { date: this.getToday(), task: '', notes: '' };

    this.updateClock();
    void this.loadPaymentSetting();

    if (!this.message) this.showSuccess('Maintenance data refreshed.');
  }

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